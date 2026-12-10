// Shared by push-invoice-to-xero.js (creates a new Xero DRAFT invoice) and
// update-invoice-in-xero.js (re-sends the same InvoiceID to update its
// line items after an edit here) - everything about turning one of our
// invoice rows into a Xero Invoices payload lives in exactly one place,
// so an edit can never post differently than the original push did.

const { xeroRequest } = require('./xero-client');

// address is the client's office / billing address (never a job site); only used when the
// contact is created, an existing Xero contact is left as it is.
async function getOrCreateContact({ name, email, address }, storeOn) {
  if (storeOn.xero_contact_id) return storeOn.xero_contact_id;

  const searchName = (name || '').replace(/"/g, '\\"');
  const found = await xeroRequest('accounting', `Contacts?where=Name=="${encodeURIComponent(searchName)}"`);
  if (found.Contacts && found.Contacts.length) {
    return found.Contacts[0].ContactID;
  }

  const created = await xeroRequest('accounting', 'Contacts', {
    method: 'POST',
    body: { Contacts: [{ Name: name, EmailAddress: email || undefined, Addresses: address ? [{ AddressType: 'POBOX', AddressLine1: String(address).slice(0, 500) }] : undefined }] },
  });
  return created.Contacts[0].ContactID;
}

// Fetches invoice `invoiceId`, resolves its Xero contact, and builds
// { invoice, contactId, reference, lineItems, jobNumber } - the caller
// decides what Status/InvoiceID to send and performs the actual Invoices
// POST.
async function buildXeroInvoicePayload(supabaseAdmin, invoiceId) {
  const { data: invoice, error: invErr } = await supabaseAdmin
    .from('invoices')
    .select('*, cost_centres(*, projects(*, clients(client_type, xero_contact_id, address))), clients:client_id(name, email, address, client_type, xero_contact_id), invoice_claims(*, cost_centres(name, sort_order, bill_group)), bill_to:bill_to_client_id(id, name, email, address, client_type, xero_contact_id)')
    .eq('id', invoiceId)
    .single();
  if (invErr || !invoice) throw new Error('Invoice not found');

  const isMultiStage = !!invoice.project_id;
  const centre = invoice.cost_centres; // only set for a legacy single-stage job claim
  const isStandalone = !isMultiStage && !centre;

  let project = null;
  if (isMultiStage) {
    const { data: proj } = await supabaseAdmin.from('projects').select('*, clients(client_type, xero_contact_id, address)').eq('id', invoice.project_id).single();
    project = proj;
  } else if (centre) {
    project = centre.projects;
  }

  // Everything below is branched: job-linked claims get a job-tagged
  // reference; standalone invoices just get a plain description.
  let contactName, contactEmail, contactAddress, clientType, jobNumber, contactStoreTable, contactStoreId, existingXeroContactId;

  if (isStandalone) {
    const client = invoice.clients;
    contactName = client?.name;
    contactEmail = client?.email;
    contactAddress = client?.address;
    clientType = client?.client_type || 'individual';
    jobNumber = null;
    contactStoreTable = 'clients';
    contactStoreId = invoice.client_id;
    existingXeroContactId = client?.xero_contact_id;
  } else {
    contactName = project.client_name;
    contactEmail = project.client_email;
    contactAddress = project.clients?.address;
    clientType = project.clients?.client_type || 'individual';
    jobNumber = project.job_number;
    contactStoreTable = 'projects';
    contactStoreId = project.id;
    existingXeroContactId = project.xero_contact_id;
  }

  // Overrides who actually gets billed, without changing which job the
  // charge is tagged against (jobNumber/Reference stay as resolved
  // above) - used for warranty jobs billed to the equipment manufacturer
  // rather than the property owner. The manufacturer's own xero_contact_id
  // is cached on their clients row, same caching pattern as everywhere
  // else here, just keyed off `clients` directly instead of `projects`.
  if (invoice.bill_to) {
    contactName = invoice.bill_to.name;
    contactEmail = invoice.bill_to.email;
    contactAddress = invoice.bill_to.address;
    clientType = invoice.bill_to.client_type || 'individual';
    contactStoreTable = 'clients';
    contactStoreId = invoice.bill_to.id;
    existingXeroContactId = invoice.bill_to.xero_contact_id;
  }

  const { data: mappings } = await supabaseAdmin.from('xero_account_mapping').select('*');
  const labourMap = mappings.find(m => m.category === 'labour');
  const materialsMap = mappings.find(m => m.category === 'materials');
  const stcMap = mappings.find(m => m.category === (clientType === 'company' ? 'stc_credits_company' : 'stc_credits_individual'));
  if (!labourMap || !materialsMap) {
    throw new Error('Labour and Materials mappings must be set up in Settings > Xero Mapping before pushing invoices.');
  }

  const contactId = await getOrCreateContact({ name: contactName, email: contactEmail, address: contactAddress }, { xero_contact_id: existingXeroContactId });
  if (!existingXeroContactId && contactStoreId) {
    await supabaseAdmin.from(contactStoreTable).update({ xero_contact_id: contactId }).eq('id', contactStoreId);
  }

  // Xero's Invoices endpoint takes plain YYYY-MM-DD strings for Date/DueDate.
  // Sydney calendar date of sent_at (a date-only pick is stored as UTC
  // midnight, which is still the same Sydney day).
  const date = invoice.sent_at ? new Date(invoice.sent_at).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }) : undefined;
  const dueDate = invoice.due_date || undefined;

  // A late payment interest invoice (item 66): one line, GST free, to the Interest charged account.
  if (Number(invoice.interest_amount) > 0) {
    const interestMap = mappings.find(m => m.category === 'interest');
    if (!interestMap) throw new Error('Set the Interest charged account in Settings > Xero Mapping before pushing an interest invoice.');
    return {
      invoice, contactId, jobNumber, date, dueDate,
      reference: jobNumber ? `Job ${jobNumber} - ${invoice.description || 'Late payment interest'}` : (invoice.description || 'Late payment interest'),
      lineItems: [{ Description: invoice.description || 'Late payment interest', Quantity: 1, UnitAmount: Number(invoice.interest_amount), AccountCode: interestMap.xero_account_code, TaxType: interestMap.xero_tax_type }],
    };
  }

  let reference, lineItems;
  if (isMultiStage) {
    const sorted = (invoice.invoice_claims || []).slice().sort((a, b) => (a.cost_centres?.sort_order || 0) - (b.cost_centres?.sort_order || 0));
    // Cost centres that bill as one block (cost_centres.bill_group, item 109: a disconnect and its
    // reconnect) are one set of lines here too, named by the group, the same as the client's invoice.
    const claims = [];
    sorted.forEach((c) => {
      const group = c.cost_centres?.bill_group || null;
      const into = group ? claims.find(x => x.cost_centres?.bill_group === group) : null;
      if (!into) { claims.push({ ...c, cost_centres: { ...c.cost_centres, name: group || c.cost_centres?.name } }); return; }
      ['labour_amount', 'material_amount', 'stc_amount', 'bstc_amount'].forEach((k) => { into[k] = Math.round(((Number(into[k]) || 0) + (Number(c[k]) || 0)) * 100) / 100; });
    });
    reference = `Job ${jobNumber} - ${invoice.description || 'Sales Invoice'}`;
    lineItems = [];
    claims.forEach(c => {
      const stageName = c.cost_centres?.name || 'Stage';
      // A $0 Labour line only when the stage has nothing else (e.g. a
      // do-and-charge invoice that's only Stock added in the builder skips it).
      // A credit or a discount on a variation (item 136) is a minus line: Xero takes one while the invoice stays above $0.
      if (Number(c.labour_amount) !== 0 || !(Number(c.material_amount) !== 0 || Number(c.stc_amount) > 0 || Number(c.bstc_amount) > 0)) {
        lineItems.push({
          Description: `${stageName} - Labour`,
          Quantity: 1,
          UnitAmount: Number(c.labour_amount) || 0,
          AccountCode: labourMap.xero_account_code,
          TaxType: labourMap.xero_tax_type,
        });
      }
      if (Number(c.material_amount) !== 0) {
        lineItems.push({
          Description: `${stageName} - Materials`,
          Quantity: 1,
          UnitAmount: Number(c.material_amount),
          AccountCode: materialsMap.xero_account_code,
          TaxType: materialsMap.xero_tax_type,
        });
      }
      // Each certificate credit is its own line, so Xero works out its GST per credit: the same
      // per-credit rounding invoice.html and get_invoice_balance_due use (bug review M25).
      if (Number(c.stc_amount) > 0) {
        if (!stcMap) throw new Error(`No Xero mapping found for STC credits (${clientType}) - set it up in Settings > Xero Mapping first.`);
        lineItems.push({
          Description: `${stageName} - STC Credit`,
          Quantity: 1,
          UnitAmount: -Number(c.stc_amount),
          AccountCode: stcMap.xero_account_code,
          TaxType: stcMap.xero_tax_type,
        });
      }
      // Battery certificates: their own line (Formbay approves and pays them separately), same account.
      if (Number(c.bstc_amount) > 0) {
        if (!stcMap) throw new Error(`No Xero mapping found for STC credits (${clientType}) - set it up in Settings > Xero Mapping first.`);
        lineItems.push({
          Description: `${stageName} - BSTC Credit`,
          Quantity: 1,
          UnitAmount: -Number(c.bstc_amount),
          AccountCode: stcMap.xero_account_code,
          TaxType: stcMap.xero_tax_type,
        });
      }
    });
  } else {
    if (!isStandalone) {
      reference = `Job ${jobNumber} - ${invoice.description || 'Sales Invoice'}`;
    } else {
      reference = invoice.description || 'Invoice';
    }

    const lineDescription = isStandalone ? (invoice.description || 'Invoice') : centre.name;
    lineItems = [
      {
        Description: `${lineDescription} - Labour`,
        Quantity: 1,
        UnitAmount: Number(invoice.labour_amount) || 0,
        AccountCode: labourMap.xero_account_code,
        TaxType: labourMap.xero_tax_type,
      },
    ];
    if (Number(invoice.material_amount) > 0) {
      lineItems.push({
        Description: `${lineDescription} - Materials`,
        Quantity: 1,
        UnitAmount: Number(invoice.material_amount),
        AccountCode: materialsMap.xero_account_code,
        TaxType: materialsMap.xero_tax_type,
      });
    }
    if (Number(invoice.stc_amount) > 0) {
      if (!stcMap) {
        throw new Error(`No Xero mapping found for STC credits (${clientType}) - set it up in Settings > Xero Mapping first.`);
      }
      lineItems.push({
        Description: 'STC Credit',
        Quantity: 1,
        UnitAmount: -Number(invoice.stc_amount),
        AccountCode: stcMap.xero_account_code,
        TaxType: stcMap.xero_tax_type,
      });
    }
    if (Number(invoice.bstc_amount) > 0) {
      if (!stcMap) {
        throw new Error(`No Xero mapping found for STC credits (${clientType}) - set it up in Settings > Xero Mapping first.`);
      }
      lineItems.push({
        Description: 'BSTC Credit',
        Quantity: 1,
        UnitAmount: -Number(invoice.bstc_amount),
        AccountCode: stcMap.xero_account_code,
        TaxType: stcMap.xero_tax_type,
      });
    }
  }

  return { invoice, contactId, reference, lineItems, jobNumber, date, dueDate };
}

module.exports = { buildXeroInvoicePayload, getOrCreateContact };
