// Starts the page: load the data, set up each section, and colour the page for the one on screen.

import { getCatalog } from './api.js';
import { initCompare } from './compare.js';
import { byId } from './dom.js';
import { initEngine } from './engine.js';
import { initBackdrop } from './backdrop.js';
import { initGarage } from './garage.js';
import { initIntro } from './intro.js';
import { initMotionButton } from './motion.js';
import { fadePaint } from './theme.js';
import { initTimeline } from './timeline.js';

const byKey = (list) => Object.fromEntries(list.map((item) => [item.id, item]));

async function start() {
  initMotionButton(byId('motion-toggle'));
  initBackdrop();
  let introDone = false;
  let afterIntro = () => {};
  initIntro(() => { introDone = true; afterIntro(); });

  let catalog;
  try {
    const data = await getCatalog();
    catalog = { generations: data.generations, paints: byKey(data.paints), wheels: byKey(data.wheels) };
  } catch (error) {
    byId('load-problem').textContent = error.message;
    byId('load-problem').hidden = false;
    byId('timeline').hidden = true;
    return;
  }

  // Whichever section crosses the middle of the screen decides the page colour.
  let active = 'timeline';
  const colourSource = {};
  const recolour = (id) => () => { if (active === id) fadePaint(colourSource[id].paint()); };

  colourSource.timeline = initTimeline(catalog, () => active === 'timeline');
  afterIntro = colourSource.timeline.open;
  if (introDone) afterIntro();
  colourSource.compare = initCompare(catalog, () => colourSource.compare && recolour('compare')());
  initEngine();
  colourSource.build = initGarage(catalog, () => colourSource.build && recolour('build')());
  colourSource.engine = colourSource.compare;

  const links = [...document.querySelectorAll('.top__nav a')];
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      active = entry.target.id;
      fadePaint(colourSource[active].paint());
      for (const link of links) {
        if (link.hash === `#${active}`) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      }
    }
  }, { rootMargin: '-50% 0px -50% 0px' });
  for (const id of Object.keys(colourSource)) observer.observe(byId(id));
}

start();
