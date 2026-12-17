// Mixes the whole page palette from one paint colour.
// Works in OKLCH, so every paint gives a ground of the same darkness and text stays readable.

import { motion } from './motion.js';

/** '#rrggbb' to OKLab [lightness, a, b]. */
export function toLab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [
    .2104542553 * l + .793617785 * m - .0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
    .0259040371 * l + .7827717662 * m - .808675766 * s,
  ];
}

export const mixLab = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);
export const labToCss = ([l, a, b]) => `oklab(${l.toFixed(4)} ${a.toFixed(4)} ${b.toFixed(4)})`;

// name: [lightness, share of the paint's colourfulness]
const PALETTE = {
  '--ground': [.25, .42],
  '--glow': [.43, .62],
  '--deep': [.17, .3],
  '--code': [.53, .7],
  '--ink': [.975, .05],
  '--muted': [.86, .18],
};

const root = document.documentElement.style;
let current = null;
let frame = 0;

function apply(lab) {
  current = lab;
  root.setProperty('--paint', labToCss(lab));
  for (const [name, [lightness, share]] of Object.entries(PALETTE)) {
    root.setProperty(name, labToCss([lightness, lab[1] * share, lab[2] * share]));
  }
}

/** Set the page colour at once (used on every scroll frame of the timeline). */
export function setPaint(lab) {
  cancelAnimationFrame(frame);
  apply(lab);
}

/** Fade the page to a new colour. */
export function fadePaint(lab) {
  cancelAnimationFrame(frame);
  if (!motion.on || !current) return apply(lab);
  const from = current;
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, Math.max(0, now - start) / 450);
    apply(mixLab(from, lab, t * (2 - t)));
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
