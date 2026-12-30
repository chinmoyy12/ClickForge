/** Compiles every effect and transition shader and reports errors.  sh tests/run.sh tests/shaders.ts */
import { FX } from '../src/gl/fx'; import { TR } from '../src/gl/transitions'; import { fxSource, trSource } from '../src/gl/engine'; import { VERT } from '../src/gl/glsl';
const { ipcRenderer } = require('electron'); const gl = document.createElement('canvas').getContext('webgl2')!; let bad = 0;
const go = (id: string, src: string) => { const s = gl.createShader(gl.FRAGMENT_SHADER)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { bad++; const log = gl.getShaderInfoLog(s)!; const n = +(/0:(\d+)/.exec(log)?.[1] ?? 0); console.log(`FAIL ${id}: ${log.slice(0, 400)} >> ${src.split('\n')[n - 1]?.slice(0, 160)}`); } gl.deleteShader(s); }; void VERT;
for (const d of Object.values(FX)) if (!d.time) go(`fx ${d.id}`, fxSource(d)); for (const d of Object.values(TR)) go(`tr ${d.id}`, trSource(d));
console.log(`shaders ${Object.keys(FX).length + Object.keys(TR).length}, ${bad} failed`); ipcRenderer.invoke('exit', 0);
