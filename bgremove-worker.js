/* bgremove-worker.js - runs the background-removal AI off the main thread.
 *
 * Module worker, started by the Background Remover in image-tools.js.
 * Without it the model's ~20 s inference blocked the page completely
 * (no scrolling, no clicks, possible "Page unresponsive"). Same library,
 * version and model as the main-thread fallback, so results are identical.
 * The worker is kept alive between images so the model loads only once.
 *
 * In:  {id, file (Blob)}
 * Out: {ready} once loaded | {id, key, current, total} progress |
 *      {id, done, blob} | {id, error}
 */
import { removeBackground } from 'https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm';

self.postMessage({ ready: true });

self.onmessage = async function (e) {
  var id = e.data && e.data.id;
  try {
    var blob = await removeBackground(e.data.file, {
      model: 'isnet_fp16',
      output: { format: 'image/png', quality: 1 },
      progress: function (key, current, total) {
        self.postMessage({ id: id, key: String(key), current: current, total: total });
      }
    });
    self.postMessage({ id: id, done: true, blob: blob });
  } catch (err) {
    self.postMessage({ id: id, error: String((err && err.message) || err) });
  }
};
