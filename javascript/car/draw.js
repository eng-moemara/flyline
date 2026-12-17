// Draws a 911 as SVG from a profile. One set of elements is created, then only updated,
// so the car can change shape on every frame.

import { ORDER } from './profiles.js';
import { RIMS } from './rims.js';

const SVG = 'http://www.w3.org/2000/svg';
const n = (value) => Math.round(value * 10) / 10;
const xy = ([x, y]) => `${n(x)} ${n(-y)}`; // heights go up, SVG goes down

/** Smooth curve through points. `round` sets how soft each corner is. */
export function curve(points, round, closed = false, start = 'M') {
  const count = points.length;
  const at = (i) => (closed ? points[(i + count) % count] : points[Math.max(0, Math.min(count - 1, i))]);
  const softness = (i) => (round ? round[(i + count) % count] : 1);
  const handle = (i, length, sign) => {
    const [ax, ay] = at(i - 1);
    const [bx, by] = at(i + 1);
    const size = Math.hypot(bx - ax, by - ay) || 1;
    const reach = (sign * softness(i) * length) / 3 / size;
    const [x, y] = at(i);
    return [x + (bx - ax) * reach, y + (by - ay) * reach];
  };
  let d = `${start}${xy(points[0])}`;
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const from = at(i);
    const to = at(i + 1);
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    d += `C${xy(handle(i, length, 1))} ${xy(handle(i + 1, length, -1))} ${xy(to)}`;
  }
  return closed ? `${d}Z` : d;
}

const polygon = (points) => `M${points.map(xy).join('L')}Z`;

/** The closed body shape, with both wheel arches cut out. */
export function bodyPath(p) {
  const rear = p.front + p.wheelbase;
  const [floorFront, floorSill, floorRear] = p.floor;
  const arch = (tyre) => tyre + p.gap;
  const reach = (tyre, floor) => Math.sqrt(Math.max(0, arch(tyre) ** 2 - (tyre - floor) ** 2));
  const [tf, tr] = p.tyre;
  const over = (tyre, x, y) => `A${n(arch(tyre))} ${n(arch(tyre))} 0 ${y < tyre ? 1 : 0} 0 ${xy([x, y])}`;
  return (
    `M${xy([p.front - reach(tf, floorFront), floorFront])}` +
    curve(p.outline, p.round, false, 'L') +
    `L${xy([rear + reach(tr, floorRear), floorRear])}` +
    over(tr, rear - reach(tr, floorSill), floorSill) +
    `L${xy([p.front + reach(tf, floorSill), floorSill])}` +
    over(tf, p.front - reach(tf, floorFront), floorFront) +
    'Z'
  );
}

/** The roofline from the lamp to the tail: the line all eight cars share. */
export const flyline = (p) => curve(p.outline.slice(6, 24), p.round.slice(6, 24));

/** Where the light catches the side of the car, from lamp to tail. */
function shoulder(p) {
  const o = p.outline;
  const below = ([x, y], drop) => [x, y - drop];
  const belt = p.glass[8];
  const rear = p.front + p.wheelbase;
  return [
    below(o[7], 34), below(o[8], 34), below(o[9], 34),
    [o[11][0], o[11][1] - 58], [belt[0] - 400, belt[1] - 36], [belt[0] + 100, belt[1] - 36],
    [rear - 120, p.haunch - 24], below(o[20], 46 + (o[20][0] - rear > 600 ? 10 : 0)), below(o[21], 40), [o[22][0] - 50, o[22][1] - 34],
  ];
}

const TEMPLATE = `
<defs>
  <linearGradient id="ID-light" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-1320" y2="-180">
    <stop offset="0" stop-color="#fff" stop-opacity=".7"/>
    <stop offset=".06" stop-color="#fff" stop-opacity=".22"/>
    <stop offset=".2" stop-color="#fff" stop-opacity=".03"/>
    <stop offset=".34" stop-color="#fff" stop-opacity=".3"/>
    <stop offset=".4" stop-color="#fff" stop-opacity=".12"/>
    <stop offset=".51" stop-color="#fff" stop-opacity=".07"/>
    <stop offset=".525" stop-color="#000" stop-opacity=".34"/>
    <stop offset=".64" stop-color="#000" stop-opacity=".16"/>
    <stop offset=".78" stop-color="#000" stop-opacity=".38"/>
    <stop offset=".9" stop-color="#000" stop-opacity=".2"/>
    <stop offset="1" stop-color="#000" stop-opacity=".7"/>
  </linearGradient>
  <linearGradient id="ID-ends" gradientUnits="userSpaceOnUse" x1="0" x2="4500">
    <stop offset="0" stop-color="#000" stop-opacity=".42"/>
    <stop offset=".09" stop-color="#000" stop-opacity="0"/>
    <stop offset=".87" stop-color="#000" stop-opacity="0"/>
    <stop offset="1" stop-color="#000" stop-opacity=".46"/>
  </linearGradient>
  <linearGradient id="ID-window" gradientUnits="userSpaceOnUse" x1="1900" x2="2300" y1="-1260" y2="-880">
    <stop offset="0" stop-color="#8fa3ad"/>
    <stop offset=".42" stop-color="#2c363c"/>
    <stop offset="1" stop-color="#0d1114"/>
  </linearGradient>
  <linearGradient id="ID-metal" x1="0" x2="1" y1="0" y2="1">
    <stop class="ID-m1" offset="0"/><stop class="ID-m2" offset=".5"/><stop class="ID-m3" offset="1"/>
  </linearGradient>
  <linearGradient id="ID-chrome" x1="0" x2="0" y1="0" y2="1">
    <stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#aab3b9"/><stop offset=".55" stop-color="#4b5257"/><stop offset="1" stop-color="#cfd6da"/>
  </linearGradient>
  <radialGradient id="ID-lamp" cx=".35" cy=".3" r=".8">
    <stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#cfd9de"/><stop offset=".75" stop-color="#808d94"/><stop offset="1" stop-color="#3f494e"/>
  </radialGradient>
  <linearGradient id="ID-tail" x1="0" x2="0" y1="0" y2="1">
    <stop offset="0" stop-color="#ff5a4e"/><stop offset=".35" stop-color="#d3131d"/><stop offset="1" stop-color="#7c0a10"/>
  </linearGradient>
  <radialGradient id="ID-tyre">
    <stop offset=".62" stop-color="#26292c"/><stop offset=".8" stop-color="#16181a"/><stop offset="1" stop-color="#0c0d0e"/>
  </radialGradient>
  <radialGradient id="ID-disc">
    <stop offset=".45" stop-color="#3b4045"/><stop offset=".55" stop-color="#8d959b"/><stop offset=".9" stop-color="#6b7379"/><stop offset="1" stop-color="#3d4247"/>
  </radialGradient>
  <radialGradient id="ID-contact">
    <stop offset="0" stop-color="#000" stop-opacity=".85"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="ID-sheen" x1="0" x2="1" y1="0" y2="0">
    <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <clipPath id="ID-clip"><path data-part="clip"/></clipPath>
  <clipPath id="ID-glassclip"><path data-part="glassClip"/></clipPath>
  <filter id="ID-soft" x="-10%" y="-60%" width="120%" height="220%"><feGaussianBlur stdDeviation="16"/></filter>
</defs>
<g data-part="car">
  <path data-part="contact" fill="url(#ID-contact)"/>
  <path data-part="wells" fill="#060708"/>
  <g data-part="wheels"></g>
  <path data-part="body"/>
  <g clip-path="url(#ID-clip)">
    <path data-part="shade" fill="url(#ID-light)"/>
    <path data-part="ends" fill="url(#ID-ends)"/>
    <path data-part="highlight" fill="none" stroke="#fff" stroke-width="44" stroke-opacity=".5" stroke-linecap="round" filter="url(#ID-soft)"/>
    <path data-part="crease" fill="none" stroke="#fff" stroke-width="7" stroke-opacity=".4" stroke-linecap="round"/>
    <path data-part="lips" fill="none" stroke="#fff" stroke-width="14" stroke-opacity=".28"/>
    <path data-part="specular" fill="none" stroke="url(#ID-sheen)" stroke-width="16" stroke-linecap="round" stroke-opacity=".75"/>
    <path data-part="haunchShine" fill="none" stroke="url(#ID-sheen)" stroke-width="12" stroke-linecap="round" stroke-opacity=".45"/>
    <path data-part="rearGlass" fill="none" stroke="#11171a" stroke-width="52"/>
    <path data-part="screen" fill="#1b2429"/>
    <path data-part="sill" fill="none" stroke="#0a0b0c" stroke-width="62"/>
    <path data-part="sillChrome" fill="none" stroke="#d5dbdf" stroke-width="14"/>
    <path data-part="bumperChrome" fill="none" stroke="url(#ID-chrome)" stroke-width="40"/>
    <path data-part="bumperRubber" fill="none" stroke="#111314" stroke-width="46"/>
    <path data-part="bellows" fill="#111314"/>
    <path data-part="ribs" fill="none" stroke="#3a3e41" stroke-width="9"/>
    <path data-part="skirt" fill="none" stroke="#0d0f10" stroke-width="56"/>
    <path data-part="intake" fill="#0b0d0e"/>
    <path data-part="indicator" fill="#f08a1d" stroke="#f08a1d" stroke-width="12" stroke-linejoin="round"/>
    <path data-part="tail" fill="url(#ID-tail)" stroke="#7c0a10" stroke-width="8" stroke-linejoin="round"/>
  </g>
  <path data-part="glass" fill="url(#ID-window)" stroke="#0b0d0e" stroke-width="16"/>
  <g clip-path="url(#ID-glassclip)">
    <path data-part="glare" fill="#fff" fill-opacity=".13"/>
    <path data-part="glareThin" fill="#fff" fill-opacity=".08"/>
    <path data-part="seats" fill="#050607" fill-opacity=".55"/>
  </g>
  <path data-part="trim" fill="none" stroke="#e3e8eb" stroke-width="9"/>
  <path data-part="pillar" fill="none" stroke="#0b0d0e"/>
  <path data-part="door" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="8"/>
  <path data-part="handle" fill="none" stroke-linecap="round" stroke-width="22"/>
  <ellipse data-part="lampRing"/>
  <ellipse data-part="lamp" fill="url(#ID-lamp)"/>
  <ellipse data-part="lampCore" fill="#fff" fill-opacity=".85" stroke="#59656b" stroke-width="7"/>
  <path data-part="mirrorStem" fill="none" stroke="#101213" stroke-width="22"/>
  <ellipse data-part="mirror"/>
  <path data-part="rimlight" fill="none" stroke="#fff" stroke-width="9" stroke-opacity=".75" stroke-linecap="round"/>
</g>`;

const WHEEL = `
  <circle r="1" data-wheel="tyre" fill="url(#ID-tyre)"/>
  <circle r="1" data-wheel="sidewall" fill="none" stroke="#33373a" stroke-width="6" stroke-opacity=".8"/>
  <g data-wheel="rim">
    <circle r="100" fill="#0b0c0d"/>
    <circle r="82" fill="url(#ID-disc)"/>
    <circle r="40" fill="#1d2023"/><circle r="40" fill="none" stroke="#5b6166" stroke-width="3"/>
    <path data-wheel="caliper" d="M-58 -58A82 82 0 0 1 -14 -81L-12 -58A60 60 0 0 0 -42 -42Z" fill="#26292c" stroke="#3c4145" stroke-width="3"/>
    <g data-wheel="spokes"></g>
    <circle r="96" fill="none" stroke="url(#ID-metal)" stroke-width="8"/>
  </g>`;

let instances = 0;

/** Scale a hex colour towards black (amount < 1) or white (amount > 1). */
function shade(hex, amount) {
  const value = parseInt(hex.slice(1), 16);
  const channels = [value >> 16, (value >> 8) & 255, value & 255];
  const mixed = channels.map((c) => Math.round(amount < 1 ? c * amount : c + (255 - c) * (amount - 1)));
  return `rgb(${mixed.join(' ')})`;
}

/**
 * Put a car inside an <svg> or <g>. Returns functions to change it.
 *   shape(profile)          new outline
 *   paint(colour)           any CSS colour
 *   rims({ '993': 1 })      how visible each wheel design is, 0 to 1
 *   metal('#c9cdd1')        wheel finish
 *   roll(millimetres)       turn the wheels as if the car had driven this far
 */
export function createCar(parent) {
  const id = `car${instances++}`;
  const root = document.createElementNS(SVG, 'g');
  root.innerHTML = TEMPLATE.replaceAll('ID-', `${id}-`);
  parent.append(root);

  const part = Object.fromEntries([...root.querySelectorAll('[data-part]')].map((el) => [el.dataset.part, el]));
  const set = (name, attributes) => {
    for (const [key, value] of Object.entries(attributes)) part[name].setAttribute(key, value);
  };

  const wheels = [0, 1].map(() => {
    const wheel = document.createElementNS(SVG, 'g');
    wheel.innerHTML = WHEEL.replaceAll('ID-', `${id}-`);
    part.wheels.append(wheel);
    const find = (name) => wheel.querySelector(`[data-wheel="${name}"]`);
    const spokes = find('spokes');
    const designs = {};
    for (const key of ORDER) {
      const design = document.createElementNS(SVG, 'g');
      design.innerHTML = RIMS[key].replaceAll('ID-', `${id}-`);
      design.setAttribute('display', 'none');
      spokes.append(design);
      designs[key] = design;
    }
    return { wheel, tyre: find('tyre'), sidewall: find('sidewall'), rim: find('rim'), caliper: find('caliper'), spokes, designs };
  });

  let radii = [320, 320];
  let bodyMirror = 0;
  let colour = '#888';

  function shape(p) {
    const body = bodyPath(p);
    const o = p.outline;
    const rear = p.front + p.wheelbase;
    const centres = [p.front, rear];
    radii = p.tyre;
    bodyMirror = p.bodyMirror;

    for (const name of ['clip', 'body', 'shade', 'ends']) set(name, { d: body });
    set('wells', {
      d: centres.map((x, i) => {
        const r = p.tyre[i] + p.gap + 6;
        return `M${xy([x - r, 250])}L${xy([x - r, p.tyre[i]])}A${n(r)} ${n(r)} 0 0 1 ${xy([x + r, p.tyre[i]])}L${xy([x + r, 250])}Z`;
      }).join(''),
    });

    const light = shoulder(p);
    set('highlight', { d: curve(light) });
    set('crease', { d: curve(light.slice(5, 10)) });
    set('lips', {
      d: centres.map((x, i) => {
        const r = p.tyre[i] + p.gap + 8;
        return `M${xy([x - r, p.tyre[i]])}A${n(r)} ${n(r)} 0 0 1 ${xy([x + r, p.tyre[i]])}`;
      }).join(''),
    });

    // Windscreen and rear window only show as thin slivers from the side.
    const pillarFoot = [o[11][0] + (p.glass[0][0] - o[11][0]) * .62, o[11][1] - 22];
    const pillarTop = [o[13][0] + 62, o[13][1] - 30];
    set('screen', { d: `${curve([[o[11][0] + 14, o[11][1] - 20], o[12], o[13]], [0, 1, 0])}L${xy(pillarTop)}L${xy(pillarFoot)}Z` });
    set('rearGlass', { d: curve(o.slice(16, 20)), 'stroke-width': 46 });

    const sill = [[p.front + p.tyre[0], p.floor[1] + 18], [rear - p.tyre[1], p.floor[1] + 18]];
    set('sill', { d: `M${xy(sill[0])}L${xy(sill[1])}` });
    set('sillChrome', { d: `M${xy([sill[0][0], sill[0][1] + 42])}L${xy([sill[1][0], sill[1][1] + 42])}`, opacity: p.chrome });

    const strip = (dy) => {
      const frontEnd = p.front - p.tyre[0] - p.gap;
      const rearStart = rear + p.tyre[1] + p.gap;
      return `M${xy([o[2][0] - 20, o[3][1] - 50 + dy])}L${xy([frontEnd, o[3][1] - 46 + dy])}` +
        `M${xy([rearStart, o[25][1] + 30 + dy])}L${xy([p.length + 20, o[25][1] + 34 + dy])}`;
    };
    set('bumperChrome', { d: strip(0), opacity: p.chrome });
    set('bumperRubber', { d: strip(-12), opacity: p.rubber, 'stroke-width': 20 + 34 * p.bellows });

    const blockFront = p.front - p.tyre[0] - p.gap - 150;
    const blockRear = rear + p.tyre[1] + p.gap + 330;
    const block = (x) => polygon([[x, o[3][1] + 62], [x + 130, o[3][1] + 62], [x + 130, o[3][1] - 80], [x, o[3][1] - 80]]);
    set('bellows', { d: block(blockFront) + block(blockRear), opacity: p.bellows });
    set('ribs', {
      d: [blockFront, blockRear].flatMap((x) => [30, 62, 94].map((dx) => `M${xy([x + dx, o[3][1] + 62])}L${xy([x + dx, o[3][1] - 80])}`)).join(''),
      opacity: p.bellows,
    });

    // Dark lower trim and the front intake arrived with the smooth bumpers.
    const modern = 1 - Math.max(p.chrome, p.bellows);
    set('skirt', {
      d: `M${xy([0, p.floor[0] - 4])}L${xy([p.front, p.floor[0] - 4])}M${xy([rear, p.floor[2] + 10])}L${xy([p.length, p.floor[2] + 10])}`,
      opacity: modern,
    });
    set('intake', {
      d: curve([[-30, 380], [70, 384], [225, 352], [250, 300], [90, 276], [-30, 270]], [0, 1, .8, .8, 1, 0], true),
      opacity: modern,
    });

    const glass = curve(p.glass, undefined, true);
    set('glass', { d: glass });
    set('glassClip', { d: glass });
    // Diagonal reflections of the sky on the side windows, and the seats seen through them.
    const [g0, , , , g4] = p.glass;
    const band = (from, width, lean) => polygon([[from, 880], [from + width, 880], [from + width + lean, 1260], [from + lean, 1260]]);
    set('glare', { d: band(g0[0] + 380, 230, 260) });
    set('glareThin', { d: band(g0[0] + 760, 70, 260) });
    const seat = g4[0] - 520;
    set('seats', { d: curve([[seat - 130, 890], [seat - 90, 1080], [seat + 10, 1150], [seat + 120, 1120], [seat + 90, 890]], [0, 1, 1, 1, 0]) + 'Z' });

    // Small, sharp highlights where the light source catches the roof and the rear wing.
    set('specular', { d: curve(o.slice(13, 18).map(([x, y]) => [x, y - 26])) });
    set('haunchShine', { d: curve([[rear - 620, p.haunch - 48], [rear - 120, p.haunch - 6], [rear + 360, p.haunch - 40]]) });
    set('contact', {
      d: centres.map((x, i) => {
        const w = p.tyre[i] * 1.05;
        return `M${xy([x - w, 0])}A${n(w)} 34 0 0 0 ${xy([x + w, 0])}A${n(w)} 34 0 0 0 ${xy([x - w, 0])}Z`;
      }).join(''),
    });
    set('trim', { d: glass, opacity: .15 + .85 * p.chrome });
    const [top, foot, width] = p.pillar;
    set('pillar', { d: `M${xy([top, p.glass[4][1] - 6])}L${xy([foot, p.glass[8][1] + 4])}`, 'stroke-width': width });

    const [a, b, c, d, e] = p.door;
    set('door', { d: `M${xy(a)}L${xy(b)}M${xy(c)}C${xy([c[0] - 4, c[1] - 160])} ${xy([d[0] + 30, d[1] + 70])} ${xy(d)}S${xy([e[0] + 70, e[1] + 30])} ${xy(e)}` });
    const [hx, hy, half] = p.handle;
    set('handle', { d: `M${xy([hx - half, hy])}L${xy([hx + half, hy])}` });

    const [cx, cy, rx, ry, turn] = p.lamp;
    const place = `translate(${n(cx)} ${n(-cy)}) rotate(${n(turn)})`;
    set('lampRing', { transform: place, rx: n(rx + 10), ry: n(ry + 10) });
    set('lamp', { transform: place, rx: n(rx), ry: n(ry) });
    set('lampCore', { transform: place, cy: n(ry * .12), rx: n(rx * .42), ry: n(ry * .42) });
    set('indicator', { d: polygon(p.indicator) });
    set('tail', { d: polygon(p.tail) });

    const [mx, my, mrx, mry] = p.mirror;
    set('mirror', { cx: n(mx), cy: n(-my), rx: n(mrx * .82), ry: n(mry * .8), transform: `rotate(-8 ${n(mx)} ${n(-my)})`, stroke: '#0b0d0e', 'stroke-width': 9 });
    set('mirrorStem', { d: `M${xy([mx, my])}L${xy([mx + 50, my - 60])}` });
    set('rimlight', { d: flyline(p) });

    wheels.forEach(({ wheel, tyre, sidewall, rim, caliper }, i) => {
      wheel.setAttribute('transform', `translate(${n(centres[i])} ${n(-p.tyre[i])})`);
      tyre.setAttribute('r', n(p.tyre[i]));
      sidewall.setAttribute('r', n(p.rim[i] + 10));
      caliper.setAttribute('opacity', n(Math.min(1, Math.max(0, (p.rim[i] - 215) / 35))));
      rim.setAttribute('transform', `scale(${n(p.rim[i]) / 100})`);
    });
    tint();
  }

  function tint() {
    set('body', { fill: colour });
    set('lampRing', { fill: colour, stroke: '#000', 'stroke-opacity': .35, 'stroke-width': 6 });
    set('mirror', { fill: bodyMirror > .5 ? `color-mix(in srgb, ${colour} 78%, black)` : '#c9d0d4' });
    set('handle', { stroke: bodyMirror > .5 ? colour : '#dfe4e7' });
  }

  return {
    root,
    shape,
    paint(next) { colour = next; tint(); },
    rims(visible) {
      for (const { designs } of wheels) {
        for (const key of ORDER) {
          const opacity = visible[key] || 0;
          if (opacity > .01) designs[key].removeAttribute('display');
          else designs[key].setAttribute('display', 'none');
          designs[key].setAttribute('opacity', opacity);
        }
      }
    },
    metal(hex) {
      const stops = { m1: shade(hex, 1.55), m2: hex, m3: shade(hex, .5) };
      for (const [name, value] of Object.entries(stops)) {
        root.querySelector(`.${id}-${name}`).setAttribute('stop-color', value);
      }
    },
    roll(distance) {
      wheels.forEach(({ spokes }, i) => {
        const degrees = (distance / radii[i]) * (180 / Math.PI);
        spokes.setAttribute('transform', `rotate(${n(-degrees % 360)})`);
      });
    },
  };
}
