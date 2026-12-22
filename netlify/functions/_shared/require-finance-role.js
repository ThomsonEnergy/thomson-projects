// Like requirePricingRole, but narrower - Admin/Finance only, no Sales.
// For anything that reveals a real payroll figure (an individual
// employee's pay rate, or a cost derived closely enough from one person's
// single shift that it amounts to the same thing) rather than just an
// aggregate $ total, which pricing roles broadly can already see - and
// for credit notes, which reverse money already recorded (and can
// trigger a real refund), so use the same narrower gate rather than the
// general pricing-role check invoicing/quoting uses.
// Returns { supabaseAdmin, user }, or null (_shared/check-caller.js).

const { checkCaller } = require('./check-caller');

const FINANCE_ROLES = ['admin', 'finance'];

async function requireFinanceRole(event) {
  const caller = await checkCaller(event, { name: 'requireFinanceRole', roles: FINANCE_ROLES });
  return caller && { supabaseAdmin: caller.supabaseAdmin, user: caller.user };
}

module.exports = { requireFinanceRole, FINANCE_ROLES };
