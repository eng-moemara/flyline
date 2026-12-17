// Gets data for the page. Run locally, the Python server answers. On a static host such as
// GitHub Pages there is no server, so the same answers come from the data file, and saved cars
// stay in the visitor's own browser. The two paths give the same results; python/catalog.py is
// the reference for the comparison and the checks on a build.

const GARAGE_KEY = 'flyline-garage';
const MAX_BUILDS = 200;
const MAX_NAME_LENGTH = 40;

// field, label, unit, decimals: the same rows as COMPARED in python/catalog.py
const COMPARED = [
  ['length_mm', 'Length', 'mm', 0],
  ['width_mm', 'Width', 'mm', 0],
  ['height_mm', 'Height', 'mm', 0],
  ['wheelbase_mm', 'Wheelbase', 'mm', 0],
  ['weight_kg', 'Weight', 'kg', 0],
  ['power_ps', 'Power', 'PS', 0],
  ['kg_per_ps', 'Weight per PS', 'kg', 1],
  ['zero_to_100_s', '0 to 100 km/h', 's', 1],
  ['top_speed_kmh', 'Top speed', 'km/h', 0],
];

let server = true;
let catalog = null;

async function request(path, options) {
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new Error('The server is not answering. Run "python python/server.py" and try again.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'The server sent an answer this page cannot read. Reload and try again.');
  return data;
}

export async function getCatalog() {
  try {
    catalog = await request('api/catalog');
    return catalog;
  } catch (serverProblem) {
    // No server here: read the data file directly.
    const response = await fetch('data/generations.json').catch(() => null);
    if (!response?.ok) throw serverProblem;
    server = false;
    catalog = await response.json();
    for (const car of catalog.generations) car.kg_per_ps = Math.round((car.weight_kg / car.power_ps) * 10) / 10;
    return catalog;
  }
}

const round = (value, decimals) => Number(value.toFixed(decimals));
const byId = (list, id) => list.find((item) => item.id === id);

export function getComparison(a, b) {
  if (server) return request(`api/compare?${new URLSearchParams({ a, b })}`);
  const first = byId(catalog.generations, a);
  const second = byId(catalog.generations, b);
  if (!first || !second) return Promise.reject(new Error('Choose two 911 generations to compare.'));
  const rows = COMPARED.map(([field, label, unit, decimals]) => ({
    field, label, unit, decimals,
    first: first[field],
    second: second[field],
    difference: round(second[field] - first[field], decimals),
  }));
  return Promise.resolve({ first: a, second: b, rows });
}

// --- garage in the visitor's browser -------------------------------------

function readGarage() {
  try { return JSON.parse(localStorage.getItem(GARAGE_KEY)) || []; } catch { return []; }
}

function writeGarage(builds) {
  try {
    localStorage.setItem(GARAGE_KEY, JSON.stringify(builds));
  } catch {
    throw new Error('This browser is not letting the page save. Check that site data is allowed, then try again.');
  }
}

/** The same checks as Catalog.clean_build in python/catalog.py. */
function cleanBuild(build) {
  const name = String(build.name ?? '').replace(/[\p{C}]/gu, ' ').split(/\s+/).filter(Boolean).join(' ');
  if (name.length > MAX_NAME_LENGTH) throw new Error(`Use ${MAX_NAME_LENGTH} characters or fewer for the name.`);
  const car = byId(catalog.generations, build.generation);
  if (!car) throw new Error('Choose one of the eight generations.');
  if (!byId(catalog.paints, build.paint)) throw new Error('Choose a paint from the list.');
  if (!byId(catalog.wheels, build.wheels)) throw new Error('Choose a wheel finish from the list.');
  return { name: name || `My ${car.name}`, generation: build.generation, paint: build.paint, wheels: build.wheels };
}

export function getBuilds() {
  if (server) return request('api/builds').then((data) => data.builds);
  return Promise.resolve(readGarage());
}

export function saveBuild(build) {
  if (server) {
    return request('api/builds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(build),
    });
  }
  return Promise.resolve().then(() => {
    const builds = readGarage();
    if (builds.length >= MAX_BUILDS) throw new Error(`The garage holds ${MAX_BUILDS} cars and is full. Remove one, then save again.`);
    const id = [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const saved = { id, ...cleanBuild(build), created_at: new Date().toISOString() };
    writeGarage([saved, ...builds]);
    return saved;
  });
}

export function removeBuild(id) {
  if (server) return request(`api/builds/${id}`, { method: 'DELETE' });
  return Promise.resolve().then(() => {
    const builds = readGarage();
    if (!builds.some((build) => build.id === id)) throw new Error('That build is no longer in the garage.');
    writeGarage(builds.filter((build) => build.id !== id));
    return { removed: id };
  });
}
