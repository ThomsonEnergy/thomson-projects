// Is a follow up Postie wrote good enough to send? Used by run.js on the chase cases (item 177).
//   checkChase(body, { transcript, greet, mentions })  a list of what is wrong, empty when it passes
// Every number in the chase has to be in our own emails: a new price, date or time is a new promise.
function checkChase(body, { transcript, greet, mentions }) {
  const wrong = [];
  const [first, ...rest] = String(body).trim().split('\n').filter((l) => l.trim());
  const text = rest.join(' ');
  if (!new RegExp(`^(hi|hello|hey)\\s+${greet}\\b`, 'i').test(first || '')) wrong.push(`greeting is not to ${greet}: "${first}"`);
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words < 8 || words > 75) wrong.push(`${words} words, wanted 8 to 75`);
  if (!new RegExp(mentions, 'i').test(body)) wrong.push(`does not mention ${mentions}`);
  if (/\u2014/.test(body)) wrong.push('em dash');
  if (/\[[^\]]*\]/.test(body)) wrong.push('gap in square brackets');
  if (/kind regards|cheers,|regards,/i.test(body)) wrong.push('sign off');
  if (/as per my|still waiting|urgent|second time|third time/i.test(body)) wrong.push('presses them');
  const known = new Set(transcript.match(/\d+/g) || []);
  const made = (text.match(/\d+/g) || []).filter((n) => !known.has(n));
  if (made.length) wrong.push(`number not in our emails: ${made.join(', ')}`);
  return wrong;
}
module.exports = { checkChase };
