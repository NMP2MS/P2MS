// Purchasing Savings Tracker: state, storage, form, table, filters.
(function () {
  'use strict';

  const STORAGE_KEY = 'p2ms-savings-entries-v1';
  const EXPORT_KEY = 'p2ms-savings-last-export';
  const { money0, money2 } = window.SavingsCharts;
  const $ = (sel) => document.querySelector(sel);

  let entries = load();
  let sort = { key: 'date', dir: 'desc' };

  // ---------- storage ----------
  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(data) ? data : [];
    } catch (err) {
      alert('Saved entries could not be read. Import your latest CSV backup.');
      return [];
    }
  }
  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  }
  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  // ---------- math ----------
  function savingsOf(e) {
    const v = (Number(e.oldPrice) - Number(e.newPrice)) * Number(e.qty);
    return Math.round(v * 100) / 100;
  }
  function sum(list) {
    return Math.round(list.reduce((t, e) => t + savingsOf(e), 0) * 100) / 100;
  }
  function ymd(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // ---------- summary tiles ----------
  function renderTiles() {
    const now = new Date();
    const year = String(now.getFullYear());
    const month = ymd(now).slice(0, 7);
    const q = Math.floor(now.getMonth() / 3);
    const inQuarter = (e) => e.date.slice(0, 4) === year && Math.floor((Number(e.date.slice(5, 7)) - 1) / 3) === q;
    $('#t-ytd').textContent = money0.format(sum(entries.filter(e => e.date.slice(0, 4) === year)));
    $('#t-qtd').textContent = money0.format(sum(entries.filter(inQuarter)));
    $('#t-mtd').textContent = money0.format(sum(entries.filter(e => e.date.slice(0, 7) === month)));
    $('#t-count').textContent = entries.length.toLocaleString('en-US');
  }

  // ---------- filters ----------
  function fillSelect(sel, values) {
    const current = sel.value;
    sel.replaceChildren(new Option('All', ''));
    values.forEach(v => sel.appendChild(new Option(v, v)));
    sel.value = values.includes(current) ? current : '';
  }
  function uniqueSorted(values) {
    return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }
  function refreshFilterOptions() {
    const years = [...new Set(entries.map(e => e.date.slice(0, 4)))].sort().reverse();
    fillSelect($('#f-year'), years);
    const vendors = uniqueSorted(entries.flatMap(e => [e.oldVendor, e.newVendor]));
    fillSelect($('#f-vendor'), vendors);
    const buyers = uniqueSorted(entries.map(e => e.buyer));
    fillSelect($('#f-buyer'), buyers);
    $('#vendor-list').replaceChildren(...vendors.map(v => new Option(v)));
    $('#buyer-list').replaceChildren(...buyers.map(v => new Option(v)));
  }
  function filtered() {
    const year = $('#f-year').value, type = $('#f-type').value;
    const vendor = $('#f-vendor').value, buyer = $('#f-buyer').value;
    const q = $('#f-search').value.trim().toLowerCase();
    return entries.filter(e =>
      (!year || e.date.startsWith(year)) &&
      (!type || e.type === type) &&
      (!vendor || e.oldVendor === vendor || e.newVendor === vendor) &&
      (!buyer || e.buyer === buyer) &&
      (!q || [e.partNumber, e.poNumber, e.description, e.notes].some(s => (s || '').toLowerCase().includes(q))));
  }

  // ---------- table ----------
  function cell(text, cls) {
    const td = document.createElement('td');
    td.textContent = text;
    if (cls) td.className = cls;
    return td;
  }
  function renderTable(list) {
    const k = sort.key, dir = sort.dir === 'asc' ? 1 : -1;
    const value = (e) => k === 'savings' ? savingsOf(e) : e[k];
    list = list.slice().sort((a, b) => {
      const va = value(a), vb = value(b);
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va || '').localeCompare(String(vb || ''), undefined, { numeric: true, sensitivity: 'base' }) * dir;
    });
    document.querySelectorAll('th[data-sort]').forEach(th => {
      th.classList.toggle('sorted-asc', th.dataset.sort === k && sort.dir === 'asc');
      th.classList.toggle('sorted-desc', th.dataset.sort === k && sort.dir === 'desc');
    });

    const editingId = $('#entry-form').elements.id.value;
    const tbody = $('#entries-table tbody');
    tbody.replaceChildren(...list.map(e => {
      const tr = document.createElement('tr');
      if (e.id === editingId) tr.className = 'editing';
      const s = savingsOf(e);
      tr.append(
        cell(e.date), cell(e.type), cell(e.partNumber), cell(e.description, 'desc'),
        cell(e.oldVendor, 'wrap'), cell(e.newVendor, 'wrap'), cell(e.poNumber), cell(e.buyer),
        cell(money2.format(e.oldPrice), 'num'), cell(money2.format(e.newPrice), 'num'),
        cell(Number(e.qty).toLocaleString('en-US'), 'num'),
        cell(money2.format(s), 'num' + (s < 0 ? ' neg' : '')),
      );
      const td = document.createElement('td');
      const actions = document.createElement('div');
      actions.className = 'row-actions';
      td.appendChild(actions);
      const edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'btn btn-small'; edit.textContent = 'Edit';
      edit.addEventListener('click', () => startEdit(e.id));
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'btn btn-small btn-danger'; del.textContent = 'Delete';
      del.addEventListener('click', () => removeEntry(e.id));
      actions.append(edit, del);
      tr.appendChild(td);
      return tr;
    }));
    $('#empty-msg').hidden = list.length > 0;
    $('#empty-msg').textContent = entries.length ? 'No entries match the filters.' : 'No entries yet. Add one above, or import a CSV.';
    $('#filtered-total').textContent = money2.format(sum(list));
  }

  // ---------- charts ----------
  function renderCharts(list) {
    const tooltip = $('#tooltip');
    const C = window.SavingsCharts;

    // By month: continuous months from first to last entry, at most the last 24.
    const byMonth = new Map(), countMonth = new Map();
    list.forEach(e => {
      const m = e.date.slice(0, 7);
      byMonth.set(m, (byMonth.get(m) || 0) + savingsOf(e));
      countMonth.set(m, (countMonth.get(m) || 0) + 1);
    });
    const months = [...byMonth.keys()].sort();
    const monthData = [];
    if (months.length) {
      let [y, mo] = months[0].split('-').map(Number);
      const [ly, lm] = months[months.length - 1].split('-').map(Number);
      while (y < ly || (y === ly && mo <= lm)) {
        const key = `${y}-${String(mo).padStart(2, '0')}`;
        const d = new Date(y, mo - 1, 1);
        const n = countMonth.get(key) || 0;
        monthData.push({
          label: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          short: d.toLocaleDateString('en-US', { month: 'short' }) + (mo === 1 || monthData.length === 0 ? ' ' + String(y).slice(2) : ''),
          value: Math.round((byMonth.get(key) || 0) * 100) / 100,
          detail: `${n} entr${n === 1 ? 'y' : 'ies'}`,
        });
        if (++mo > 12) { mo = 1; y++; }
      }
    }
    C.verticalBars($('#chart-month'), monthData.slice(-24), tooltip);

    C.horizontalBars($('#chart-type'), groupBy(list, e => e.type, 99), tooltip);
    C.horizontalBars($('#chart-vendor'), groupBy(list, e => e.newVendor || e.oldVendor || '(none)', 8), tooltip);
  }
  // Group, sort by value desc, fold anything past `top` into "Other".
  function groupBy(list, keyFn, top) {
    const totals = new Map(), counts = new Map();
    list.forEach(e => {
      const k = keyFn(e);
      totals.set(k, (totals.get(k) || 0) + savingsOf(e));
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    let rows = [...totals.entries()].map(([label, value]) => ({ label, value, n: counts.get(label) }))
      .sort((a, b) => b.value - a.value);
    if (rows.length > top) {
      const rest = rows.slice(top - 1);
      rows = rows.slice(0, top - 1);
      rows.push({ label: `Other (${rest.length})`, value: rest.reduce((t, r) => t + r.value, 0), n: rest.reduce((t, r) => t + r.n, 0) });
    }
    return rows.map(r => ({ label: r.label, value: Math.round(r.value * 100) / 100, detail: `${r.n} entr${r.n === 1 ? 'y' : 'ies'}` }));
  }

  function renderAll() {
    refreshFilterOptions();
    renderTiles();
    const list = filtered();
    renderTable(list);
    renderCharts(list);
    renderExportNote();
  }

  // ---------- form ----------
  const form = $('#entry-form');
  const f = form.elements;

  function syncTypeFields() {
    const pr = f.type.value === 'Price reduction';
    f.newVendor.disabled = pr;
    f.newVendor.required = !pr;
    if (pr) f.newVendor.value = f.oldVendor.value;
    $('#lbl-old-vendor').firstChild.textContent = pr ? 'Vendor' : 'Old vendor';
  }
  function readForm() {
    return {
      id: f.id.value,
      date: f.date.value,
      type: f.type.value,
      partNumber: f.partNumber.value.trim(),
      description: f.description.value.trim(),
      oldVendor: f.oldVendor.value.trim(),
      newVendor: (f.type.value === 'Price reduction' ? f.oldVendor.value : f.newVendor.value).trim(),
      poNumber: f.poNumber.value.trim(),
      buyer: f.buyer.value.trim(),
      oldPrice: f.oldPrice.value === '' ? NaN : Number(f.oldPrice.value),
      newPrice: f.newPrice.value === '' ? NaN : Number(f.newPrice.value),
      qty: f.qty.value === '' ? NaN : Number(f.qty.value),
      notes: f.notes.value.trim(),
    };
  }
  function updateLiveSavings() {
    const e = readForm();
    const box = $('#live-savings');
    if ([e.oldPrice, e.newPrice, e.qty].some(Number.isNaN)) { box.textContent = ''; return; }
    const s = savingsOf(e);
    const per = e.oldPrice - e.newPrice;
    box.innerHTML = '';
    const strong = document.createElement('span');
    strong.className = s >= 0 ? 'good' : 'bad';
    strong.textContent = s >= 0 ? `Savings: ${money2.format(s)}` : `Cost increase: ${money2.format(-s)}`;
    box.append(strong, ` (${money2.format(per)} per unit x ${e.qty.toLocaleString('en-US')})`);
  }
  function validate(e) {
    if (!e.date) return 'Enter a date.';
    if (!e.partNumber) return 'Enter a part number.';
    if (!e.oldVendor) return e.type === 'Price reduction' ? 'Enter the vendor.' : 'Enter the old vendor.';
    if (e.type === 'Vendor switch' && !e.newVendor) return 'Enter the new vendor.';
    if (e.type === 'Vendor switch' && e.newVendor.toLowerCase() === e.oldVendor.toLowerCase()) return 'For a vendor switch, the new vendor must differ from the old one. Use "Price reduction" for the same vendor.';
    if (Number.isNaN(e.oldPrice) || e.oldPrice < 0) return 'Enter the old unit price.';
    if (Number.isNaN(e.newPrice) || e.newPrice < 0) return 'Enter the new unit price.';
    if (Number.isNaN(e.qty) || e.qty <= 0) return 'Enter a quantity above zero.';
    return '';
  }
  function resetForm() {
    form.reset();
    f.id.value = '';
    f.date.value = ymd(new Date());
    $('#form-title').textContent = 'Add a savings entry';
    $('#btn-save').textContent = 'Add entry';
    $('#btn-cancel').hidden = true;
    $('#form-error').textContent = '';
    syncTypeFields();
    updateLiveSavings();
  }
  function startEdit(id) {
    const e = entries.find(x => x.id === id);
    if (!e) return;
    for (const k of ['id', 'date', 'type', 'partNumber', 'description', 'oldVendor', 'newVendor', 'poNumber', 'buyer', 'oldPrice', 'newPrice', 'qty', 'notes']) {
      f[k].value = e[k] == null ? '' : e[k];
    }
    syncTypeFields();
    $('#form-title').textContent = `Edit entry: ${e.partNumber}`;
    $('#btn-save').textContent = 'Save changes';
    $('#btn-cancel').hidden = false;
    $('#form-error').textContent = '';
    updateLiveSavings();
    renderAll();
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function removeEntry(id) {
    const e = entries.find(x => x.id === id);
    if (!e || !confirm(`Delete the entry for ${e.partNumber} (${money2.format(savingsOf(e))})?`)) return;
    entries = entries.filter(x => x.id !== id);
    save();
    if (f.id.value === id) resetForm();
    renderAll();
  }

  form.addEventListener('submit', (evt) => {
    evt.preventDefault();
    const e = readForm();
    const err = validate(e);
    $('#form-error').textContent = err;
    if (err) return;
    if (e.newPrice > e.oldPrice && !confirm('The new price is higher than the old price, so this entry is a cost increase and will reduce total savings. Save it anyway?')) return;
    if (e.id) {
      entries = entries.map(x => x.id === e.id ? e : x);
    } else {
      e.id = newId();
      entries.push(e);
    }
    save();
    resetForm();
    renderAll();
  });
  form.addEventListener('input', (evt) => {
    if (evt.target === f.oldVendor && f.type.value === 'Price reduction') f.newVendor.value = f.oldVendor.value;
    updateLiveSavings();
  });
  f.type.addEventListener('change', () => { syncTypeFields(); updateLiveSavings(); });
  $('#btn-cancel').addEventListener('click', () => { resetForm(); renderAll(); });

  // ---------- filters & sorting ----------
  ['#f-year', '#f-type', '#f-vendor', '#f-buyer'].forEach(s => $(s).addEventListener('change', renderAll));
  $('#f-search').addEventListener('input', renderAll);
  document.querySelectorAll('th[data-sort]').forEach(th => th.addEventListener('click', () => {
    const k = th.dataset.sort;
    sort = sort.key === k ? { key: k, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: ['date', 'savings', 'oldPrice', 'newPrice', 'qty'].includes(k) ? 'desc' : 'asc' };
    renderTable(filtered());
  }));

  // ---------- CSV ----------
  function renderExportNote() {
    const last = localStorage.getItem(EXPORT_KEY);
    $('#last-export').textContent = last ? `Last export: ${new Date(last).toLocaleString('en-US')}` : 'Not exported yet.';
  }
  $('#btn-export').addEventListener('click', () => {
    if (!entries.length) { alert('There are no entries to export.'); return; }
    const sorted = entries.slice().sort((a, b) => a.date.localeCompare(b.date));
    const blob = new Blob([window.SavingsCSV.toCSV(sorted, savingsOf)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `purchasing-savings-${ymd(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    localStorage.setItem(EXPORT_KEY, new Date().toISOString());
    renderExportNote();
  });
  $('#file-import').addEventListener('change', async (evt) => {
    const file = evt.target.files[0];
    evt.target.value = '';
    if (!file) return;
    const { entries: incoming, errors } = window.SavingsCSV.fromCSV(await file.text());
    if (!incoming.length) {
      alert('Nothing was imported.\n\n' + errors.slice(0, 15).join('\n'));
      return;
    }
    const byId = new Map(entries.map(e => [e.id, e]));
    const updates = incoming.filter(e => e.id && byId.has(e.id)).length;
    const adds = incoming.length - updates;
    let msg = `Import ${incoming.length} entries from "${file.name}"?\n\n${adds} new, ${updates} replacing existing entries with the same ID.`;
    if (errors.length) msg += `\n\n${errors.length} row(s) will be skipped:\n` + errors.slice(0, 10).join('\n') + (errors.length > 10 ? '\n...' : '');
    if (!confirm(msg)) return;
    for (const e of incoming) {
      if (e.id && byId.has(e.id)) byId.set(e.id, e);
      else { e.id = e.id || newId(); byId.set(e.id, e); }
    }
    entries = [...byId.values()];
    save();
    renderAll();
  });

  // ---------- start ----------
  resetForm();
  renderAll();
})();
