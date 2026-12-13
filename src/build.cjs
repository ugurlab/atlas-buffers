const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const dataDir = process.env.ATLAS_DATA_DIR || path.join(__dirname, '..', 'data');
const researchDir = process.env.ATLAS_RESEARCH_DIR || path.join(__dirname, '..', 'research');
const read = (directory, name) => fs.readFileSync(path.join(directory, name), 'utf8');
const json = (directory, name) => JSON.parse(read(directory, name));
const ids = 'te tae tae-50x tbe tbe-10x ssc sspe tbs tbst tbs-50 tbs-20 pbs-154 pbs-137 pbs-csh-1x pbs-csh-10x dpbs-14190 dpbs-14040 tris-stock edta-stock naoac-52 urea-load dna-dye-6x-classic-sucrose laemmli-stacking laemmli-resolving laemmli-running running-10x laemmli-sample-2x towbin ripa-thermo ripa-biorad hepes-hbs media-p'.split(' ');
function csv(text) {
  const records = [];
  let field = '', row = [], quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (char === ',' || char === '\n')) {
      row.push(field.replace(/\r$/, ''));
      field = '';
      if (char === '\n') { records.push(row); row = []; }
    } else field += char;
  }
  if (field || row.length) records.push([...row, field]);
  const headers = records.shift();
  return records.map(fields => Object.fromEntries(headers.map((h, i) => [h, fields[i] || ''])));
}

const all = json(dataDir, 'recipes.json');
const recipes = ids.map(id => {
  const recipe = all.find(item => item.id === id);
  assert(recipe, 'Missing recipe: ' + id);
  return recipe;
});

const override = json(__dirname, 'overrides.json').sspe;
const sspe = recipes.find(item => item.id === 'sspe');
Object.assign(sspe.components.find(item => item.name === override.component), {
  form_used: override.form_used
});
sspe.override = override;

const tables = json(dataDir, 'ph-tables.json');
const interpolation = read(dataDir, 'interpolation.md');
for (const table of tables) {
  const copy = csv(read(path.join(dataDir, 'ph-tables'), table.id + '.csv'));
  assert.equal(copy.length, table.rows.length);
  table.rows.forEach((row, i) => {
    for (const [key, value] of Object.entries(row)) {
      assert.equal(value === null ? '' : Number(copy[i][key]), value === null ? '' : value);
    }
  });
  table.maxError = Object.fromEntries(
    [...interpolation.matchAll(new RegExp('^' + table.id + ',([^,]+),\\d+,[^,]+,([^,]+),', 'gm'))]
      .filter(match => match[1] !== 'pooled')
      .map(match => [match[1] === 'not given' ? 'null' : match[1], Number(match[2])])
  );
  assert.equal(Object.keys(table.maxError).length, table.temperature_C.length);
}
const research = csv(read(researchDir, 'buffers.csv'));
const evidence = csv(read(researchDir, 'constant-evidence.csv'));
const scoped = json(dataDir, 'ph-systems.json');
const refs = [...new Set(evidence.filter(row => row.source_id === 'S01' && row.property === 'pKa')
  .map(row => row.buffer))].flatMap(id => {
    const entries = research.filter(row => row.abbreviation === id);
    const head = entries[0];
    if (!head) return [];
    const nist = evidence.filter(row => row.buffer === id && row.source_id === 'S01' && row.property === 'pKa');
    const steps = nist.map(row => {
      const index = Number(row.pka_index);
      const match = scoped.find(entry => entry.system === id && entry.pka_index === index);
      const slope = evidence.find(entry => entry.buffer === id && entry.source_id === 'S01' &&
        entry.property === 'dpKa/dT' && Number(entry.pka_index) === index);
      return {
        index, pka: match?.pka_25C_thermodynamic ?? Number(row.value),
        slope: match?.dpka_dT_per_K ?? (slope ? Number(slope.value) : null),
        approximate: ['hepes:1', 'popso:1', 'bicine:1'].includes(id + ':' + index)
      };
    });
    return [{
      id, name: head.name, steps,
      range: head.useful_ph_low && head.useful_ph_high ?
        [+head.useful_ph_low, +head.useful_ph_high] : null,
      metal: head.metal_binding_notes, assay: head.uv_or_assay_interference,
      safety: head.safety_or_regulatory_flag,
      sources: [...new Set(['S01', ...head.source_ids.split(';').filter(Boolean)])]
    }];
  }).sort((a, b) => a.name.localeCompare(b.name, 'en'));
const sourceLines = read(researchDir, 'sources.md') + '\n' + read(dataDir, 'recipe-sources.md');
const sources = {};
for (const line of sourceLines.split('\n')) {
  const id = line.match(/\*\*(S\d+)\*\*|^\| (R\d+) \|/)?.slice(1).find(Boolean);
  const link = line.match(/\[([^\]]+)\]\((https?:\/\/.+?)\)(?=\s|$|[.·|])/);
  if (id && link) {
    const citation = line.slice(0, link.index).replace(/^\d+\. \*\*S\d+\*\* |^\| R\d+ \| /,'').trim();
    sources[id] = { text: citation || link[1], link: link[2] };
  }
}
for (const recipe of recipes) for (const id of recipe.source_ids.split(';')) assert(sources[id], id);
const fonts = [400, 600, 700].map(weight => {
  const font = fs.readFileSync(path.join(__dirname, 'vendor', 'font-' + weight + '.ttf'));
  return "@font-face{font-family:'Instrument Sans';font-style:normal;font-weight:" + weight +
    ";font-display:swap;src:url(data:font/ttf;base64," + font.toString('base64') + ") format('truetype');}";
}).join('\n');
const licenses = ['LICENSE.txt','FONT-LICENSE.txt'].map(name => read(path.join(__dirname, 'vendor'), name))
  .join('\n').replace(/-{3,}/g, value => '='.repeat(value.length)).replace(/--/g, '–');
const data = JSON.stringify({recipes,tables,refs,sources}).replace(/</g, '\\u003c');
const replacements = {
  LICENSE: licenses, STYLE: fonts + read(__dirname, 'style.css'), DATA: data,
  CORE: read(__dirname, 'core.js'), UI: read(__dirname, 'ui.js')
};
const result = read(__dirname, 'template.html').replace(/@@(\w+)@@/g, (_, key) => replacements[key]);
assert(!result.includes('\uFFFD'), 'Invalid UTF-8 or replacement character in build.');
fs.writeFileSync(path.join(__dirname, 'atlas-buffers.html'), result);
console.log('Built offline HTML:', Buffer.byteLength(result), 'bytes;', recipes.length, 'recipes;', tables.length, 'tables;', refs.length, 'reference cards.');
