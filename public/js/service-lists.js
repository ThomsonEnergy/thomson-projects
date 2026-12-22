// The price lists a job can be billed from (backlog items 109 and 165), and what is different about each:
// its name, its stages (cost centres), the sheets the crew fill in, and which booking answers start which
// quantities. One copy, used by the pages and by the server (netlify/functions/_shared/service-jobs.js).
//   reconnect  Disconnect and reconnect: two visits, for roofers
//   install    Subcontract solar install: one visit, for solar companies, who supply the gear
// A job says which list it is on in projects.service_list; a price list row in service_price_items.list.
// Prices, questions, words and photo lists are data (Prebuilds page, Settings), never here.
//
//   serviceListOf(key)                     the list, reconnect when there is no key (jobs from before item 165)
//   serviceStartQuantity(from, booking)    the quantity a booking answer starts an item at, null when it does not
//   serviceQuestionShows(q, answers)       false when a question does not apply to the answers so far
// Works in the browser (globals) and in Node (module.exports).

const serviceNum = (v) => Math.max(0, Number(v) || 0);
const servicePanels = (b) => Math.round(serviceNum(b.panel_count));

// fills_from on a price list row -> [the words in the editor, the quantity from the booking answers]
const SERVICE_STARTS = {
  panel_count: ['Panel count', servicePanels],
  roof_change: ['Roof type change', (b) => (b.old_roof && b.new_roof && b.old_roof !== b.new_roof ? servicePanels(b) : 0)],
  dc_metres: ['DC cable metres', (b) => serviceNum(b.dc_metres)],
  inverter_count: ['Inverters', (b) => serviceNum(b.inverter_count)],
  three_phase: ['Inverters, when three phase', (b) => (b.phases === 'Three phase' ? serviceNum(b.inverter_count) : 0)],
  tile_feet: ['Tile feet', (b) => (b.roof === 'Tile' ? serviceNum(b.tile_feet) : 0)],
  klip_lok: ['Panels, on Klip-Lok', (b) => (b.roof === 'Klip-Lok or standing seam' ? servicePanels(b) : 0)],
  steep_roof: ['Panels, over 28 degrees', (b) => (b.pitch === 'Over 28 degrees' ? servicePanels(b) : 0)],
  double_storey: ['Panels, double storey', (b) => (b.storeys === 'Double storey' ? servicePanels(b) : 0)],
  tilt_frames: ['Panels, on tilt frames', (b) => (b.tilt === 'Yes' ? servicePanels(b) : 0)],
  extra_faces: ['Roof faces after the second', (b) => Math.max(0, serviceNum(b.roof_faces) - 2)],
  edge_metres: ['Edge protection metres', (b) => serviceNum(b.edge_metres)],
  microinverters: ['Panels, with microinverters', (b) => (b.panel_electronics === 'Microinverters' ? servicePanels(b) : 0)],
  optimisers: ['Panels, with optimisers', (b) => (b.panel_electronics === 'Optimisers' ? servicePanels(b) : 0)],
  meter_single: ['Meter, single phase', (b) => (b.meter === 'Yes' && b.phases !== 'Three phase' ? 1 : 0)],
  meter_three: ['Meter, three phase', (b) => (b.meter === 'Yes' && b.phases === 'Three phase' ? 1 : 0)],
  battery_count: ['Batteries', (b) => serviceNum(b.battery_count)],
  battery_metres: ['Battery metres past 3', (b) => (serviceNum(b.battery_count) ? Math.max(0, serviceNum(b.battery_metres) - 3) : 0)],
  old_panels: ['Old panels to take off', (b) => serviceNum(b.old_panels)],
  travel_100: ['Travel, 50 to 100 km', (b) => (b.distance === '50 to 100 km' ? 1 : 0)],
  travel_150: ['Travel, 100 to 150 km', (b) => (b.distance === '100 to 150 km' ? 1 : 0)],
  gear_pickup: ['We pick the gear up', (b) => (b.gear === 'Please pick it up' ? 1 : 0)],
};

const SERVICE_LISTS = {
  reconnect: {
    key: 'reconnect',
    name: 'Disconnect and reconnect',   // the job type, the prebuild category and the one block on the invoice
    what: 'a disconnect and reconnect',
    listName: 'price list',
    editorTitle: 'Disconnect and reconnect price list',
    // [stage, the sheet it goes with]; two stages split each price by the row's disconnect share
    centres: ['Disconnection', 'Reconnection'],
    sheets: [
      { key: 'disconnect', name: 'Disconnect', heading: 'What came off', photos: true, worth: true, task: 'Disconnect sheet: count what came off and take the photos' },
      { key: 'reconnect', name: 'Reconnect', heading: 'What went back on', task: 'Reconnect sheet: confirm what went back on' },
    ],
    starts: ['panel_count', 'roof_change'],
    settings: { questions: 'service_booking_questions', token: 'service_prices_token', autoEmail: 'service_price_email_auto' },
    day: { key: 'roof_off_date', missing: 'Pick the day the panels need to come off, from tomorrow on.' },
    closed: 'The panels are already off, so these answers can no longer change. Please call us.',
    changeUntil: 'until the day the panels come off',
  },
  install: {
    key: 'install',
    name: 'Subcontract solar install',
    what: 'a subcontract solar install',
    listName: 'rate card',
    confirms: true,                      // the office sends a confirmation with the expected price before the day
    editorTitle: 'Subcontract install rate card',
    centres: ['Installation'],
    sheets: [
      { key: 'install', name: 'Install', heading: 'What was installed', photos: true, task: 'Install sheet: check the quantities and take the photos' },
    ],
    starts: ['panel_count', 'dc_metres', 'inverter_count', 'three_phase', 'tile_feet', 'klip_lok', 'steep_roof', 'double_storey', 'tilt_frames', 'extra_faces', 'edge_metres',
      'microinverters', 'optimisers', 'meter_single', 'meter_three', 'battery_count', 'battery_metres', 'old_panels', 'travel_100', 'travel_150', 'gear_pickup'],
    settings: { questions: 'install_booking_questions', token: 'install_card_token', card: 'install_card' },
    day: { key: 'install_day', missing: 'Pick the day you would like it installed, from tomorrow on.' },
    closed: 'The install is already done, so these answers can no longer change. Please call us.',
    changeUntil: 'until the install day',
  },
};

const serviceListOf = (key) => Object.values(SERVICE_LISTS).find((l) => l.key === key) || SERVICE_LISTS.reconnect;

function serviceStartQuantity(from, booking) {
  const start = SERVICE_STARTS[from];
  if (!start) return null;
  return Math.round(start[1](booking || {}) * 100) / 100;
}

// q.only: { key, is } shows a question when that answer is exactly this; { key, over } when it is a bigger number
function serviceQuestionShows(q, answers) {
  if (!q || !q.only) return true;
  const v = (answers || {})[q.only.key];
  return q.only.is !== undefined ? v === q.only.is : serviceNum(v) > serviceNum(q.only.over);
}

if (typeof module !== 'undefined' && module.exports) module.exports = { SERVICE_LISTS, SERVICE_STARTS, serviceListOf, serviceStartQuantity, serviceQuestionShows };
