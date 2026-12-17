// One switch for all movement. It starts from the visitor's system setting
// and remembers the choice made with the header button.

const KEY = 'flyline-motion';
const system = matchMedia('(prefers-reduced-motion: reduce)');
const listeners = new Set();

function saved() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

export const motion = {
  on: saved() ? saved() === 'on' : !system.matches,

  set(on) {
    this.on = on;
    for (const listener of listeners) listener(on);
  },

  /** Run now and again whenever motion is paused or resumed. */
  watch(listener) {
    listeners.add(listener);
    listener(this.on);
  },
};

system.addEventListener('change', () => {
  if (!saved()) motion.set(!system.matches);
});

export function initMotionButton(button) {
  motion.watch((on) => { button.textContent = on ? 'Pause motion' : 'Resume motion'; });
  button.addEventListener('click', () => {
    motion.set(!motion.on);
    try { localStorage.setItem(KEY, motion.on ? 'on' : 'off'); } catch { /* private window: choice lasts for this visit */ }
  });
}
