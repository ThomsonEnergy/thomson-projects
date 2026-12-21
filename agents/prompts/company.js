// Who Thomson Energy is and where it works, for every AI prompt that says where the business is (item
// 159, 21 Dec 2026). One place, so a prompt can never again say the wrong town: the drafts told Northern
// Rivers clients we were not local because eight prompts said "Sydney". Facts from
// docs/BUSINESS_FACTS.md ("Where we work"): change them there first, then here. Who uses it: search
// for company.js. A JS module so the function bundler ships it with each function. No em dashes.

// The short form, inside brackets after the company name: "Thomson Energy (COMPANY)".
const COMPANY = 'electrical and solar contractor based in the Northern Rivers, NSW';

// The service area, for any prompt that writes to a client, answers staff, or judges whether a job is
// ours. Always given with COMPANY, which already says where we are based.
const SERVICE_AREA = `Where we work: homes and everyday electrical and solar work across the Tweed, Northern Rivers and Gold Coast. Bigger jobs anywhere in NSW and QLD, and WA work (commercial, mining, industrial, off-grid and remote) from our Kenwick, Perth warehouse. Remote and off-grid work is a specialty in all three states. Never tell anyone we do not cover their area or are not local to them: if you are not sure, leave it for a person to confirm (in a draft to a client, write [check area]).`;

module.exports = { COMPANY, SERVICE_AREA };
