import { PROVISIONAL_YEARS } from './mapData.js';

export default function Timeline({ year, setYear, minYear, maxYear, playing, onTogglePlay, includeProvisional, onToggleProvisional }) {
  const provisional = PROVISIONAL_YEARS.includes(year);
  const firstProv = Math.min(...PROVISIONAL_YEARS);
  const provStart = `${((firstProv - minYear) / (maxYear - minYear)) * 100}%`;
  return (
    <div className="tl" style={{ '--prov-start': provStart }}>
      <button type="button" className="tl__play" onClick={onTogglePlay} aria-label={playing ? 'Pause timeline' : 'Play timeline'}>
        {playing
          ? <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" /></svg>
          : <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>}
      </button>
      <div className="tl__year" aria-live="polite" aria-atomic="true">
        <strong>{year}</strong>
        {provisional && <span className="tl__badge">provisional</span>}
      </div>
      <div className="tl__track">
        <input type="range" min={minYear} max={maxYear} step="1" value={year} onChange={(event) => setYear(Number(event.target.value))}
          aria-label="Year" aria-valuetext={provisional ? `${year}, provisional` : String(year)} />
        <div className="tl__ticks" aria-hidden="true"><span>{minYear}</span><span>{maxYear}</span></div>
      </div>
      <label className="tl__opt">
        <input type="checkbox" checked={includeProvisional} onChange={onToggleProvisional} />
        <span>Include {PROVISIONAL_YEARS.join(', ')} (part-year) in playback</span>
      </label>
    </div>
  );
}
