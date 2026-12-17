// The opening screen: a rev counter that starts the engine by itself.
// The needle follows the loudness of the real recording, so it rises when the engine fires.

import { byId, svg } from './dom.js';
import { motion } from './motion.js';

const SOUND = '/media/engine-start.m4a';
const SEEN = 'flyline-intro-seen';
const TOP_RPM = 10000;
const REDLINE = 9000;
const IDLE_RPM = 950;
const LONGEST = 7; // seconds of sound at most

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const angleOf = (rpm) => -135 + (270 * clamp(rpm, 0, TOP_RPM)) / TOP_RPM;
const at = (radius, degrees) => {
  const a = (degrees * Math.PI) / 180;
  return [radius * Math.sin(a), -radius * Math.cos(a)];
};

function drawGauge(gauge) {
  const [rx, ry] = at(93, angleOf(REDLINE));
  const [ex, ey] = at(93, angleOf(TOP_RPM));
  gauge.append(
    svg('circle', { class: 'gauge__face', r: 112 }),
    svg('path', { class: 'gauge__red', d: `M${rx} ${ry}A93 93 0 0 1 ${ex} ${ey}` }));
  for (let rpm = 0; rpm <= TOP_RPM; rpm += 250) {
    const major = rpm % 1000 === 0;
    const [x1, y1] = at(major ? 84 : 90, angleOf(rpm));
    const [x2, y2] = at(99, angleOf(rpm));
    gauge.append(svg('line', { class: major ? 'gauge__tick gauge__tick--major' : 'gauge__tick', x1, y1, x2, y2 }));
    if (major) {
      const [x, y] = at(70, angleOf(rpm));
      const label = svg('text', { class: 'gauge__number', x, y });
      label.textContent = rpm / 1000;
      gauge.append(label);
    }
  }
  const unit = svg('text', { class: 'gauge__unit', x: 0, y: 34 });
  unit.textContent = '1/min × 1000';
  const readout = svg('text', { class: 'gauge__readout', x: 0, y: 66 });
  const needle = svg('g', {},
    svg('path', { class: 'gauge__needle', d: 'M-3.5 16L-1.2 -92L1.2 -92L3.5 16Z' }),
    svg('circle', { class: 'gauge__hub', r: 10 }));
  gauge.append(unit, readout, needle);
  return (rpm) => {
    needle.setAttribute('transform', `rotate(${angleOf(rpm).toFixed(2)})`);
    readout.textContent = `${Math.round(rpm / 10) * 10}`;
  };
}

/** Loudness of the recording, one value per 40 ms, in decibels. */
function loudness(buffer) {
  const data = buffer.getChannelData(0);
  const step = Math.floor(buffer.sampleRate * .04);
  const levels = [];
  for (let i = 0; i < data.length; i += step) {
    let sum = 0;
    const end = Math.min(data.length, i + step);
    for (let j = i; j < end; j++) sum += data[j] * data[j];
    levels.push(10 * Math.log10(sum / (end - i) + 1e-10));
  }
  return levels;
}

/** Turn loudness into engine speed: quiet is cranking, the usual level is idle, the loudest moment is the flare. */
function rpmCurve(levels) {
  const sorted = [...levels].sort((a, b) => a - b);
  const idle = sorted[Math.floor(sorted.length * .4)];
  const peak = sorted.at(-1);
  return levels.map((level, i) => {
    if (level < -45) return 0;                                  // silence
    if (level < idle - 5) return 230 + 70 * Math.sin(i * 1.7); // starter motor turning the engine over
    return IDLE_RPM + clamp((level - idle) / Math.max(1, peak - idle), 0, 1) * 6800;
  });
}

/** Used when there is no recording: crank, catch, flare, settle. */
function scriptedRpm(seconds) {
  if (seconds < .8) return 200 + 90 * Math.sin(seconds * 40);
  if (seconds < 1.15) return 200 + (seconds - .8) / .35 * 3900;
  if (seconds < 2.4) return 4100 - (4100 - 1250) * (1 - (1 - (seconds - 1.15) / 1.25) ** 3);
  return 1250 - Math.min(300, (seconds - 2.4) * 300) + 25 * Math.sin(seconds * 30);
}

export function initIntro(onDone) {
  const intro = byId('intro');
  const blocked = [...document.querySelectorAll('body > :not(#intro):not(.backdrop)')];
  const setNeedle = drawGauge(byId('intro-gauge'));
  setNeedle(0);

  let seen = false;
  try { seen = sessionStorage.getItem(SEEN) === '1'; } catch { /* private window */ }
  const forced = new URLSearchParams(location.search).has('intro');

  // Browsers keep sound off until the visitor clicks or presses a key on the page.
  // The engine starts by itself either way; a click while it runs turns the sound on.
  const context = !(seen && !forced) && window.AudioContext ? new AudioContext() : null;
  let buffer = null;
  let curve = null;
  let length = 3.2;
  let started = 0;
  let playing = false;
  const elapsed = () => performance.now() / 1000 - started;

  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    try { sessionStorage.setItem(SEEN, '1'); } catch { /* private window */ }
    for (const element of blocked) element.inert = false;
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('pointerdown', turnSoundOn, true);
    document.removeEventListener('keydown', turnSoundOn, true);
    setTimeout(() => context?.close(), 1500); // let the last of the sound fade out
    intro.classList.add('is-leaving');
    const finish = () => {
      const wasInside = intro.contains(document.activeElement) || document.activeElement === document.body;
      intro.remove();
      if (wasInside) byId('page-title').focus({ preventScroll: true });
      onDone();
    };
    if (!motion.on) finish();
    else intro.addEventListener('animationend', finish, { once: true });
  }
  const onKey = (event) => { if (event.key === 'Escape') close(); };

  if (seen && !forced) return close();

  for (const element of blocked) element.inert = true;
  document.addEventListener('keydown', onKey);
  byId('intro-skip').addEventListener('click', close);
  byId('intro-skip').focus();

  /** Play the recording from `offset` seconds, so sound joins the needle where it already is. */
  function playFrom(offset) {
    if (!buffer || playing || closed || context.state !== 'running') return;
    const remaining = length - offset;
    if (remaining < .4) return;
    playing = true;
    const source = context.createBufferSource();
    const volume = context.createGain();
    source.buffer = buffer;
    source.connect(volume).connect(context.destination);
    const end = context.currentTime + remaining;
    volume.gain.setValueAtTime(.9, Math.max(context.currentTime, end - .8));
    volume.gain.linearRampToValueAtTime(0, end);
    source.start(0, offset);
    intro.classList.add('has-sound');
  }

  async function turnSoundOn(event) {
    if (event.key === 'Escape' || !context) return;
    await context.resume().catch(() => {});
    playFrom(elapsed());
  }

  async function prepare() {
    try {
      const response = await fetch(SOUND);
      if (!response.ok || !context) return;
      buffer = await context.decodeAudioData(await response.arrayBuffer());
      curve = rpmCurve(loudness(buffer));
      length = Math.min(buffer.duration, LONGEST);
    } catch {
      buffer = null; // no recording or no sound support: the needle runs on its own
    }
  }

  async function run() {
    // Wait for the recording, but never longer than a moment.
    await Promise.race([prepare(), new Promise((done) => setTimeout(done, 1500))]);
    if (closed) return;
    started = performance.now() / 1000;
    intro.classList.add('is-running');
    byId('intro-status').textContent = 'Engine running';

    if (context) {
      // Resolves at once where sound is allowed; otherwise stays waiting until the visitor clicks.
      await Promise.race([context.resume().catch(() => {}), new Promise((done) => setTimeout(done, 150))]);
      playFrom(elapsed());
      document.addEventListener('pointerdown', turnSoundOn, true);
      document.addEventListener('keydown', turnSoundOn, true);
    }

    const rpmAt = (seconds) => (curve ? curve[Math.min(curve.length - 1, Math.floor(seconds / .04))] ?? IDLE_RPM : scriptedRpm(seconds));
    const leaveAt = Math.max(2, length - .9);
    setTimeout(close, (length + 1.5) * 1000); // never leave the visitor waiting
    let shown = 0;
    const tick = () => {
      const seconds = elapsed();
      const target = rpmAt(seconds);
      shown += (target - shown) * (target > shown ? .35 : .12); // needles rise fast and fall slowly
      setNeedle(shown);
      if (seconds >= leaveAt) close();
      if (!closed) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  setTimeout(run, 700); // a moment for the page and film to appear behind the glass
}