const fmt = new Intl.NumberFormat('en-US');
const pct = (x) => (x == null ? 'n/a' : `${Math.round(x * 1000) / 10}%`);

export default function ControlPanel({
  origins, origin, setOrigin, intensity, setIntensity, ipc, setIpc, pred, onRetry, open, setOpen, isMock,
  onSaveScenario, saveDisabled, saveMessage, saveError, saveLabel,
}) {
  const d = pred.data;
  return (
    <section className={`ctl${open ? ' is-open' : ''}`} aria-label="What-if model controls">
      <button type="button" className="ctl__toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="ctl-body">
        {open ? 'Hide controls' : 'What-if controls'}
        <span aria-hidden="true">{open ? '›' : '‹'}</span>
      </button>
      <div className="ctl__body" id="ctl-body" hidden={!open}>
        <h3>What if…</h3>
        {isMock && <p className="ctl__mock" role="status">DEMO MODE: these numbers are fake.</p>}
        <label className="ctl__field">
          <span>Origin country</span>
          <select value={origin} onChange={(event) => setOrigin(event.target.value)}>{origins.map((o) => <option key={o} value={o}>{o}</option>)}</select>
        </label>
        <label className="ctl__field">
          <span>Conflict intensity <b>{intensity}/10</b></span>
          <input type="range" min="1" max="10" step="1" value={intensity} onChange={(event) => setIntensity(Number(event.target.value))} aria-describedby="ctl-conflict-hint" />
          <small id="ctl-conflict-hint">
            1 = quietest year on record for {origin}, 10 = worst.{d?.today_intensity != null ? ` Today is about ${Math.round(d.today_intensity)}/10.` : ''}
          </small>
        </label>
        <label className="ctl__field">
          <span>Food insecurity (IPC phase) <b>{ipc}/5</b></span>
          <input type="range" min="1" max="5" step="1" value={ipc} onChange={(event) => setIpc(Number(event.target.value))} aria-describedby="ctl-ipc-hint" />
          <small id="ctl-ipc-hint">Not used by the current model: in testing it added no accuracy, so moving this changes nothing yet.</small>
        </label>

        <div className="ctl__result" aria-live="polite" aria-busy={pred.status === 'loading'}>
          {pred.status === 'error' && (
            <div className="ctl__error" role="alert"><p>{pred.error}</p><button type="button" onClick={onRetry}>Try again</button></div>
          )}
          {d && (
            <div className={pred.status === 'loading' ? 'is-stale' : ''}>
              <div className="ctl__metric">
                <span>Surge risk next year ({d.year})</span>
                <strong className={`tier tier--${(d.surge_tier ?? 'none').toLowerCase()}`}>{d.surge_tier ?? 'Not rated'}</strong>
                {d.surge_prob != null && <small>Pairs rated this way surged {pct(d.surge_prob)} of the time (range {pct(d.surge_prob_low)} to {pct(d.surge_prob_high)}). A surge means a country pair grows by 25% and 5,000 people in a year.</small>}
              </div>
              <div className="ctl__metric">
                <span>Refugees hosted in {d.year} (estimate)</span>
                <strong>{fmt.format(d.arrivals_mid)}</strong>
                <small>Likely between {fmt.format(d.arrivals_low)} and {fmt.format(d.arrivals_high)} (typical error band from backtests). {fmt.format(d.last_observed_total)} at the end of 2025.</small>
                <div className="band" role="img" aria-label={`Low ${fmt.format(d.arrivals_low)}, mid ${fmt.format(d.arrivals_mid)}, high ${fmt.format(d.arrivals_high)}`}>
                  <i style={{ left: '0%', width: '100%' }} />
                  <b style={{ left: `${((d.arrivals_mid - d.arrivals_low) / (d.arrivals_high - d.arrivals_low)) * 100}%` }} />
                </div>
                <div className="band__labels"><span>low</span><span>mid</span><span>high</span></div>
              </div>
              <ul className="ctl__hosts" aria-label="Where they are estimated to go">
                {d.host_split.slice(0, 5).map((h) => (
                  <li key={h.asylum}><span>{h.asylum}</span><b>{fmt.format(h.mid)}</b><small>{fmt.format(h.low)} to {fmt.format(h.high)}{h.tier ? ` · ${h.tier}` : ''}</small></li>
                ))}
              </ul>
              <p className="ctl__note">Scenario estimates from past patterns, not certainties. “Hosted” is a running total of refugees living in a country, not new arrivals.</p>
              {onSaveScenario && (
                <div className="ctl__save">
                  <button type="button" onClick={onSaveScenario} disabled={saveDisabled}>{saveLabel ?? 'Save to My Searches'}</button>
                  {saveMessage && <small role={saveError ? 'alert' : 'status'}>{saveMessage}</small>}
                </div>
              )}
            </div>
          )}
          {!d && pred.status === 'loading' && <p>Running the model…</p>}
        </div>
      </div>
    </section>
  );
}
