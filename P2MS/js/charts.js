// Inline-SVG bar charts. Plain script: exposes window.SavingsCharts.
// One series per chart, so one color (series-1) and no legend.
(function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const money0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const money2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function compact(v) {
    const a = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    if (a >= 1e6) return sign + '$' + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M';
    if (a >= 1e3) return sign + '$' + (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'K';
    return sign + '$' + Math.round(a);
  }

  function el(name, attrs, text) {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }

  // "Nice" axis ticks covering [min, max].
  function niceTicks(min, max, count) {
    if (min === max) { max = min + 1; }
    const span = max - min;
    const raw = span / count;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= count) || 10 * mag;
    const lo = Math.floor(min / step) * step;
    const hi = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
    return ticks;
  }

  // Bar path with 4px rounded data end; the baseline end stays square.
  function barPath(x, y, w, h, horizontal, positive) {
    const r = Math.min(4, (horizontal ? h : w) / 2, Math.abs(horizontal ? w : h));
    if (!horizontal) {
      if (positive) { // round top
        return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
      } // round bottom
      return `M${x},${y}H${x + w}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x + r}Q${x},${y + h} ${x},${y + h - r}Z`;
    }
    if (positive) { // round right
      return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
    } // round left
    return `M${x + w},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w}Z`;
  }

  function attachTooltip(target, html, tooltip) {
    const show = (evt) => {
      tooltip.innerHTML = html;
      tooltip.hidden = false;
      let x, y;
      if (evt && evt.clientX != null) { x = evt.clientX; y = evt.clientY; }
      else { const r = target.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top; }
      const tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
      let left = x + 12, top = y - th - 10;
      if (left + tw > window.innerWidth - 8) left = x - tw - 12;
      if (top < 8) top = y + 16;
      tooltip.style.left = left + 'px';
      tooltip.style.top = top + 'px';
    };
    const hide = () => { tooltip.hidden = true; };
    target.addEventListener('mousemove', show);
    target.addEventListener('mouseleave', hide);
    target.addEventListener('focus', () => show(null));
    target.addEventListener('blur', hide);
  }

  function emptyChart(container, width, height, msg) {
    const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': msg });
    svg.appendChild(el('text', { x: width / 2, y: height / 2, 'text-anchor': 'middle', class: 'empty' }, msg));
    container.replaceChildren(svg);
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  // data: [{ label, value, detail }]
  function verticalBars(container, data, tooltip) {
    const width = 900, height = 260;
    const m = { top: 16, right: 12, bottom: 34, left: 56 };
    if (!data.length) return emptyChart(container, width, height, 'No entries match the filters.');

    const vals = data.map(d => d.value);
    const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals), 5);
    const lo = ticks[0], hi = ticks[ticks.length - 1];
    const iw = width - m.left - m.right, ih = height - m.top - m.bottom;
    const y = v => m.top + ih - ((v - lo) / (hi - lo)) * ih;
    const band = iw / data.length;
    const gap = Math.max(2, band * 0.25);
    const bw = Math.max(2, Math.min(48, band - gap));

    const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': 'Bar chart of savings by month. The entries table has the same data.' });
    for (const t of ticks) {
      svg.appendChild(el('line', { x1: m.left, x2: width - m.right, y1: y(t), y2: y(t), class: t === 0 ? 'baseline' : 'gridline' }));
      svg.appendChild(el('text', { x: m.left - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'tick' }, compact(t)));
    }
    // Thin out month labels if crowded.
    const every = Math.ceil(data.length / Math.floor(iw / 56));
    data.forEach((d, i) => {
      const cx = m.left + band * i + band / 2;
      const g = el('g', { class: 'bar-group', tabindex: 0, 'aria-label': `${d.label}: ${money2.format(d.value)}` });
      // Hit target: the whole column band.
      g.appendChild(el('rect', { x: m.left + band * i, y: m.top, width: band, height: ih, fill: 'transparent' }));
      if (d.value !== 0) {
        const top = y(Math.max(0, d.value)), bot = y(Math.min(0, d.value));
        g.appendChild(el('path', { d: barPath(cx - bw / 2, top, bw, Math.max(1, bot - top), false, d.value > 0), class: 'bar' }));
      }
      svg.appendChild(g);
      attachTooltip(g, `<strong>${esc(d.label)}</strong><br>${money2.format(d.value)}${d.detail ? '<br>' + esc(d.detail) : ''}`, tooltip);
      if (i % every === 0) {
        svg.appendChild(el('text', { x: cx, y: height - m.bottom + 16, 'text-anchor': 'middle', class: 'tick' }, d.short || d.label));
      }
    });
    // Label only the largest bar, to keep it selective.
    const maxI = vals.indexOf(Math.max(...vals));
    if (vals[maxI] > 0) {
      const cx = m.left + band * maxI + band / 2;
      svg.appendChild(el('text', { x: cx, y: y(vals[maxI]) - 6, 'text-anchor': 'middle', class: 'value-label' }, compact(vals[maxI])));
    }
    container.replaceChildren(svg);
  }

  // data: [{ label, value, detail }], already sorted.
  function horizontalBars(container, data, tooltip) {
    const rowH = 30, labelW = 150, valueW = 70;
    const width = 580;
    const m = { top: 4, right: 4, bottom: 4, left: 4 };
    const height = Math.max(60, m.top + m.bottom + rowH * data.length);
    if (!data.length) return emptyChart(container, width, 120, 'No entries match the filters.');

    const vals = data.map(d => d.value);
    const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals) || 1;
    const x0 = m.left + labelW, x1 = width - m.right - valueW;
    const x = v => x0 + ((v - lo) / (hi - lo)) * (x1 - x0);
    const barH = 18;

    const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': 'Horizontal bar chart. The entries table has the same data.' });
    svg.appendChild(el('line', { x1: x(0), x2: x(0), y1: m.top, y2: height - m.bottom, class: 'baseline' }));
    data.forEach((d, i) => {
      const ty = m.top + rowH * i;
      const g = el('g', { class: 'bar-group', tabindex: 0, 'aria-label': `${d.label}: ${money2.format(d.value)}` });
      g.appendChild(el('rect', { x: 0, y: ty, width: width, height: rowH, fill: 'transparent' }));
      let label = d.label;
      if (label.length > 22) label = label.slice(0, 21) + '…';
      g.appendChild(el('text', { x: x0 - 8, y: ty + rowH / 2 + 4, 'text-anchor': 'end', class: 'cat-label' }, label));
      if (d.value !== 0) {
        const left = x(Math.min(0, d.value)), right = x(Math.max(0, d.value));
        g.appendChild(el('path', { d: barPath(left, ty + (rowH - barH) / 2, Math.max(1, right - left), barH, true, d.value > 0), class: 'bar' }));
      }
      g.appendChild(el('text', { x: x(Math.max(0, d.value)) + 6, y: ty + rowH / 2 + 4, class: 'value-label' }, compact(d.value)));
      svg.appendChild(g);
      attachTooltip(g, `<strong>${esc(d.label)}</strong><br>${money2.format(d.value)}${d.detail ? '<br>' + esc(d.detail) : ''}`, tooltip);
    });
    container.replaceChildren(svg);
  }

  window.SavingsCharts = { verticalBars, horizontalBars, money0, money2 };
})();
