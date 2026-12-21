// Who Thomson Energy is and where it works, for every AI prompt that names the business (item 159,
// 21 Dec 2026). One place, so a prompt can never again say the wrong town: the drafts told Northern
// Rivers clients we were not local because eight prompts said "Sydney". Facts from
// docs/BUSINESS_FACTS.md ("Where we work"): change them there first, then here.
// Used by netlify/functions/polish-text.js, _shared/email-agent.js, _shared/chat-ai.js,
// _shared/mailbox-cleanup.js, agents/prompts/invoice-notes.js and agents/prompts/postie-labels.js.
// A JS module so the function bundler ships it with each function. No em dashes.

// The short form, inside brackets after the company name: "Thomson Energy (COMPANY)".
const COMPANY = 'electrical and solar contractor based in the Northern Rivers, NSW';

// The service area, for any prompt that writes to a client or judges whether a job is ours.
const SERVICE_AREA = `Where we work: based in the Northern Rivers, NSW. Homes and everyday electrical and solar work across the Tweed, Northern Rivers and Gold Coast. Bigger jobs anywhere in NSW and QLD, and WA work (commercial, mining, industrial, off-grid and remote) from our Kenwick, Perth warehouse. Remote and off-grid work is a specialty in all three states. Never tell anyone we do not cover their area or are not local to them: if you are not sure, put [check area] in the draft for a person to answer.`;

module.exports = { COMPANY, SERVICE_AREA };
