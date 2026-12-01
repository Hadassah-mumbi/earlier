import { destinations, sources } from './mapData.js';

const fmt = new Intl.NumberFormat('en-US');

export default function FocusPanel({ focus, year, values, data, pred, onClear }) {
  const origin = focus.role === 'origin';
  const rows = (origin ? destinations(values, focus.name) : sources(values, focus.name)).slice(0, 8);
  const max = Math.max(1, ...rows.map((r) => r.v));
  const total = origin ? values.out.get(focus.name) ?? 0 : values.in.get(focus.name) ?? 0;
  const ctx = data.features.get(`${focus.name}|${year}`);
  const showPred = origin && pred?.status === 'ok' && pred.data.origin === focus.name;
  return (
    <aside className="focus" aria-label={`${focus.name}: ${origin ? 'where refugees went' : 'where refugees came from'}`}>
      <div className="focus__head">
        <h3>{focus.name}</h3>
        <button type="button" className="focus__clear" onClick={onClear}>Clear focus (Esc)</button>
      </div>
      <p className="focus__sub">{origin ? 'Refugees from here, by host country' : 'Refugees hosted here, by origin country'} · {year}</p>
      <p className="focus__total">{fmt.format(Math.round(total))}</p>
      {rows.length === 0 ? <p className="focus__empty">No recorded flows this year.</p> : (
        <ol className="focus__list">
          {rows.map((r) => (
            <li key={`${r.origin}-${r.asylum}`}>
              <span>{origin ? r.asylum : r.origin}</span>
              <b>{fmt.format(Math.round(r.v))}</b>
              <i style={{ width: `${(r.v / max) * 100}%` }} />
            </li>
          ))}
        </ol>
      )}
      {ctx && (
        <dl className="focus__ctx" aria-label={`Conflict in ${focus.name}, ${year}`}>
          <div><dt>Battles</dt><dd>{fmt.format(ctx.battles_events)}</dd></div>
          <div><dt>Explosions / remote</dt><dd>{fmt.format(ctx.explosions_remote_events)}</dd></div>
          <div><dt>Violence vs civilians</dt><dd>{fmt.format(ctx.violence_civilians_events)}</dd></div>
          <div><dt>Fatalities</dt><dd>{fmt.format(ctx.fatalities_total)}</dd></div>
        </dl>
      )}
      {showPred && (
        <div className="focus__pred">
          <h4>Model estimate, {pred.data.year}</h4>
          <ul>
            {pred.data.host_split.slice(0, 5).map((h) => (
              <li key={h.asylum}><span>{h.asylum}</span><b>{fmt.format(h.mid)}</b><small>{fmt.format(h.low)} to {fmt.format(h.high)}</small></li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
