# Reel cutter

Turn one long video into as many short social-media reels as it holds, right in your browser.

Drop in a talk, podcast, interview, course or vlog. Reel cutter transcribes the speech on your own computer, Claude reads the transcript and picks every self-contained moment worth posting, and each one is reframed, captioned and rendered as its own video for TikTok, Instagram Reels, YouTube Shorts, LinkedIn, X and more.

**Your video never leaves your computer.** Only the transcript text is sent to Claude, using your own Anthropic API key.

<p align="center"><img src="docs/demo.gif" width="288" alt="A reel playing in the phone preview: hook title at the top, word-by-word captions with the spoken word highlighted"></p>

![Reel cutter: the source video and timeline on the left, the 9:16 phone preview on the right](docs/screenshot.jpg)

## Features

- **Finds the reels for you.** Claude reads the whole transcript and returns every moment that stands on its own: a complete idea, story, tip or joke with a hook in the first seconds, cut on sentence boundaries. Each reel gets an on-screen hook title and a ready-to-post caption with hashtags, in the language spoken in the video.
- **Works without an API key too.** Reels are then picked from movement, loudness peaks and scene changes.
- **On-device transcription** with Whisper (base, with word timings), in the spoken language, detected automatically (French, English, Hebrew, Spanish, German and more).
- **Smart framing**: follows the action, centres, or fits the whole frame over a blurred background.
- **Every format in one pass**: 9:16 vertical, 4:5 portrait, 1:1 square and 16:9 landscape, each saved as its own file.
- **Word-by-word captions** in four looks (Pop, Box, Minimal, Highlight), with position, size, words on screen, colours and fonts. Hebrew and Arabic captions read right to left.
- **Silence remover** (jump cuts) and **filler-word remover** (euh, um, uh, hmm, אה…).
- **Editable transcript**: correct any word and the captions update; switch to "Cut words" to click any word, false start or stumble out of the video; set a reel's start or end from any line.
- **Full control of each reel**: play, trim, retitle, remove, or add your own.

## Screenshots

**Four caption looks**, with right-to-left Hebrew and Arabic:

![Pop, Box, Minimal and Highlight captions, and a Hebrew caption reading right to left](docs/caption-styles.jpg)

**Every format in one pass:**

![The same reel in 9:16, 4:5, 1:1 and 16:9](docs/formats.jpg)

**Cut words from the transcript:** click a word, a false start or a stumble, and it disappears from the video and the captions:

![The transcript in Cut words mode, with two words struck through inside the selected reel](docs/cut-words.jpg)

<sub>Demo footage: a lavender field, with the soundtrack from John F. Kennedy's 1961 inaugural address (public domain).</sub>

## Use it

**Online:** <https://davidoff999.github.io/reel-cutter/>

Reel cutter is a static web page: no server, no account.

### Install it as an app

In Chrome or Edge, open the link above and click **Install the app** at the top of the page, or the install icon in the address bar. Reel cutter then opens in its own window, has an icon in your Start menu or Dock, works offline once the speech model has been downloaded, and can open videos straight from your file manager ("Open with → Reel cutter").

**On your computer:** the page must be served over http, because the speech model runs in a web worker. In this folder, run either:

```bash
python3 -m http.server 8000
# or
npx serve .
```

then open <http://localhost:8000>.

### Claude API key (optional)

To let Claude pick the reels, paste an Anthropic API key into the settings. Get one at [console.anthropic.com](https://console.anthropic.com). The key is stored only in your browser (`localStorage`) and sent only to `api.anthropic.com`. Choose Sonnet (recommended), Opus (best, slower) or Haiku (fastest, cheapest). Each time Claude picks reels, the transcript is sent once; see [Anthropic's pricing](https://www.anthropic.com/pricing) for what that costs.

Without a key, everything else works and reels are picked from movement and sound.

## Publish your own copy

1. **GitHub Pages:** in your fork, go to Settings → Pages, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and save. The site appears at `https://<your-user>.github.io/reel-cutter/` after a minute.
2. **Microsoft Store (optional):** the app is a Progressive Web App, so it can be packaged as MSIX for free:
   1. Create a free developer account in [Partner Center](https://partner.microsoft.com/dashboard) and reserve the app name (Apps and games → New product → MSIX or PWA app).
   2. Copy the Package ID, Publisher ID and Publisher display name from Product management → Product identity.
   3. Open [PWABuilder](https://www.pwabuilder.com), enter your GitHub Pages address, choose **Package for stores → Windows**, paste those three values and download the package.
   4. Submit the `.msixbundle` in Partner Center. The Store signs and hosts it, so users get no security warnings.

## How it works

1. The soundtrack is decoded in the browser. Loudness, motion, colour and scene changes are measured from sampled frames.
2. [Whisper base](https://huggingface.co/onnx-community/whisper-base_timestamped) runs in a web worker through [transformers.js](https://github.com/huggingface/transformers.js) and ONNX Runtime (WebAssembly). The first scan downloads about 80 MB; your browser caches it. Audio is processed in 30-second windows that restart at the last complete sentence, so no words are lost between windows. Word timings are then snapped to the actual sound, so music or pauses are not mistaken for speech.
3. The transcript, with timings, energy levels and scene changes, goes to Claude, which returns the reels as JSON.
4. Rendering plays each reel through a canvas (crop, captions, title, fades) and records it with `MediaRecorder` as MP4, or WebM where MP4 recording isn't available.

## Browser support

Tested in recent **Chrome** on a computer, and it should work the same in **Edge**. Other browsers may work with limits, for example recording WebM instead of MP4. Rendering runs in real time, so keep the tab open and visible while it works.

## Limits

- The base speech model can be weak on strong accents and fast speech, and often leaves "um" and "euh" out of the transcript, so the filler remover only catches those it writes down.
- Silence removal needs real pauses; music under the speech hides them.
- Very large files (over about 1.5 GB) skip the audio analysis.

## Contributing

Issues and pull requests are welcome. The app is `index.html` (interface, analysis, Claude, rendering) and `asr-worker.js` (speech recognition), plus `manifest.webmanifest`, `sw.js` (offline cache) and `icons/` for installing it.

## Licence

Copyright (C) 2026 David.

Reel cutter is free software: you can redistribute it and/or modify it under the terms of the **GNU Affero General Public License v3.0** or later. If you run a modified version as an online service, you must offer its source code to its users. See [LICENSE](LICENSE).

Built with:

- [Whisper](https://github.com/openai/whisper) by OpenAI (MIT), in the ONNX build by [onnx-community](https://huggingface.co/onnx-community)
- [transformers.js](https://github.com/huggingface/transformers.js) by Hugging Face (Apache 2.0)
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) by Microsoft (MIT)
- Fonts from [Google Fonts](https://fonts.google.com) (SIL Open Font License): Archivo, Inter, Heebo, Rubik, Assistant, Noto Sans Hebrew, Secular One, Varela Round, Frank Ruhl Libre
- [Claude](https://www.anthropic.com/claude) by Anthropic, through your own API key
