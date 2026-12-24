// What a gear part is (item 202): reads plain words ("18 metres of 6 mil 4 core") and Stock's own names into
// the same few choices (size, cores, poles...), so a part said, typed or tapped finds the right Stock item and
// is always named the same way. Works on words only: reads and saves nothing.
//   gearWords.TYPES                      the tiles: { label, ask(picks): the choices, in order, name(picks) }
//   gearWords.typeOf(name)               which tile a name belongs to, or null
//   gearWords.split(said)                [{ words, type, picks, qty, unit, rest }] one per part said
//   gearWords.missing(type, picks)       the choices still needed before the part is clear
//   gearWords.find(type, picks, mats)    { exact, maybe } Stock items that fit (never another size or core count)
//   gearWords.settle(used, said, mats)   the sorted parts, checked against the words they came from
//   gearWords.titled(part, asTyped)      the heading of a part that is still being asked about
//   gearWords.sayQty(type, qty, name)    "2 lengths of 25 mm solar conduit"
// Used by js/gear-tiles.js and js/site-report.js. Checked against real part names by scripts/gear-words-check.js
// (part of npm run check). Plain script plus the module.exports guard at the bottom.
(function () {
  // ---------- one spelling for everything ----------
  const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const NUM = new RegExp(`\\b(?:(${Object.keys(TENS).join('|')})(?:[ -](${ONES.slice(1, 10).join('|')}))?|(${ONES.join('|')}))\\b`, 'g');
  function plain(text) {
    return String(text || '').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\u00b2/g, '2')
      .replace(NUM, (all, ten, one, small) => String(ten ? TENS[ten] + (one ? ONES.indexOf(one) : 0) : ONES.indexOf(small)))
      .replace(/(\d+) hundred\b/g, (all, n) => `${n}00`).replace(/(\d) point (\d)/g, '$1.$2')
      .replace(/\b(?:twin|2 core) ?(?:and|&|\+|n) ?earth\b|\bt ?& ?e\b|\bt ?\+ ?e\b/g, ' 2c+e ')
      .replace(/(\d) ?-?c(?:ores?)? ?(?:&|\+|and|plus) ?e(?:arth)?/g, ' $1c+e ')
      .replace(/\bgreen ?(?:and|&|\/|-) ?yellow\b|\bgreen yellow\b/g, 'green/yellow')
      .replace(/\s+/g, ' ').trim();
  }

  // ---------- reading one choice: [value or fn(match), pattern], the first that hits ----------
  const num = (m) => Number(m[1]);
  const SIZE = [[num, /(\d+(?:\.\d+)?) ?-?(?:mm2?|mils?|millimet(?:re|er)s?|squares?)/]];
  const AMPS = [[num, /(?:^|[^\d.])(\d{1,3}) ?-?(?:amps?|ax?)\b/], [num, /\b[bcd](\d{2})\b/]];
  const POLES = [[num, /\b([1-4]) ?-?p(?:oles?)?\b(?:\+n)?/], [1, /\bsingle[ -]pole\b/], [2, /\bdouble[ -]pole\b/], [3, /\btriple[ -]pole\b|\b3[ -]phase\b/]];
  const CURVE = [[(m) => m[1].toUpperCase(), /\b([bcd])[ -]?(?:curve|cve)\b/], [(m) => m[1].toUpperCase(), /\b([bcd])\d{2}\b/]];
  const COLOUR = [['Black', /\bblack\b/], ['Grey', /\bgr[ea]y\b/], ['White', /\bwhite\b/]];
  const GANGS = [[num, /\b([1-6]) ?-?g(?:angs?)?\b/], [1, /\bsingle\b/], [2, /\b(?:double|twin|dbl)\b/], [4, /\bquad\b/]];
  const sizes = (...list) => list.map((v) => [v, String(v)]);
  const words = (...list) => list.map((v) => [v, v]);

  const FLAT = 'Flat TPS', ORANGE = 'Orange circular', WIRE = 'Building wire', SOLAR = 'Solar DC', DATA = 'Data';
  const CORES = { [FLAT]: words('2C+E', '3C+E'), [ORANGE]: [['2C+E', '2C+E'], ['3C+E', '3C+E'], ['4C+E', '4C+E, 3 phase']], [SOLAR]: words('Single', 'Twin') };
  // need: the part is not clear without it. custom: a box for anything not on the buttons.
  const TYPES = {
    saddles: {
      label: 'Saddles', is: /saddle/, not: /^$/, unit: ['', ''],
      read: { size: SIZE, kind: [['Half', /\bhalf\b|\b1 hole\b/], ['Full', /\bfull\b|\b2 hole\b/]] },
      ask: () => [{ key: 'size', label: 'Size, mm', options: sizes(20, 25, 32, 40, 50), custom: 'number', need: true }, { key: 'kind', label: 'Kind', options: words('Half', 'Full') }],
      name: (p) => `${p.size} mm ${p.kind ? `${p.kind.toLowerCase()} ` : ''}saddles`,
    },
    conduit: {
      label: 'Conduit', is: /conduit/, not: /\btees?\b|bend|elbow|coupl|clip|gland|adapt|box|connector|plug|glue|cement|spring|cutter/, unit: ['length', 'lengths'],
      read: { size: [...SIZE, [num, /\b(16|20|25|32|40|50|63|80|100)\b/]], kind: [['Solar', /solar/], ['Flexible', /flexible|\bflexi?\b|corrugated/], ['Orange', /orange|\borg\b/], ['Grey', /\bgr[ea]?y\b/]] },
      ask: () => [{ key: 'size', label: 'Size, mm', options: sizes(20, 25, 32, 40, 50), custom: 'number', need: true }, { key: 'kind', label: 'Kind', options: words('Grey', 'Orange', 'Solar', 'Flexible', 'Other') }],
      name: (p) => `${p.size} mm ${p.kind && p.kind !== 'Other' ? `${p.kind.toLowerCase()} ` : ''}conduit`,
    },
    cable: {
      label: 'Cable', unit: ['m', 'm'],
      is: /\btwin active\b|\bcable|\bcbl|\btps\b|\dc\+e|\b\d ?core\b|building wire|earth wire|\bsdi\b|\bcat ?[56]|orange circ|\d(?:\.\d)? ?(?:mm2?|mils?)? flat\b/,
      not: /\blugs?\b|gland|\bties?\b|socket|plug|rj45|\bmech|clip|\bduct|cover|\bconnect|breaker|switch|isolat|\brail\b|detector|\bkit\b|tester/,
      read: {
        kind: [[DATA, /\bcat ?[56]|\bdata\b/], ['Other', /\bsdi\b|xlpe|welding|alumin|flexible|\bflex\b/], [SOLAR, /solar|\bdc\b|\bpv\b/], [WIRE, /building wire|earth wire/], [FLAT, /flat|\btps\b/], [ORANGE, /\borange\b|\borg\b|\bcirc(?:ular)?\b/]],
        cat: [[(m) => `Cat ${m[1].toUpperCase()}`, /\bcat ?(5e|6a|6|5)/]],
        cores: [[(m) => `${m[1]}C+E`, /(\d)c\+e/], [(m) => `${m[1]}C`, /\b(\d) ?-?c(?:ores?)?\b/]],
        size: [...SIZE, [num, /\b(1\.5|2\.5|4|6|10|16|25|35)\b(?! ?(?:m\b|met|core|c\b|c\+))/]],
        colour: [['Green/yellow', /green\/yellow|\bearth wire\b/], ['Red', /\bred\b/], ['White', /\bwhite\b/], ['Blue', /\bblue\b/], ['Black', /\bblack\b/]],
      },
      ask: (p) => {
        const kind = { key: 'kind', label: 'Kind', options: words(FLAT, ORANGE, WIRE, SOLAR, DATA, 'Other') };
        if (p.kind === DATA) return [kind, { key: 'cat', label: 'Type', options: words('Cat 6', 'Cat 6A'), need: true }];
        const size = { key: 'size', label: 'Size, mm2', options: sizes(1.5, 2.5, 4, 6, 10, 16, 25, 35), custom: 'number', need: true };
        if (p.kind === WIRE) return [kind, { key: 'colour', label: 'Colour', options: words('Green/yellow', 'Red', 'White', 'Blue', 'Black') }, size];
        return [kind, { key: 'cores', label: 'Cores', options: CORES[p.kind] || CORES[ORANGE], custom: 'text', need: p.kind !== 'Other' }, size];
      },
      name: (p) => (p.kind === DATA ? `${p.cat} data cable`
        : p.kind === WIRE ? `${p.size} mm ${p.colour ? `${p.colour.toLowerCase()} ` : ''}building wire`
          : p.kind === SOLAR ? `${p.size} mm ${p.cores.toLowerCase()} solar DC cable`
            : `${p.size} mm ${p.cores ? `${p.cores} ` : ''}${{ [FLAT]: 'flat TPS', [ORANGE]: 'orange circular' }[p.kind] || ''}${CORES[p.kind] ? ' ' : ''}cable`),
    },
    rcbo: {
      label: 'RCBO', is: /\brcbos?\b/, not: /^$/, unit: ['', ''], read: { amps: AMPS, curve: CURVE },
      ask: () => [{ key: 'amps', label: 'Amps', options: sizes(10, 16, 20, 25, 32, 40), custom: 'number', need: true }, { key: 'curve', label: 'Curve', options: words('C', 'D') }],
      name: (p) => `${p.amps} A ${p.curve ? `${p.curve} curve ` : ''}RCBO`,
    },
    breaker: {
      label: 'Breaker', is: /breaker|\bmcbs?\b/, not: /rcbo|battery|\bdc\b|\block/, unit: ['', ''], read: { amps: AMPS, poles: POLES, curve: CURVE },
      ask: () => [{ key: 'amps', label: 'Amps', options: sizes(10, 16, 20, 25, 32, 40, 50, 63), custom: 'number', need: true }, { key: 'poles', label: 'Poles', options: [[1, '1'], [2, '2'], [3, '3, 3 phase'], [4, '4']], need: true }, { key: 'curve', label: 'Curve', options: words('C', 'D') }],
      name: (p) => `${p.amps} A ${p.poles} pole ${p.curve ? `${p.curve} curve ` : ''}breaker`,
    },
    isolator: {
      label: 'Isolator', is: /isolat|\bisol\b/, not: /bracket|transformer/, unit: ['', ''], read: { amps: AMPS, poles: POLES },
      ask: () => [{ key: 'amps', label: 'Amps', options: sizes(20, 32, 40, 63), custom: 'number', need: true }, { key: 'poles', label: 'Poles', options: [[1, '1'], [2, '2'], [3, '3, 3 phase'], [4, '4']], need: true }],
      name: (p) => `${p.amps} A ${p.poles} pole isolator`,
    },
    gpo: {
      label: 'GPO', is: /\bgpos?\b|power ?points?\b|power ?outlets?\b|double outlets?\b|(?:switched|surface) socket|socket o\/?let/, not: /shroud|round pin|plug|rj45|extension|\bset of\b|twist connect/, unit: ['', ''],
      read: { gangs: GANGS, kind: [['Weatherproof', /weather ?-?prot?e?c?t?e?d?|weatherproof|outdoor|\bip[56]\d/], ['USB', /\busb/], ['Standard', /\bstandard\b/]], colour: COLOUR }, usual: { kind: 'Standard', colour: 'White' },
      ask: () => [{ key: 'gangs', label: 'Outlets', options: [[1, 'Single'], [2, 'Double'], [4, 'Quad']], need: true }, { key: 'kind', label: 'Kind', options: words('Standard', 'Weatherproof', 'USB') }, { key: 'colour', label: 'Colour', options: words('White', 'Black', 'Grey') }],
      name: (p) => `${{ 1: 'Single', 2: 'Double', 4: 'Quad' }[p.gangs] || p.gangs} ${p.kind && p.kind !== 'Standard' ? `${p.kind === 'USB' ? 'USB' : p.kind.toLowerCase()} ` : ''}GPO${p.colour && p.colour !== 'White' ? ` ${p.colour.toLowerCase()}` : ''}`,
    },
    switch: {
      label: 'Switch', is: /\bswitch(?:es)?\b/, not: /isolat|plates?\b|\bmech|board|change ?over|appliance|dimmer|\bmain\b|network|smoke|sensor|provision|externally|timer/, unit: ['', ''],
      read: { gangs: GANGS, colour: COLOUR }, usual: { colour: 'White' },
      ask: () => [{ key: 'gangs', label: 'Gangs', options: sizes(1, 2, 3, 4, 5, 6), need: true }, { key: 'colour', label: 'Colour', options: words('White', 'Black') }],
      name: (p) => `${p.gangs} gang switch${p.colour && p.colour !== 'White' ? ` ${p.colour.toLowerCase()}` : ''}`,
    },
    jbox: {
      label: 'Junction box', is: /junction box|\bj ?box|adaptable box/, not: /^$/, unit: ['', ''],
      read: { kind: [['Adaptable', /adaptable/], ['Round', /\bround\b/], ['Small', /\bsmall\b/], ['Large', /\blarge\b|\bbig\b/]] },
      ask: () => [{ key: 'kind', label: 'Kind', options: words('Small', 'Large', 'Round', 'Adaptable'), need: true }],
      name: (p) => (p.kind === 'Adaptable' ? 'Adaptable box' : `${p.kind} junction box`),
    },
    light: {
      label: 'Light', is: /down ?lights?\b|battens?\b|oysters?\b|flood ?lights?\b|sensor lights?\b|exit signs?\b|emergency\b.*light|\blights?\b/, not: /\bfan\b|heater|track|suspension|driver|light gr[ea]y|\bswitch|\bpool\b|strip|streamline|label|globe|dimmer|charging/, unit: ['', ''],
      read: { kind: [['Downlight', /down ?lights?/], ['Batten', /battens?/], ['Oyster', /oysters?/], ['Flood', /flood/], ['Sensor', /sensor/], ['Exit or emergency', /\bexit\b|emergency/], ['Wall', /\bwall\b/]] },
      ask: () => [{ key: 'kind', label: 'Kind', options: words('Downlight', 'Batten', 'Oyster', 'Flood', 'Sensor', 'Wall', 'Exit or emergency'), need: true }],
      name: (p) => (p.kind === 'Downlight' ? 'Downlight' : `${p.kind} light`),
    },
  };
  // The order a tile is looked for in: "conduit saddle" is a saddle, a light grey conduit is conduit
  const LOOK = ['saddles', 'conduit', 'rcbo', 'cable', 'breaker', 'isolator', 'jbox', 'gpo', 'switch', 'light'];

  function typeOf(name) {
    const t = plain(name);
    return LOOK.find((k) => TYPES[k].is.test(t) && !TYPES[k].not.test(t)) || null;
  }

  // The choices a text names, and the words left over. said: a person's words, not a Stock name.
  function read(type, text, said) {
    const t = plain(text), picks = {};
    let rest = t;
    for (const [key, tries] of Object.entries(TYPES[type].read)) {
      for (const [value, pattern] of tries) {
        const m = t.match(pattern);
        if (!m) continue;
        picks[key] = typeof value === 'function' ? value(m) : value;
        rest = rest.replace(said ? pattern : new RegExp(pattern.source, 'g'), ' '); // said twice is two parts: the second stays in rest
        break;
      }
    }
    if (type === 'cable') {
      if (picks.kind === DATA) { delete picks.size; delete picks.cores; }
      if (picks.kind === SOLAR) picks.cores = /twin|\b2 ?c(?:ore)?\b/.test(t) ? 'Twin' : /\bsingle\b|\b1 ?c(?:ore)?\b/.test(t) ? 'Single' : undefined;
      // "4 core" said on site is 4 core and earth; flat only comes in 2 and 3
      if (said && picks.kind !== SOLAR && /^\dC$/.test(picks.cores || '')) picks.cores += '+E';
      if (said && !picks.kind && picks.cores === '4C+E') picks.kind = ORANGE;
      rest = rest.replace(/\btwin\b|\bsingle\b|\bcircular\b|\bdc\b/g, ' ');
    }
    for (const [key, value] of Object.entries(TYPES[type].usual || {})) if (!picks[key]) picks[key] = value;
    for (const key of Object.keys(picks)) if (picks[key] === undefined) delete picks[key];
    return { picks, rest };
  }

  // ---------- what a person said ----------
  const PACK = /\b(\d+|an?)? ?(?:box|boxes|bags?|packs?|packets?|rolls?|reels?|drums?|coils?|cartons?)(?: of)?\b/;
  const METRES = /(\d+(?:\.\d+)?) ?(?:m|met(?:re|er)s?|mtrs?)\b(?: of)?/;
  const LENGTHS = /(\d+(?:\.\d+)?|an?) ?(?:x ?)?(?:lengths?|sticks?)(?: of)?\b/;
  // A number at the front is how many, unless it is a size ("20 amp", "3 phase", "25 mm")
  const LEAD = /^(?:used |i used |we used |put in |another |x ?)?(?:(\d+(?:\.\d+)?)(?: ?x(?= ?\d)| x\b)?|(a couple(?: of)?|an?)) (?!(?:mm|mil|amps?|a|gang|g|poles?|p|phase|cores?|c|square)\b)/;
  const FILL = /\b(?:the|of|a|an|x|more|extra|another|used|i|we|put|in|some|cables?|conduits?|cbl|breakers?|mcbs?|rcbos?|circuit|isolators?|isolating|gpos?|power|points?|outlets?|sockets?|switch(?:es|ed)?|saddles?|junction|box(?:es)?|j|down ?lights?|flood ?lights?|lights?|signs?|wire|circular|core|earth|or|heavy|duty|hd|rigid|size|curve|poles?|gangs?|amps?)\b/g;
  // Another tile's word that is part of this one's name: a conduit saddle, a light switch. Any other is a second part.
  const GOES_WITH = { saddles: ['conduit', 'cable'], switch: ['light'], isolator: ['switch', 'breaker'], rcbo: ['breaker'], gpo: ['switch'], jbox: ['conduit', 'cable'], cable: ['light'] };
  function readPart(segment) {
    let t = segment.trim(), qty = null, unit = '';
    const type = typeOf(t);
    const take = (m) => { t = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim(); };
    const metres = t.match(METRES), lengths = t.match(LENGTHS), pack = type !== 'jbox' && t.match(PACK);
    const times = t.match(/ x ?(\d+)$/);
    const count = (v) => (/^\d/.test(v || '') ? Number(v) : /^a couple/.test(v || '') ? 2 : 1);
    if (lengths) { qty = count(lengths[1]); unit = 'lengths'; take(lengths); }
    else if (metres) { qty = Number(metres[1]); unit = 'm'; take(metres); }
    else if (pack) { qty = count(pack[1]); unit = 'pack'; take(pack); }
    else if (times) { qty = Number(times[1]); take(times); }
    else {
      const lead = t.match(LEAD);
      if (lead) {
        const { picks } = type ? read(type, t.slice(lead[0].length), true) : { picks: {} };
        // "25 solar conduit": the only number there is, and it is a size, so how many was not said
        // "20 conduits" and "20 saddles" is how many. "Used 20 conduit" could be either, so both are asked.
        const isSize = type && lead[1] && ['conduit', 'cable'].includes(type) && !picks.size && !/conduits\b/.test(t) && [16, 20, 25, 32, 40, 50, 1.5, 2.5].includes(Number(lead[1]));
        if (isSize && type === 'conduit' && /used /.test(lead[0])) take(lead);
        else if (isSize) t = `${lead[1]} mm ${t.slice(lead[0].length)}`;
        else { qty = count(lead[1] || lead[2]); take(lead); }
      }
    }
    if (!type) return { words: segment.trim(), type: null, picks: {}, qty, unit, rest: t };
    const { picks, rest } = read(type, t, true);
    const second = LOOK.filter((k) => k !== type && !(GOES_WITH[type] || []).includes(k) && TYPES[k].is.test(t) && !TYPES[k].not.test(t));
    return { words: segment.trim(), type, picks, qty, unit, rest: [rest.replace(FILL, ' ').replace(/[^a-z0-9]+/g, ' ').trim(), ...second].filter(Boolean).join(' ') };
  }
  const split = (said) => plain(said).split(/[,;\n]+|\.(?=\s|$)|\s(?:and|plus|then|&)\s/).map((s) => s.trim()).filter(Boolean).map(readPart);
  // Said in the words the tiles know and nothing else: it can be added without asking the sorter
  const clear = (parts) => parts.length > 0 && parts.every((p) => p.type && !p.rest);

  // A number that is not in what Stock counts that part in (metres of conduit, a roll of cable) is asked for
  function howMany(type, qty, unit) {
    if (!qty) return null;
    if (type === 'conduit' && unit === 'm') return null;
    if (unit === 'pack' || (type === 'cable' && unit !== 'm')) return null;
    return qty;
  }

  // ---------- matching to Stock ----------
  const missing = (type, picks) => TYPES[type].ask(picks).filter((g) => g.need && (picks[g.key] === undefined || picks[g.key] === ''));
  // Never a different one: these must be in the item's own name, and the same
  const SURE = ['size', 'cores', 'amps', 'gangs', 'cat'];
  function fit(type, picks, name) {
    if (typeOf(name) !== type) return 0;
    const has = read(type, name).picks;
    let score = 2;
    for (const [key, want] of Object.entries(picks)) {
      if (want === undefined || want === '') continue;
      if (want === 'Other' && (!has[key] || has[key] === 'Other')) continue;
      if (has[key] === undefined) { if (SURE.includes(key)) return 0; score = 1; } else if (String(has[key]).toLowerCase() !== String(want).toLowerCase()) return 0;
    }
    return score;
  }
  function find(type, picks, mats) {
    const out = { exact: [], maybe: [] };
    for (const m of mats) { const f = fit(type, picks, m.name); if (f === 2) out.exact.push(m); else if (f) out.maybe.push(m); }
    return out;
  }

  // ---------- parts back from the sorter ----------
  // used: [{ name, material_id, quantity, unit, source }]. Each is checked against the words it came from: a size
  // or cores nobody said is asked for, and a Stock item that says another size is let go. which: something was
  // said that the choices do not cover ("3 pole" RCBO, another brand), so the Stock item is asked, never assumed. again: "two more", so the one on the report is meant.
  function settle(used, said, mats) {
    const parts = split(said);
    const items = used.map((u) => { const m = u.material_id ? mats.find((x) => x.id === u.material_id) : null; return { u, m, type: typeOf(m ? m.name : u.name) }; });
    // Each to the words that fit it first. Words that say another size are only its words when the two lists are as long.
    const free = (type) => parts.filter((p) => p.type === type && !p.used);
    const give = (it, part) => { if (part) { part.used = true; it.part = part; } };
    const own = (it) => read(it.type, it.m ? it.m.name : it.u.name, !it.m).picks;
    const typed = items.filter((it) => it.type);
    typed.forEach((it) => give(it, free(it.type).find((p) => fit(it.type, p.picks, it.m ? it.m.name : it.u.name) && (!p.qty || !it.u.quantity || p.qty === it.u.quantity)) || free(it.type).find((p) => fit(it.type, p.picks, it.m ? it.m.name : it.u.name))));
    typed.filter((it) => !it.part).forEach((it) => give(it, free(it.type).find((p) => !clash(p.picks, own(it)))));
    const evenly = new Set(typed.map((it) => it.type).filter((t) => typed.filter((it) => it.type === t).length === parts.filter((p) => p.type === t).length));
    typed.filter((it) => !it.part && evenly.has(it.type)).forEach((it) => give(it, free(it.type)[0]));
    return items.map(({ u, m, type, part }) => {
      const asIs = { materialId: m ? m.id : null, name: m ? m.name : u.name, type: null, picks: {}, qty: u.quantity || null, unit: u.unit, source: u.source };
      if (!type) return asIs;
      const qty = howMany(type, u.quantity, part && part.unit === 'pack' ? 'pack' : u.unit || (type === 'cable' ? 'm' : ''));
      const words = part ? part.rest : plain(said);
      const tokens = m ? plain(m.name).split(/[^a-z0-9.+]+/) : [];
      const inName = (w) => tokens.includes(w);
      const code = (w) => w.length > 4 && /\d/.test(w) && /[a-z]/.test(w) && !/^\d+(?:\.\d+)?[a-z]{1,3}2?$/.test(w); // not a size
      if (words.split(/[^a-z0-9.+]+/).some((w) => code(w) && tokens.some((x) => x.startsWith(w)))) return { ...asIs, qty }; // its code was said
      const picks = part ? { ...(m ? {} : read(type, u.name, true).picks), ...part.picks } : heardOnly(type, read(type, m ? m.name : u.name, !m).picks, said);
      const rest = part ? part.rest : '';
      const more = /\d/.test(rest) || (!m && !!readPart(u.name).rest);
      const named = rest.split(' ').some((w) => w.length > 2 && inName(w));
      // "twin active" is 2 core with no earth, which is not one of the buttons: named, so it is kept
      const has = m ? read(type, m.name).picks : {};
      const keep = m && fit(type, picks, m.name) && (named || more) && missing(type, picks).every((g) => named && !g.options.some(([v]) => v === has[g.key]));
      return { materialId: keep ? m.id : null, name: u.name, type, picks, qty, unit: asIs.unit, source: u.source, which: !keep && more, again: !!part && /\b(?:more|another|extra)\b/.test(part.words) };
    });
  }
  // Two sets of choices that cannot be the one part
  const clash = (a, b) => SURE.some((k) => a[k] !== undefined && b[k] !== undefined && String(a[k]) !== String(b[k]));
  // Only the sizes and cores that are somewhere in the words: a sorter can fill in what nobody said
  function heardOnly(type, picks, said) {
    const t = plain(said), out = { ...picks };
    for (const key of SURE) {
      if (out[key] === undefined) continue;
      const number = (String(out[key]).match(/\d+(?:\.\d+)?/) || [])[0];
      const values = (TYPES[type].read[key] || []).flatMap(([v, pattern]) => [...t.matchAll(new RegExp(pattern.source, 'g'))].map((m) => (typeof v === 'function' ? v(m) : v)));
      const bare = ['size', 'amps'].includes(key) && number && new RegExp(`(?:^|[^\\d.])${number.replace('.', '\\.')}(?![\\d.])`).test(t);
      if (!bare && !values.some((v) => String(v).replace('+E', '') === String(out[key]).replace('+E', ''))) delete out[key];
    }
    return out;
  }
  // What was said about this one part: its own sizes, where they were said, and the fullest mention that fits it
  function saidOf(type, name, said) {
    const mine = heardOnly(type, read(type, name, true).picks, said);
    const sure = Object.fromEntries(Object.entries(mine).filter(([k]) => SURE.includes(k)));
    const parts = split(said).filter((p) => p.type === type && fit(type, p.picks, name)).sort((a, b) => Object.keys(b.picks).length - Object.keys(a.picks).length);
    return { picks: { ...(parts[0] ? parts[0].picks : {}), ...sure }, parts };
  }
  // Already on the report: the same item, or the same kind of part with nothing said that tells them apart
  function same(name, line, said) {
    const type = typeOf(name);
    if (!type || typeOf(line) !== type) return false;
    const { picks, parts } = saidOf(type, name, said);
    if (parts.some((p) => p.rest && p.rest.split(' ').some((w) => w.length > 2 && plain(name).includes(w)))) return false; // a brand was said
    return !!fit(type, picks, line);
  }
  // The part a question is still open about
  function sameAsk(name, ask, said) {
    if (!ask.type) return ask.name.toLowerCase() === name.toLowerCase();
    return typeOf(name) === ask.type && !clash(saidOf(ask.type, name, said).picks, ask.picks);
  }

  const UNITS = { cable: 'How many metres', conduit: 'How many lengths' };
  const askQty = (type) => UNITS[type] || 'How many';
  const sayQty = (type, qty, name) => (type === 'cable' ? `${qty} m of ${name}` : type === 'conduit' ? `${qty} ${TYPES.conduit.unit[qty === 1 ? 0 : 1]} of ${name}` : `${qty} x ${name}`);

  // The heading of a part being asked about: its name once it has one, else the way it was said
  function titled(u, asTyped) {
    if (u.type && !missing(u.type, u.picks).length) return u.qty ? sayQty(u.type, u.qty, TYPES[u.type].name(u.picks)) : TYPES[u.type].name(u.picks);
    const words = asTyped || !u.qty ? u.name : `${u.qty}${u.unit === 'm' ? ' m of' : ' x'} ${u.name}`;
    return words.replace(/\b(?:rcbo|gpo|mcb)(?=s?\b)/g, (w) => w.toUpperCase());
  }

  const gearWords = { TYPES, STANDARD: ['conduit', 'saddles', 'cable', 'rcbo', 'breaker', 'isolator', 'gpo', 'switch', 'light', 'jbox'], typeOf, read, split, clear, howMany, missing, find, settle, same, sameAsk, titled, askQty, sayQty };
  if (typeof window !== 'undefined') window.gearWords = gearWords;
  if (typeof module !== 'undefined' && module.exports) module.exports = gearWords;
})();
