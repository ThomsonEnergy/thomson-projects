// The caller's address as Netlify reports it (its own header first, which a visitor cannot set,
// then the forwarded-for list). Used for the attempt limits on the portal login and the staff
// sign-in record. networkOf(ip) is what the portal's limits count by: one home has a whole block of
// the newer long addresses (IPv6, usually a /56), so those are cut to the block. Writes nothing.
const ipOf = (event) => String((event.headers || {})['x-nf-client-connection-ip'] || (event.headers || {})['x-forwarded-for'] || '').split(',')[0].trim() || null;

const networkOf = (ip) => {
  if (!ip || !ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.split('::').map((part) => part.split(':').filter(Boolean));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  const block = groups.slice(0, 4).map((g, i) => (parseInt(g, 16) & (i === 3 ? 0xff00 : 0xffff)).toString(16));
  return `${block.join(':')}::/56`;
};

module.exports = { ipOf, networkOf };
