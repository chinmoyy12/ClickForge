/** Voice recording from the microphone, straight to a WAV file next to the project and onto the timeline at the playhead. */
import { wav } from '../audio/mix'; import { SR, type Stereo } from '../audio/dsp'; import { fpsOf } from '../core/speed'; import { importPaths } from './actions'; import { player } from './player'; import { cf, fail, get, set, toast } from './store'; import { addTrack } from '../core/ops'; import { commit } from './store';
class Recorder {
  private st: MediaStream | null = null; private ctx: AudioContext | null = null; private an: AnalyserNode | null = null; private parts: Float32Array[] = []; private from = 0; private delay = 0;
  level() { if (!this.an) return 0; const d = new Float32Array(512); this.an.getFloatTimeDomainData(d); let m = 0; for (const x of d) m = Math.max(m, Math.abs(x)); return m; }
  async start() {
    try {
      this.st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); this.ctx = new AudioContext({ sampleRate: SR, latencyHint: 'interactive' });
      const src = this.ctx.createMediaStreamSource(this.st); this.an = this.ctx.createAnalyser(); this.an.fftSize = 512; src.connect(this.an); this.parts = [];
      await this.ctx.audioWorklet.addModule('./rec-worklet.js');
      const n = new AudioWorkletNode(this.ctx, 'cf-rec', { numberOfOutputs: 0 }); n.port.onmessage = (e) => this.parts.push(e.data as Float32Array); src.connect(n); this.from = get().playhead; this.delay = (this.ctx.baseLatency || 0) + (this.st.getAudioTracks()[0].getSettings() as { latency?: number }).latency! || this.ctx.baseLatency || 0; set({ recording: true }); if (get().project.tracks.some((t) => t.clips.length)) void player.play();
    } catch (e) { this.close(); const n = (e as Error).name; fail(new Error(n === 'NotAllowedError' ? 'Windows is blocking the microphone. Allow desktop apps in Settings, Privacy, Microphone.' : n === 'NotFoundError' ? 'No microphone was found. Plug one in and try again.' : (e as Error).message)); }
  }
  private close() { this.st?.getTracks().forEach((t) => t.stop()); void this.ctx?.close(); this.st = this.ctx = this.an = null; set({ recording: false }); }
  async stop() {
    player.pause(); this.close(); const skip = Math.round(this.delay * SR), n = this.parts.reduce((a, x) => a + x.length, 0); if (n - skip < SR / 5) { toast('Nothing was recorded.', 'warn'); return; } const all = new Float32Array(n); let at = 0; for (const x of this.parts) { all.set(x, at); at += x.length; } const x = all.slice(Math.max(0, skip)), b: Stereo = [x, x];
    try { const f = await cf.saveRecording(wav(b), get().project.name), s = get(), end = this.from + Math.ceil((x.length / SR) * fpsOf(s.project.settings.fps)); let t = s.project.tracks.find((q) => q.kind === 'audio' && !q.locked && !q.clips.some((c) => c.start < end && c.start + c.dur > this.from)); if (!t) { commit('Add track', (p) => addTrack(p, 'audio')[0]); t = get().project.tracks.filter((q) => q.kind === 'audio').find((q) => !q.clips.length); } await importPaths([f], { frame: this.from, trackId: t?.id }); toast('Recording added to the timeline.'); } catch (e) { fail(e); }
  }
}
export const recorder = new Recorder();
