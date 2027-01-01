/** Packs finished preview frames as JPEG away from the window's own thread, where Chromium waits for idle time before every picture. */
const post = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage(m: unknown): void };
let cv: OffscreenCanvas | null = null;
post.onmessage = (e: MessageEvent) => { const { id, pic } = e.data as { id: number; pic: ImageBitmap }; void (async () => { try { if (!cv || cv.width !== pic.width || cv.height !== pic.height) cv = new OffscreenCanvas(pic.width, pic.height); cv.getContext('2d', { alpha: false, willReadFrequently: true })!.drawImage(pic, 0, 0); pic.close(); post.postMessage({ id, blob: await cv.convertToBlob({ type: 'image/jpeg', quality: 0.94 }) }); } catch (x) { post.postMessage({ id, error: String(x) }); } })(); };
