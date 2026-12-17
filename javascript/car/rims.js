// Wheel designs. Each one is drawn at radius 100 and scaled to the real rim size.

const point = (radius, degrees) => {
  const angle = (degrees * Math.PI) / 180;
  return `${(radius * Math.cos(angle)).toFixed(1)} ${(radius * Math.sin(angle)).toFixed(1)}`;
};

/**
 * Evenly spaced spokes. `inner` and `outer` are half-widths in degrees.
 * A `split` cuts a slot down the middle, which turns one spoke into a pair.
 */
function spokes({ count, inner, outer, split = 0, from = 20, to = 92 }) {
  let metal = '';
  let slots = '';
  for (let i = 0; i < count; i++) {
    const a = (360 / count) * i - 90;
    metal += `M${point(from, a - inner)}L${point(to, a - outer)}A${to} ${to} 0 0 1 ${point(to, a + outer)}L${point(from, a + inner)}Z`;
    if (split) slots += `M${point(40, a)}L${point(88, a - split)}A88 88 0 0 1 ${point(88, a + split)}Z`;
  }
  return `<path d="${metal}" fill="url(#ID-metal)"/>` + (slots ? `<path d="${slots}" fill="#0b0c0d"/>` : '');
}

/** Steel wheel with a chrome hubcap, as on the first cars. */
function steel() {
  let slots = '';
  for (let i = 0; i < 12; i++) {
    slots += `<ellipse cx="0" cy="-72" rx="9" ry="6" transform="rotate(${i * 30})" fill="#14161a"/>`;
  }
  return `<circle r="92" fill="url(#ID-metal)"/>${slots}<circle r="52" fill="#f2f5f7"/><circle r="52" fill="url(#ID-metal)" opacity=".55"/><circle r="30" fill="#fff" opacity=".5"/>`;
}

/** Five wide petals with dark gaps, the classic forged wheel. */
function petals() {
  let shapes = '';
  for (let i = 0; i < 5; i++) {
    shapes += `<path d="M-9 -22C-14 -44 -34 -62 -36 -82Q0 -100 36 -82C34 -62 14 -44 9 -22Z" transform="rotate(${i * 72})" fill="url(#ID-metal)"/>`;
  }
  return shapes;
}

const hub = (radius) => `<circle r="${radius}" fill="url(#ID-metal)"/><circle r="${radius * .55}" fill="#1a1c1f"/>`;

export const RIMS = {
  original: steel(),
  'g-series': petals() + hub(22),
  964: spokes({ count: 5, inner: 30, outer: 17 }) + hub(24),
  993: spokes({ count: 5, inner: 26, outer: 12 }) + hub(22),
  996: spokes({ count: 10, inner: 13, outer: 5.5 }) + hub(24),
  997: spokes({ count: 5, inner: 30, outer: 15, split: 8 }) + hub(22),
  991: spokes({ count: 10, inner: 14, outer: 6.5, split: 2.6 }) + hub(22),
  992: spokes({ count: 5, inner: 32, outer: 20, split: 13 }) + spokes({ count: 5, inner: 8, outer: 4 }) + hub(22),
};
