// The caller's address as Netlify reports it (its own header first, which a visitor cannot set,
// then the forwarded-for list). Used for the attempt limits on the portal login and the staff
// sign-in record. Writes nothing.
const ipOf = (event) => String((event.headers || {})['x-nf-client-connection-ip'] || (event.headers || {})['x-forwarded-for'] || '').split(',')[0].trim() || null;

module.exports = { ipOf };
