// Like requireAdmin/requirePricingRole, but for actions any active logged-in
// staff member should be able to trigger - e.g. running AI extraction on a
// licence/insurance document they're uploading themselves. No role
// restriction, just "is this a real, active account".
// Returns { supabaseAdmin, user, role }, or null (_shared/check-caller.js).

const { checkCaller } = require('./check-caller');

const requireActiveUser = (event) => checkCaller(event, { name: 'requireActiveUser' });

module.exports = { requireActiveUser };
