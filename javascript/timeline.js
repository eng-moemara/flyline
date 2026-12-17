// The pinned timeline. Scroll position picks a point between two generations,
// and the car, page colour, type code and dimension lines are drawn for that point.
//
// Step 0 is the opening, steps 1 to 8 are the generations, step 9 shows all eight lines.

import { blend, ORDER, PROFILES } from './car/profiles.js';
import { createCar, flyline } from './car/draw.js';
import { byId, format, h, svg } from './dom.js';
import { motion } from './motion.js';
import { labToCss, mixLab, setPaint, toLab } from './theme.js';

const LAST = ORDER.length + 1;
const CENTRE = 2260;      // middle of the drawing, in mm
const VIEW_LEFT = -60;
const VIEW_WIDTH = 4640;
const NEUTRAL = toLab('#8f979d');

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const smooth = (t) => t * t * (3 - 2 * t);

export function initTimeline({ generations, paints }, isOnScreen) {
  const section = byId('timeline');
  const scene = byId('scene');
  const code = byId('stage-code');
  const colours = generations.map((car) => toLab(paints[car.paint].hex));

  // --- text panels and year buttons -------------------------------------

  const finale = document.querySelector('.panel--finale');
  for (const [i, car] of generations.entries()) {
    const spec = (label, value) => h('div', {}, h('dt', { textContent: label }), h('dd', { textContent: value }));
    const panel = h('article', { className: 'panel' },
      h('h2', { textContent: car.name }),
      h('p', { className: 'panel__years', textContent: car.years }),
      h('p', { className: 'panel__story', textContent: car.story }),
      h('div', { className: 'panel__data' },
        h('dl', { className: 'panel__specs' },
          spec('Flat-six', car.engine),
          spec('Power', `${car.power_ps} PS`),
          spec('0 to 100 km/h', `${car.zero_to_100_s.toFixed(1)} s`),
          spec('Top speed', `${car.top_speed_kmh} km/h`)),
        h('p', { className: 'panel__caption', textContent: `Figures for the ${car.model}. Shown in ${paints[car.paint].name}.` })));
    panel.dataset.step = i + 1;
    finale.before(panel);
  }
  const panels = [...document.querySelectorAll('.panel')];

  const years = byId('years');
  const firstYear = generations[0].shown;
  const span = generations.at(-1).shown - firstYear;
  const positions = generations.map((car) => ((car.shown - firstYear) / span) * 100);
  const buttons = generations.map((car, i) => {
    const button = h('button', { type: 'button', textContent: car.shown });
    button.setAttribute('aria-label', `${car.shown}, ${car.name}`);
    button.addEventListener('click', () => goTo(i + 1));
    const item = h('li', {}, button);
    item.style.setProperty('--at', `${positions[i]}%`);
    years.append(item);
    return button;
  });

  // --- drawing ------------------------------------------------------------

  // Cars are drawn facing left; the scene mirrors them so they drive towards the newer years.
  const shadowPaint = svg('radialGradient', { id: 'scene-shadow' },
    svg('stop', { offset: 0, 'stop-color': '#000', 'stop-opacity': .75 }),
    svg('stop', { offset: .7, 'stop-color': '#000', 'stop-opacity': .4 }),
    svg('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': 0 }));
  const shadow = svg('ellipse', { cx: CENTRE, cy: 6, ry: 62, fill: 'url(#scene-shadow)' });
  const mirrored = svg('g');
  const lines = svg('g', { fill: 'none', 'stroke-width': 13, 'stroke-linecap': 'round' });
  // A faint mirror image on the floor, fading out below the tyres.
  mirrored.id = 'scene-car';
  const fade = svg('linearGradient', { id: 'scene-fade-paint', gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: 0, y2: -560 },
    svg('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': .42 }),
    svg('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 0 }));
  const fadeMask = svg('mask', { id: 'scene-fade', maskUnits: 'userSpaceOnUse', x: -400, y: -1600, width: 5600, height: 1800 },
    svg('rect', { x: -400, y: -1600, width: 5600, height: 1800, fill: 'url(#scene-fade-paint)' }));
  const reflection = svg('g', { transform: 'scale(1 -1)' }, svg('use', { href: '#scene-car', mask: 'url(#scene-fade)' }));
  const carLayer = svg('g', { class: 'scene__car' }, reflection, shadow, mirrored);
  const openingLine = svg('path', { class: 'scene__line', pathLength: 1, d: flyline(PROFILES.original) });
  const openingLayer = svg('g', {}, openingLine);
  scene.append(svg('defs', {}, shadowPaint, fade, fadeMask), carLayer, lines, openingLayer);

  const car = createCar(mirrored);
  car.metal('#c9cdd1');

  const mirrorAt = (nose) => `translate(${nose} 0) scale(-1 1)`;
  openingLayer.setAttribute('transform', mirrorAt(CENTRE + PROFILES.original.length / 2));

  // All eight rooflines, parked on the same front axle.
  const sharedNose = CENTRE + PROFILES['992'].length / 2;
  const rooflines = ORDER.map((id, i) => {
    const p = PROFILES[id];
    const wheel = (x, radius) => svg('circle', { cx: x, cy: -radius, r: radius, 'stroke-width': 7 });
    const line = svg('g', {
      stroke: labToCss([Math.max(.68, colours[i][0]), colours[i][1], colours[i][2]]),
      transform: mirrorAt(sharedNose - PROFILES['992'].front + p.front),
    }, svg('path', { d: flyline(p) }), wheel(p.front, p.tyre[0]), wheel(p.front + p.wheelbase, p.tyre[1]));
    lines.append(line);
    return line;
  });

  const lengthLine = byId('dimension-length');
  const wheelbaseLine = byId('dimension-wheelbase');
  const place = (element, from, to, text) => {
    element.style.left = `${((from - VIEW_LEFT) / VIEW_WIDTH) * 100}%`;
    element.style.width = `${((to - from) / VIEW_WIDTH) * 100}%`;
    element.firstElementChild.textContent = text;
  };

  let activeStep = -1;
  let drawnAt = null;

  function draw(position) {
    if (position === drawnAt) return;
    drawnAt = position;

    // Hold each car still for part of the scroll, then change shape in between.
    const step = Math.min(LAST - 1, Math.floor(position));
    const t = smooth(clamp((position - step - .22) / .56, 0, 1));
    const from = clamp(step - 1, 0, ORDER.length - 1);
    const to = clamp(step, 0, ORDER.length - 1);
    const toLines = step === LAST - 1 ? t : 0;
    const fromOpening = step === 0 ? t : 1;

    const profile = blend(PROFILES[ORDER[from]], PROFILES[ORDER[to]], t);
    const nose = CENTRE + profile.length / 2;
    car.shape(profile);
    car.rims(from === to ? { [ORDER[from]]: 1 } : { [ORDER[from]]: 1 - t, [ORDER[to]]: t });
    if (motion.on) car.roll(position * 5200);
    mirrored.setAttribute('transform', mirrorAt(nose));
    shadow.setAttribute('rx', profile.length * .53);
    carLayer.setAttribute('opacity', clamp(1 - toLines * 1.6, 0, 1));
    carLayer.setAttribute('visibility', toLines > .63 ? 'hidden' : 'visible');
    rooflines.forEach((line, i) => line.setAttribute('opacity', clamp(toLines * 2.4 - i * .18, 0, 1)));

    const paint = mixLab(colours[from], colours[to], t);
    car.paint(labToCss(paint));
    const pagePaint = mixLab(paint, NEUTRAL, toLines);
    if (isOnScreen()) setPaint(pagePaint);
    draw.paint = pagePaint;

    const visible = toLines ? 1 - toLines : 1;
    place(lengthLine, nose - profile.length, nose, `${format(profile.length)} mm long`);
    const axle = nose - profile.front;
    place(wheelbaseLine, axle - profile.wheelbase, axle, `${format(profile.wheelbase)} mm between the axles`);
    lengthLine.style.opacity = wheelbaseLine.style.opacity = visible;

    const shownCar = generations[t < .5 ? from : to];
    if (code.textContent !== shownCar.code) code.textContent = shownCar.code;
    const growth = (profile.length - PROFILES.original.length) / (PROFILES['992'].length - PROFILES.original.length);
    code.style.fontStretch = `${(88 + 37 * growth).toFixed(1)}%`;
    const dip = from === to ? 1 : Math.abs(t * 2 - 1); // fades out while the code changes
    code.style.opacity = fromOpening * dip * visible;

    const done = positions[from] + (positions[to] - positions[from]) * t;
    years.parentElement.style.setProperty('--done', `${done}%`);
    activate(Math.round(position));
  }

  function activate(step) {
    if (step === activeStep) return;
    activeStep = step;
    section.firstElementChild.classList.toggle('is-hero', step === 0);
    for (const panel of panels) {
      const active = Number(panel.dataset.step) === step;
      panel.classList.toggle('is-active', active);
      if (panel.classList.contains('panel--hero')) panel.inert = !active;
    }
    buttons.forEach((button, i) => {
      if (i + 1 === step) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
  }

  // --- scrolling ------------------------------------------------------------

  const travel = () => section.offsetHeight - innerHeight;
  const target = () => clamp((scrollY - section.offsetTop) / travel(), 0, 1) * LAST;

  function goTo(step) {
    scrollTo({ top: section.offsetTop + (step / LAST) * travel(), behavior: motion.on ? 'smooth' : 'instant' });
  }

  let position = target();
  let frame = 0;
  let before = 0;

  // The car trails the scroll position slightly, so it moves with some weight.
  function tick(now) {
    const goal = target();
    const elapsed = Math.min(64, now - before);
    before = now;
    position += (goal - position) * (1 - Math.exp(-elapsed / 110));
    if (Math.abs(goal - position) < .0005) position = goal;
    draw(position);
    frame = position === goal ? 0 : requestAnimationFrame(tick);
  }

  function update() {
    if (!motion.on) {
      cancelAnimationFrame(frame);
      frame = 0;
      position = Math.round(target());
      draw(position);
    } else if (!frame) {
      before = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  byId('start').addEventListener('click', () => goTo(1));
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  draw(motion.on ? position : Math.round(position));
  motion.watch(update);

  /** The roofline draws itself, then the car lights up. Runs once, after the opening screen. */
  function open() {
    if (!motion.on || target() > .2) return;
    scene.classList.add('is-opening');
    openingLine.addEventListener('animationend', () => scene.classList.remove('is-opening'), { once: true });
    addEventListener('scroll', () => scene.classList.remove('is-opening'), { once: true, passive: true });
  }

  return { paint: () => draw.paint, open };
}
