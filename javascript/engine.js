// A flat-six seen from above. Piston positions come from the real crank geometry,
// and the cylinders fire in the 911's order: 1, 6, 2, 4, 3, 5.

import { byId, format, h, svg } from './dom.js';
import { motion } from './motion.js';

const FIRING_ORDER = [1, 6, 2, 4, 3, 5];
const SLOWDOWN = 60;
const CYCLE = 720; // a four-stroke engine fires every cylinder once in two turns

// Drawing sizes. Distances are measured outwards from the crankshaft at x = 500.
const MIDDLE = 500;
const THROW = 38;
const ROD = 150;
const CROWN = 30;
const HEAD = 228;

export function initEngine() {
  const drawing = byId('engine-drawing');
  const slider = byId('engine-speed');

  drawing.append(
    svg('rect', { class: 'engine__case', x: MIDDLE - 116, y: 60, width: 232, height: 506, rx: 22 }),
    svg('line', { class: 'engine__crank', x1: MIDDLE, x2: MIDDLE, y1: 84, y2: 542 }));

  const cylinders = [1, 2, 3, 4, 5, 6].map((number) => {
    const side = number <= 3 ? -1 : 1;
    const y = 140 + ((number - 1) % 3) * 160 + (side > 0 ? 36 : 0); // opposite rods sit side by side on the crank
    const x = (distance) => MIDDLE + side * distance;
    const box = (name, from, to, height, extra = {}) => svg('rect', {
      class: `engine__${name}`, x: Math.min(x(from), x(to)), width: to - from, y: y - height / 2, height, ...extra,
    });

    const fins = svg('g', { class: 'engine__fins' });
    for (let d = 128; d < HEAD; d += 12) fins.append(svg('line', { x1: x(d), x2: x(d), y1: y - 68, y2: y + 68 }));
    const spark = box('spark', HEAD - 10, HEAD, 96);
    const rod = svg('line', { class: 'engine__rod', y1: y, y2: y, x2: x(ROD) });
    const pin = svg('circle', { class: 'engine__pin', cy: y, r: 13 });
    const piston = svg('g', {},
      box('piston', -18, CROWN, 94, { rx: 5 }),
      ...[10, 20].map((d) => svg('line', { class: 'engine__ring', x1: side * d + MIDDLE, x2: side * d + MIDDLE, y1: y - 47, y2: y + 47 })));
    const label = svg('text', { class: 'engine__number', x: x(HEAD + 30), y });
    label.textContent = number;

    drawing.append(fins, box('bore', 100, HEAD, 100), spark, rod, piston, pin, box('head', HEAD, HEAD + 60, 124, { rx: 8 }), label);
    return { side, spark, rod, pin, piston, fires: FIRING_ORDER.indexOf(number) * 120 };
  });

  const order = FIRING_ORDER.map((number) => h('li', { textContent: number }));
  byId('engine-order').append(...order);

  function draw(angle) {
    for (const { side, spark, rod, pin, piston, fires } of cylinders) {
      const since = (angle - fires + CYCLE) % CYCLE;
      const turn = (since * Math.PI) / 180;
      const pinAt = THROW * Math.cos(turn);
      const pistonAt = pinAt + Math.sqrt(ROD ** 2 - (THROW * Math.sin(turn)) ** 2);
      const crown = pistonAt + CROWN;
      piston.setAttribute('transform', `translate(${side * pistonAt} 0)`);
      rod.setAttribute('x1', MIDDLE + side * pinAt);
      rod.setAttribute('x2', MIDDLE + side * pistonAt);
      pin.setAttribute('cx', MIDDLE + side * pinAt);
      spark.setAttribute('x', side > 0 ? MIDDLE + crown : MIDDLE - HEAD);
      spark.setAttribute('width', Math.max(0, HEAD - crown));
      spark.setAttribute('opacity', since < 180 ? (1 - since / 180) ** 1.5 : 0);
    }
    const firing = Math.floor(angle / 120) % 6;
    order.forEach((item, i) => item.classList.toggle('is-firing', i === firing));
  }

  function showSpeed() {
    const rpm = Number(slider.value);
    byId('engine-rpm').textContent = `${format(rpm)} rpm`;
    byId('engine-strokes').textContent = format((rpm / 60) * 3);
    slider.setAttribute('aria-valuetext', `${format(rpm)} rpm`);
  }

  let angle = 20;
  let onScreen = false;
  let frame = 0;
  let before = 0;

  function tick(now) {
    const seconds = Math.min(50, now - before) / 1000;
    before = now;
    angle = (angle + (Number(slider.value) / 60 / SLOWDOWN) * 360 * seconds) % CYCLE;
    draw(angle);
    frame = requestAnimationFrame(tick);
  }

  function update() {
    cancelAnimationFrame(frame);
    if (onScreen && motion.on) {
      before = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; update(); }).observe(drawing);
  slider.addEventListener('input', () => {
    showSpeed();
    if (!motion.on) { // with motion paused, the slider turns the engine by hand
      angle = (Number(slider.value) / 100) * 30 % CYCLE;
      draw(angle);
    }
  });
  showSpeed();
  draw(angle);
  motion.watch(update);
}
