/** Browser-side harness: loaded in an Electron window by tests/electron-run.cjs with node available. */
import { Engine, type FrameProvider } from '../src/gl/engine';
import { SceneRenderer, SCENES } from '../src/gl/scenes';
(window as any).lab = { Engine, SceneRenderer, SCENES };
export type { FrameProvider };
