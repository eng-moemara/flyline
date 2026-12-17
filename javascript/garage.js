// Build a car, save it with Python, and list the saved cars.

import { getBuilds, removeBuild, saveBuild } from './api.js';
import { PROFILES } from './car/profiles.js';
import { createCar } from './car/draw.js';
import { byId, h, svg } from './dom.js';
import { motion } from './motion.js';
import { toLab } from './theme.js';

const CENTRE = 2260;

/** A finished car inside an <svg>, facing right like everywhere else on the page. */
function parkedCar(drawing) {
  const layer = svg('g');
  const shadow = svg('ellipse', { cx: CENTRE, cy: 6, ry: 40, fill: '#000', 'fill-opacity': .45 });
  drawing.append(shadow, layer);
  const car = createCar(layer);
  return {
    show(generation, paint, wheels) {
      const p = PROFILES[generation.id];
      car.shape(p);
      car.rims({ [generation.id]: 1 });
      car.paint(paint.hex);
      car.metal(wheels.hex);
      shadow.setAttribute('rx', p.length * .49);
      layer.setAttribute('transform', `translate(${CENTRE + p.length / 2} 0) scale(-1 1)`);
    },
  };
}

export function initGarage({ generations, paints, wheels }, onChange) {
  const form = byId('build-form');
  const status = byId('build-status');
  const list = byId('garage');
  const preview = parkedCar(byId('build-car'));
  const cars = Object.fromEntries(generations.map((car) => [car.id, car]));

  function addChoices(container, name, options, selected) {
    for (const option of options) {
      const input = h('input', { type: 'radio', name, value: option.id, defaultChecked: option.id === selected });
      const label = h('label', {}, input, h('span', { textContent: option.name }));
      if (name === 'paint') label.style.setProperty('--chip', option.hex);
      container.append(label);
    }
  }
  addChoices(byId('build-generation'), 'generation', generations, '993');
  addChoices(byId('build-paint'), 'paint', Object.values(paints), 'riviera-blue');
  addChoices(byId('build-wheels'), 'wheels', Object.values(wheels), 'silver');

  const chosen = () => Object.fromEntries(new FormData(form));

  function showPreview() {
    const build = chosen();
    preview.show(cars[build.generation], paints[build.paint], wheels[build.wheels]);
    byId('build-car').setAttribute('aria-label',
      `Your ${cars[build.generation].name} in ${paints[build.paint].name} with ${wheels[build.wheels].name.toLowerCase()} wheels`);
    onChange();
  }

  function garageItem(build) {
    const car = cars[build.generation];
    const drawing = svg('svg', { viewBox: '-60 -1400 4640 1480', 'aria-hidden': 'true' });
    parkedCar(drawing).show(car, paints[build.paint], wheels[build.wheels]);

    const open = h('button', { type: 'button', textContent: 'Open' });
    open.setAttribute('aria-label', `Open ${build.name}`);
    open.addEventListener('click', () => {
      for (const key of ['generation', 'paint', 'wheels']) form.elements[key].value = build[key];
      form.elements.name.value = build.name;
      showPreview();
      status.textContent = `${build.name} is open. Saving adds a new car.`;
      byId('build').scrollIntoView({ behavior: motion.on ? 'smooth' : 'instant' });
      form.elements.generation[generations.indexOf(car)].focus({ preventScroll: true });
    });

    const remove = h('button', { type: 'button', textContent: 'Remove' });
    remove.setAttribute('aria-label', `Remove ${build.name}`);
    remove.addEventListener('click', async () => {
      remove.disabled = true;
      try {
        await removeBuild(build.id);
        status.textContent = `${build.name} was removed.`;
        await refresh();
        byId('garage-title').focus({ preventScroll: true });
      } catch (error) {
        remove.disabled = false;
        status.textContent = error.message;
      }
    });

    return h('li', {}, drawing,
      h('p', { className: 'garage__name', textContent: build.name }),
      h('p', { className: 'garage__detail', textContent: `${car.name}, ${paints[build.paint].name}, ${wheels[build.wheels].name.toLowerCase()} wheels` }),
      h('div', { className: 'garage__actions' }, open, remove));
  }

  async function refresh() {
    const builds = await getBuilds();
    list.replaceChildren(...builds.map(garageItem));
    byId('garage-empty').hidden = builds.length > 0;
  }

  form.addEventListener('change', (event) => {
    if (event.target.type === 'radio') showPreview();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.submitter || form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      const build = await saveBuild(chosen());
      form.elements.name.value = '';
      status.textContent = `${build.name} is saved in the garage.`;
      await refresh();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  showPreview();
  refresh().catch((error) => { status.textContent = error.message; });

  return { paint: () => toLab(paints[chosen().paint].hex) };
}
