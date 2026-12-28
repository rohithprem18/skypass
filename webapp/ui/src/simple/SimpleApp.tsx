import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Pass, Plan, Settings, Station, TrackPoint, View } from '../types';
import { ViewSwitch } from '../components/ViewSwitch';
import { googleCalendarUrl } from '../lib/calendar';
import { usePlanningStatus } from '../lib/loading';
import { AgeChart, Elevation, GainChart, NamedBars, SkillChart } from './Charts';
import {
  LABEL, calendarFile, count, dir, hm, hms, isPreset, iso, local, longDay, mag,
  mins, ms, nightOf, num, offsetOf, pct, plainDay, shortDay, statusOf,
  totalMinutes, two, zoneOf,
} from './format';
import type { Status } from './format';
import { AGE, CAMERA, EXACT, GAIN } from './results';
import './simple.css';

/* The simple view: the same plan, settings and engine as the standard console,
 * laid out like a page of a paper. It exists for reading and for black and
 * white printing, so every graph has labelled axes and no meaning depends on
 * colour. It holds no planning state of its own. */

export type SimplePage = 'plan' | View | 'results' | 'live';

interface Props {
  page: SimplePage;
  settings: Settings;
  stations: Station[];
  plan: Plan | null;
  busy: boolean;
  error: string | null;
  now: number;
  trackFor: (p: Pass) => TrackPoint[];
  onPage: (p: SimplePage) => void;
  onChange: (patch: Partial<Settings>) => void;
  onRun: () => Promise<boolean>;
  onLocate: () => void;
  /** Asks for the sky track of a pass that does not carry one yet. */
  onOpen: (p: Pass | null) => void;
  onStandard: () => void;
}

const PAGES: [SimplePage, string][] = [
  ['plan', 'Plan'], ['overview', 'Overview'], ['planner', 'Planner'],
  ['passes', 'Passes'], ['weather', 'Weather'], ['schedule', 'Schedule'],
  ['results', 'Results'], ['live', 'Observe'],
];

const byTime = (a: Pass, b: Pass) => a.aos.localeCompare(b.aos);

export default function SimpleApp(props: Props) {
  const { page, plan, now, onPage, onOpen, trackFor } = props;
  const [nightPick, setNight] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null | undefined>(undefined);
  const [dark, setDark] = useState(false);

  useEffect(() => { window.scrollTo(0, 0); }, [page]);

  /* The planner's own "best" night: most scheduled passes, then least cloud. */
  const best = plan?.nights.find((n) => n.verdict === 'best') ?? null;
  const night = plan?.nights.find((n) => n.night === nightPick)
    ?? best ?? plan?.nights[0] ?? null;

  const order = useMemo(() => {
    const m = new Map<Pass, number>();
    const seen: Record<string, number> = {};
    for (const p of [...(plan?.passes ?? [])].sort(byTime)) {
      seen[p.night] = (seen[p.night] ?? 0) + 1;
      m.set(p, seen[p.night]!);
    }
    return m;
  }, [plan]);

  const show = (p: Pass | null) => { setOpen(p?.__id ?? null); onOpen(p); };

  if (page === 'live' && plan) {
    return <Live plan={plan} now={now} dark={dark} trackFor={trackFor}
      onDark={() => setDark((d) => !d)} onClose={() => onPage('overview')}
      onHome={() => onPage('plan')} />;
  }

  const nights = plan && night && (
    <ul className="sp-nights" aria-label="Night"
      style={{ '--n': plan.nights.length > 7 ? 4 : Math.max(plan.nights.length, 4) } as React.CSSProperties}>
      {plan.nights.map((n) => (
        <li key={n.night}>
          <button type="button" aria-pressed={n.night === night.night}
            onClick={() => setNight(n.night)}>
            <b>{shortDay(n.night)}</b>
            {n.cloud !== null && <>Cloud {pct(n.cloud)}<br /></>}
            {n.selected} of {n.passes} pass{n.passes === 1 ? '' : 'es'}
          </button>
        </li>
      ))}
    </ul>
  );

  let body: ReactNode;
  if (page === 'plan') body = <PlanPage {...props} />;
  else if (page === 'results') body = <Results />;
  else if (!plan) {
    body = (
      <>
        <h1>No plan yet</h1>
        <p className="sp-lede">Choose a ground station and compute a schedule first.</p>
        <p style={{ marginTop: 20 }}><button type="button" className="sp-btn sp-main" onClick={() => onPage('plan')}>Go to Plan</button></p>
      </>
    );
  } else if (page === 'weather') body = <Weather plan={plan} />;
  else if (!night) body = <Empty plan={plan} onPlan={() => onPage('plan')} />;
  else if (page === 'overview') {
    body = best
      ? <Overview plan={plan} best={best} order={order} trackFor={trackFor} onPage={onPage} />
      : <Empty plan={plan} onPlan={() => onPage('plan')} />;
  } else if (page === 'planner') {
    body = <Planner plan={plan} night={night.night} order={order} nights={nights}
      onPass={(p) => { show(p); onPage('passes'); }} />;
  } else if (page === 'passes') {
    const first = plan.passes.filter((p) => p.night === night.night)
      .sort((a, b) => b.score - a.score)[0];
    body = <Passes key={open === undefined ? 'first' : 'picked'} plan={plan} trackFor={trackFor}
      startNight={plan.candidates.find((p) => p.__id === open)?.night ?? night.night}
      openId={open === undefined ? first?.__id ?? null : open} onShow={show} />;
  } else {
    body = <Schedule plan={plan} night={night} order={order} nights={nights} trackFor={trackFor} />;
  }

  const zone = plan ? zoneOf(plan.site.name) : null;
  return (
    <div className="sp">
      <header>
        <div className="sp-top"><div className="sp-wrap">
          <Logo onClick={() => onPage('plan')} />
          <div className="sp-topright">
            {plan && (
              <p className="sp-where"><strong>{plan.site.name}</strong><br />
                <span className="sp-soft">{plainDay(plan.window.from)} to {plainDay(plan.window.to)} {plan.window.to.slice(0, 4)}</span></p>
            )}
            <ViewSwitch simple onChange={props.onStandard} />
          </div>
        </div></div>
        <nav className="sp-nav" aria-label="Main"><div className="sp-wrap">
          {PAGES.map(([k, t]) => (
            <button key={k} type="button" aria-current={k === page ? 'page' : undefined}
              onClick={() => onPage(k)}>{t}</button>
          ))}
        </div></nav>
      </header>
      <main><div className="sp-wrap">
        {props.error && <p className="sp-alert" role="alert">{props.error}</p>}
        {body}
      </div></main>
      <footer className="sp-foot"><div className="sp-wrap">
        {plan && zone ? (
          <>
            <span>All times are in UTC. Local time {isPreset(plan.site.name)
              ? `in ${plan.site.name.split(',')[0]}` : 'on this device'} is {offsetOf(plan.window.from, zone)}.</span>
            <span>{num(plan.funnel.catalogue)} satellites checked in {plan.runtime_s} seconds</span>
          </>
        ) : <span>All times are in UTC.</span>}
      </div></footer>
    </div>
  );
}

/* ------------------------------------------------------------ shared -- */

function Logo({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="sp-logo" onClick={onClick} aria-label="SkyPass, back to Plan">
      <svg viewBox="0 0 52 40" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3">
          <path d="M2 36H50" /><path d="M5 30C12 2 40 2 47 30" /></g>
        <path fill="currentColor" d="M26 25L31.5 36H20.5Z" />
        <circle cx="37.5" cy="13.5" r="5.5" fill="currentColor" />
      </svg>
      <span>SkyPass</span>
    </button>
  );
}

const Mark = ({ s }: { s: Status | 'busy' }) =>
  <span className={`sp-mk sp-${s}`} aria-hidden="true" />;

const StatusTag = ({ p }: { p: Pass }) => {
  const s = statusOf(p);
  return <span className={`sp-st sp-${s}`}><Mark s={s} />{LABEL[s]}</span>;
};

const Facts = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className="sp-facts">
    {items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
  </dl>
);

function Bars({ rows, max, cloud }: {
  rows: { name: string; value: number; text: string; on?: boolean }[];
  max: number; cloud?: boolean;
}) {
  return (
    <ol className={'sp-bars' + (cloud ? ' sp-cloud' : '')}>
      {rows.map((r) => (
        <li key={r.name} className={r.on ? 'sp-on' : undefined}><span>{r.name}</span><b>{r.text}</b>
          <i style={{ width: `${(100 * r.value / Math.max(max, 1e-9)).toFixed(2)}%` }} /></li>
      ))}
    </ol>
  );
}

/** The same axis scale side by side, so heights can be compared by eye. */
function Curves({ plan, list, order, trackFor }: {
  plan: Plan; list: Pass[]; order: Map<Pass, number>; trackFor: Props['trackFor'];
}) {
  const zone = zoneOf(plan.site.name);
  return (
    <>
      <div className={`sp-multi sp-n${list.length}`}>
        {list.map((p, i) => (
          <div key={p.norad_id + p.aos}>
            <h3>{order.get(p)}. {p.name}<small>{local(p.aos, zone)} local time</small></h3>
            <Elevation pass={p} track={trackFor(p)} h={270} limit={plan.site.mask} label={i % 3 === 0} />
          </div>
        ))}
      </div>
      <p className="sp-note">Elevation of the satellite above the horizon against time (UTC). The letters give the
        compass direction. The dashed line is the {plan.site.mask}° minimum elevation.</p>
    </>
  );
}

function Empty({ plan, onPlan }: { plan: Plan; onPlan: () => void }) {
  const n = plan.blocked_by_weather;
  return (
    <>
      <h1>No pass could be scheduled</h1>
      <p className="sp-lede">{n > 0
        ? `Cloud is forecast to hide ${n === 1 ? 'the one pass' : `all ${n} passes`} that could be scheduled under a clear sky.`
        : 'No pass in this period meets the limits.'} Try a longer period, a lower minimum elevation or radio mode.</p>
      <p style={{ marginTop: 20 }}><button type="button" className="sp-btn sp-main" onClick={onPlan}>Change the plan</button></p>
    </>
  );
}

/* -------------------------------------------------------------- plan -- */

const icon = (children: ReactNode) =>
  <svg className="sp-ic" viewBox="0 0 48 48" aria-hidden="true">{children}</svg>;

/* Line icons in one stroke, so they stay sharp in a black and white print. */
const ICON = {
  orbit: icon(<><circle cx="24" cy="24" r="11.5" /><ellipse cx="24" cy="24" rx="4.8" ry="11.5" />
    <path d="M12.5 24h23M31.6 4.9A20.5 20.5 0 1 0 43.1 16.4" /><circle className="sp-s" cx="38.5" cy="9.5" r="3.6" /></>),
  satellite: icon(<><g transform="rotate(-38 24 20)"><rect x="19" y="13" width="10" height="14" rx="1.5" />
    <path d="M19 20h-4M29 20h4M9 14.5v11M39 14.5v11" /><rect x="3" y="14.5" width="12" height="11" />
    <rect x="33" y="14.5" width="12" height="11" /></g><path d="M29 34a7 7 0 0 0 6-6M30.5 41a14 14 0 0 0 11.5-11.5" /></>),
  eye: icon(<><path d="M3.5 24C9 14.5 16 10 24 10s15 4.5 20.5 14C39 33.5 32 38 24 38S9 33.5 3.5 24Z" />
    <circle cx="24" cy="24" r="7.5" /><circle className="sp-s" cx="24" cy="24" r="3" /></>),
  cloud: icon(<path d="M14.5 41a8.5 8.5 0 0 1-.6-17A11.5 11.5 0 0 1 35.7 26.5 7.3 7.3 0 0 1 35 41ZM27 13.5a7 7 0 1 1 11.5 7.8M33.5 3v2.5M45.5 14.5H43M42 6l-1.8 1.8M25 6l1.8 1.8" />),
  calendar: icon(<><rect x="6" y="9" width="36" height="33" rx="2.5" /><path d="M6 18.5h36M15 5v8M33 5v8M16 30.5l6 6 11-12" /></>),
};

function PlanPage({ settings: s, stations, plan, busy, onChange, onRun, onLocate, onPage }: Props) {
  const status = usePlanningStatus(busy);
  const coords = s.lat.trim() !== '' && s.lon.trim() !== '';
  const canLocate = 'geolocation' in navigator && window.isSecureContext;
  const f = plan?.funnel;
  const steps: [ReactNode, string, string, number | undefined, string][] = [
    [ICON.orbit, 'Orbital elements', 'Public CelesTrak catalogue', f?.catalogue, 'satellites'],
    [ICON.satellite, 'Pass detection', 'SGP4 model of each orbit', f?.geometric, 'passes'],
    [ICON.eye, 'Visibility', 'Height, light and brightness', f?.bright, plan?.mode === 'radio' ? 'usable' : 'visible'],
    [ICON.cloud, 'Scoring', 'Pass quality and cloud forecast', f?.candidates, 'candidates'],
    [ICON.calendar, 'Scheduling', 'Exact dynamic programming', f?.scheduled, 'scheduled'],
  ];
  return (
    <>
      <h1>Weather-aware satellite pass planning</h1>
      <p className="sp-lede">SkyPass predicts when satellites are visible from a ground station, applies the
        cloud forecast and computes an observing schedule without conflicts.</p>

      <form className="sp-form" onSubmit={(e) => {
        e.preventDefault();
        void onRun().then((ok) => { if (ok) onPage('overview'); });
      }}>
        <label>Ground station
          <select value={coords ? '' : s.station}
            onChange={(e) => onChange({ station: e.target.value, lat: '', lon: '' })}>
            {coords && <option value="">My location</option>}
            {stations.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
          </select></label>
        <label>Planning period
          <select value={s.days} onChange={(e) => onChange({ days: e.target.value })}>
            {['1', '2', '3', '5', '7'].map((d) => <option key={d} value={d}>{d === '1' ? '1 day' : `${d} days`}</option>)}
          </select></label>
        <label>Observing mode
          <select value={s.mode} onChange={(e) => onChange({ mode: e.target.value as Settings['mode'] })}>
            <option value="optical">Optical</option><option value="radio">Radio</option>
          </select></label>
        <label>Minimum elevation
          <select value={s.mask} onChange={(e) => onChange({ mask: e.target.value })}>
            {['5', '10', '20', '30'].map((d) => <option key={d} value={d}>{d}°</option>)}
          </select></label>
        <label>Observations per night
          <select value={s.capacity} onChange={(e) => onChange({ capacity: e.target.value })}>
            {['1', '2', '3', '5'].map((d) => <option key={d} value={d}>{d}</option>)}
            <option value="0">No limit</option>
          </select></label>
        <label>Cloud forecast
          <select value={s.weather ? '1' : '0'} onChange={(e) => onChange({ weather: e.target.value === '1' })}>
            <option value="1">Included</option><option value="0">Not included</option>
          </select></label>
        <div className="sp-actions">
          <button type="submit" className="sp-btn sp-main" disabled={busy} aria-busy={busy}>
            {busy ? 'Computing the schedule' : 'Compute schedule'}</button>
          {canLocate && !busy && <button type="button" className="sp-link" onClick={onLocate}>Use my location</button>}
          {busy && <span className="sp-soft" aria-live="polite">{status.phrase}, {status.seconds} s</span>}
        </div>
      </form>

      <section><h2>Method</h2>
        <ol className="sp-flow">
          {steps.map(([ic, t, d, n, unit]) => (
            <li key={t}>{ic}<b>{t}</b>{d}
              {n !== undefined && <span className="sp-n"><b>{num(n)}</b> {unit}</span>}</li>
          ))}
        </ol>
        {f && <p className="sp-note">The numbers show how many remain after each step in the current plan.</p>}
      </section>

      <section><h2>Validation results</h2>
        <table className="sp-t"><thead><tr><th>Component</th><th>Measure</th><th className="sp-r">Result</th></tr></thead>
          <tbody>
            <tr><td>Pass detection</td><td>Passes found, against a scan of every second</td><td className="sp-r"><b>99.78%</b></td></tr>
            <tr><td>Pass detection</td><td>Reduction in orbit calculations</td><td className="sp-r"><b>23.7 times</b></td></tr>
            <tr><td>Scheduling</td><td>Schedules equal to exhaustive search</td><td className="sp-r"><b>2,000 of 2,000</b></td></tr>
            <tr><td>Cloud forecast</td><td>Gain in clear-sky observations, tight budget</td><td className="sp-r"><b>+55.0%</b></td></tr>
          </tbody></table>
        <p className="sp-note">Tight budget: 25% of the observations that three passes on every night would
          give. <button type="button" className="sp-link" onClick={() => onPage('results')}>See all results</button></p>
      </section>
    </>
  );
}

/* ---------------------------------------------------------- overview -- */

function Overview({ plan, best, order, trackFor, onPage }: {
  plan: Plan; best: Plan['nights'][number]; order: Map<Pass, number>;
  trackFor: Props['trackFor']; onPage: Props['onPage'];
}) {
  const zone = zoneOf(plan.site.name);
  const list = plan.passes.filter((p) => p.night === best.night).sort(byTime);
  const f = plan.funnel;
  const many = plan.nights.length > 1;
  const lowest = best.cloud !== null && plan.nights.every((n) => n.cloud === null || n.cloud >= best.cloud!);
  const most = plan.nights.every((n) => n === best || n.selected < best.selected);
  const why = !many ? 'The plan covers one observing night.'
    : lowest ? `This night has the lowest expected cloud cover of the ${count(plan.nights.length)} nights in the plan.`
      : most ? `This night has the most scheduled passes of the ${count(plan.nights.length)} nights in the plan.`
        : best.cloud !== null ? 'This night has the lowest expected cloud cover of the nights with the most scheduled passes.'
          : 'This night has the best passes of the nights with the most scheduled.';
  const shown = list.slice(0, 6);
  const steps: [string, number][] = plan.mode === 'radio'
    ? [[`Above ${plan.site.mask}° elevation`, f.geometric], ['Good score', f.candidates], ['Scheduled', f.scheduled]]
    : [[`Above ${plan.site.mask}° elevation`, f.geometric], ['In sunlight', f.sunlit], ['Dark sky', f.dark],
       ['Bright enough', f.bright], ['Good score', f.candidates], ['Scheduled', f.scheduled]];
  return (
    <>
      <h1>{many ? 'Recommended night' : 'Observing night'}: {longDay(best.night)}</h1>
      <p className="sp-lede">{why}</p>
      <Facts items={[
        ['Expected cloud cover', best.cloud === null ? 'Not included' : pct(best.cloud)],
        ['Passes scheduled', list.length],
        ['First pass, local time', list[0] ? local(list[0].aos, zone) : 'n/a'],
        ['Observing time', `${totalMinutes(list)} min`]]} />
      <section><h2>Scheduled passes</h2>
        <Curves plan={plan} list={shown} order={order} trackFor={trackFor} />
        {list.length > shown.length && <p className="sp-note">The first {shown.length} of {list.length} passes are shown. The schedule lists all of them.</p>}
        <div className="sp-row sp-noprint" style={{ marginTop: 20 }}>
          <button type="button" className="sp-btn sp-main" onClick={() => onPage('schedule')}>Open schedule</button>
          <button type="button" className="sp-btn" onClick={() => onPage('planner')}>Compare nights</button>
        </div></section>
      <div className="sp-two" style={{ marginTop: 44 }}>
        <section>
          {best.cloud !== null ? (
            <><h2>Expected cloud cover by night</h2><p className="sp-say">The recommended night is black.</p>
              <Bars cloud max={1} rows={plan.nights.map((n) => ({ name: shortDay(n.night), value: n.cloud ?? 0, text: pct(n.cloud), on: n === best }))} /></>
          ) : (
            <><h2>Scheduled passes by night</h2><p className="sp-say">The recommended night is black.</p>
              <Bars cloud max={Math.max(...plan.nights.map((n) => n.selected))}
                rows={plan.nights.map((n) => ({ name: shortDay(n.night), value: n.selected, text: String(n.selected), on: n === best }))} /></>
          )}
        </section>
        <section><h2>Selection of passes</h2><p className="sp-say">Passes that remain after each test.</p>
          <Bars max={f.geometric} rows={steps.map(([name, v]) => ({ name, value: v, text: num(v) }))} /></section>
      </div>
    </>
  );
}

/* ----------------------------------------------------------- planner -- */

/** Grey steps stay far enough apart to be told apart on a laser printer. */
const shade = (c: number) => {
  const v = Math.round(255 - 185 * c);
  return { background: `rgb(${v},${v},${v})`, color: c > 0.62 ? '#fff' : '#111' };
};

const MIN = 60_000;
const ROWS = 40;

/** Passes bunch around dusk and dawn, so each bunch gets its own time panel
 *  instead of one axis that is mostly empty. */
function panels(list: Pass[]): { a: number; b: number }[] {
  const out: { a: number; b: number }[] = [];
  for (const p of list) {
    const last = out[out.length - 1];
    if (last && ms(p.aos) - last.b < 120 * MIN) last.b = Math.max(last.b, ms(p.los));
    else out.push({ a: ms(p.aos), b: ms(p.los) });
  }
  const use = out.length > 3 ? [{ a: out[0]!.a, b: Math.max(...out.map((q) => q.b)) }] : out;
  return use.map((q) => {
    const short = Math.max(0, 70 * MIN - (q.b - q.a + 18 * MIN)) / 2;
    return { a: q.a - 9 * MIN - short, b: q.b + 9 * MIN + short };
  });
}

function Planner({ plan, night, order, nights, onPass }: {
  plan: Plan; night: string; order: Map<Pass, number>; nights: ReactNode;
  onPass: (p: Pass) => void;
}) {
  const all = plan.candidates.filter((p) => p.night === night).sort(byTime);
  const list = useMemo(() => {
    if (all.length <= ROWS) return all;
    const top = [...all].sort((a, b) => Number(b.selected) - Number(a.selected) || b.score - a.score);
    return top.slice(0, ROWS).sort(byTime);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, night]);
  const n = (s: Status) => all.filter((p) => statusOf(p) === s).length;
  const gap = plan.setup_gap_min * MIN;
  const parts = panels(list);
  const total = parts.reduce((s, q) => s + q.b - q.a, 0);
  const narrow = window.innerWidth < 760;
  return (
    <>
      <h1>Comparison of nights</h1>
      <p className="sp-lede">Select a night to see its passes on a time axis.</p>
      {nights}
      <section><h2>{longDay(night)}</h2>
        <ul className="sp-key">
          {(['scheduled', 'clash', 'spare'] as const).map((s) => <li key={s}><Mark s={s} />{LABEL[s]} ({n(s)})</li>)}
          <li><Mark s="busy" />Reserved, with {plan.setup_gap_min} min to set up</li>
        </ul>
        <div className="sp-gantt">
          <div className="sp-names">
            <div className="sp-hd">Time (UTC)<br />{plan.hourly.length > 0 ? 'Forecast cloud' : ''}</div>
            {list.map((p) => <div key={p.__id} className={p.selected ? 'sp-on' : undefined}><span>{p.name}</span><span>{hm(p.aos)}</span></div>)}
          </div>
          {parts.map(({ a, b }) => {
            const x = (t: number) => 100 * (t - a) / (b - a);
            const room = Math.max(1, Math.floor((narrow ? 4 : 10) * (b - a) / total));
            const step = [15, 30, 60, 120, 180, 360].find((m) => (b - a) / MIN / m <= room) ?? 720;
            const ticks: number[] = [];
            for (let t = Math.ceil(a / (step * MIN)) * step * MIN; t < b; t += step * MIN) if (x(t) > 5 && x(t) < 95) ticks.push(t);
            return (
              <div key={a} className="sp-panel" style={{ flex: `${(b - a) / MIN} 1 0` }}>
                {list.filter((p) => p.selected && ms(p.los) > a && ms(p.aos) < b).map((p) => {
                  const l = Math.max(0, x(ms(p.aos) - gap)); const r = Math.min(100, x(ms(p.los) + gap));
                  return <i key={p.__id} className="sp-gap" style={{ left: `${l}%`, width: `${r - l}%` }} />;
                })}
                <div className="sp-ghd">
                  {ticks.map((t) => <span key={t} className="sp-tm" style={{ left: `${x(t)}%` }}>{hm(iso(t))}</span>)}
                  {plan.hourly.map((h) => {
                    const s = Math.max(a, ms(h.t)); const e = Math.min(b, ms(h.t) + 60 * MIN);
                    if (e <= s) return null;
                    const w = 100 * (e - s) / (b - a);
                    const share = w * (b - a) / total;
                    return <span key={h.t} className="sp-cl" style={{ left: `${x(s)}%`, width: `${w}%`, ...shade(h.cloud) }}>{share > (narrow ? 14 : 6) ? pct(h.cloud) : ''}</span>;
                  })}
                </div>
                {ticks.map((t) => <i key={t} className="sp-vt" style={{ left: `${x(t)}%` }} />)}
                {list.map((p) => (
                  <div key={p.__id} className="sp-grow">
                    {ms(p.aos) >= a && ms(p.aos) < b && (
                      <button type="button" className={`sp-bar sp-${statusOf(p)}`} onClick={() => onPass(p)}
                        style={{ left: `${x(ms(p.aos))}%`, width: `${x(ms(p.los)) - x(ms(p.aos))}%` }}
                        aria-label={`${p.name}, ${hms(p.aos)}, ${LABEL[statusOf(p)]}`}>{order.get(p) ?? ''}</button>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
        <p className="sp-note">{list.length < all.length && `The ${ROWS} passes with the highest scores are shown, out of ${all.length}. `}
          A conflict overlaps a scheduled pass or its set-up time.
          {n('spare') > 0 && plan.capacity > 0 && ` Passes marked not selected are free of conflict but exceed the limit of ${plan.capacity} per night.`}</p>
      </section>
    </>
  );
}

/* ------------------------------------------------------------ passes -- */

type Sort = 'time' | 'el' | 'score';

function Passes({ plan, startNight, openId, trackFor, onShow }: {
  plan: Plan; startNight: string; openId: number | null;
  trackFor: Props['trackFor']; onShow: (p: Pass | null) => void;
}) {
  const [q, setQ] = useState('');
  const [night, setNight] = useState(startNight);
  const [status, setStatus] = useState<Status | ''>('');
  const [sort, setSort] = useState<Sort>('time');
  const rows = plan.candidates.filter((p) =>
    (!q || `${p.name} ${p.norad_id}`.toLowerCase().includes(q.trim().toLowerCase()))
    && (!night || p.night === night) && (!status || statusOf(p) === status))
    .sort((a, b) => (sort === 'el' ? b.el_max - a.el_max : sort === 'score' ? b.score - a.score : byTime(a, b)));
  return (
    <>
      <h1>Candidate passes</h1>
      <p className="sp-lede">Select a satellite to see its elevation graph and parameters.</p>
      <div className="sp-tools">
        <label>Search<input type="search" placeholder="Name or NORAD number" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <label>Night<select value={night} onChange={(e) => setNight(e.target.value)}>
          <option value="">All nights</option>
          {plan.nights.map((n) => <option key={n.night} value={n.night}>{shortDay(n.night)}</option>)}</select></label>
        <label>Status<select value={status} onChange={(e) => setStatus(e.target.value as Status | '')}>
          <option value="">All</option>
          {(Object.keys(LABEL) as Status[]).map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}</select></label>
        <label>Order<select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="time">Time</option><option value="el">Elevation</option><option value="score">Score</option></select></label>
      </div>
      <p className="sp-note" aria-live="polite" style={{ margin: '0 0 8px' }}>{rows.length} of {plan.candidates.length} passes shown</p>
      <table className="sp-t"><thead><tr><th>Satellite</th><th className="sp-hide">NORAD</th>{!night && <th>Date</th>}
        <th className="sp-r">Rise</th><th className="sp-r sp-hide">Set</th><th className="sp-r">Elevation</th><th className="sp-r sp-hide">Cloud</th>
        <th className="sp-r sp-hide">Magnitude</th><th className="sp-r sp-hide">Score</th><th>Status</th></tr></thead>
        <tbody>
          {rows.map((p) => {
            const on = p.__id === openId;
            return [
              <tr key={p.__id} className={'sp-p' + (on ? ' sp-open' : '')} onClick={() => onShow(on ? null : p)}>
                <td><button type="button" aria-expanded={on}>{p.name}</button></td><td className="sp-hide">{p.norad_id}</td>
                {!night && <td className="sp-nw">{shortDay(p.night).slice(4)}</td>}
                <td className="sp-r">{hms(p.aos)}</td><td className="sp-r sp-hide">{hms(p.los)}</td><td className="sp-r">{p.el_max.toFixed(1)}°</td>
                <td className="sp-r sp-hide">{pct(p.cloud)}</td><td className="sp-r sp-hide">{mag(p.magnitude)}</td>
                <td className="sp-r sp-hide">{p.score.toFixed(3)}</td><td><StatusTag p={p} /></td></tr>,
              on && <tr key={`${p.__id}d`} className="sp-more"><td colSpan={10}><Detail plan={plan} p={p} track={trackFor(p)} /></td></tr>,
            ];
          })}
          {!rows.length && <tr><td colSpan={10}>No pass matches these filters.</td></tr>}
        </tbody></table>
    </>
  );
}

function Detail({ plan, p, track }: { plan: Plan; p: Pass; track: TrackPoint[] }) {
  const items: [string, string][] = [
    ['Rise', `${hms(p.aos)}, ${p.dir_aos}`], ['Highest point', `${hms(p.tca)}, ${p.dir_tca}`],
    ['Set', `${hms(p.los)}, ${p.dir_los}`], ['Rise, local time', local(p.aos, zoneOf(plan.site.name))],
    ['Duration', mins(p.duration_s)], ['Distance at highest point', `${num(p.range_km)} km`],
    ['Magnitude', mag(p.magnitude)], ['Time in sunlight', pct(p.sunlit)],
    ['Expected cloud cover', pct(p.cloud)], ['Score', p.score.toFixed(3)]];
  const rivals = [...new Set(p.conflicts.map((c) => `${c.name} at ${hm(c.aos)}`))];
  return (
    <div className="sp-det"><Elevation pass={p} track={track} h={300} limit={plan.site.mask} />
      <div><dl className="sp-specs">{items.map(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={`${k}v`}>{v}</dd>])}</dl>
        {rivals.length > 0 && !p.selected && <p className="sp-note">In conflict with {rivals.join(' and ')}.</p>}</div></div>
  );
}

/* ----------------------------------------------------------- weather -- */

const HOUR = 3_600_000;

/** The hour columns of the cloud table: every hour that is dark, or holds a
 *  scheduled pass, on at least one night. Counted from local solar noon, so a
 *  night reads left to right at any longitude and in the polar winter. */
function hourColumns(plan: Plan): { start: (night: string) => number; hours: number[] } {
  const noon = Math.floor(12 - plan.site.lon / 15);
  const start = (night: string) => ms(`${night}T00:00:00`) + noon * HOUR;
  const hours = Array.from({ length: 24 }, (_, i) => i).filter((i) => plan.nights.some((n) => {
    const a = start(n.night) + i * HOUR;
    return plan.darkness.some((d) => ms(d.from) < a + HOUR && ms(d.to) > a)
      || plan.passes.some((p) => p.night === n.night && ms(p.aos) >= a && ms(p.aos) < a + HOUR);
  }));
  return { start, hours: hours.length ? hours : Array.from({ length: 24 }, (_, i) => i) };
}

function Weather({ plan }: { plan: Plan }) {
  const { start, hours } = hourColumns(plan);
  const cloud = new Map(plan.hourly.map((h) => [ms(h.t), h.cloud]));
  /* With no candidate there is no night to list, though the sky still matters. */
  const nights = plan.nights.length ? plan.nights.map((n) => ({ night: n.night, cloud: n.cloud }))
    : [{ night: nightOf(ms(plan.window.from) + 6 * HOUR, plan.site.lon), cloud: null }];
  const calibrated = nights.some((n) => n.cloud !== null);
  return (
    <>
      <h1>Cloud forecast</h1>
      {plan.hourly.length === 0 ? (
        <p className="sp-lede">The cloud forecast is not included in this plan, or it was not available.</p>
      ) : (
        <>
          <p className="sp-lede">Forecast cloud cover in percent for each night hour. Darker cells mean more cloud.</p>
          <section style={{ marginTop: 24 }}>
            <div className={'sp-heat' + (hours.length > 15 ? ' sp-wide' : '')}><table className="sp-t">
              <thead><tr><th>Hour (UTC)</th>{hours.map((i) => <th key={i} scope="col" className="sp-c">{two(new Date(start(nights[0]!.night) + i * HOUR).getUTCHours())}</th>)}
                {calibrated && <th scope="col" className="sp-r">At passes</th>}</tr></thead>
              <tbody>{nights.map((n) => (
                <tr key={n.night}><th scope="row">{shortDay(n.night)}</th>
                  {hours.map((i) => {
                    const t = start(n.night) + i * HOUR; const c = cloud.get(t);
                    const has = plan.passes.some((p) => ms(p.aos) >= t && ms(p.aos) < t + HOUR);
                    return <td key={i} className={'sp-h' + (has ? ' sp-has' : '')} style={c === undefined ? undefined : shade(c)}>{c === undefined ? '' : Math.round(c * 100)}</td>;
                  })}
                  {calibrated && <td className="sp-sum">{pct(n.cloud)}</td>}</tr>
              ))}</tbody></table></div>
            <div className="sp-under"><p className="sp-note">An outlined cell contains a scheduled pass.
              {calibrated && ' The last column is the average at pass times, corrected for past forecast errors at this station where a correction is available.'}</p>
              <p className="sp-scale" aria-hidden="true">0%<i />100%</p></div>
          </section>
        </>
      )}
      <section><h2>Reliability of the forecast</h2>
        <div className="sp-side"><p>The forecast performs better than persistence, which assumes no change from
          today, for up to three days ahead. Plans for later nights are less certain.</p>
          <SkillChart h={330} /></div></section>
    </>
  );
}

/* ---------------------------------------------------------- schedule -- */

function Schedule({ plan, night, order, nights, trackFor }: {
  plan: Plan; night: Plan['nights'][number]; order: Map<Pass, number>;
  nights: ReactNode; trackFor: Props['trackFor'];
}) {
  const zone = zoneOf(plan.site.name);
  const list = plan.passes.filter((p) => p.night === night.night).sort(byTime);
  const save = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(calendarFile(plan, list));
    a.download = `skypass-${night.night}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const { lat, lon } = plan.site;
  return (
    <>
      <div className="sp-head"><div><h1>Observing schedule</h1><p className="sp-lede">{longDay(night.night)}</p></div>
        <div className="sp-row"><button type="button" className="sp-btn sp-main" disabled={!list.length} onClick={save}>Export calendar</button>
          <button type="button" className="sp-btn" onClick={() => window.print()}>Print</button></div></div>
      {nights}
      <Facts items={[['Station', plan.site.name.split(',')[0]],
        ['Coordinates', `${Math.abs(lat)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon)}° ${lon < 0 ? 'W' : 'E'}`],
        ['Expected cloud cover', night.cloud === null ? 'Not included' : pct(night.cloud)], ['Observing time', `${totalMinutes(list)} min`]]} />
      {list.length === 0 ? <p className="sp-lede" style={{ marginTop: 28 }}>No pass is scheduled on this night.</p> : (
        <>
          <section><h2>Passes to observe</h2>
            <table className="sp-t"><thead><tr><th>No.</th><th>Satellite</th><th className="sp-r">Local time</th><th className="sp-r">Rise</th>
              <th className="sp-r sp-hide">Highest</th><th className="sp-r sp-hide">Set</th><th className="sp-r">Elevation</th><th className="sp-r sp-hide">Magnitude</th><th className="sp-hide sp-noprint">Calendar</th></tr></thead>
              <tbody>{list.map((p) => (
                <tr key={p.__id}><td><b>{order.get(p)}</b></td><td><b>{p.name}</b><small>NORAD {p.norad_id}</small></td>
                  <td className="sp-r sp-nw"><b>{local(p.aos, zone)}</b></td>
                  <td className="sp-r">{hms(p.aos)}<small>{p.dir_aos}</small></td>
                  <td className="sp-r sp-hide">{hms(p.tca)}<small>{p.dir_tca}</small></td>
                  <td className="sp-r sp-hide">{hms(p.los)}<small>{p.dir_los}</small></td>
                  <td className="sp-r">{p.el_max.toFixed(1)}°</td><td className="sp-r sp-hide">{mag(p.magnitude)}</td>
                  <td className="sp-hide sp-noprint"><a href={googleCalendarUrl(p, plan.site.name)} target="_blank" rel="noreferrer noopener">Google</a></td></tr>
              ))}</tbody></table></section>
          <section><h2>Elevation during each pass</h2><Curves plan={plan} list={list} order={order} trackFor={trackFor} /></section>
        </>
      )}
    </>
  );
}

/* ----------------------------------------------------------- results -- */

const Result = ({ title, say, note, children }: { title: string; say: string; note: string; children: ReactNode }) => (
  <section><h2>{title}</h2><p className="sp-say">{say}</p>{children}<p className="sp-note">{note}</p></section>
);

function Results() {
  return (
    <>
      <h1>Experimental results</h1>
      <p className="sp-lede">Measured performance of each part of SkyPass.</p>
      <div className="sp-two" style={{ marginTop: 32 }}>
        <Result title="Value of the cloud forecast" say="The forecast helps when the station can skip cloudy nights."
          note="Gain in clear-sky observations over a planner that ignores weather, over 60 nights at six stations. A 100% budget is three passes on every night. Lines show the 95% interval.">
          <GainChart data={GAIN} h={330} /></Result>
        <Result title="Age of the orbital elements" say="Old orbital data makes the predicted time wrong."
          note="Mean error in the time of the highest point, on a logarithmic scale. 60 satellites over Chennai.">
          <AgeChart data={AGE} h={330} /></Result>
        <Result title="Quality of the schedule" say="The exact method found the best schedule in every test."
          note="Share of 2,000 random test cases in which each method found the best schedule.">
          <NamedBars data={EXACT} max={100} unit="%" title="Share of test cases with the best schedule" /></Result>
        <Result title="Cloud cover from a sky camera" say="Learned models measure cloud with a small error."
          note="Error in cloud cover, in percentage points; lower is better. 400 images of the WSISEG dataset (Xie et al., 2020), taken by one camera.">
          <NamedBars data={CAMERA} max={27} unit="" title="Error in cloud cover, percentage points" /></Result>
      </div>
    </>
  );
}

/* ----------------------------------------------------------- observe -- */

function Live({ plan, now, dark, trackFor, onDark, onClose, onHome }: {
  plan: Plan; now: number; dark: boolean; trackFor: Props['trackFor'];
  onDark: () => void; onClose: () => void; onHome: () => void;
}) {
  const [p, next] = plan.passes.filter((q) => ms(q.los) > now).sort(byTime);
  const up = p ? now >= ms(p.aos) : false;
  const s = p ? Math.max(0, Math.round(((up ? ms(p.los) : ms(p.aos)) - now) / 1000)) : 0;
  return (
    <div className={'sp sp-live' + (dark ? ' sp-night' : '')}>
      <header className="sp-top"><div className="sp-wrap"><Logo onClick={onHome} />
        <div className="sp-row"><button type="button" className="sp-btn" aria-pressed={dark} onClick={onDark}>{dark ? 'Day display' : 'Night display'}</button>
          <button type="button" className="sp-btn" onClick={onClose}>Close</button></div></div></header>
      <div className="sp-wrap">
        {!p ? (
          <><h1>No scheduled pass remains</h1><p className="sp-lede">Compute a new schedule to continue observing.</p></>
        ) : (
          <>
            <div className="sp-count"><div><h2>{p.name} {up ? 'sets in' : 'rises in'}</h2>
              <p className="sp-clock">{s >= 3600 ? `${two(Math.floor(s / 3600))}:` : ''}{two(Math.floor(s / 60) % 60)}:{two(s % 60)}</p></div>
              <table className="sp-t"><tbody>
                <tr><th scope="row">Rise</th><td>{hms(p.aos)}</td><td>{dir(p.dir_aos)}</td></tr>
                <tr><th scope="row">Highest</th><td>{hms(p.tca)}</td><td>{dir(p.dir_tca)}, {p.el_max.toFixed(1)}°</td></tr>
                <tr><th scope="row">Set</th><td>{hms(p.los)}</td><td>{dir(p.dir_los)}</td></tr></tbody></table></div>
            <section style={{ marginTop: 16 }}><Elevation pass={p} track={trackFor(p)} h={350} limit={plan.site.mask} at={now} />
              <p className="sp-note" style={{ paddingBottom: 24 }}>{next ? `Next pass: ${next.name} on ${shortDay(next.aos)} at ${hm(next.aos)}. ` : 'This is the last pass. '}
                {p.magnitude !== null && `Magnitude ${mag(p.magnitude)}. `}{p.cloud !== null && `Expected cloud cover ${pct(p.cloud)}. `}Time now {hms(iso(now))} UTC.</p></section>
          </>
        )}
      </div>
    </div>
  );
}
