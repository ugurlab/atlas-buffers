const AtlasBuffers = (() => {
  function number(input, label, allowZero = false) {
    const value = String(input ?? '').trim();
    if (!value) throw Error(label === 'Target pH' ? 'Enter a target pH.' :
      'Enter ' + label[0].toLowerCase() + label.slice(1) + '.');
    if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(value) ||
        /^[+-]?[1-9]\d*[.,]\d{3}$/.test(value)) {
      throw Error('Enter ' + label + ' without thousands separators or ambiguous punctuation.');
    }
    const result = Number(value.replace(',', '.'));
    if (!Number.isFinite(result) || (allowZero ? result < 0 : result <= 0)) {
      throw Error(label + (allowZero ? ' must be zero or greater.' : ' must be greater than zero.'));
    }
    return result;
  }

  function volume(input, unit) {
    if (!['mL','L'].includes(unit)) throw Error('Choose mL or L.');
    const value = number(input, 'Final volume') * (unit === 'L' ? 1000 : 1);
    if (!Number.isFinite(value)) throw Error('Final volume is too large.');
    return value;
  }

  const strengths = recipe => {
    const source = Number(recipe.concentration_basis.match(/^(\d+)×/)?.[1] || 1);
    return source === 1 ? [1] : [source, 1];
  };

  function referenceForm(component) {
    const used = component.form_used.toLowerCase();
    const options = component.available_forms;
    if (used.includes('not stated') || used.includes('unspecified')) return null;
    if (component.name === 'Tris') return options.find(item =>
      /-cl|-hcl/.test(used) ? item.form === 'hydrochloride' : item.form === 'free base');
    if (component.name === 'EDTA') return options.find(item => item.form === 'disodium dihydrate');
    return options.find(item => item.form.toLowerCase() === used) ||
      (['sodium deoxycholate','sodium acetate','NaH2PO4','Na2HPO4','CaCl2','MgCl2'].includes(component.name)
        ? options.find(item => item.form.includes('anhydrous')) : options[0]);
  }

  function optionsFor(component) {
    const form = referenceForm(component);
    const presetTris = component.name === 'Tris' && /tris-hcl|tris-cl/i.test(component.form_used);
    const forms = presetTris || !form?.formula || !/^(M|mM|g\/L)$/.test(component.unit) ? [] :
      ['Tris','Boric acid','Acetic acid'].includes(component.name) ? [form] :
      component.available_forms.filter(item => item.formula &&
        (component.name !== 'EDTA' || item.form.startsWith('disodium')));
    const stock = /^(M|mM|g\/L)$/.test(component.unit) && !!form?.formula;
    return { form, forms, stock, presetTris, defaultStock: presetTris || component.form_used.includes('0.5 M pH 8 stock') ||
      (component.name === 'EDTA' && component.form_used === 'pH 8 stock') };
  }

  function ingredient(component, millilitres, fraction, choice = {}) {
    const {form, forms, stock, presetTris} = optionsFor(component);
    const nominal = component.final_concentration * fraction;
    const liters = millilitres / 1000;
    let molarity = component.unit === 'M' ? nominal : component.unit === 'mM' ? nominal / 1000 : null;
    if (component.unit === 'g/L' && form?.formula) molarity = nominal / form.molar_mass_g_per_mol;
    const note = 'Source basis: ' + component.form_used + '.';
    if (choice.stock) {
      if (!stock || molarity === null) throw Error('Stock conversion is unavailable for ' + component.name + '.');
      return {amount: molarity * millilitres / number(choice.molarity, component.name + ' stock molarity'),
        unit:'mL', note:'Use a compatible ' + component.name + ' stock at ' + choice.molarity + ' M. ' +
        (presetTris ? 'Use a premixed Tris stock adjusted to the source pH. ' : '') + note};
    }
    if (presetTris) return {amount:null,unit:'',
      note:nominal + ' ' + component.unit + ' Tris. Use a Tris stock pre-adjusted to the source pH.'};
    if (molarity !== null && form?.formula) {
      const selected = choice.form ? forms.find(item => item.form === choice.form) : form;
      if (!selected) throw Error('Unsupported reagent form for ' + component.name + '.');
      return {amount:molarity * liters * selected.molar_mass_g_per_mol, unit:'g',
        note:selected.form + ' · ' + selected.molar_mass_g_per_mol + ' g/mol. ' + note};
    }
    if (component.unit === 'g/L') return {amount:nominal * liters,unit:'g',note};
    if (component.unit === 'mL/L') return {amount:nominal * liters,unit:'mL',note};
    if (component.unit === 'percent w/v' && component.name !== 'Tween 20') {
      return {amount:nominal * millilitres / 100,unit:'g',note};
    }
    if (component.unit === 'percent v/v') return {amount:nominal * millilitres / 100,unit:'mL',note};
    return {amount:null,unit:'',note:nominal + ' ' + component.unit +
      '. ' + (component.unit === 'percent' ? 'Percentage basis is unspecified. ' : '') +
      'Use the documented product or form. ' + note};
  }

  function recipeResult(recipe, ml, strength, choices = []) {
    const offered = strengths(recipe);
    if (!offered.includes(strength)) throw Error('This recipe does not document that strength.');
    const rows = recipe.components.map((component, index) => ({
      name:component.name, ...ingredient(component, ml, strength / offered[0], choices[index])
    }));
    if (rows.some(row => row.amount !== null && !Number.isFinite(row.amount))) throw Error('Amount is outside numeric limits.');
    if (rows.reduce((sum, row) => sum + (row.unit === 'mL' ? row.amount : 0), 0) > ml + 1e-8) {
      throw Error('The liquid ingredients exceed the final volume. Use compatible, more concentrated stocks.');
    }
    return rows;
  }

  function series(table, temperature) {
    if (!table.temperature_C.includes(temperature)) throw Error('Choose a published temperature.');
    const basic = table.stocks[0].role === 'basic' ? 'stock_a_mL' : 'stock_b_mL';
    const rows = table.rows.filter(row => row.temperature_C === temperature).map(row => ({
      ...row, fraction:row[basic] / (row.stock_a_mL + row.stock_b_mL)
    }));
    if (rows.length < 2 || rows.some((row, i) => i &&
        !(rows[i - 1].fraction < row.fraction && rows[i - 1].ph < row.ph))) {
      throw Error('The selected source table is not monotonic.');
    }
    return rows;
  }

  function between(a, b, value, x, y) {
    return a[y] + (value - a[x]) / (b[x] - a[x]) * (b[y] - a[y]);
  }

  function predictPH(table, temperature, omitIndex) {
    const rows = series(table, temperature);
    const current = rows[omitIndex];
    return between(rows[omitIndex - 1], rows[omitIndex + 1], current.fraction, 'fraction', 'ph');
  }

  function tableResult(table, temperature, ph, ml, concentration) {
    if (concentration !== table.nominal_total_buffer_mM) throw Error('No included table covers this concentration.');
    const rows = series(table, temperature);
    if (!Number.isFinite(ph) || ph < rows[0].ph || ph > rows.at(-1).ph) {
      throw Error('Enter a pH from ' + rows[0].ph + ' to ' + rows.at(-1).ph + '.');
    }
    const exact = rows.find(row => row.ph === ph);
    const next = rows.findIndex(row => row.ph > ph);
    const [a,b] = exact ? [exact,exact] : [rows[next - 1],rows[next]];
    const value = key => exact ? exact[key] : between(a, b, ph, 'ph', key);
    const tris = table.id === 'tris-hcl';
    let values;
    if (tris && exact) {
      values = [a.source_mass_a_g_L, a.source_mass_b_g_L].map(mass => mass * ml / 1000);
    } else if (tris) {
      const total = value('stock_a_mL') + value('stock_b_mL');
      const fraction = value('fraction');
      values = [1 - fraction, fraction].map((part, index) =>
        part * total / a.final_mL * ml / 1000 * table.stocks[index].concentration_M *
        table.stocks[index].molar_mass_g_mol);
    } else {
      values = ['stock_a_mL','stock_b_mL'].map(key => value(key) * ml / a.final_mL);
    }
    if (values.some(amount => !Number.isFinite(amount))) throw Error('Amount is outside numeric limits.');
    return {amounts:values, rows:[a.source_row,b.source_row],exact:!!exact, unit:tris ? 'g' : 'mL'};
  }

  function references(cards, query, ph) {
    const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const term = normalize(query.trim());
    return cards.filter(card => normalize(card.name + ' ' + card.id).includes(term) &&
      (ph === null || (card.range && card.range[0] <= ph && ph <= card.range[1])));
  }

  return {number,volume,strengths,optionsFor,recipeResult,series,predictPH,tableResult,references};
})();
