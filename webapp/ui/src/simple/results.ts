/* Published results shown on the Results page, from results/*.json:
 * exp 9 (gain and 95% interval), exp 8 (element age), exp 5 (exact schedules),
 * exp 10 (sky camera). Fixed findings, not live state. */

export interface Gain { label: [string, string]; point: number; lo: number; hi: number }

export const GAIN: Gain[] = [
  { label: ['Every', 'night'], point: -0.2, lo: -11.6, hi: 3.5 },
  { label: ['75%', 'budget'], point: 17.7, lo: -4.3, hi: 35.2 },
  { label: ['50%', 'budget'], point: 37.6, lo: 3.1, hi: 80.4 },
  { label: ['25%', 'budget'], point: 55.0, lo: 24.7, hi: 144.5 },
];

/** Mean error in the time of the highest point, by oldest age in the bin. */
export const AGE: { days: number; error: number }[] = [
  { days: 1, error: 0.051 }, { days: 2, error: 0.088 },
  { days: 3, error: 0.1 }, { days: 5, error: 0.195 },
  { days: 7, error: 0.468 }, { days: 14, error: 4.312 },
  { days: 30, error: 16.229 }, { days: 90, error: 75.31 },
];

export interface Named { name: string; value: number; ours?: boolean }

export const EXACT: Named[] = [
  { name: 'Exact method (SkyPass)', value: 100, ours: true },
  { name: 'Best score first', value: 98.9 },
  { name: 'Earliest end first', value: 63.5 },
  { name: 'Highest pass first', value: 62.7 },
  { name: 'Longest pass first', value: 61.1 },
];

export const CAMERA: Named[] = [
  { name: 'Fixed colour rule', value: 27.0 },
  { name: 'Tuned colour rule', value: 3.5 },
  { name: 'U-Net', value: 1.2 },
  { name: 'Boosted trees (SkyPass)', value: 1.2, ours: true },
];
