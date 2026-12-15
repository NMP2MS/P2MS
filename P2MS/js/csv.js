// CSV import/export for savings entries. Plain script: exposes window.SavingsCSV.
(function () {
  'use strict';

  // Column order for export. "savings" is computed and ignored on import.
  const COLUMNS = [
    ['id', 'ID'],
    ['date', 'Date'],
    ['type', 'Type'],
    ['partNumber', 'Part Number'],
    ['description', 'Description'],
    ['oldVendor', 'Old Vendor'],
    ['newVendor', 'New Vendor'],
    ['poNumber', 'PO Number'],
    ['buyer', 'Buyer'],
    ['oldPrice', 'Old Unit Price'],
    ['newPrice', 'New Unit Price'],
    ['qty', 'Quantity'],
    ['savings', 'Total Savings'],
    ['notes', 'Notes'],
  ];

  function escapeCell(value) {
    let s = value == null ? '' : String(value);
    // Stop Excel from treating text as a formula.
    if (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s))) s = "'" + s;
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(entries, savingsOf) {
    const lines = [COLUMNS.map(c => c[1]).join(',')];
    for (const e of entries) {
      lines.push(COLUMNS.map(([key]) => {
        if (key === 'savings') return savingsOf(e).toFixed(2);
        return escapeCell(e[key]);
      }).join(','));
    }
    return '﻿' + lines.join('\r\n') + '\r\n'; // BOM so Excel reads UTF-8
  }

  // RFC 4180 parser: handles quoted fields, escaped quotes and newlines in quotes.
  function parseRows(text) {
    text = text.replace(/^﻿/, '');
    const rows = [];
    let row = [], field = '', inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += ch;
      } else if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.some(c => c.trim() !== '')) rows.push(row);
        row = [];
      } else field += ch;
    }
    row.push(field);
    if (row.some(c => c.trim() !== '')) rows.push(row);
    return rows;
  }

  function normalizeHeader(h) {
    return h.toLowerCase().replace(/[^a-z]/g, '');
  }

  // Map normalized header text -> entry key. Accepts both labels and keys.
  const HEADER_MAP = {};
  for (const [key, label] of COLUMNS) {
    HEADER_MAP[normalizeHeader(label)] = key;
    HEADER_MAP[normalizeHeader(key)] = key;
  }
  Object.assign(HEADER_MAP, {
    oldprice: 'oldPrice', newprice: 'newPrice', quantity: 'qty', part: 'partNumber',
    po: 'poNumber', ponum: 'poNumber', vendor: 'oldVendor',
  });

  function stripFormulaGuard(s) {
    return /^'[=+\-@]/.test(s) ? s.slice(1) : s;
  }

  function parseNumber(s) {
    const n = Number(String(s).replace(/[$,\s]/g, ''));
    return Number.isFinite(n) ? n : NaN;
  }

  // Excel often rewrites dates as M/D/YYYY; accept that and ISO.
  function parseDate(s) {
    s = s.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (m) {
      let y = Number(m[3]);
      if (y < 100) y += 2000;
      return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    }
    return '';
  }

  // Returns { entries, errors } where errors is a list of "Row N: message".
  function fromCSV(text) {
    const rows = parseRows(text);
    if (rows.length < 2) return { entries: [], errors: ['The file has no data rows.'] };
    const keys = rows[0].map(h => HEADER_MAP[normalizeHeader(h)] || null);
    for (const required of ['date', 'partNumber', 'oldPrice', 'newPrice', 'qty']) {
      if (!keys.includes(required)) {
        const label = COLUMNS.find(c => c[0] === required)[1];
        return { entries: [], errors: [`Missing required column "${label}".`] };
      }
    }
    const entries = [], errors = [];
    rows.slice(1).forEach((cells, idx) => {
      const rowNum = idx + 2;
      const raw = {};
      keys.forEach((k, i) => { if (k && k !== 'savings') raw[k] = stripFormulaGuard((cells[i] || '').trim()); });
      const e = {
        id: raw.id || '',
        date: parseDate(raw.date || ''),
        type: /switch/i.test(raw.type || '') ? 'Vendor switch' : 'Price reduction',
        partNumber: raw.partNumber || '',
        description: raw.description || '',
        oldVendor: raw.oldVendor || '',
        newVendor: raw.newVendor || '',
        poNumber: raw.poNumber || '',
        buyer: raw.buyer || '',
        oldPrice: parseNumber(raw.oldPrice),
        newPrice: parseNumber(raw.newPrice),
        qty: parseNumber(raw.qty),
        notes: raw.notes || '',
      };
      if (e.type === 'Price reduction' && !e.newVendor) e.newVendor = e.oldVendor;
      const problems = [];
      if (!e.date) problems.push('bad or missing date');
      if (!e.partNumber) problems.push('missing part number');
      if (Number.isNaN(e.oldPrice)) problems.push('bad old price');
      if (Number.isNaN(e.newPrice)) problems.push('bad new price');
      if (Number.isNaN(e.qty)) problems.push('bad quantity');
      if (problems.length) errors.push(`Row ${rowNum}: ${problems.join(', ')}`);
      else entries.push(e);
    });
    return { entries, errors };
  }

  window.SavingsCSV = { toCSV, fromCSV, parseRows };
})();
