import type { Ease, PresetAnim, PresetValue } from '../../src/core/types';
export type Ops = [string, Record<string, PresetValue>][];
export const S = (...k: [number, number, Ease?][]): PresetAnim => ({ k, u: 's' });
export const C = (...k: [number, number, Ease?][]): PresetAnim => ({ k, u: 'c' });
export type Opt = { dur?: number; trend?: [number, string]; i?: number };
export type Row = { name: string; fam: string; desc: string; tags: string; opt: Opt };
