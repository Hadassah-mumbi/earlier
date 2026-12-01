import { useCallback, useEffect, useState } from 'react';
import { deleteSearch, getSearch, listSearches } from './api.js';

const fmt = new Intl.NumberFormat('en-US');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const level = (n) => (n <= 37 ? 'Low' : n <= 70 ? 'Mid' : 'High');

function Report({ r, onBack, onDelete }) {
  return (
    <article className="report-sheet">
      <div className="report-actions no-print">
        <button type="button" onClick={onBack}>← My searches</button>
        <button type="button" className="danger" onClick={onDelete}>Delete</button>
      </div>
      <p className="report-eyebrow">REFUGEE FLOW ATLAS · SCENARIO REPORT</p>
      <h1>{r.host}: refugee outlook {r.years[0].year}–{r.years.at(-1).year}</h1>
      <p className="report-meta">{r.title} · saved {new Date(r.created_at).toLocaleDateString()} · real data through {r.data_year}</p>

      <h3>1. Where {r.host} stands today</h3>
      <p><b>{fmt.format(r.last_observed_total)}</b> refugees hosted at the end of {r.data_year} (from the 11 other project countries; UNHCR counts).</p>

      <h3>2. Forecast</h3>
      <table><thead><tr><th>Year</th><th>Refugees (scenario)</th><th>Est. cost</th><th>Capacity units</th></tr></thead>
        <tbody>{r.years.map((y) => <tr key={y.year}><td>{y.year}</td><td>{fmt.format(y.total)}</td><td>{usd.format(y.cost_usd)}</td><td>{fmt.format(y.capacity_units)}</td></tr>)}</tbody></table>
      <p className="report-small">Cost uses {usd.format(r.cost_per_person_usd)} per person per year; one capacity unit holds {fmt.format(r.people_per_unit)} people.</p>

      <h3>3. Where they come from ({r.years[0].year})</h3>
      <table><thead><tr><th>Origin</th><th>{r.data_year} (real)</th><th>{r.years[0].year} (scenario)</th><th>Surge risk</th></tr></thead>
        <tbody>{r.origins.map((o) => <tr key={o.origin}><td>{o.origin}</td><td>{fmt.format(o.last_observed)}</td><td>{fmt.format(o.total)}</td><td>{o.tier ?? '—'}</td></tr>)}</tbody></table>

      <h3>4. Surge risk next year</h3>
      <p>{r.host_tier ? <><b>Overall: {r.host_tier}</b> (highest rating among origin countries). {r.host_tier_note}</> : 'No pair here is large enough to rate.'}</p>
      <p className="report-small">A surge means a country pair grows by 25% or more and by at least 5,000 people in one year.</p>

      <h3>5. What-if scenario</h3>
      <p>{r.conflict_type ? <>{r.conflict_type} set to <b>{level(r.conflict_level)} ({r.conflict_level}/100)</b> of each origin country's own history (events and deaths).</> : 'No what-if: conflict left as it is today.'}</p>

      <h3>6. How much to trust this</h3>
      <p>{r.caveat}</p>
      <p className="report-small">Sources: {r.sources}.</p>
    </article>
  );
}

export default function SavedSearches({ onClose }) {
  const [items, setItems] = useState(null);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    listSearches().then((r) => setItems(r.searches)).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const open = (id) => getSearch(id).then(setReport).catch((e) => setError(e.message));
  const remove = (id) => {
    if (!window.confirm('Delete this saved search?')) return;
    deleteSearch(id).then(() => { setReport(null); load(); }).catch((e) => setError(e.message));
  };

  return (
    <div className="report-backdrop" role="presentation" onClick={onClose}>
      <div className="report-panel" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
        <button className="auth-close no-print" type="button" aria-label="Close" onClick={onClose}>×</button>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {report ? <Report r={report} onBack={() => setReport(null)} onDelete={() => remove(report.search_id)} /> : (
          <section className="search-list">
            <h2>My saved searches</h2>
            {items === null ? <p>Loading…</p> : items.length === 0 ? <p>Nothing saved yet. Run a forecast and press “Save this search”.</p> : (
              <ul>{items.map((s) => (
                <li key={s.search_id}>
                  <button type="button" onClick={() => open(s.search_id)}>
                    <b>{s.title}</b>
                    <span>{s.host} · {s.conflict_type ? `${s.conflict_type} ${s.conflict_level}/100` : 'conflict as today'} · {fmt.format(s.first_year_total)} refugees · {new Date(s.created_at).toLocaleDateString()}</span>
                  </button>
                </li>))}</ul>)}
          </section>)}
      </div>
    </div>
  );
}
