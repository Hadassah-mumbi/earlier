import { geoCentroid } from 'd3';
import { normalizeCountry } from './countryNames.js';

// Years that are part-year or provisional: shown on the timeline but left out of playback unless the user opts in.
export const PROVISIONAL_YEARS = [2026];

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`);
  return response.json();
}

export async function loadMapData() {
  const [flowsRaw, featuresRaw, geo] = await Promise.all([getJson('/data/flows.json'), getJson('/data/features.json'), getJson('/data/countries.geojson')]);
  const flows = flowsRaw.map((f) => ({ year: f.year, origin: normalizeCountry(f.origin), asylum: normalizeCountry(f.asylum), refugees: f.refugees }));
  const features = new Map(featuresRaw.map((f) => [`${normalizeCountry(f.country)}|${f.year}`, f]));
  for (const f of geo.features) if (f.properties.tracked) normalizeCountry(f.properties.name);

  const years = [...new Set(flows.map((f) => f.year))].sort((a, b) => a - b);
  const byYear = new Map(years.map((y) => [y, { pairs: new Map(), out: new Map(), in: new Map() }]));
  let maxOut = 1, maxIn = 1, maxPair = 1;
  for (const f of flows) {
    const bucket = byYear.get(f.year);
    bucket.pairs.set(`${f.origin}|${f.asylum}`, f.refugees);
    bucket.out.set(f.origin, (bucket.out.get(f.origin) ?? 0) + f.refugees);
    bucket.in.set(f.asylum, (bucket.in.get(f.asylum) ?? 0) + f.refugees);
    maxPair = Math.max(maxPair, f.refugees);
  }
  for (const b of byYear.values()) {
    for (const v of b.out.values()) maxOut = Math.max(maxOut, v);
    for (const v of b.in.values()) maxIn = Math.max(maxIn, v);
  }

  const centroids = new Map();
  const names = [...new Set(geo.features.filter((f) => f.properties.tracked).map((f) => f.properties.name))];
  for (const name of names) {
    const parts = geo.features.filter((f) => f.properties.name === name && f.properties.tracked);
    centroids.set(name, geoCentroid({ type: 'FeatureCollection', features: parts }));   // merges Somalia + Somaliland
  }
  const missing = [...new Set(flows.flatMap((f) => [f.origin, f.asylum]))].filter((n) => !centroids.has(n));
  if (missing.length) throw new Error(`No map shape for: ${missing.join(', ')}`);

  const lastFullYear = Math.max(...years.filter((y) => !PROVISIONAL_YEARS.includes(y)));
  const origins2 = [...(byYear.get(lastFullYear).out.entries())].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  return { geo, flows, features, years, byYear, centroids, maxOut, maxIn, maxPair, lastFullYear, minYear: years[0], maxYear: years.at(-1), originsByVolume: origins2, countries: names.sort() };
}

const cache = new Map();
/** Values at a (possibly fractional) year: linear blend of the two neighbouring years so scrubbing/playback never jumps. */
export function valuesAt(data, year) {
  const lo = Math.floor(year), hi = Math.ceil(year), f = year - lo;
  const key = f < 0.001 ? `i${lo}` : null;
  if (key && cache.has(key)) return cache.get(key);
  const a = data.byYear.get(lo) ?? data.byYear.get(hi), b = data.byYear.get(hi) ?? a;
  const pairs = [], out = new Map(), inn = new Map();
  const keys = new Set([...a.pairs.keys(), ...b.pairs.keys()]);
  for (const k of keys) {
    const v = (a.pairs.get(k) ?? 0) * (1 - f) + (b.pairs.get(k) ?? 0) * f;
    if (v <= 0) continue;
    const [origin, asylum] = k.split('|');
    pairs.push({ origin, asylum, v });
    out.set(origin, (out.get(origin) ?? 0) + v);
    inn.set(asylum, (inn.get(asylum) ?? 0) + v);
  }
  const result = { pairs, out, in: inn };
  if (key) cache.set(key, result);
  return result;
}

export function destinations(values, origin) {
  return values.pairs.filter((p) => p.origin === origin).sort((x, y) => y.v - x.v);
}
export function sources(values, host) {
  return values.pairs.filter((p) => p.asylum === host).sort((x, y) => y.v - x.v);
}
