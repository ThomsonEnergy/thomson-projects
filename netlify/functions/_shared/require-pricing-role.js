// Like requireAdmin, but for actions that any pricing role (Admin/Finance/
// Sales) should be able to trigger - pushing an invoice or timesheets to
// Xero, not just user management.
// Returns { supabaseAdmin, user, role }, or null (_shared/check-caller.js).

const { checkCaller } = require('./check-caller');

const PRICING_ROLES = ['admin', 'finance', 'sales'];

const requirePricingRole = (event) => checkCaller(event, { name: 'requirePricingRole', roles: PRICING_ROLES });

module.exports = { requirePricingRole, PRICING_ROLES };
