import { Cancelled, exportProject, type Job } from './job';
const { ipcRenderer } = require('electron');
let stop = false;
ipcRenderer.on('cancel', () => (stop = true));
ipcRenderer.on('job', async (_e: unknown, job: Job) => {
  try { const r = await exportProject(job, (p) => ipcRenderer.send('render:progress', p), () => stop); ipcRenderer.send('render:done', job.id, r); }
  catch (e: any) { ipcRenderer.send('render:done', job.id, { ok: false, cancelled: e instanceof Cancelled, error: e instanceof Cancelled ? 'Export cancelled' : e.message, stack: e.stack }); }
});
ipcRenderer.send('render:ready');
