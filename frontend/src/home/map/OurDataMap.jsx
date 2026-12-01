import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { predict, predictIsMock } from '../../model/index.js';
import { readTheme, withAlpha } from '../../theme/theme.js';
import { useReducedMotion } from '../useReducedMotion.js';
import ControlPanel from './ControlPanel.jsx';
import FocusPanel from './FocusPanel.jsx';
import Timeline from './Timeline.jsx';
import { destinations, loadMapData, PROVISIONAL_YEARS, sources, valuesAt } from './mapData.js';

const fmt = new Intl.NumberFormat('en-US');
const ARC_MIN = 500;        // flows below this are decimated (not drawn)
const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return (h % 1000) / 1000; };

export default function OurDataMap({
  enableWhatIf = false, showTimeline = true, onSelectOrigin, onSaveScenario, saveLabel, savingLabel, savedLabel,
  projection = null, projectionOrigin = null, projectionDestinations = [],
}) {
  const reduced = useReducedMotion();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { loadMapData().then(setData).catch((e) => { console.error(e); setError(e); }); }, []);
  if (error) {
    return (
      <div className="map-error" role="alert">
        <strong>The map could not load its data.</strong>
        <p>{error.message}</p>
      </div>
    );
  }
  if (!data) return <div className="map-loading" role="status">Loading map data…</div>;
  return <MapStage data={data} reduced={reduced} enableWhatIf={enableWhatIf} showTimeline={showTimeline} onSelectOrigin={onSelectOrigin}
    projection={projection} projectionOrigin={projectionOrigin} projectionDestinations={projectionDestinations}
    onSaveScenario={onSaveScenario} saveLabel={saveLabel} savingLabel={savingLabel} savedLabel={savedLabel} />;
}

function MapStage({ data, reduced, enableWhatIf, showTimeline, onSelectOrigin, onSaveScenario, saveLabel, savingLabel, savedLabel, projection, projectionOrigin, projectionDestinations }) {
  const theme = useMemo(() => readTheme(), []);
  const [year, setYear] = useState(data.lastFullYear);
  const [playing, setPlaying] = useState(false);
  const [includeProv, setIncludeProv] = useState(false);
  const [focus, setFocus] = useState(null);                 // { name, role: 'origin' | 'host' }
  const [hover, setHover] = useState(null);                 // country name
  const [origin, setOrigin] = useState(data.originsByVolume[0]);
  const [intensity, setIntensity] = useState(5);
  const [ipc, setIpc] = useState(3);
  const [pred, setPred] = useState({ status: 'idle', data: null, error: null });
  const [retryTick, setRetryTick] = useState(0);
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth > 820);
  const [announce, setAnnounce] = useState('');
  const [saveState, setSaveState] = useState({ status: 'idle', message: '' });

  const stageRef = useRef(null), mapDivRef = useRef(null), canvasRef = useRef(null), tipRef = useRef(null);
  const hitsRef = useRef({}), mapRef = useRef(null), readyRef = useRef(false), posRef = useRef(new Map()), redrawRef = useRef(() => {});
  const S = useRef({});
  const values = useMemo(() => valuesAt(data, year), [data, year]);
  const projectionRoutes = useMemo(() => projection
    ? projection.destinations.filter((route) => projectionDestinations.length === 0 || projectionDestinations.includes(route.country))
    : [], [projection, projectionDestinations]);
  S.current = { year, focus, hover, pred, reduced, origin, theme, data, projection, projectionOrigin, projectionDestinations, projectionRoutes };
  const maxYearPlayable = includeProv ? data.maxYear : data.lastFullYear;

  const toggleFocus = useCallback((name) => {
    if (S.current.projection) return;
    setFocus((cur) => {
      if (cur?.name === name) return null;
      const v = valuesAt(data, S.current.year);
      const out = v.out.get(name) ?? 0, inn = v.in.get(name) ?? 0;
      const role = out >= 0.1 * inn ? 'origin' : 'host';      // mostly-host countries (Kenya, Uganda...) show where their refugees came from
      return { name, role };
    });
  }, [data]);
  const clearFocus = useCallback(() => setFocus(null), []);

  // an origin chosen on the map also drives the what-if selector
  useEffect(() => {
    if (focus?.role === 'origin' && data.originsByVolume.includes(focus.name)) {
      setOrigin(focus.name);
      onSelectOrigin?.(focus.name);
    }
  }, [focus, data, onSelectOrigin]);

  // ---- playback (2026 is left out unless the user opts in)
  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => {
      const y = S.current.year;
      if (y >= maxYearPlayable) { setPlaying(false); return; }
      setYear(y + 1);
    }, 1100);
    return () => clearInterval(id);
  }, [playing, maxYearPlayable]);
  const togglePlay = () => {
    if (!playing && year >= maxYearPlayable) setYear(data.minYear);
    setPlaying((p) => !p);
  };

  // ---- model call, debounced 300 ms
  useEffect(() => {
    if (!enableWhatIf) {
      setPred({ status: 'idle', data: null, error: null });
      setSaveState({ status: 'idle', message: '' });
      return undefined;
    }
    const ctrl = new AbortController();
    setPred((p) => ({ ...p, status: 'loading', error: null }));
    setSaveState({ status: 'idle', message: '' });
    const timer = setTimeout(() => {
      predict({ origin, conflictIntensity: intensity, ipcPhase: ipc, signal: ctrl.signal })
        .then((d) => setPred({ status: 'ok', data: d, error: null }))
        .catch((e) => { if (e.name !== 'AbortError') setPred((p) => ({ status: 'error', data: p.data, error: e.message || 'The model service is not reachable.' })); });
    }, 300);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [enableWhatIf, origin, intensity, ipc, retryTick]);

  const saveScenario = async () => {
    if (!onSaveScenario || pred.status !== 'ok') return;
    setSaveState({ status: 'saving', message: savingLabel ?? 'Saving…' });
    try {
      await onSaveScenario({ origin, conflictIntensity: intensity, ipcPhase: ipc });
      setSaveState({ status: 'saved', message: savedLabel ?? 'Saved.' });
    } catch (error) {
      setSaveState({ status: 'error', message: error.message || 'Could not save this scenario.' });
    }
  };

  // ---- country fill states (origin / host / hover) on the MapLibre layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const dest = new Set(projection
      ? projectionRoutes.map((route) => route.country)
      : focus ? (focus.role === 'origin' ? destinations(values, focus.name).map((p) => p.asylum) : sources(values, focus.name).map((p) => p.origin)) : []);
    for (const name of data.countries) {
      map.setFeatureState({ source: 'countries', id: name }, {
        origin: projection ? projectionOrigin === name : focus?.name === name,
        host: dest.has(name) && (projection || focus?.name !== name),
        hover: !projection && hover === name,
      });
    }
    redrawRef.current();
  }, [focus, hover, values, data, projection, projectionOrigin, projectionRoutes]);

  useEffect(() => { redrawRef.current(); }, [year, focus, hover, pred, reduced, projection, projectionOrigin, projectionDestinations]);

  // ---- screen-reader announcement + tooltip content
  const tip = useMemo(() => {
    if (!hover) return null;
    if (projection) {
      const routes = projectionRoutes;
      const out = hover === projectionOrigin ? routes.reduce((sum, route) => sum + route.total, 0) : 0;
      const incoming = routes.find((route) => route.country === hover)?.total ?? 0;
      return {
        out,
        inn: incoming,
        dests: hover === projectionOrigin ? routes.map((route) => ({ asylum: route.country, v: route.total })).slice(0, 3) : [],
        srcs: incoming > 0 ? [{ origin: projectionOrigin, v: incoming }] : [],
      };
    }
    const out = values.out.get(hover) ?? 0, inn = values.in.get(hover) ?? 0;
    return { out, inn, dests: destinations(values, hover).slice(0, 3), srcs: sources(values, hover).slice(0, 3) };
  }, [hover, values, projection, projectionOrigin, projectionRoutes]);
  useEffect(() => {
    if (!hover || !tip) { setAnnounce(''); return; }
    const parts = [`${hover}, ${projection?.year ?? year}.`, `Refugees out: ${fmt.format(Math.round(tip.out))}.`, `Refugees in: ${fmt.format(Math.round(tip.inn))}.`];
    if (tip.dests.length) parts.push(`Top destinations: ${tip.dests.map((d) => `${d.asylum} ${fmt.format(Math.round(d.v))}`).join(', ')}.`);
    if (tip.srcs.length) parts.push(`Top origins: ${tip.srcs.map((d) => `${d.origin} ${fmt.format(Math.round(d.v))}`).join(', ')}.`);
    setAnnounce(parts.join(' '));
  }, [hover, tip, year, projection]);

  // ---- MapLibre + canvas overlay (created once)
  useEffect(() => {
    const th = S.current.theme;
    const fill = ['case',
      ['boolean', ['feature-state', 'origin'], false], withAlpha(th.accentWarm, 0.5),
      ['boolean', ['feature-state', 'host'], false], withAlpha(th.accentCool, 0.75),
      ['boolean', ['feature-state', 'hover'], false], withAlpha(th.textPrimary, 0.2),
      ['==', ['get', 'tracked'], true], th.bgPanel,
      withAlpha(th.bgPanel, 0.3)];
    const wide = window.innerWidth > 820;
    const map = new maplibregl.Map({
      container: mapDivRef.current,
      style: {
        version: 8,
        sources: { countries: { type: 'geojson', data: '/data/countries.geojson', promoteId: 'name', attribution: 'Shapes: Natural Earth' } },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': th.bgDeep } },
          { id: 'fill', type: 'fill', source: 'countries', paint: { 'fill-color': fill } },
          { id: 'line', type: 'line', source: 'countries', paint: { 'line-color': withAlpha(th.grid, 0.55), 'line-width': 0.7 } },
        ],
      },
      bounds: [[14, -14], [52, 20]],
      fitBoundsOptions: { padding: { top: 40, left: 40, bottom: 40, right: wide && enableWhatIf ? 360 : 30 } },
      attributionControl: false, cooperativeGestures: true, dragRotate: false, renderWorldCopies: false, minZoom: 1.5, maxZoom: 7,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-left');
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
    mapRef.current = map;

    const stage = stageRef.current, canvas = canvasRef.current, ctx = canvas.getContext('2d'), hits = hitsRef.current;
    let w = 0, h = 0, dpr = 1, raf = 0, running = false, last = 0, yd = S.current.year, alive = true, onScreen = true, resizeTimer = 0;

    function sizeCanvas() {
      const r = mapDivRef.current.getBoundingClientRect();
      w = Math.round(r.width); h = Math.round(r.height); dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    }

    function arcPath(p0, p1) {
      const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, dx = p1[0] - p0[0], dy = p1[1] - p0[1], d = Math.hypot(dx, dy) || 1;
      let nx = -dy / d, ny = dx / d;
      if (ny > 0) { nx = -nx; ny = -ny; }                     // always bow upward, away from the straight line
      return { p0, p1, c: [mx + nx * d * 0.26, my + ny * d * 0.26] };
    }
    const at = (a, t) => { const u = 1 - t; return [u * u * a.p0[0] + 2 * u * t * a.c[0] + t * t * a.p1[0], u * u * a.p0[1] + 2 * u * t * a.c[1] + t * t * a.p1[1]]; };
    function stroke(a, width, color, dash, offset) {
      ctx.beginPath(); ctx.moveTo(a.p0[0], a.p0[1]); ctx.quadraticCurveTo(a.c[0], a.c[1], a.p1[0], a.p1[1]);
      ctx.lineWidth = width; ctx.strokeStyle = color; ctx.setLineDash(dash || []); ctx.lineDashOffset = offset || 0; ctx.stroke();
    }

    function draw(now, dt) {
      const { year: target, focus: fc, hover: hv, pred: pr, reduced: rm, theme: t, data: d, origin: og,
        projection: future, projectionOrigin: futureOrigin, projectionDestinations: selectedDestinations, projectionRoutes: futureRoutes } = S.current;
      const projectionMode = Boolean(future);
      if (!w || !map.loaded()) { /* still draw once the style is ready */ }
      yd = rm ? target : (() => { const k = 1 - Math.exp(-dt / 150); const n = yd + (target - yd) * k; return Math.abs(target - n) < 0.003 ? target : n; })();
      const v = valuesAt(d, yd);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      const P = posRef.current;
      for (const name of d.countries) {
        const p = map.project(d.centroids.get(name)); P.set(name, [p.x, p.y]);
        const el = hits[name]; if (el) el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
      }
      const focusPairs = (pp) => !fc || (fc.role === 'origin' ? pp.origin === fc.name : pp.asylum === fc.name);

      const live = [];
      ctx.lineCap = 'round';
      if (!projectionMode) {
        for (const pp of v.pairs) {
          if (pp.v < ARC_MIN) continue;
          const a = arcPath(P.get(pp.origin), P.get(pp.asylum)), s = Math.sqrt(pp.v / d.maxPair), on = focusPairs(pp);
          stroke(a, 0.6 + 4.6 * s, withAlpha(t.textPrimary, on ? (fc ? 0.8 : 0.16 + 0.4 * s) : 0.04));
          if (on) live.push({ a, s, key: `${pp.origin}|${pp.asylum}` });
        }
      }

      // model estimate arcs (dashed, accent colour, with the low-high band drawn as a wider translucent stroke)
      if (!projectionMode && pr.data && pr.data.origin === og && P.has(og)) {
        const mx = Math.max(1, ...pr.data.host_split.map((x) => x.high));
        for (const hsplit of pr.data.host_split) {
          if (!P.has(hsplit.asylum) || hsplit.mid < ARC_MIN) continue;
          const a = arcPath(P.get(og), P.get(hsplit.asylum)), sc = (x) => 1.2 + 7 * Math.sqrt(x / mx);
          const off = rm ? 0 : -now / 60;
          stroke(a, sc(hsplit.high), withAlpha(t.accentWarm, 0.16));
          stroke(a, sc(hsplit.low), withAlpha(t.bgDeep, 0.35));
          stroke(a, sc(hsplit.mid) * 0.7, withAlpha(t.accentWarm, pr.status === 'loading' ? 0.45 : 0.95), [9, 6], off);
        }
      }

      if (futureRoutes?.length && P.has(futureOrigin)) {
        const maxProjected = Math.max(1, ...futureRoutes.map((route) => route.total));
        for (const route of futureRoutes) {
          if (route.total < 1 || !P.has(route.country)) continue;
          const a = arcPath(P.get(futureOrigin), P.get(route.country));
          const selected = selectedDestinations.length === 0 || selectedDestinations.includes(route.country);
          const width = (selected ? 2.4 : 1.4) + 5.2 * Math.sqrt(route.total / maxProjected);
          stroke(a, width, withAlpha(selected ? t.accentCool : t.accentWarm, selected ? 1 : 0.88), [8, 6], rm ? 0 : -now / 70);
          live.push({ a, s: Math.sqrt(route.total / maxProjected), key: `${futureOrigin}|${route.country}` });
          const [x, y] = a.p1;
          ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(x, y, selected ? 5 : 3.5, 0, Math.PI * 2);
          ctx.fillStyle = selected ? t.accentCool : t.accentWarm; ctx.fill();
        }
      }

      // moving particles show direction (off for reduced motion)
      if (!rm) {
        ctx.fillStyle = projectionMode ? t.accentWarm : t.textPrimary;
        for (const L of live) {
          for (let k = 0; k < 2; k++) {
            const tt = ((now / 3400) + hash(L.key) + k / 2) % 1, [x, y] = at(L.a, tt);
            ctx.globalAlpha = fc ? 0.95 : 0.7; ctx.beginPath(); ctx.arc(x, y, 1.3 + L.s * 2, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }

      ctx.setLineDash([]);
      if (projectionMode && futureRoutes?.length && P.has(futureOrigin)) {
        const maxProjected = Math.max(1, ...futureRoutes.map((route) => route.total));
        for (const route of futureRoutes) {
          if (route.total < 1 || !P.has(route.country)) continue;
          const [x, y] = P.get(route.country);
          const r = 4 + 12 * Math.sqrt(route.total / maxProjected);
          const selected = selectedDestinations.length === 0 || selectedDestinations.includes(route.country);
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fillStyle = selected ? t.accentCool : t.accentWarm; ctx.fill();
          ctx.lineWidth = 1.5; ctx.strokeStyle = withAlpha(t.bgDeep, 0.9); ctx.stroke();
        }
        const [x, y] = P.get(futureOrigin);
        ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = t.accentAlert; ctx.fill(); ctx.lineWidth = 2;
        ctx.strokeStyle = withAlpha(t.bgDeep, 0.95); ctx.stroke();
      } else if (!projectionMode) {
        for (const [name, val] of v.in) {
          if (val < 1) continue;
          const [x, y] = P.get(name), r = 3 + 12 * Math.sqrt(val / d.maxIn), dim = fc && !(fc.role === 'host' ? fc.name === name : true);
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.lineWidth = 1.8; ctx.strokeStyle = withAlpha(t.accentCool, dim ? 0.4 : 1); ctx.stroke();
          ctx.beginPath(); ctx.arc(x, y, Math.max(1.2, r - 3), 0, Math.PI * 2); ctx.fillStyle = withAlpha(t.accentCool, 0.35); ctx.fill();
        }
        for (const [name, val] of v.out) {
          if (val < 1) continue;
          const [x, y] = P.get(name), r = 4 + 26 * Math.sqrt(val / d.maxOut), dim = fc && fc.name !== name && fc.role === 'origin';
          const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.2);
          g.addColorStop(0, withAlpha(t.accentWarm, dim ? 0.3 : 0.75)); g.addColorStop(0.5, withAlpha(t.accentWarm, dim ? 0.1 : 0.28)); g.addColorStop(1, withAlpha(t.accentWarm, 0));
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = withAlpha(t.accentWarm, dim ? 0.4 : 0.95); ctx.fill();
          if (!rm && pr.data && pr.data.origin === name && name === og && pr.data.surge_tier === 'High') {
            const ph = (now % 1600) / 1600, amp = 0.4 + Math.min(1, (pr.data.surge_prob ?? 0.17) * 3);
            ctx.beginPath(); ctx.arc(x, y, r * (1 + 1.5 * ph), 0, Math.PI * 2); ctx.lineWidth = 2.4; ctx.strokeStyle = withAlpha(t.accentAlert, (1 - ph) * amp); ctx.stroke();
          }
        }
      }
      if (!projectionMode && pr.data && pr.data.origin === og && pr.data.surge_tier === 'High' && rm && P.has(og)) {
        const [x, y] = P.get(og); ctx.beginPath(); ctx.arc(x, y, 4 + 26 * Math.sqrt((v.out.get(og) ?? 0) / d.maxOut) + 6, 0, Math.PI * 2); ctx.lineWidth = 2.4; ctx.strokeStyle = withAlpha(t.accentAlert, 0.8); ctx.stroke();
      }
      for (const name of [hv, fc?.name]) {
        if (projectionMode) break;
        if (!name || !P.has(name)) continue;
        const [x, y] = P.get(name), r = Math.max(4 + 26 * Math.sqrt((v.out.get(name) ?? 0) / d.maxOut), 3 + 12 * Math.sqrt((v.in.get(name) ?? 0) / d.maxIn)) + 7;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = withAlpha(t.textPrimary, 0.9); ctx.stroke();
      }
    }

    function frame(now) { raf = 0; if (!alive) return; const dt = last ? Math.min(now - last, 100) : 16; last = now; draw(now, dt); if (running) raf = requestAnimationFrame(frame); }
    function sync() {
      const should = alive && onScreen && !document.hidden && !S.current.reduced;
      if (should && !running) { running = true; last = 0; raf = requestAnimationFrame(frame); }
      if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    }
    redrawRef.current = () => { sync(); if (!running && alive) requestAnimationFrame((now) => draw(now, 16)); };

    sizeCanvas();
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }, { threshold: 0.02 });
    io.observe(stage);
    const ro = new ResizeObserver(() => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { map.resize(); sizeCanvas(); redrawRef.current(); }, 120); });
    ro.observe(stage);
    const onVis = () => sync(); document.addEventListener('visibilitychange', onVis);
    map.on('move', () => { if (!running) redrawRef.current(); });

    const track = (e) => { if (tipRef.current) tipRef.current.style.transform = `translate(${e.point.x + 16}px, ${e.point.y + 16}px)`; };
    const isProjectionCountry = (name) => {
      const state = S.current;
      return !state.projection || name === state.projectionOrigin
        || state.projectionRoutes.some((route) => route.country === name);
    };
    map.on('mousemove', 'fill', (e) => {
      const f = e.features?.[0];
      if (f?.properties?.tracked && isProjectionCountry(f.properties.name)) { map.getCanvas().style.cursor = 'pointer'; setHover(f.properties.name); track(e); } else { map.getCanvas().style.cursor = ''; setHover(null); }
    });
    map.on('mouseleave', 'fill', () => { map.getCanvas().style.cursor = ''; setHover(null); });
    map.on('click', (e) => {
      const f = map.queryRenderedFeatures(e.point, { layers: ['fill'] })[0];
      if (f?.properties?.tracked && isProjectionCountry(f.properties.name)) toggleFocus(f.properties.name); else clearFocus();
    });
    map.on('load', () => {
      readyRef.current = true;
      for (const name of S.current.data.countries) map.setFeatureState({ source: 'countries', id: name }, { origin: false, host: false, hover: false });
      redrawRef.current();
    });
    redrawRef.current();

    return () => {
      alive = false; running = false; if (raf) cancelAnimationFrame(raf);
      clearTimeout(resizeTimer); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
      readyRef.current = false; map.remove(); mapRef.current = null;
    };
  }, [toggleFocus, clearFocus, enableWhatIf]);

  const showTipAtButton = (name) => {
    if (S.current.projection && name !== S.current.projectionOrigin
      && !S.current.projectionRoutes.some((route) => route.country === name)) return;
    const p = posRef.current.get(name);
    if (p && tipRef.current) tipRef.current.style.transform = `translate(${p[0] + 16}px, ${p[1] + 16}px)`;
    setHover(name);
  };

  return (
    <div className="stage-wrap">
      <div className="stage" ref={stageRef} onKeyDown={(e) => { if (e.key === 'Escape') clearFocus(); }}>
        <div className="stage__map" ref={mapDivRef} />
        <canvas className="stage__overlay" ref={canvasRef} aria-hidden="true" />
        <div className="stage__hits" role="group" aria-label="Countries. Press Tab to move between them, Enter to follow a country's flows, Escape to clear.">
          {data.countries.map((name) => (
            <button key={name} type="button" className={`hit${focus?.name === name ? ' is-focus' : ''}`} ref={(el) => { hitsRef.current[name] = el; }}
              aria-pressed={focus?.name === name}
              aria-label={projection
                ? `${name}. Projected flows for ${projection.year}: ${fmt.format(Math.round(name === projectionOrigin ? projectionRoutes.reduce((sum, route) => sum + route.total, 0) : 0))} out, ${fmt.format(Math.round(projectionRoutes.find((route) => route.country === name)?.total ?? 0))} in.`
                : `${name}. ${fmt.format(Math.round(values.out.get(name) ?? 0))} refugees out, ${fmt.format(Math.round(values.in.get(name) ?? 0))} in, ${year}. Press Enter to follow its flows.`}
              onFocus={() => showTipAtButton(name)} onBlur={() => setHover(null)} onClick={() => toggleFocus(name)} />
          ))}
        </div>

        <div className="stage__left">
        <div className="legend" aria-label="Legend">
          {projection ? (
            <>
              <p><i className="lg lg--dot" /> Red dot: selected origin</p>
              <p><i className="lg lg--ring" /> Coloured dots: selected destination countries</p>
              <p><i className="lg lg--pred" /> Dashed lines: projected flows for {projection.year}</p>
            </>
          ) : (
            <>
              <p><i className="lg lg--dot" /> Dot size: refugees leaving a country</p>
              <p><i className="lg lg--ring" /> Ring: refugees a country hosts</p>
              <p><i className="lg lg--arc" /> Line thickness: refugees hosted from that origin</p>
              {enableWhatIf && <p><i className="lg lg--pred" /> Dashed: model estimate, wide band = low to high</p>}
            </>
          )}
          <p className="legend__hint">Click a country to follow its flows. Ctrl + scroll to zoom.</p>
        </div>

        {focus && <FocusPanel focus={focus} year={year} values={values} data={data} pred={pred} onClear={clearFocus} />}
        </div>

        <div className="tip" ref={tipRef} hidden={!hover || !tip}>
          {hover && tip && (
            <>
              <strong>{hover}</strong>
              <span>Out ({year}): {fmt.format(Math.round(tip.out))}</span>
              <span>In: {fmt.format(Math.round(tip.inn))}</span>
              {tip.dests.length > 0 && <span className="tip__list">Top 3 destinations: {tip.dests.map((x) => x.asylum).join(', ')}</span>}
              {tip.dests.length === 0 && tip.srcs.length > 0 && <span className="tip__list">Top origins: {tip.srcs.map((x) => x.origin).join(', ')}</span>}
            </>
          )}
        </div>

        {enableWhatIf && <ControlPanel origins={data.originsByVolume} origin={origin} setOrigin={setOrigin} intensity={intensity} setIntensity={setIntensity} ipc={ipc} setIpc={setIpc}
          pred={pred} onRetry={() => setRetryTick((n) => n + 1)} open={panelOpen} setOpen={setPanelOpen} isMock={predictIsMock}
          onSaveScenario={onSaveScenario ? saveScenario : undefined} saveDisabled={saveState.status === 'saving' || pred.status !== 'ok'}
          saveMessage={saveState.message} saveError={saveState.status === 'error'} saveLabel={saveLabel} />}

        <p className="stage__attrib">Data: UNHCR, ACLED, IPC/FEWS NET (CC BY 4.0). Shapes: Natural Earth. Map: MapLibre.</p>
        <div className="sr-only" aria-live="polite">{announce}</div>
      </div>
      {showTimeline && (
        <>
          <Timeline year={year} setYear={(y) => { setPlaying(false); setYear(y); }} minYear={data.minYear} maxYear={data.maxYear} playing={playing} onTogglePlay={togglePlay}
            includeProvisional={includeProv} onToggleProvisional={() => setIncludeProv((v) => !v)} />
          {PROVISIONAL_YEARS.includes(year) && <p className="stage__prov">{year} is a part-year in the source data, so treat it as provisional.</p>}
        </>
      )}
    </div>
  );
}
