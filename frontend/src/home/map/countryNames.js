// Country-name normalisation. Every name is passed through this before any join. An unmapped name THROWS (it is never dropped).
export const COUNTRIES = ['Burundi', 'DRC', 'Djibouti', 'Eritrea', 'Ethiopia', 'Kenya', 'Rwanda', 'Somalia', 'South Sudan', 'Sudan', 'Tanzania', 'Uganda'];

const ALIASES = {
  'Dem. Rep. of the Congo': 'DRC',
  'Democratic Republic of the Congo': 'DRC',
  'Democratic Republic of Congo': 'DRC',
  'Dem. Rep. Congo': 'DRC',
  'United Rep. of Tanzania': 'Tanzania',
  'United Republic of Tanzania': 'Tanzania',
  'S. Sudan': 'South Sudan',
};

export class UnmappedCountryError extends Error {
  constructor(name) {
    super(`Unmapped country name: "${name}". Add it to src/home/map/countryNames.js (ALIASES) before it can be joined.`);
    this.name = 'UnmappedCountryError';
    this.countryName = name;
  }
}

export function normalizeCountry(name) {
  const trimmed = String(name ?? '').trim();
  if (COUNTRIES.includes(trimmed)) return trimmed;
  if (ALIASES[trimmed]) return ALIASES[trimmed];
  throw new UnmappedCountryError(trimmed);
}
