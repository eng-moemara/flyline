// Two generations at the same scale, lined up on the front axle. Python works out the differences.

import { getComparison } from './api.js';
import { PROFILES } from './car/profiles.js';
import { bodyPath, curve } from './car/draw.js';
import { byId, format, h, svg } from './dom.js';
import { toLab } from './theme.js';

const AXLE = 3600; // where both front axles stand in the drawing, in mm

export function initCompare({ generations, paints }, onChange) {
  const first = byId('compare-first');
  const second = byId('compare-second');
  const rows = byId('compare-rows');
  const drawing = byId('compare-drawing');
  const layer = svg('g');
  drawing.append(svg('line', { class: 'compare__floor', x1: -60, x2: 4700, y1: 3, y2: 3 }), layer);

  for (const select of [first, second]) {
    for (const car of generations) select.append(h('option', { value: car.id, textContent: `${car.name} (${car.shown})` }));
  }
  first.value = 'original';
  second.value = '992';

  const find = (select) => generations.find((car) => car.id === select.value);

  function wheels(p, attributes, scale = 1) {
    return [0, 1].map((i) => svg('circle', {
      cx: p.front + i * p.wheelbase, cy: -p.tyre[i], r: p.tyre[i] * scale, ...attributes,
    }));
  }

  function draw(a, b) {
    const place = (p) => `translate(${AXLE + p.front} 0) scale(-1 1)`;
    const pa = PROFILES[a.id];
    const pb = PROFILES[b.id];
    drawing.style.setProperty('--first', paints[a.paint].hex);
    layer.replaceChildren(
      svg('g', { transform: place(pa) },
        svg('path', { class: 'compare__first-body', d: bodyPath(pa) }),
        svg('path', { class: 'compare__first-glass', d: curve(pa.glass, undefined, true) }),
        ...wheels(pa, { class: 'compare__first-wheel' })),
      svg('g', { transform: place(pb), class: 'compare__second' },
        svg('path', { d: bodyPath(pb) }),
        svg('path', { d: curve(pb.glass, undefined, true) }),
        ...wheels(pb, {})));
    byId('compare-drawing-title').textContent = `Side profiles of the ${a.name} and the ${b.name} at the same scale`;
  }

  let latest = 0;

  async function update() {
    const request = ++latest;
    const [a, b] = [find(first), find(second)];
    draw(a, b);
    onChange();
    byId('compare-head-first').textContent = a.name;
    byId('compare-head-second').textContent = b.name;
    let result;
    try {
      result = await getComparison(a.id, b.id);
    } catch (error) {
      if (request !== latest) return;
      rows.replaceChildren(h('tr', {}, h('td', { colSpan: 4, textContent: error.message })));
      return;
    }
    if (request !== latest) return; // a newer choice was made while waiting
    rows.replaceChildren(...result.rows.map((row) => {
      const value = (number) => `${format(number, row.decimals)} ${row.unit}`;
      const sign = row.difference > 0 ? '+' : '\u2212';
      const difference = row.difference ? sign + value(Math.abs(row.difference)) : 'Same';
      return h('tr', {},
        h('th', { scope: 'row', textContent: row.label }),
        h('td', { textContent: value(row.first) }),
        h('td', { textContent: value(row.second) }),
        h('td', { textContent: difference }));
    }));
  }

  first.addEventListener('change', update);
  second.addEventListener('change', update);
  update();

  return { paint: () => toLab(paints[find(first).paint].hex) };
}
