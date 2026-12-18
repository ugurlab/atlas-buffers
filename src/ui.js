(() => {
  const data = JSON.parse(document.getElementById('dataset').textContent);
  const calc = AtlasBuffers;
  const $ = id => document.getElementById(id);
  const e = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
  const fmt = value => Number(value.toPrecision(6)).toString();
  const option = (value, label) => '<option value="' + e(value) + '">' + e(label) + '</option>';
  const field = (label,id,element,wide = false) => '<label class="field' + (wide ? ' full' : '') +
    '" for="' + id + '">' + e(label) + element + '</label>';
  const select = (id,items) => '<select id="' + id + '">' + items.join('') + '</select>';
  const input = (id,value = '') => '<input type="text" inputmode="decimal" id="' + id + '" value="' + e(value) + '">';
  const link = (url,label) => '<a rel="noopener noreferrer" target="_blank" href="' + e(url) + '">' + e(label) + '</a>';
  const title = {
    recipes:['Recipes','Scale a documented recipe to your final volume.'],
    tables:['pH tables','Find stock amounts for a target pH in a published table.'],
    reference:['Buffer reference','Thermodynamic pKa at 25 °C and I = 0.']
  };
  const formula = {
    recipes:'Scale the published concentration by the chosen strength ratio. Multiply molarity by final volume and the exact reagent-form molar mass. Stock volume follows C₁V₁ = C₂V₂. Glacial acetic acid is given by volume: mass ÷ (assay/100) ÷ density, with 100 % and 1.049 g/mL assumed. A percentage without a documented basis stays in the source units.',
    tables:'Interpolate linearly in basic-stock fraction between adjacent published pH values. Keep stock and final concentrations fixed. Scale to the final volume. For Tris, interpolate the basic fraction and total amount, then express each component as mass. Direct weighing uses the same moles as the stock volumes (stock molarity × stock volume), so the final composition matches the table. A stock is made in the volume you choose, or the smallest standard size at least 10 % above the need. Glacial acetic acid is measured by volume: mass ÷ (assay/100) ÷ density.'
  };
  const hydrate = {
    'sodium-phosphate':[
      [['Na₂HPO₄ · 2H₂O',178.05],['Na₂HPO₄ · 12H₂O',358.22],['Na₂HPO₄ · 7H₂O',268.07],['Na₂HPO₄ anhydrous',141.98]],
      [['NaH₂PO₄ · H₂O',138.01],['NaH₂PO₄ · 2H₂O',156.03],['NaH₂PO₄ anhydrous',119.98]]
    ],
    acetate:[[['Sodium acetate trihydrate',136.09],['Sodium acetate anhydrous',82.03]],null],
    citrate:[[['Citric acid monohydrate',210.14],['Citric acid anhydrous',192.12]],[['Trisodium citrate dihydrate',294.12],['Trisodium citrate anhydrous',258.07]]]
  };
  let tab = 'recipes', result = null;
  const history = [];
  const water = 'Add water to the final volume mark. Check the final pH with a calibrated pH meter.';
  const source = id => data.sources[id] ? link(data.sources[id].link, data.sources[id].text) : e(id);
  const rounding = 'On screen, masses show 3 decimals in g and volumes show 2 decimals in mL. Copied and saved quantities retain up to 6 significant digits.';
  const volumeField = () => '<div class="field full"><label for="volume">Final volume</label><div class="with-unit">' +
    input('volume','100') + '<select id="volumeUnit" aria-label="Final volume unit">' + option('mL','mL') + option('L','L') + '</select></div></div>';
  const recipe = () => data.recipes.find(item => item.id === $('recipe').value);
  const table = () => data.tables.find(item => item.id === $('table').value);
  const ready = () => {
    result = null;
    $('resultStatus').textContent = 'Ready';
    $('result').innerHTML = '<p class="result-empty">Enter your values and calculate.</p>';
    $('error').hidden = true;
  };

  function render() {
    [$('toolTitle').textContent,$('toolDescription').textContent] = title[tab];
    document.querySelectorAll('[data-tab]').forEach(button => {
      if (button.dataset.tab === tab) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
    $('calculator').hidden = tab === 'reference';
    $('referencePanel').hidden = tab !== 'reference';
    $('exampleButton').hidden = tab === 'reference';
    if (tab === 'reference') {
      renderReference();
      return;
    }
    $('formula').textContent = formula[tab] + ' ' + rounding;
    if (tab === 'recipes') {
      const groups = [...new Set(data.recipes.map(item => item.field))];
      const options = groups.map(group => '<optgroup label="' + e(group[0].toUpperCase() + group.slice(1)) + '">' +
        data.recipes.filter(item => item.field === group).map(item => option(item.id,item.name)).join('') + '</optgroup>');
      $('fields').innerHTML = field('Recipe','recipe',select('recipe',options),true) + volumeField() + '<div class="full" id="recipeFields"></div>';
      renderRecipeFields();
    } else {
      $('fields').innerHTML = field('System','table',select('table',data.tables.map(item =>
        option(item.id,item.id === 'tris-hcl' ? 'Tris' : item.system.replace('-', ' ').replace(/^./,s=>s.toUpperCase())))),true) +
        volumeField() + '<div class="full" id="tableFields"></div>';
      renderTableFields();
    }
    ready();
  }

  function renderRecipeFields() {
    const item = recipe();
    const options = calc.strengths(item).map((strength,index) =>
      option(strength,index ? '1× working strength' : item.concentration_basis));
    const controls = item.components.map((component,index) => {
      const choices = calc.optionsFor(component);
      const forms = choices.forms.map(form => option(form.form,form.form));
      if (!forms.length && !choices.presetTris) forms.push(option('',component.form_used));
      if (choices.stock) forms.push(option('@stock','Stock solution (M)'));
      const control = field(component.name,'form' + index,select('form' + index,forms));
      const stock = choices.stock ?
        '<div id="stockWrap' + index + '" hidden>' + field(component.name + ' stock molarity','stock' + index,
          input('stock' + index,component.name === 'EDTA' ? '0.5' : choices.presetTris ? '1' : '')) + '</div>' : '';
      return control + stock;
    });
    $('recipeFields').innerHTML = field('Strength','strength',select('strength',options)) +
      '<details class="forms"><summary>Reagent forms</summary><div class="component-grid">' +
      controls.join('') + '</div></details>';
    item.components.forEach((component,index) => {
      const choices = calc.optionsFor(component);
      if (choices.defaultStock) $('form' + index).value = '@stock';
      else if (choices.forms.some(form => form.form === choices.form?.form)) $('form' + index).value = choices.form.form;
      toggleStock(index);
    });
  }

  function toggleStock(index) {
    const wrap = $('stockWrap' + index);
    if (wrap) wrap.hidden = $('form' + index).value !== '@stock';
  }

  function renderTableFields() {
    const item = table();
    const temperature = item.temperature_C.length > 1 ?
      field('Temperature','temperature',select('temperature',item.temperature_C.map(t => option(t,t + ' °C')))) :
      '<p class="muted">' + (item.temperature_C[0] === null ? 'Temperature not given by source.' : item.temperature_C[0] + ' °C') + '</p>';
    $('tableFields').innerHTML = '<div class="form-grid"><p id="concentration" class="muted">Concentration: ' +
      (item.id === 'tris-hcl' ? '\u2248 ' : '') + item.nominal_total_buffer_mM +
      ' mM (the only one this table covers).</p>' +
      temperature + field('Target pH','targetPH',input('targetPH'),true) + '<p id="rangeNote" class="muted full"></p>' +
      (item.id === 'tris-hcl' ? '' :
        field('Preparation','method',select('method',[option('stocks','From stocks'),
          option('direct','Weigh directly')])) +
        '<div id="stockSizeWrap">' + field('Stock volume to prepare','stockSize',select('stockSize',[option('auto','Auto'),
          ...calc.STOCK_SIZES.map(size => option(size,size + ' mL'))])) + '</div>') + '</div>' +
      (item.stocks.some(stock => stock.name === 'Acetic acid') ?
        '<details class="forms" open><summary>Glacial acetic acid (from your bottle label)</summary><div class="component-grid">' +
        field('Assay (%)','assay',input('assay','100')) + field('Density (g/mL)','density',input('density','1.049')) +
        '</div></details>' : '') +
      (item.kind === 'calculated' ? '<p class="form-foot">Calculated table · published Henderson–Hasselbalch values.</p>' : '') +
      (hydrate[item.id] ? '<details class="forms"><summary>Stock reagent forms</summary><div class="component-grid">' +
        hydrate[item.id].map((forms,i) => forms ? field(item.stocks[i].name,'hydrate' + i,
          select('hydrate' + i,forms.map(([name,mass],n) => option(n,name + ' (' + mass + ' g/mol)')))) : '').join('') + '</div></details>' : '');
    if ($('temperature')) $('temperature').value = '25';
    updateRange();
    toggleMethod();
  }

  function toggleMethod() {
    if ($('stockSizeWrap')) $('stockSizeWrap').hidden = $('method').value !== 'stocks';
  }

  function temp() {
    return $('temperature') ? Number($('temperature').value) : table().temperature_C[0];
  }

  function updateRange() {
    const rows = calc.series(table(),temp());
    $('rangeNote').textContent = 'Published range ' + rows[0].ph.toFixed(2) + '–' + rows.at(-1).ph.toFixed(2) + ' pH.';
  }

  function amount(value,unit,precise = false) {
    return (precise ? fmt(value) : value.toFixed(unit === 'g' ? 3 : 2)) + ' ' + unit;
  }

  function renderReference() {
    let rows;
    try {
      const input = $('referencePH').value.trim();
      const ph = input ? calc.number(input,'pH',true) : null;
      if (ph !== null && ph > 14) throw Error('Enter a pH from 0 to 14.');
      rows = calc.references(data.refs,$('referenceSearch').value,ph);
    } catch (error) {
      $('referenceCards').innerHTML = '<p class="error">' + e(error.message) + '</p>';
      return;
    }
    $('referenceCards').innerHTML = rows.map(card => {
      const range = card.range ? card.range.join('–') : 'Not given by source';
      const pka = card.steps.map(step => (step.approximate ? '≈' : '') + step.pka +
        (step.slope === null ? '' : ' (dpKa/dT ' + step.slope + ' K⁻¹, derived from ΔH°)')).join('; ');
      const notes = [['Metal binding',card.metal],['Assay compatibility',card.assay],['Safety',card.safety]].filter(([,note]) => note);
      return '<article class="card card-body"><h3>' + e(card.name) + '</h3><dl><dt>Thermodynamic pKa, I = 0</dt><dd>' + e(pka) + '</dd><dt>Useful pH range</dt><dd>' +
        e(range) + '</dd>' + notes.map(([label,note]) => '<dt>' + label + '</dt><dd>' + e(note) + '</dd>').join('') +
        '<dt>Sources</dt><dd>' + card.sources.map(source).join('<br>') + '</dd></dl></article>';
    }).join('') || '<p>No buffers match those filters.</p>';
  }

  function recipeOutput(ml) {
    const item = recipe();
    const strength = Number($('strength').value);
    const selected = item.components.map((_,index) => ({
      form:$('form' + index).value,stock:$('form' + index).value === '@stock',molarity:$('stock' + index)?.value
    }));
    const rows = calc.recipeResult(item,ml,strength,selected);
    const selectedBasis = strength === calc.strengths(item)[0] ? item.concentration_basis : '1× working strength';
    const dilute = strength !== calc.strengths(item)[0];
    const plan = (precise = false) => dilute ? 'For dilution from the complete ' + item.concentration_basis + ' preparation, use ' +
      amount(ml / calc.strengths(item)[0],'mL',precise) + ' of stock and make up to ' + amount(ml,'mL',precise) + '. ' +
      'The amounts above express the equivalent working composition. Stock preparation: ' + item.preparation_summary :
      item.preparation_summary;
    const pH = item.how_ph_is_set + (item.target_ph === null ? '' :
      ' · pH ' + item.target_ph + ' · ' + (typeof item.ph_at_temperature_C === 'number' ?
        item.ph_at_temperature_C + ' °C' : item.ph_at_temperature_C || 'not given by source'));
    const parts = [['Preparation',plan(),null,plan(true)],['pH',pH],['Temperature note',item.ph_temperature_note],
      ['Storage',item.storage_and_stability || 'Not given by source.'],['Variants',item.known_variants]];
    if (item.override) parts.push(['SSPE form',item.override.source,link(item.override.url,'Takara formulation')]);
    return {name:item.name, volumeML:ml, basis:amount(ml,'mL') + ' · ' + selectedBasis,
      rows:rows.map(row => ({...row, displayed:row.amount === null ? 'See source basis' : amount(row.amount,row.unit)})),
      parts,links:item.source_ids.split(';').map(source)};
  }

  function tableOutput(ml) {
    const item = table();
    const temperature = temp();
    const target = calc.number($('targetPH').value,'Target pH',true);
    const output = calc.tableResult(item,temperature,target,ml,item.nominal_total_buffer_mM);
    const method = output.unit === 'g' ? 'tris' : $('method').value;
    const forms = item.stocks.map((stock,i) => hydrate[item.id]?.[i]?.[Number($('hydrate' + i)?.value)]);
    const prep = output.unit === 'g' ? null : calc.tablePrep(item,output,{method,stockML:$('stockSize').value,
      molarMasses:forms.map(choice => choice?.[1]),assay:$('assay')?.value,density:$('density')?.value});
    const reagent = (plan,i,precise) => plan.liquid ?
      amount(plan.reagentML,'mL',precise) + ' ' + plan.liquid.label + ' (' + plan.liquid.assay + ' %, ' + plan.liquid.density + ' g/mL)' :
      amount(plan.grams,'g',precise) + ' ' + (forms[i]?.[0] || item.stocks[i].chemical_form);
    const rows = item.stocks.map((stock,i) => {
      const plan = prep?.[i];
      if (method === 'tris') {
        const note = 'Weigh the published dry reagent. ' + stock.chemical_form + '.';
        return {name:stock.name, amount:output.amounts[i], unit:'g', displayed:amount(output.amounts[i],'g'), note, exportNote:note};
      }
      if (method === 'direct') {
        const note = precise => 'Same amount as ' + amount(plan.needML,'mL',precise) + ' of the ' + stock.concentration_M +
          ' M stock in the table.' + (plan.liquid ? ' Measure the liquid with a pipette.' : ' ' + (forms[i]?.[0] || stock.chemical_form) + '.');
        return {name:stock.name, amount:plan.liquid ? plan.reagentML : plan.grams, unit:plan.liquid ? 'mL' : 'g',
          displayed:plan.liquid ? amount(plan.reagentML,'mL') + ' (' + plan.liquid.label + ')' : amount(plan.grams,'g'),
          note:note(false), exportNote:note(true)};
      }
      const note = precise => 'Make ' + amount(plan.stockML,'mL',precise) + ' of ' + stock.concentration_M + ' M stock: ' +
        reagent(plan,i,precise) + ', water to ' + amount(plan.stockML,'mL',precise) + '.';
      return {name:stock.name + ' stock (' + stock.concentration_M + ' M)', amount:output.amounts[i], unit:'mL',
        displayed:amount(output.amounts[i],'mL'), note:note(false), exportNote:note(true)};
    });
    const row = output.exact ? 'Exact source row ' + output.rows[0] :
      'Interpolated between rows ' + output.rows.join(' and ');
    const parts = [['Source position',row],['Table check','Between table rows, values can differ from the published table by up to ' +
      item.maxError[String(temperature)].toFixed(3) + ' pH (tested by leaving each row out).'],
      ['Final volume',water],['Scope',item.id === 'tris-hcl' ?
        'The source gives g/L for a nominal 0.05 M solution. Masses are scaled to your volume.' :
        item.kind_notes + ' ' + item.notes],
      ['Source',item.source.reference + ' ' + item.source.page_or_table,link(item.source.link,'Open source table')]];
    if (method === 'direct') {
      parts.splice(2,0,['Water','Dissolve the reagents in about 80 % of ' + amount(ml,'mL') +
        ' of water, then make up to the final volume mark.']);
    } else if (output.unit === 'mL') {
      const waterVolume = Math.max(0, ml - output.amounts[0] - output.amounts[1]);
      const waterNote = precise => amount(waterVolume,'mL',precise) + ' by volume difference. Use the final volume mark.';
      parts.splice(2,0,['Nominal added water',waterNote(false),null,waterNote(true)]);
    }
    return {name:item.id === 'tris-hcl' ?
      'Tris\u2013HCl / Tris base (Sigma table, pH at 5, 25, 37 \u00b0C)' : item.title,
      volumeML:ml,basis:'pH ' + target + ' · ' + amount(ml,'mL') + ' · ' + item.nominal_total_buffer_mM + ' mM · ' +
      (temperature === null ? 'temperature not given by source' : temperature + ' °C'),rows,parts,links:[]};
  }

  function show(output) {
    const parts = output.parts.filter(([,content]) => content);
    const sourceBox = output.links.length ? '<dt>Sources</dt><dd>' + output.links.join('<br>') + '</dd>' : '';
    const body = '<h3>' + e(output.name) + '</h3><p class="muted">' + e(output.basis) + '</p><ul class="result-rows">' +
      output.rows.map(row => '<li><div class="result-line"><strong>' + e(row.name) + '</strong><strong>' + e(row.displayed) +
        '</strong></div><small>' + e(row.note) + '</small></li>').join('') + '</ul><dl class="result-details">' +
      parts.map(([label,content,append]) => '<dt>' + e(label) + '</dt><dd>' + e(content) + (append ? '<br>' + append : '') + '</dd>').join('') +
      sourceBox + '</dl>';
    $('result').innerHTML = body;
    result = [output.name,output.basis.replace(amount(output.volumeML,'mL'), amount(output.volumeML,'mL',true)),
      ...output.rows.map(row=>row.name + ': ' +
        (row.amount === null ? row.displayed : amount(row.amount,row.unit,true)) + '\n' + (row.exportNote || row.note)),
      ...parts.map(([label,content,,unrounded])=>label + ': ' + (unrounded || content)), ...[...$('result').querySelectorAll('a')].map(a=>a.textContent + ': ' + a.href),
      'Formula and assumptions: ' + formula[tab], 'Check the final pH with a calibrated pH meter.'].join('\n\n');
    const actions = document.createElement('div');
    actions.className = 'actions';
    actions.innerHTML = '<button class="quiet" id="copyResult">Copy</button><button class="quiet" id="saveResult">Save text</button><button class="quiet" id="printResult">Print</button>';
    $('result').append(actions);
    $('copyResult').onclick = () => copy(result);
    $('saveResult').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([result],{type:'text/plain;charset=utf-8'}));
      a.download = 'atlas-buffers-result.txt';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href),1000);
    };
    $('printResult').onclick = () => window.print();
    $('resultStatus').textContent = 'Calculated';
    history.unshift(result);
    $('historyButton').textContent = 'History (' + history.length + ')';
  }

  async function copy(text) {
    if (!text) return;
    try { await navigator.clipboard.writeText(text); }
    catch {
      const area = document.createElement('textarea');
      area.value = text;
      const target = $('historyDialog').open ? $('historyDialog') : document.body;
      target.append(area);
      area.select();
      const copied = document.execCommand('copy');
      area.remove();
      if (!copied) { $('announcement').textContent = 'Clipboard unavailable. Select the text or save it.'; return; }
    }
    $('announcement').textContent = 'Copied to clipboard.';
  }

  $('calculatorForm').addEventListener('submit',event => {
    event.preventDefault();
    ready();
    try {
      const ml = calc.volume($('volume').value,$('volumeUnit').value);
      show(tab === 'recipes' ? recipeOutput(ml) : tableOutput(ml));
    } catch (error) {
      $('error').textContent = error.message;
      $('error').hidden = false;
    }
  });
  $('calculatorForm').addEventListener('input',ready);
  $('calculatorForm').addEventListener('change',event => {
    if (event.target.id === 'recipe') renderRecipeFields();
    if (event.target.id === 'table') renderTableFields();
    if (event.target.id === 'temperature') updateRange();
    if (event.target.id === 'method') toggleMethod();
    if (/^form\d+$/.test(event.target.id)) toggleStock(event.target.id.slice(4));
    ready();
  });
  $('resetButton').onclick = render;
  $('exampleButton').onclick = () => {
    render();
    if (tab === 'recipes') { $('recipe').value = 'pbs-csh-1x'; renderRecipeFields(); }
    else $('targetPH').value = '7.15';
    $('calculatorForm').requestSubmit();
  };
  document.querySelectorAll('[data-tab]').forEach(button => button.onclick = () => {tab = button.dataset.tab; render();});
  $('referenceSearch').oninput = renderReference;
  $('referencePH').oninput = renderReference;
  function showHistory() {
    $('historyList').innerHTML = history.length ? history.map((record,i) => '<details><summary>' +
      e(record.split('\n')[0]) + '</summary><pre>' + e(record) + '</pre><button class="quiet" data-history="' + i + '">Copy</button></details>').join('') :
      '<p class="form-foot">No calculations this session.</p>';
    $('historyList').querySelectorAll('[data-history]').forEach(button => button.onclick = () => copy(history[+button.dataset.history]));
    $('copyAll').disabled = $('clearHistory').disabled = !history.length;
  }
  $('historyButton').onclick = () => {showHistory(); $('historyDialog').showModal();};
  $('copyAll').onclick = () => copy(history.join('\n\n====================\n\n'));
  $('clearHistory').onclick = () => {history.length = 0; $('historyButton').textContent = 'History (0)'; showHistory();};
  render();
})();
