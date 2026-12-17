// The looping film behind the whole page. It stays still while motion is paused,
// and the page falls back to plain colour if the film files are missing.

import { byId } from './dom.js';
import { motion } from './motion.js';

export function initBackdrop() {
  const video = byId('backdrop-video');
  const root = document.documentElement;

  const missing = () => {
    root.classList.remove('has-film');
    video.removeAttribute('src');
  };

  // A <source> that fails to load reports on itself, not on the video.
  const sources = [...video.querySelectorAll('source')];
  sources.at(-1)?.addEventListener('error', missing);
  video.addEventListener('error', missing);
  // The film may finish loading before this script runs.
  if (video.readyState >= 2) root.classList.add('has-film');
  else video.addEventListener('loadeddata', () => root.classList.add('has-film'), { once: true });

  motion.watch((on) => {
    if (on) video.play().catch(() => { /* the browser may refuse until the visitor interacts */ });
    else video.pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && motion.on) video.play().catch(() => {});
  });
}
