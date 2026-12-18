const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const html = fs.readFileSync(path.join(__dirname,'atlas-buffers.html'),'utf8');
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const data = JSON.parse(scripts[0]);
const core = vm.runInNewContext(scripts[1] + '\nAtlasBuffers;');
new vm.Script(scripts[2]);
assert(!html.includes('\uFFFD'));
assert(!/\b(?:fetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|indexedDB)|<(?:script|iframe|img|link)\b[^>]*\b(?:src|href)\s*=\s*["']https?:/i.test(html));
assert.equal(data.recipes.length,32);
assert.equal(data.tables.length,5);
assert(data.refs.length > 25);
let checks = 0;
function near(a,b,tolerance=1e-8) {
  checks++;
  assert(Math.abs(a-b) <= tolerance, a + ' != ' + b);
}
const recipe = id => data.recipes.find(item=>item.id===id);
const table = id => data.tables.find(item=>item.id===id);
for (const r of data.recipes) {
  assert(r.preparation_summary && r.how_ph_is_set && r.source_ids);
  for (const id of r.source_ids.split(';')) {
    assert(data.sources[id].text !== id && data.sources[id].text.length > 3);
    assert.match(data.sources[id].link,/^https:\/\//);
  }
  if (r.target_ph !== null) assert(r.ph_at_temperature_C !== null);
  for (const strength of core.strengths(r)) {
    const rows = core.recipeResult(r,100,strength);
    assert.equal(rows.length,r.components.length);
    rows.forEach(row=>assert(row.name && row.note && (row.amount === null || Number.isFinite(row.amount))));
  }
}
// 250 mL 1x PBS takes 8 g/L x 0.25 L = 2 g NaCl.
near(core.recipeResult(recipe('pbs-csh-1x'),250,1)[0].amount,2);
// 100 mL 1x PBS: 0.144 g anhydrous dibasic phosphate / 141.96 g/mol.
for (const [form,mass] of [['dihydrate',177.99],['heptahydrate',268.07],['dodecahydrate',358.14]]) {
  const output = core.recipeResult(recipe('pbs-csh-1x'),100,1,[{}, {}, {form}]);
  near(output[2].amount,0.144 / 141.96 * mass);
}
// 0.5 M EDTA, 10 mL: 0.005 mol x 372.24 g/mol = 1.8612 g.
near(core.recipeResult(recipe('edta-stock'),10,1)[0].amount,1.8612);
// 20x SSPE, 100 mL: 7.4 g/L x 0.1 L = 0.74 g dihydrate.
near(core.recipeResult(recipe('sspe'),100,20)[2].amount,0.74);
// 3 M acetate, 10 mL: 0.03 mol x 136.08 g/mol = 4.0824 g trihydrate.
near(core.recipeResult(recipe('naoac-52'),10,1)[0].amount,4.0824);
// 100 mL TE at 1 mM EDTA takes 0.2 mL of a 0.5 M stock.
near(core.recipeResult(recipe('te'),100,1,[{}, {stock:true,molarity:'0.5'}])[1].amount,0.2);
assert.throws(()=>core.recipeResult(recipe('te'),100,5));
assert.equal(core.recipeResult(recipe('tbst'),100,1).at(-1).amount,null);
assert.equal(core.references(data.refs,'tris',null).some(r=>r.id==='tris'),true);
assert(core.references(data.refs,'',7).every(r=>r.range[0]<=7 && r.range[1]>=7));
// The reference is read-only and has no volume input or scaling path.
assert.equal(core.references(data.refs,'acetate',null)[0].steps[0].pka,4.756);
assert.throws(()=>core.volume('0','mL'));
assert.throws(()=>core.number('   ','Target pH',true), {message:'Enter a target pH.'});
assert.throws(()=>core.volume('','mL'), {message:'Enter final volume.'});
assert(scripts[2].includes('amount(row.amount,row.unit,true)'));
assert.throws(()=>core.volume('1.000','L'));
near(core.volume('0,25','L'),250);

let exact = 0;
for (const t of data.tables) {
  for (const r of t.rows) {
    const out = core.tableResult(t,r.temperature_C,r.ph,r.final_mL,t.nominal_total_buffer_mM);
    assert(out.exact);
    assert.equal(out.rows[0],r.source_row);
    if (t.id==='tris-hcl') {
      near(out.amounts[0],r.source_mass_a_g_L);
      near(out.amounts[1],r.source_mass_b_g_L);
    } else {
      near(out.amounts[0],r.stock_a_mL);
      near(out.amounts[1],r.stock_b_mL);
    }
    exact++;
  }
}
const sodium = table('sodium-phosphate');
assert.throws(()=>core.tableResult(sodium,25,4,100,100));
assert.throws(()=>core.tableResult(sodium,25,7,100,200));
assert.throws(()=>core.tableResult(sodium,37,7,100,100));
assert.throws(()=>core.tableResult(table('tris-hcl'),20,8,100,50));
// Source pH 7.0: 30.5 and 19.5 mL. At 250 mL both scale by 2.5.
const phosphate = core.tableResult(sodium,25,7,250,100);
near(phosphate.amounts[0],76.25);
near(phosphate.amounts[1],48.75);
// Source midpoint pH 7.1 lies half way from 30.5 mL to 36.0 mL at 100 mL.
near(core.tableResult(sodium,25,7.1,100,100).amounts[0],33.25);
// For Tris at 25 C, pH 8.0 and 250 mL: 4.44 and 2.65 g/L times 0.25 L.
const tris = core.tableResult(table('tris-hcl'),25,8,250,50);
near(tris.amounts[0],1.11);
near(tris.amounts[1],0.6625);

// Liquid acetic acid by volume. 1x TAE, 1 L: 20 mM x 60.05 g/mol = 1.201 g; /1.049 g/mL = 1.14490 mL.
const taeAcid = core.recipeResult(recipe('tae'),1000,1).find(r=>r.name==='Acetic acid');
assert.equal(taeAcid.unit,'mL');
near(taeAcid.amount,1.201/1.049,1e-9);
// Acetate pH 4.6, 100 mL: table 49 mL sodium acetate + 51 mL acetic acid (0.2 M each).
const acetate = table('acetate');
const ac = core.tableResult(acetate,18,4.6,100,200);
// Stocks, automatic size: 49 x 1.1 = 53.9 -> 100 mL; 0.02 mol x 136.09 = 2.7218 g; 0.02 x 60.05 = 1.201 g -> 1.14490 mL.
let prep = core.tablePrep(acetate,ac,{method:'stocks'});
assert.equal(prep[0].stockML,100); assert.equal(prep[1].stockML,100);
near(prep[0].grams,2.7218,1e-9); near(prep[1].reagentML,1.201/1.049,1e-9);
// Stocks, 500 mL chosen: 0.1 mol acetic acid = 6.005 g = 5.72450 mL; 25 mL is refused (49 mL needed).
prep = core.tablePrep(acetate,ac,{method:'stocks',stockML:'500'});
near(prep[1].reagentML,6.005/1.049,1e-9);
assert.throws(()=>core.tablePrep(acetate,ac,{method:'stocks',stockML:'25'}),/smaller than/);
// Direct: 0.2 M x 49 mL = 9.8 mmol -> 1.333682 g trihydrate; 0.2 M x 51 mL = 10.2 mmol -> 0.61251 g = 0.583899 mL.
prep = core.tablePrep(acetate,ac,{method:'direct'});
near(prep[0].grams,1.333682,1e-9); near(prep[1].reagentML,0.61251/1.049,1e-9);
// Bottle label 99.7 % and 1.05 g/mL: 0.61251 / 0.997 / 1.05 = 0.585095 mL.
near(core.tablePrep(acetate,ac,{method:'direct',assay:'99.7',density:'1.05'})[1].reagentML,0.61251/0.997/1.05,1e-9);
assert.throws(()=>core.tablePrep(acetate,ac,{method:'direct',assay:'120'}));
// The default density as typed in the form (three decimals) is accepted.
near(core.tablePrep(acetate,ac,{method:'direct',assay:'100',density:'1.049'})[1].reagentML,0.61251/1.049,1e-9);
near(core.tablePrep(acetate,ac,{method:'direct',assay:'100',density:'1,049'})[1].reagentML,0.61251/1.049,1e-9);
// Direct weighing keeps the table composition for every table row of the other systems.
for (const id of ['sodium-phosphate','potassium-phosphate','acetate','citrate']) {
  const t = table(id);
  for (const r of t.rows) {
    const out = core.tableResult(t,r.temperature_C,r.ph,250,t.nominal_total_buffer_mM);
    const direct = core.tablePrep(t,out,{method:'direct'});
    direct.forEach((d,i)=>near(d.moles,t.stocks[i].concentration_M*r[i?'stock_b_mL':'stock_a_mL']*250/r.final_mL/1000,1e-12));
    core.tablePrep(t,out,{method:'stocks'}).forEach((d,i)=>assert(d.stockML >= out.amounts[i]));
  }
}
// Phosphate pH 7.0, 250 mL from 0.2 M stocks: 76.25 mL dibasic -> automatic 100 mL stock = 3.561 g dihydrate.
near(core.tablePrep(sodium,phosphate,{method:'stocks'})[0].grams,3.561,1e-9);
assert.throws(()=>core.tablePrep(table('tris-hcl'),tris,{}));
assert(!scripts[2].includes('per 1 L final stock volume'));

const directory = process.env.ATLAS_DATA_DIR || path.join(__dirname,'..','data');
const python = process.env.ATLAS_PYTHON || 'python';
const pythonScript = [
  'from pathlib import Path',
  'import sys, json, runpy',
  'd=Path(sys.argv[1])',
  'check=runpy.run_path(str(d/"interpolation_test.py"))',
  'tables=json.loads((d/"ph-tables.json").read_text(encoding="utf8"))',
  'points=[]',
  'for t in tables:',
  ' for temp in t["temperature_C"]:',
  '  p=check["coordinates"](t,[r for r in t["rows"] if r["temperature_C"]==temp])',
  '  for i in range(1,len(p)-1):',
  '   points.append([t["id"],temp,i,check["interpolate"](p[i-1:i+2:2],p[i][0])])',
  'print(json.dumps(points))'
].join('\n');
const stdout = execFileSync(python,[path.join(directory,'interpolation_test.py')],{encoding:'utf8'});
assert(stdout.includes('U+FFFD: JSON 0, CSV 0.'));
const points = JSON.parse(execFileSync(python,['-c',pythonScript,directory],{encoding:'utf8'}));
for (const [id,temperature,i,prediction] of points) {
  const t = table(id);
  near(core.predictPH(t,temperature,i),prediction);
  const rows = core.series(t,temperature);
  const pruned = {...t,rows:t.rows.filter(r=>r.temperature_C!==temperature || r.ph!==rows[i].ph)};
  const expected = rows[i].fraction;
  const result = core.tableResult(pruned,temperature,prediction,rows[i].final_mL,t.nominal_total_buffer_mM);
  const volumes = t.id === 'tris-hcl' ? result.amounts.map((x,j)=>x/t.stocks[j].molar_mass_g_mol) : result.amounts;
  const base = t.stocks[0].role === 'basic' ? 0 : 1;
  near(volumes[base]/(volumes[0]+volumes[1]),expected,1e-8);
}
console.log('Verified:', exact, 'exact pH rows;',points.length,'Python hold-outs and inverse checks;',checks,'numeric assertions.');
console.log('32 recipe data paths, five tables, reference search, embedded scripts, UTF-8 and offline-load checks passed.');
