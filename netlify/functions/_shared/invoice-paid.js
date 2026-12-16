// What happens around a payment (backlog item 1), in one place for every way money arrives: the pay
// online link (airwallex-webhook.js), a bank deposit matched by the worker or a person
// (_shared/match-deposit.js) and an invoice marked paid in Xero by hand (xero-webhook.js).
// The payment itself is written by the database (invoice_payment_record, deposit_allocate); this file
// only does what follows. Writes invoice_events and projects (through advance-job-stage). Never throws.
//
//   afterInvoicePaid(admin, invoiceId, { actorId, actorLabel, detail, pdfWaitMs })
//     the invoice has just become paid: a "Paid" history line, the PDF remade with its PAID stamp, and
//     the job moved on (a deposit paid takes it off Quote Approved; the last invoice paid can complete it)
//   afterPartPayment(admin, invoiceId, { amount, owing, actorId, actorLabel, from })
//     money came in but some is still owed: a "Part paid" history line and a fresh PDF

const { advanceToActionOrReady, checkAndAdvanceComplete } = require('./advance-job-stage');
const { regenerateInvoicePdf } = require('./regenerate-invoice-pdf');
const { logInvoiceEvent, moneyText } = require('./invoice-events');

async function afterInvoicePaid(supabaseAdmin, invoiceId, { actorId = null, actorLabel = null, detail = 'Payment recorded', pdfWaitMs = 3000 } = {}) {
  try {
    await Promise.all([
      logInvoiceEvent(supabaseAdmin, { invoiceId, kind: 'paid', actorId, actorLabel, detail }),
      regenerateInvoicePdf(invoiceId, pdfWaitMs),
    ]);
    const { data: inv } = await supabaseAdmin.from('invoices').select('is_deposit, project_id').eq('id', invoiceId).maybeSingle();
    if (!inv?.project_id) return;
    // A deposit paid moves the job off Quote Approved, and only from there, so a payment that arrives
    // twice or late can never push a job backwards (advance-job-stage.js).
    if (inv.is_deposit) {
      const { data: project } = await supabaseAdmin.from('projects').select('pipeline_stage').eq('id', inv.project_id).maybeSingle();
      if (project?.pipeline_stage === 'quote_approved') {
        await supabaseAdmin.from('projects').update({ pipeline_stage: 'deposit_paid' }).eq('id', inv.project_id);
        await advanceToActionOrReady(supabaseAdmin, inv.project_id);
      }
    }
    await checkAndAdvanceComplete(supabaseAdmin, inv.project_id);
  } catch (err) {
    console.error('afterInvoicePaid:', invoiceId, err.message);
  }
}

async function afterPartPayment(supabaseAdmin, invoiceId, { amount, owing, actorId = null, actorLabel = null, from = '' } = {}) {
  try {
    await Promise.all([
      logInvoiceEvent(supabaseAdmin, { invoiceId, kind: 'part_paid', actorId, actorLabel, detail: `${moneyText(amount)} received${from ? ` ${from}` : ''}, ${moneyText(owing)} still owing` }),
      regenerateInvoicePdf(invoiceId, 1500),
    ]);
  } catch (err) {
    console.error('afterPartPayment:', invoiceId, err.message);
  }
}

module.exports = { afterInvoicePaid, afterPartPayment };
