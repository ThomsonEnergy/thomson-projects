// Checks js/gear-words.js (item 202) against real part names: every way of saying a part finds the right Stock
// item, 6 mm 2C+E never stands in for 6 mm 4C+E, and a name the tiles make reads back as itself.
// Run by scripts/check.js; on its own: node scripts/gear-words-check.js
const G = require('../public/js/gear-words.js');

// One of each spelling Stock really uses (names only)
const STOCK = `14296 - APP 40mm Conduit Rigid Heavy Duty 4 Metre
89495 - 25mm Solar Conduit Rigid Heavy Duty 4 Metre
CDT500.25.4 - CONDUIT RIGID PVC DIA25MM M/DTY GRY L4M
CDTSOLAR.25.4 - CONDUIT RIGID PVC SOLAR DIA25MM COMM-DIAS H/DTY GRY L4M
Powerwave 25mm Solar Heavy Duty Rigid Conduit 4 Metre Light Grey - BEP Certified
Wattmaster 40mm x 15 Metre Smooth Bodied Flexible Conduit Grey
Matelec 25mm Heavy Duty Straight Conduit Tee
CLI180A25 - CONDUIT SADDLE HALF 25MM 1/4IN HOLE MTL ZPLT
16mm4C&EOC-PM - 16mm 4 Core & Earth Orange Circular Cable Per Metre
2 CORE 4MM SOLAR DC CABLETONGLIN IEC62930
31087 - 16mm Building Wire Cable Green & Yellow Per Metre
50mm Aluminium XLPE Cable Per Metre
6mm2C&EFLAT-100m - 6mm 2 Core & Earth Flat Cable 100 Metre Drum
6mm4C&EOC-100m - 6mm 4 Core & Earth Orange Circular Cable 100 Metre Drum
884041004/10 - CommScope CAT6A Cable 4 Pair U/UTP Low Smoke Zero Halogen Taped Blue 305m Drum
APSBEL601 006U305M - CABLE DATA CAT6 4PR 24AWG UTP DATACONNECT PVC BLUE 305M
CBL16XLPE - Circular SDI 1C 16mm XLPE/PVC Black 0.6/1kV
CBL2.5TA - Flat Twin Active 2C 2.5mm PVC/PVC White 450-750V
CBLFL2.5-2ERB1 - CABLE FLAT 2C+E 2.5MM2 PVC 450/750V RB&E WHT-SHTH L100M
CBLFL6.0-2ERB1 - CABLE FLAT 2C+E 6MM2 PVC 450/750V RB&E WHT-SHTH L100M
CBLOC10.0-2ECA1 - CABLE CIRC 2C+E 10MM2 PVC/PVC 0.6/1KV ORG-SHTH L100M
IDEAL-BSG4MMDCTWINSOLAR - CABLE SOLAR TWIN 4MM DC
RC2C4-100 - Ralos 4mm DC Twin Solar Cable 1500V IEC62930 100 Metre Drum
IDEAL-CABCAL70-8 - CABLE LUG COPPER 70MM2 8MMHOLE
CLIRCBE220/30S - RCBO 4.5KA 20A 30MA 1P+N 240V AC C-CVE 1MOD D/MTG SLIM
HAGADC920T - RCBO 6KA 20A 30MA 1P+N 1MOD D/MTG C-CVE TYPE-A
Hager ADC916T C16 30mA 1P+N RCBO
Hager ADC932T 32A C curve 30mA Type A 1P+N RCBO
Hager ADD920T 20A D curve 30mA Type A 1P+N RCBO
Hager MSN110 10A C curve single pole circuit breaker
Hager MSN120 C20 20A 1 pole circuit breaker
Hager MSN125 C25 25A circuit breaker
Hager MSN325 25A 3 pole circuit breaker
MCB 3P 63A 6KA C CURVE 3 MODULE
BW-BDM-250 - ZJBENY Battery DC Breaker 500V/250A w/ IP65 enclosure
AIB - Air Conditioner Isolator Bracket
IPDIPW633 - SWITCH ISOL 3P 63A 415V AC IP66 PADLOCKABLE
Hager SBR164 63A 1 pole 230V main switch isolator
Weatherproof 3 pole 63A isolating switch WPS363V2
WPS220V2 - 20A AC Double Pole Compact Isolator Switch
3015-VW - Clipsal 10 Amp ICONIC Single Internal Powerpoint Vivid White
CLI2025WE - Clipsal POWERPOINT 2G 10A 250V AC HORZ 2000 SER WE
CPP2HB - Voltex Classic Matte Black Double Power Outlet 250V 10A
CPP2HUSB - Voltex Classic Double Power Outlet 250V 10A & 2 x 2.1 A USB Outlet
Clipsal C2025 10A twin horizontal switched socket, white
WPP2HV2 - Weatherproof Double Outlet - IP54 - 10A
C66C520 - Voltex Switched Socket Outlet - IP66 500V 20A - 5 Round pins
C6RJ45 - Voltex Cat6 RJ45 Socket
ARIA Power Point Insulating Shroud - Black; 20 Pack
3042VA-VW - Clipsal 10 Amp 2 Gang ICONIC Vertical Internal Rocker Switch Vivid White
CSW2B - Voltex Classic Matte Black 2 Gang Switch 250V 16A
CSW2P - Voltex Classic 2 Gang Switch Plate
Voltex Classic CSW3 3 gang switch 250V 16AX
TESDP35 - Tesla 32A Double pole rocker switch mech white
63A changeover switch
Hager Golf 8pole switchboard
One way round junction box
Voltex CJBL large junction box 100x70x48mm (box of 10)
Adaptable box
Atom AT9039/WH/TRI 8W tri-colour dimmable LED downlight
LBS1240MD - LED 40W Indoor Batten [2nd Gen] Multi Power; Tri-Colour; 1-10V Dimmable
SURCUMB-BK - Sureset Black Corrugated Mounting Block 120 x 120mm
VDREF-LED - Flush Mounted Round Ceiling Exhaust Fan - Tri-colour LED
Clipsal 10 Amp 3 Pin Extra Heavy Duty Female Plug Top Suitable For 1.5mm Cable Transparent`.split('\n').map((name) => ({ id: name.split(' ')[0] + name.length, name }));

const problems = [];
const sorted = (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
const same = (what, got, want) => { if (JSON.stringify(got, sorted) !== JSON.stringify(want, sorted)) problems.push(`${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
const codes = (list) => list.map((m) => m.name.split(' ')[0]);
const at = (start) => STOCK.find((m) => m.name.startsWith(start));

// 1. Stock names go under the right tile, or none
[['14296', 'conduit'], ['Matelec', null], ['CLI180A25', 'saddles'], ['16mm4C', 'cable'], ['IDEAL-CABCAL', null], ['CLIRCBE', 'rcbo'], ['BW-BDM', null], ['AIB', null], ['IPDIPW', 'isolator'], ['Hager SBR', 'isolator'],
  ['WPS220V2', 'isolator'], ['C66C520', null], ['C6RJ45', null], ['ARIA', null], ['CSW2P', null], ['TESDP35', null], ['63A', null], ['Hager Golf', null], ['Adaptable', 'jbox'], ['VDREF', null], ['SURCUMB', null], ['Clipsal 10 Amp 3', null], ['Clipsal C2025', 'gpo']]
  .forEach(([start, type]) => same(`tile for ${start}`, G.typeOf(at(start).name), type));

// 2. The tiles find what fits and never another size or core count
[['cable', { kind: 'Orange circular', cores: '4C+E', size: 6 }, ['6mm4C&EOC-100m']],
  ['cable', { kind: 'Flat TPS', cores: '2C+E', size: 6 }, ['6mm2C&EFLAT-100m', 'CBLFL6.0-2ERB1']],
  ['cable', { kind: 'Orange circular', cores: '2C+E', size: 6 }, []],
  ['cable', { kind: 'Orange circular', cores: '2C+E', size: 10 }, ['CBLOC10.0-2ECA1']],
  ['cable', { kind: 'Flat TPS', cores: '2C+E', size: 2.5 }, ['CBLFL2.5-2ERB1']],
  ['cable', { kind: 'Solar DC', cores: 'Twin', size: 4 }, ['2', 'IDEAL-BSG4MMDCTWINSOLAR', 'RC2C4-100']],
  ['cable', { kind: 'Building wire', colour: 'Green/yellow', size: 16 }, ['31087']],
  ['cable', { kind: 'Data', cat: 'Cat 6' }, ['APSBEL601']], ['cable', { kind: 'Data', cat: 'Cat 6A' }, ['884041004/10']],
  ['conduit', { size: 25, kind: 'Solar' }, ['89495', 'CDTSOLAR.25.4', 'Powerwave']], ['conduit', { size: 25, kind: 'Grey' }, ['CDT500.25.4']], ['conduit', { size: 63 }, []], ['conduit', { size: 40, kind: 'Flexible' }, ['Wattmaster']],
  ['rcbo', { amps: 20, curve: 'D' }, ['Hager']], ['rcbo', { amps: 16 }, ['Hager']], ['breaker', { amps: 63, poles: 3 }, ['MCB']], ['isolator', { amps: 63, poles: 3 }, ['IPDIPW633', 'Weatherproof']],
  ['gpo', { gangs: 2, kind: 'Standard', colour: 'White' }, ['CLI2025WE', 'Clipsal']], ['gpo', { gangs: 2, kind: 'Weatherproof' }, ['WPP2HV2']], ['switch', { gangs: 2, colour: 'White' }, ['3042VA-VW']], ['jbox', { kind: 'Large' }, ['Voltex']]]
  .forEach(([type, picks, want]) => same(`find ${type} ${JSON.stringify(picks)}`, codes(G.find(type, picks, STOCK).exact), want));
same('a breaker with no poles in its name is offered, never assumed', codes(G.find('breaker', { amps: 25, poles: 1 }, STOCK).maybe), ['Hager']);
same('an unmarked 40 mm conduit is offered as orange, never assumed', G.find('conduit', { size: 40, kind: 'Orange' }, STOCK), { exact: [], maybe: [at('14296')] });

// 3. Words, the way they are said
const said = (text) => G.split(text).map((p) => [p.type, p.picks, p.qty, p.unit].concat(p.rest ? [p.rest] : []));
const ORANGE = { kind: 'Orange circular', cores: '4C+E', size: 6 };
[['18 metres of 6 mil 4 core and two 20 amp RCBOs', [['cable', ORANGE, 18, 'm'], ['rcbo', { amps: 20 }, 2, '']]],
  ['two more 20 amp RCBOs', [['rcbo', { amps: 20 }, 2, '']]], ['used four RCBOs', [['rcbo', {}, 4, '']]],
  ['18m 6mm 4C+E, 20 amp RCBO x 2', [['cable', ORANGE, 18, 'm'], ['rcbo', { amps: 20 }, 2, '']]],
  ['2 lengths of 25 solar conduit', [['conduit', { size: 25, kind: 'Solar' }, 2, 'lengths']]], ['25 solar conduit', [['conduit', { size: 25, kind: 'Solar' }, null, '']]],
  ['twenty metres of 2.5 twin and earth', [['cable', { cores: '2C+E', size: 2.5 }, 20, 'm']]], ['18 m of 2.5 flat', [['cable', { kind: 'Flat TPS', size: 2.5 }, 18, 'm']]],
  ['a box of 25mm saddles', [['saddles', { size: 25 }, 1, 'pack']]], ['3 double GPOs', [['gpo', { gangs: 2, kind: 'Standard', colour: 'White' }, 3, '']]], ['a 3 pole 63 amp isolator', [['isolator', { amps: 63, poles: 3 }, 1, '']]],
  ['30 metres of cat 6', [['cable', { kind: 'Data', cat: 'Cat 6' }, 30, 'm']]], ['20 amp breaker', [['breaker', { amps: 20 }, null, '']]]]
  .concat([['used 20 saddles', [['saddles', {}, 20, '']]], ['20 conduits', [['conduit', {}, 20, '']]], ['used 25 conduit', [['conduit', {}, null, '']]]])
  .forEach(([text, want]) => same(`"${text}"`, said(text), want));
[['two 20 amp RCBOs', true], ['two 20 amp 3 pole RCBOs', false], ['a 15 amp double GPO', false], ['10m of 2.5mm flat 1.5mm flat', false], ['two 25mm conduit 20mm conduit', false], ['20 amp rcbo 32 amp rcbo', false], ['25mm conduit 25mm saddles', false], ['double gpo downlight', false], ['25mm conduit saddles', true], ['three downlights', true], ['4 battens', true], ['two gang light switch', true], ['two hager 20 amp RCBOs', false], ['replaced the RCBO on the pool pump', false], ['did not use the 25mm conduit', false], ['18m of 6mm 4 core from the warehouse', false], ['earth stake', false], ['one hundred and twenty metres of 2.5 flat', false]]
  .forEach(([text, want]) => same(`clear "${text}"`, G.clear(G.split(text)), want));

// 4. What the sorter sends back is held to what was said
const settled = (saidText, start, quantity, unit = '') => G.settle([{ name: at(start) ? at(start).name : start, material_id: at(start) ? at(start).id : null, quantity, unit, source: 'unknown' }], saidText, STOCK)[0];
let s = settled('18 metres of 6 mil 4 core for the hot water', '6mm2C&E', 18, 'm');
same('the sorter picked 2 core for 4 core: let go', [s.materialId, s.picks.cores, s.qty], [null, '4C+E', 18]);
s = settled('18 metres of 6 mil cable for the hot water', '6mm2C&E', 18, 'm');
same('cores nobody said are asked for', G.missing(s.type, s.picks).map((g) => g.key), ['cores']);
s = settled('two hager 32 amp RCBOs from the van', 'Hager ADC932T', 2);
same('a brand said keeps the sorter pick', s.materialId, at('Hager ADC932T').id);
s = settled('used an earth stake', 'Earth stake', 1);
same('a part with no tile goes as it is', [s.type, s.name, s.qty], [null, 'Earth stake', 1]);
s = settled('6 metres of 25 solar conduit at the shed', '89495', 6, 'm');
same('metres of conduit: how many lengths is asked', s.qty, null);
same('four RCBOs at clock-out are the ones on the report', G.same(at('CLIRCBE').name, at('HAGADC').name, 'used four RCBOs'), true);
same('another size is not', G.same(at('Hager ADC932T').name, at('HAGADC').name, 'used four 32 amp RCBOs'), false);

same('two sizes in one sentence: each RCBO keeps its own', G.same(at('Hager ADC932T').name, at('HAGADC').name, 'The pool RCBO was tripping. Fitted a 32 amp RCBO and a 20 amp RCBO'), false);
const both = (saidText, list) => G.settle(list.map(([start, quantity, unit]) => ({ name: at(start) ? at(start).name : start, material_id: at(start) ? at(start).id : null, quantity, unit: unit || '', source: 'unknown' })), saidText, STOCK);
same('two and one, one kind said once', both('two 20 amp and one 32 amp RCBO', [['20A RCBO', 2], ['32A RCBO', 1]]).map((x) => [x.picks.amps, x.qty]), [[20, 2], [32, 1]]);
same('two cable sizes said once', both('10 metres of 2.5 and 20 metres of 1.5 twin and earth', [['2.5mm twin and earth cable', 10, 'm'], ['1.5mm twin and earth cable', 20, 'm']]).map((x) => [x.picks.size, x.picks.cores, x.qty]), [[2.5, '2C+E', 10], [1.5, '2C+E', 20]]);
s = settled('two 20 amp 3 pole RCBOs', '20A 3 pole RCBO', 2);
same('a detail with no button is asked about, not dropped', [s.materialId, s.picks.amps, s.which], [null, 20, true]);
s = settled('put in a legrand 20 amp RCBO', 'Legrand 20A RCBO', 1);
same('another brand is asked about', s.which, true);
s = settled('put in a 20 amp RCBO for the pool', '20A RCBO', 1);
same('where it went is not a detail', s.which, false);
s = settled('3 lengths of 25mm conduit to the air con', '89495', 3, 'lengths');
same('"air con" does not name a conduit', s.materialId, null);
s = settled('ran 2.5mm to the shed, 18 metres', 'CBLFL2.5', 18, 'm');
same('a size is not a code', s.materialId, null);
s = settled('10m of 2.5 twin active', 'CBL2.5TA', 10, 'm');
same('twin active is kept as said', s.materialId, at('CBL2.5TA').id);
same('"two more" means the one on the report', [settled('two more 20 amp RCBOs', '20A RCBO', 2).again, settled('two 20 amp RCBOs', '20A RCBO', 2).again], [true, false]);
same('an open question is the same part', [G.sameAsk('20A RCBO', { type: 'rcbo', picks: { amps: 20 } }, 'used four 20 amp RCBOs'), G.sameAsk('32A RCBO', { type: 'rcbo', picks: { amps: 20 } }, 'a 32 amp RCBO')], [true, false]);

// 5. Every name the tiles can make reads back as the same part, so it is found next time and never made twice
for (const [type, t] of Object.entries(G.TYPES)) {
  const walk = (picks, done) => {
    const g = t.ask(picks).find((x) => !done.includes(x.key));
    if (g) { g.options.forEach(([v]) => walk({ ...picks, [g.key]: v }, [...done, g.key])); if (!g.need && g.key !== 'kind') walk(picks, [...done, g.key]); return; }
    const name = t.name(picks);
    if (G.find(type, picks, [{ id: 1, name }]).exact.length + G.find(type, picks, [{ id: 1, name }]).maybe.length !== 1) problems.push(`"${name}" (${type}) does not read back as ${JSON.stringify(picks)}: ${G.typeOf(name)} ${JSON.stringify(G.typeOf(name) && G.read(G.typeOf(name), name).picks)}`);
  };
  walk({}, []);
}

if (problems.length) { console.error(`gear-words: ${problems.length} problem(s)\n  ${problems.slice(0, 40).join('\n  ')}`); process.exit(1); }
console.log(`gear-words: ${STOCK.length} part names read, 0 problems`);
