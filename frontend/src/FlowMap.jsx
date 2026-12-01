const countryPositions = {
  Sudan: [445, 91],
  Eritrea: [555, 125],
  Djibouti: [645, 152],
  Ethiopia: [610, 205],
  'South Sudan': [490, 198],
  Somalia: [765, 265],
  Uganda: [505, 295],
  Kenya: [635, 325],
  DRC: [355, 310],
  Rwanda: [495, 365],
  Burundi: [525, 410],
  Tanzania: [620, 425],
};

function countryPosition(name, index, total) {
  if (countryPositions[name]) return countryPositions[name];
  const angle = (2 * Math.PI * index) / Math.max(total, 1);
  return [500 + Math.cos(angle) * 300, 280 + Math.sin(angle) * 180];
}

export default function FlowMap({ data, selectedCountry, onCountrySelect }) {
  if (!data) {
    return <div className="flow-map flow-map--loading" role="status">Loading historical flows…</div>;
  }

  const positions = new Map(
    data.countries.map(({ name }, index) => [name, countryPosition(name, index, data.countries.length)]),
  );
  const largestTotal = Math.max(...data.countries.map(({ total }) => total), 1);
  const flows = data.flows.filter((flow) => positions.has(flow.origin) && positions.has(flow.asylum));

  return (
    <div className="flow-map">
      <svg className="flow-map__svg" viewBox="0 0 1000 560" role="img" aria-labelledby="flow-map-title flow-map-description">
        <title id="flow-map-title">Illustrative country-level refugee totals</title>
        <desc id="flow-map-description">
          Select a country marker to explore its recorded totals. Curved lines show recorded origin and asylum country pairs, not individual journeys.
        </desc>
        <path className="flow-map__region" d="M265 105 352 72 446 84 497 124 556 112 623 147 695 168 773 235 738 301 682 322 661 386 628 465 565 446 523 423 487 371 433 349 376 331 320 295 281 235Z" />
        {flows.map((flow, index) => {
          const start = positions.get(flow.origin);
          const end = positions.get(flow.asylum);
          if (!start || !end) return null;
          const bend = (index % 2 ? -1 : 1) * Math.min(42, Math.abs(end[0] - start[0]) * 0.12 + 12);
          const weight = 1 + (Math.sqrt(flow.total / largestTotal) * 5);
          const isSelected = selectedCountry === flow.origin || selectedCountry === flow.asylum;
          return (
            <path
              key={`${flow.origin}-${flow.asylum}`}
              className={`flow-map__route${isSelected ? ' flow-map__route--selected' : ''}`}
              d={`M${start[0]} ${start[1]} Q${(start[0] + end[0]) / 2} ${(start[1] + end[1]) / 2 + bend} ${end[0]} ${end[1]}`}
              strokeWidth={weight}
            >
              <title>{`${flow.origin} to ${flow.asylum}: ${new Intl.NumberFormat('en-US').format(flow.total)} refugees`}</title>
            </path>
          );
        })}
        {data.countries.map(({ name, total }, index) => {
          const [x, y] = positions.get(name) ?? countryPosition(name, index, data.countries.length);
          const radius = 7 + Math.sqrt(total / largestTotal) * 15;
          const rightSide = x > 680;
          const labelX = rightSide ? x - radius - 7 : x + radius + 7;
          return (
            <g
              key={name}
              className={`flow-map__country${selectedCountry === name ? ' flow-map__country--selected' : ''}`}
              role="button"
              tabIndex="0"
              aria-label={`Select ${name}, ${new Intl.NumberFormat('en-US').format(total)} refugees`}
              aria-pressed={selectedCountry === name}
              onClick={() => onCountrySelect(name)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onCountrySelect(name);
                }
              }}
            >
              <circle cx={x} cy={y} r={radius} />
              <text x={labelX} y={y + 4} textAnchor={rightSide ? 'end' : 'start'}>{name}</text>
              <title>{`${name}: ${new Intl.NumberFormat('en-US').format(total)} refugees`}</title>
            </g>
          );
        })}
      </svg>
      <p className="flow-map__note">Schematic country locations · recorded pairs, not verified travel routes · click a marker for details</p>
    </div>
  );
}
