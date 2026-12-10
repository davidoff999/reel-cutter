// Reel cutter · speech-to-text worker · GNU AGPL v3.0 or later
// Runs Whisper (base, 8-bit, with word timings) in the browser with transformers.js.
// The library loads from jsDelivr and the model from Hugging Face; the browser caches both.
import { pipeline, env, Tensor } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;

const MODEL = 'onnx-community/whisper-base_timestamped';
const TOTAL_BYTES = 80.5e6;
const loaded = {};
const post = m => self.postMessage(m);
const modelProgress = () => post({ type: 'progress', stage: 'model', p: Math.min(1, Object.values(loaded).reduce((a, b) => a + b, 0) / TOTAL_BYTES) });

let asr = null;
async function load() {
  if (asr) return asr;
  post({ type: 'progress', stage: 'model', p: 0 });
  asr = await pipeline('automatic-speech-recognition', MODEL, {
    device: 'wasm',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    progress_callback: p => {
      if (p.status === 'progress' && p.file && typeof p.loaded === 'number') { loaded[p.file] = p.loaded; modelProgress(); }
    }
  });
  return asr;
}

const SR = 16000;
const rms = (a, s, e) => { let t = 0; for (let i = s; i < e; i++) t += a[i] * a[i]; return Math.sqrt(t / Math.max(1, e - s)); };

// transformers.js does not detect the language itself (it falls back to English and
// translates), so ask Whisper directly: one decoder step after <|startoftranscript|>,
// then compare its scores for every language token. Votes over up to 3 loud windows.
async function detectLanguage(run, audio) {
  const W = 30 * SR, gc = run.model.generation_config, langs = Object.entries(gc.lang_to_id || {});
  if (!langs.length) return null;
  const starts = [];
  for (let s = 0; s < audio.length; s += 15 * SR) starts.push([s, rms(audio, s, Math.min(audio.length, s + W))]);
  starts.sort((a, b) => b[1] - a[1]);
  const votes = {};
  for (const [s] of starts.slice(0, 3)) {
    const { input_features } = await run.processor(audio.subarray(s, Math.min(audio.length, s + W)));
    const ids = new Tensor('int64', BigInt64Array.from([BigInt(gc.decoder_start_token_id)]), [1, 1]);
    const out = await run.model({ input_features, decoder_input_ids: ids });
    const V = out.logits.dims.at(-1), d = out.logits.data, base = d.length - V;
    let best = null, bv = -Infinity;
    for (const [tok, id] of langs) if (d[base + id] > bv) { bv = d[base + id]; best = tok.slice(2, -2); }
    votes[best] = (votes[best] || 0) + 1;
  }
  return Object.entries(votes).sort((a, b) => b[1] - a[1])[0][0];
}
// lines Whisper is known to invent over silence or music
const JUNK = /^(thank you\.?|thanks for watching!?|sous-titr.*|merci d'avoir regard.*|[\[(]?music[\])]?)$/i;

// words already kept end where the next window may start again: skip re-heard words
function handoffPrev(words) { return words.length ? words[words.length - 1].e - 0.05 : -1; }
// group words into transcript lines: a sentence, a pause over 1 s, or about 90 characters
function toLines(W) {
  const L = []; let cur = null;
  for (const x of W) {
    if (cur && (x.s - cur.e > 1 || cur.text.length > 90)) { L.push(cur); cur = null; }
    if (!cur) cur = { s: x.s, e: x.e, text: '', w: [] };
    cur.w.push(x); cur.e = x.e; cur.text = cur.text ? cur.text + ' ' + x.w : x.w;
    if (/[.?!…]["»”]?$/.test(x.w) && cur.text.length > 20) { L.push(cur); cur = null; }
  }
  if (cur) L.push(cur);
  return L;
}

self.onmessage = async e => {
  if (e.data.type !== 'run') return;
  const audio = e.data.audio;
  let language = e.data.language;
  try {
    const run = await load();
    if (!language || language === 'auto') {
      post({ type: 'progress', stage: 'lang', p: 0 });
      try { language = await detectLanguage(run, audio); } catch (err) { language = null; }
      post({ type: 'lang', language });
    }
    const words = [], dur = audio.length / SR;
    let off = 0, handoff = 0;
    while (off < audio.length) {
      // windows of up to 30 s, cut at the quietest moment of their last 4 s
      let end = Math.min(audio.length, off + 30 * SR);
      if (end < audio.length) {
        let best = end, bv = Infinity;
        for (let s = end - 4 * SR; s < end - 800; s += 800) { const v = rms(audio, s, s + 800); if (v < bv) { bv = v; best = s + 400; } }
        end = best;
      }
      const chunk = audio.subarray(off, end), t0 = off / SR, last = end >= audio.length, cd = chunk.length / SR;
      let next = end;
      if (rms(chunk, 0, chunk.length) > 0.004) {
        const opts = { return_timestamps: 'word', task: 'transcribe' };
        if (language) opts.language = language;
        const r = await run(chunk, opts);
        // word pieces that do not start with a space continue the previous word ("j" + "'adore")
        const W = [];
        for (const c of r.chunks || []) {
          const raw = c.text || '', w = raw.trim(), cs = c.timestamp[0], ce = c.timestamp[1];
          if (!w || cs == null) continue;
          const e = ce == null ? Math.min(cd, cs + 0.4) : ce;
          if (W.length && !/^\s/.test(raw)) { const p = W[W.length - 1]; p.w += w; p.e = Math.max(p.e, e); }
          else W.push({ w, s: cs, e });
        }
        // Whisper drops or garbles words near a window's end, so only words that finish a
        // sentence at least a second before the end are kept; the next window starts there
        // (a little earlier, so the first word is heard whole) and transcribes the rest again.
        let keep = W.length;
        if (!last) {
          const lim = cd - 1;
          let k = -1, j = -1;
          W.forEach((x, i) => { if (x.e <= lim) { j = i; if (/[.?!…]["»”]?$/.test(x.w)) k = i; } });
          const cut = k >= 0 && W[k].e > 3 ? k : (j >= 0 && W[j].e > 3 ? j : -1);
          if (cut >= 0) { keep = cut + 1; handoff = t0 + W[cut].e; next = Math.max(off + SR, Math.round((handoff - 0.3) * SR)); }
          else handoff = end / SR;
        }
        for (const x of W.slice(0, keep)) {
          const s = t0 + x.s, e = t0 + x.e;
          if ((s + e) / 2 < handoffPrev(words) ) continue;
          words.push({ w: x.w, s: +s.toFixed(2), e: +Math.max(e, s + 0.05).toFixed(2) });
        }
      }
      off = next;
      post({ type: 'progress', stage: 'speech', p: off / audio.length, t: off / SR, dur });
    }
    const segs = toLines(words).filter(l => !JUNK.test(l.text));
    post({ type: 'done', segments: segs, language });
  } catch (err) {
    post({ type: 'error', msg: String((err && err.message) || err) });
  }
};
