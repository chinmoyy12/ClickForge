/** Everything the editor window can ask the main process to do. */
import type { Media, Preset } from '../core/types';
import type { ExportSettings, Progress, Result } from '../render/job';
import type { Solved } from '../core/solve';
import type { Motion } from '../core/track';
import type { PointsResult, Work } from '../render/work';
import type { Project } from '../core/types';
export type ProxyEvent = { id: string; done: number; total: number; ready: boolean; error?: string };
export type ExportEvent = { id: string; name: string; state: 'waiting' | 'running' | 'done' | 'failed' | 'cancelled'; progress?: Progress; result?: Result; error?: string; out: string; thumb?: string };
export type Lut = { id: string; name: string; size: number; data: string };
export type Settings = { proxy: number; favourites: string[]; recent: string[]; used: Record<string, number>; recentFiles: { path: string; name: string; at: number }[]; hw: string; tips: boolean; volume: number; /** Glass level */ look: 'auto' | 'full' | 'light' | 'solid'; /** Largest preview size while playing */ top: number; /** Render heavy parts while idle */ bgRender: boolean; /** Version whose launch animation was shown in full */ intro: string; lastDir?: string; /** Export settings saved by name */ exportPresets: { name: string; prof: string; short: number; s: Omit<ExportSettings, 'out' | 'w' | 'h'> }[] };
export interface Api {
  platform: string; version: string; intro: 'full' | 'quick' | 'none';
  pathOf(f: File): string;
  settings(): Promise<Settings>; saveSettings(s: Partial<Settings>): Promise<void>;
  pickMedia(): Promise<string[]>; importFiles(paths: string[]): Promise<{ media: Media[]; errors: string[] }>;
  samples(): Promise<string[]>;
  ensure(list: Media[], short: number): Promise<string[]>;
  frames(m: Media, short: number, list: number[]): Promise<(Uint8Array | null)[]>;
  still(m: Media): Promise<Uint8Array>; pcm(m: Media): Promise<ArrayBuffer>;
  relink(m: Media): Promise<Media | null>;
  scenes(m: Media): Promise<number[]>;
  presets(): Promise<{ builtin: Preset[]; user: Preset[]; problems: string[] }>; saveUserPresets(l: Preset[]): Promise<void>; exportPack(l: Preset[]): Promise<string | null>; importPack(): Promise<Preset[] | null>;
  /** Ask where to save, then write text. */ saveText(o: { title: string; name: string; ext: string; kind: string }, text: string): Promise<string | null>; openText(o: { title: string; ext: string[]; kind: string }): Promise<{ name: string; text: string } | null>;
  /** Keeps a voice recording and returns its path */ saveRecording(wav: Uint8Array, project: string): Promise<string>;
  pickModel(): Promise<{ name: string; data: ArrayBuffer } | null>;
  importLut(): Promise<Lut | null>; pickSrt(): Promise<string | null>;
  open(path?: string): Promise<{ path: string; json: string } | null>; save(json: string, path: string | null, name: string): Promise<string | null>;
  autosave(json: string): Promise<void>; recover(): Promise<{ json: string; at: number } | null>; clean(): Promise<void>; backups(): Promise<{ path: string; at: number }[]>;
  pickExport(name: string, ext: string): Promise<string | null>; export(p: Project, s: ExportSettings, name: string): Promise<string>; cancelExport(id: string): Promise<void>; encoders(): Promise<string[]>;
  reveal(path: string): void; openFile(path: string): void; work(j: Extract<Work, { type: 'points' }>): Promise<PointsResult>; work(j: Extract<Work, { type: 'motion' }>): Promise<Motion[]>; work(j: Extract<Work, { type: 'camera' }>): Promise<Solved>; work(j: Extract<Work, { type: 'roto' }>): Promise<{ matte: Media; found: number }>; work(j: Extract<Work, { type: 'person' }>): Promise<{ matte: Media; found: number }>; stopWork(): Promise<void>;
  cacheSize(): Promise<number>; clearCache(): Promise<void>; dirty(d: boolean): void; quit(): void; log(level: string, msg: string): void;
  on(ch: 'proxy', f: (e: ProxyEvent) => void): () => void; on(ch: 'export', f: (e: ExportEvent) => void): () => void; on(ch: 'flow', f: (e: { id: string; p: number }) => void): () => void; on(ch: 'open-file', f: (p: string) => void): () => void; on(ch: 'close-request', f: () => void): () => void;
}
