import type { Pass, Plan } from '../types';
import { utc } from '../lib/time';

/* Words and times for the simple view. */

/** Time zones of the preset stations; the planner itself works in UTC only. */
const ZONES: Record<string, string> = {
  'Chennai, India': 'Asia/Kolkata',
  'Bengaluru, India': 'Asia/Kolkata',
  'Leh, India': 'Asia/Kolkata',
  'Tucson, USA': 'America/Phoenix',
  Singapore: 'Asia/Singapore',
  'Reykjavik, Iceland': 'Atlantic/Reykjavik',
  'Svalbard, Norway': 'Arctic/Longyearbyen',
};

export const isPreset = (site: string): boolean => site in ZONES;

/** A custom position has no known zone, so the zone of this device is used. */
export const zoneOf = (site: string): string =>
  ZONES[site] ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

export const local = (iso: string, zone: string): string =>
  utc(iso).toLocaleTimeString('en-US',
    { hour: 'numeric', minute: '2-digit', timeZone: zone })
    .replace(/\s/g, ' ').toLowerCase();

/** "UTC+5:30" for the zone at that moment, summer time included. */
export function offsetOf(iso: string, zone: string): string {
  const part = new Intl.DateTimeFormat('en-US',
    { timeZone: zone, timeZoneName: 'shortOffset' })
    .formatToParts(utc(iso)).find((p) => p.type === 'timeZoneName')?.value;
  return (part ?? 'UTC').replace('GMT', 'UTC');
}

export const ms = (iso: string): number => utc(iso).getTime();
export const iso = (t: number): string => new Date(t).toISOString().slice(0, 19);
export const hm = (s: string): string => s.slice(11, 16);
export const hms = (s: string): string => s.slice(11, 19);
export const two = (v: number): string => String(v).padStart(2, '0');
export const num = (v: number): string => v.toLocaleString('en-US');

const date = (s: string, o: Intl.DateTimeFormatOptions): string =>
  new Date(s.slice(0, 10) + 'T00:00:00Z')
    .toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' }).replace(',', '');

export const longDay = (s: string): string =>
  date(s, { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDay = (s: string): string =>
  date(s, { weekday: 'short', day: 'numeric', month: 'short' });
export const plainDay = (s: string): string =>
  date(s, { day: 'numeric', month: 'long' });

export const pct = (v: number | null): string =>
  v === null ? 'n/a' : `${Math.round(v * 100)}%`;
export const mag = (v: number | null): string =>
  v === null ? 'n/a' : `${v >= 0 ? '+' : '\u2212'}${Math.abs(v).toFixed(1)}`;

export function mins(s: number): string {
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
  return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
}

const WORD: Record<string, string> = { N: 'north', E: 'east', S: 'south', W: 'west' };

/** "ENE" to "east-northeast". */
export function dir(d: string): string {
  const w = [...d].map((c) => WORD[c] ?? c);
  return w.length === 3 ? `${w[0]}-${w[1]}${w[2]}` : w.join('');
}

export const words = (p: Pass): string =>
  `Rises in the ${dir(p.dir_aos)}, reaches ${Math.round(p.el_max)}° in the `
  + `${dir(p.dir_tca)} and sets in the ${dir(p.dir_los)}`;

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const count = (n: number): string => COUNT[n] ?? String(n);

export type Status = 'scheduled' | 'clash' | 'spare';
export const statusOf = (p: Pass): Status =>
  p.selected ? 'scheduled' : p.conflicts.length ? 'clash' : 'spare';
export const LABEL: Record<Status, string> = {
  scheduled: 'Scheduled', clash: 'Conflict', spare: 'Not selected',
};

export const totalMinutes = (l: Pass[]): number =>
  Math.round(l.reduce((a, p) => a + p.duration_s, 0) / 60);

/** The observing night a moment belongs to, by local solar time, the same
 *  rule the scheduler uses. */
export const nightOf = (t: number, lon: number): string =>
  iso(t + (lon / 15 - 12) * 3_600_000).slice(0, 10);

/** One night's schedule as an iCalendar file, built from the plan on screen so
 *  the file always matches what the reader sees. */
export function calendarFile(plan: Plan, passes: Pass[]): Blob {
  const stamp = (s: string) => s.replace(/[-:]/g, '') + 'Z';
  const text = (s: string) => s.replace(/([\\;,])/g, '\\$1');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SkyPass//Planner//EN'];
  for (const p of passes) {
    lines.push('BEGIN:VEVENT', `UID:${p.norad_id}-${stamp(p.aos)}@skypass`,
      `DTSTAMP:${stamp(plan.generated)}`, `DTSTART:${stamp(p.aos)}`,
      `DTEND:${stamp(p.los)}`, `SUMMARY:${text(p.name)} pass`,
      `LOCATION:${text(plan.site.name)}`,
      `DESCRIPTION:${text(`${p.dir_aos} to ${p.dir_los}, highest ${p.el_max.toFixed(1)} deg ${p.dir_tca}`)}`,
      'END:VEVENT');
  }
  lines.push('END:VCALENDAR', '');
  return new Blob([lines.join('\r\n')], { type: 'text/calendar' });
}
