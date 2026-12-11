/* upscaler-ai-worker.js - runs the ESRGAN model off the main thread.
 *
 * Loaded by upscaler-engine.js (new Worker). The page stays responsive
 * while the model works, progress arrives as messages, and Cancel simply
 * terminates this worker. Same CDN files and versions as the main-thread
 * path, so the output is pixel-identical to it.
 *
 * Messages in:  {scale: 2|4, w, h, buf (RGBA ArrayBuffer), patchSize, padding}
 * Messages out: {ready: backend} | {p: 0..1} | {done, w, h, buf (RGBA)} | {error}
 */
self.window = self; /* the UMD bundles look for a window global */
var CDN = {
  tf: 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js',
  m2: 'https://cdn.jsdelivr.net/npm/@upscalerjs/esrgan-medium@1.0.0-beta.11/dist/umd/2x.min.js',
  m4: 'https://cdn.jsdelivr.net/npm/@upscalerjs/esrgan-medium@1.0.0-beta.11/dist/umd/4x.min.js',
  lib: 'https://cdn.jsdelivr.net/npm/upscaler@1.0.0/dist/browser/umd/upscaler.min.js'
};
var instances = {};
var loadedTf = false;

function getUpscaler(scale) {
  var key = scale >= 4 ? '4' : '2';
  if (instances[key]) return instances[key];
  if (!loadedTf) { importScripts(CDN.tf); loadedTf = true; }
  importScripts(key === '4' ? CDN.m4 : CDN.m2);
  if (typeof self.Upscaler !== 'function') importScripts(CDN.lib);
  var glob = key === '4' ? 'ESRGANMedium4x' : 'ESRGANMedium2x';
  var model = self[glob] || (self.ESRGANMedium && (self.ESRGANMedium[key + 'x'] || self.ESRGANMedium['x' + key]));
  if (!model) throw new Error('model global missing (' + glob + ')');
  instances[key] = new self.Upscaler({ model: model });
  return instances[key];
}

self.onmessage = function (e) {
  var m = e.data;
  (async function () {
    var up = getUpscaler(m.scale);
    await self.tf.ready();
    var backend = self.tf.getBackend();
    /* Without OffscreenCanvas WebGL, TF.js falls back to its CPU backend,
       which is many times slower than the main-thread GPU path. Report it
       so the engine can use the main thread instead. */
    if (backend !== 'webgl' && backend !== 'webgpu') throw new Error('worker backend is ' + backend);
    self.postMessage({ ready: backend });
    var input = self.tf.browser.fromPixels(new ImageData(new Uint8ClampedArray(m.buf), m.w, m.h));
    var out;
    try {
      out = await up.execute(input, {
        output: 'tensor', patchSize: m.patchSize || 64, padding: m.padding || 2,
        progress: function (p) { self.postMessage({ p: p }); }
      });
    } finally { input.dispose(); }
    var oh = out.shape[0], ow = out.shape[1];
    var rgb = await out.data();
    out.dispose();
    var rgba = new Uint8ClampedArray(ow * oh * 4);
    for (var i = 0, j = 0; i < rgb.length; i += 3, j += 4) {
      rgba[j] = rgb[i]; rgba[j + 1] = rgb[i + 1]; rgba[j + 2] = rgb[i + 2]; rgba[j + 3] = 255;
    }
    self.postMessage({ done: true, w: ow, h: oh, buf: rgba.buffer }, [rgba.buffer]);
  })().catch(function (err) {
    self.postMessage({ error: String((err && err.message) || err) });
  });
};
