import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Pass, TrackPoint } from '../types';
import { FORECAST } from '../lib/research';
import { hm, ms, words } from './format';
import type { Gain, Named } from './results';

/* Graphs for the simple view. Drawn at the real pixel width of their box so
 * lettering never shrinks, and told apart by line style, marker and label
 * instead of colour, so they survive a black and white printer. No grid. */

function Fig({ h, title, children }: {
  h: number; title: string; children: (w: number) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setW(Math.floor(el.clientWidth));
    read();
    const ob = new ResizeObserver(read);
    ob.observe(el);
    return () => ob.disconnect();
  }, []);
  return (
    <div ref={box} style={{ minHeight: w ? undefined : h }}>
      {w > 0 && (
        <svg className="sp-fig" width={w} height={h} viewBox={`0 0 ${w} ${h}`}
          role="img" aria-label={title}>{children(w)}</svg>
      )}
    </div>
  );
}

type Pt = [number, number];
const path = (pts: Pt[]): string =>
  'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L');

/** Elevation of one pass against time. The horizontal axis names the three
 *  moments an observer needs: rise, highest point and set. `at` draws the
 *  satellite's present position for observing mode. */
export function Elevation({ pass: p, track, h, limit, label = true, at }: {
  pass: Pass; track: TrackPoint[]; h: number; limit: number;
  label?: boolean; at?: number;
}) {
  const t0 = ms(p.aos);
  const span = Math.max(1, ms(p.los) - t0);
  const pointsIn = track.filter((q) => ms(q.t) >= t0 - 1000 && ms(q.t) <= t0 + span + 1000);
  if (pointsIn.length < 2) {
    return <div className="sp-wait" style={{ height: h }}>Loading the graph</div>;
  }
  return (
    <Fig h={h} title={`${p.name}. ${words(p)}`}>
      {(w) => {
        const L = label ? 74 : 44;
        const R = 26; const T = 34; const B = 66;
        const x = (f: number) => L + (w - L - R) * (0.09 + f * 0.82);
        const y = (e: number) => h - B - (h - B - T) * Math.max(0, e) / 90;
        const pts = pointsIn.map((q): Pt => [x((ms(q.t) - t0) / span), y(q.el)]);
        const first = pts[0]!; const last = pts[pts.length - 1]!;
        const f = (ms(p.tca) - t0) / span;
        const px = x(f); const py = y(p.el_max);
        /* Minute marks, thinned for passes that last for hours. */
        const step = [1, 5, 15, 60, 240].find((m) => span / 60_000 / m <= 16) ?? 720;
        const marks: number[] = [];
        for (let m = Math.ceil(t0 / (step * 60_000)) * step * 60_000; m < t0 + span; m += step * 60_000) marks.push(m);
        const names: [number, string, string][] = [
          [0, p.aos, p.dir_aos], [1, p.los, p.dir_los]];
        if ((w - L - R) * 0.82 * Math.min(f, 1 - f) > 52) names.push([f, p.tca, p.dir_tca]);

        let done: Pt[] = pts; let here: Pt | null = null;
        if (at !== undefined) {
          const k = Math.min(1, Math.max(0, (at - t0) / span));
          const i = pts.findIndex((q) => q[0] >= x(k));
          const b = pts[i < 0 ? pts.length - 1 : i]!; const a = pts[Math.max(0, (i < 0 ? pts.length : i) - 1)]!;
          const r = b[0] === a[0] ? 0 : (x(k) - a[0]) / (b[0] - a[0]);
          here = [a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r];
          done = k > 0 ? [...pts.filter((q) => q[0] < here![0]), here] : [];
        }
        return (
          <>
            <path className="sp-area" d={path([[first[0], h - B], ...pts, [last[0], h - B]]) + 'Z'} />
            <path className="sp-ax" d={`M${L} ${T - 8}V${h - B}H${w - R}`} />
            {[0, 30, 60, 90].map((e) => (
              <g key={e}><path className="sp-ax" d={`M${L} ${y(e)}h-7`} />
                <text x={L - 13} y={y(e) + 6} textAnchor="end">{e}</text></g>
            ))}
            {label && (
              <text textAnchor="middle" transform={`translate(18 ${(T + h - B) / 2}) rotate(-90)`}>Elevation (°)</text>
            )}
            <path className="sp-lim" d={`M${L} ${y(limit)}H${w - R}`} />
            {marks.map((m) => <path key={m} className="sp-tick" d={`M${x((m - t0) / span)} ${h - B}v5`} />)}
            {names.map(([k, t, d]) => (
              <g key={k}><path className="sp-ax" d={`M${x(k)} ${h - B}v9`} />
                <text className="sp-b" x={x(k)} y={h - B + 28} textAnchor="middle">{hm(t)}</text>
                <text x={x(k)} y={h - B + 50} textAnchor="middle">{d}</text></g>
            ))}
            <path className="sp-drop" d={`M${px} ${py}V${h - B}`} />
            {here && <path className="sp-cv sp-todo" d={path(pts)} />}
            {done.length > 1 && <path className="sp-cv" d={path(done)} />}
            {!here && <circle className="sp-open" cx={first[0]} cy={first[1]} r="5.5" />}
            <circle className="sp-open" cx={last[0]} cy={last[1]} r="5.5" />
            <circle className="sp-dot" cx={px} cy={py} r="5.5" />
            <text className="sp-b" x={px} y={py - 14} textAnchor="middle">{p.el_max.toFixed(1)}°</text>
            {here && <circle className="sp-now" cx={here[0]} cy={here[1]} r="11" />}
          </>
        );
      }}
    </Fig>
  );
}

/** Forecast skill against lead time, with the persistence baseline. */
export function SkillChart({ h }: { h: number }) {
  const v = FORECAST.skillByLead.slice(1);          // days 1 to 7
  const base = FORECAST.persistence;
  return (
    <Fig h={h} title={`Heidke skill score of the cloud forecast falls from ${v[0]} one day ahead to ${v[6]} seven days ahead. The persistence baseline is ${base}.`}>
      {(w) => {
        const L = 74; const R = 24; const T = 20; const B = 66;
        const x = (i: number) => L + 34 + i * (w - L - R - 68) / 6;
        const y = (s: number) => h - B - (h - B - T) * s / 0.4;
        const pts = v.map((s, i): Pt => [x(i), y(s)]);
        return (
          <>
            <path className="sp-ax" d={`M${L} ${T - 8}V${h - B}H${w - R}`} />
            {[0, 0.1, 0.2, 0.3, 0.4].map((s) => (
              <g key={s}><path className="sp-ax" d={`M${L} ${y(s)}h-7`} />
                <text x={L - 13} y={y(s) + 6} textAnchor="end">{s.toFixed(1)}</text></g>
            ))}
            {v.map((_, i) => (
              <g key={i}><path className="sp-ax" d={`M${x(i)} ${h - B}v7`} />
                <text x={x(i)} y={h - B + 27} textAnchor="middle">{i + 1}</text></g>
            ))}
            <text x={(L + w - R) / 2} y={h - 10} textAnchor="middle">Days ahead</text>
            <text textAnchor="middle" transform={`translate(18 ${(T + h - B) / 2}) rotate(-90)`}>Heidke skill score</text>
            <path className="sp-base" d={`M${L} ${y(base)}H${w - R}`} />
            <path className="sp-cv" d={path(pts)} />
            {pts.map((q, i) => <circle key={i} className="sp-dot" cx={q[0]} cy={q[1]} r="6" />)}
            <text className="sp-b" x={pts[0]![0] + 14} y={pts[0]![1] - 6}>Cloud forecast, {v[0]}</text>
            <text className="sp-b" x={w - R} y={y(base) - 11} textAnchor="end">Persistence, {base}</text>
            <text x={pts[6]![0]} y={pts[6]![1] + 28} textAnchor="middle">{v[6]}</text>
          </>
        );
      }}
    </Fig>
  );
}

const signed = (v: number): string =>
  (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v).toFixed(1);

/** Gain per observing budget with its 95% interval. */
export function GainChart({ data, h }: { data: Gain[]; h: number }) {
  return (
    <Fig h={h} title={`Gain in clear-sky observations by observing budget: ${data.map((d) => `${d.label.join(' ')} ${d.point}%, interval ${d.lo} to ${d.hi}`).join('; ')}`}>
      {(w) => {
        const L = 74; const R = 10; const T = 16; const B = 58;
        const y = (v: number) => T + (h - T - B) * (150 - v) / 170;
        const s = (w - L - R) / data.length; const bw = Math.min(54, s * 0.5);
        return (
          <>
            <path className="sp-ax" d={`M${L} ${T}V${h - B}`} />
            {[0, 50, 100, 150].map((v) => (
              <g key={v}><path className="sp-ax" d={`M${L} ${y(v)}h-7`} />
                <text x={L - 13} y={y(v) + 6} textAnchor="end">{v}</text></g>
            ))}
            {data.map((d, i) => {
              const x = L + s * (i + 0.42); const m = x + bw / 2;
              return (
                <g key={d.label[0]}>
                  <rect className={i === data.length - 1 ? 'sp-hi' : 'sp-lo'} x={x - bw / 2}
                    y={Math.min(y(0), y(d.point))} width={bw} height={Math.max(2, Math.abs(y(d.point) - y(0)))} />
                  <path className="sp-wh" d={`M${m + 9} ${y(d.lo)}V${y(d.hi)}M${m + 3} ${y(d.lo)}h12M${m + 3} ${y(d.hi)}h12`} />
                  <text className="sp-b" x={x} y={y(Math.max(d.point, 0)) - 9} textAnchor="middle">{signed(d.point)}</text>
                  <text x={x + 6} y={h - B + 26} textAnchor="middle">{d.label[0]}</text>
                  <text x={x + 6} y={h - B + 47} textAnchor="middle">{d.label[1]}</text>
                </g>
              );
            })}
            <path className="sp-ax" d={`M${L} ${y(0)}H${w - R}`} />
            <text textAnchor="middle" transform={`translate(18 ${(T + h - B) / 2}) rotate(-90)`}>Gain (%)</text>
          </>
        );
      }}
    </Fig>
  );
}

/** Timing error against the age of the orbital elements, logarithmic scale. */
export function AgeChart({ data, h }: { data: { days: number; error: number }[]; h: number }) {
  return (
    <Fig h={h} title={`Mean timing error by age of orbital elements: ${data.map((d) => `up to ${d.days} days ${d.error} s`).join('; ')}`}>
      {(w) => {
        const L = 74; const R = 24; const T = 16; const B = 62;
        const y = (v: number) => T + (h - T - B) * (2.3 - Math.log10(v)) / 4.3;
        const x = (i: number) => L + 28 + i * (w - L - R - 48) / (data.length - 1);
        const pts = data.map((d, i): Pt => [x(i), y(d.error)]);
        const tag = (i: number, dx: number, dy: number, a: 'start' | 'end', digits: number) => (
          <text className="sp-b" x={pts[i]![0] + dx} y={pts[i]![1] + dy} textAnchor={a}>
            {data[i]!.error.toFixed(digits)} s</text>
        );
        return (
          <>
            <path className="sp-ax" d={`M${L} ${T}V${h - B}H${w - R + 10}`} />
            {[0.01, 0.1, 1, 10, 100].map((v) => (
              <g key={v}><path className="sp-ax" d={`M${L} ${y(v)}h-7`} />
                <text x={L - 13} y={y(v) + 6} textAnchor="end">{v}</text></g>
            ))}
            {data.map((d, i) => (
              <g key={d.days}><path className="sp-ax" d={`M${x(i)} ${h - B}v7`} />
                <text x={x(i)} y={h - B + 26} textAnchor="middle">{d.days}</text></g>
            ))}
            <text x={(L + w - R) / 2} y={h - 8} textAnchor="middle">Age, up to (days)</text>
            <text textAnchor="middle" transform={`translate(18 ${(T + h - B) / 2}) rotate(-90)`}>Mean error (s)</text>
            <path className="sp-cv" d={path(pts)} />
            {pts.map((q, i) => <circle key={i} className="sp-dot" cx={q[0]} cy={q[1]} r="6" />)}
            {tag(0, -8, 27, 'start', 2)}{tag(5, -13, -4, 'end', 1)}{tag(7, -13, -2, 'end', 1)}
          </>
        );
      }}
    </Fig>
  );
}

/** Named bars with the value at the end; the SkyPass choice is black. */
export function NamedBars({ data, max, unit, title }: {
  data: Named[]; max: number; unit: string; title: string;
}) {
  const row = 58;
  return (
    <Fig h={data.length * row} title={`${title}: ${data.map((d) => `${d.name} ${d.value}${unit}`).join('; ')}`}>
      {(w) => data.map((d, i) => {
        const l = Math.max(3, (w - 70) * d.value / max);
        return (
          <g key={d.name}>
            <text className={d.ours ? 'sp-b' : undefined} x="0" y={i * row + 19}>{d.name}</text>
            <rect className={d.ours ? 'sp-hi' : 'sp-lo'} x="0" y={i * row + 27} width={l} height="20" />
            <text className="sp-b" x={l + 9} y={i * row + 43}>{d.value.toFixed(1)}{unit}</text>
          </g>
        );
      })}
    </Fig>
  );
}
