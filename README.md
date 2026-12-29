# Signal Sketch — A Learning Tool for Biomedical Engineering Students

> Made just for fun, and to be genuinely useful while you learn. 🎓

**Signal Sketch** is a free, interactive learning tool for biomedical
engineering students. It turns the ideas from your signals course — sampling,
noise, baseline wander, filtering, spectra, heart-rate variability — into
something you can poke, slide, break, and fix in the browser.

No installs, no patient data, no account. Every trace is synthetic,
generated on the spot from a mathematical model. Think of it as a friendly
lab bench that fits in a browser tab.

![For students](https://img.shields.io/badge/for-biomedical%20engineering%20students-2ee6a8)
![Data](https://img.shields.io/badge/data-100%25%20synthetic-blue)
![Build](https://img.shields.io/badge/build-none-lightgrey)

## What you can play with

| View | What it teaches |
| --- | --- |
| **Monitor** | Generate a heartbeat-like signal, add noise and baseline wander, filter it, and compare before / after live. |
| **Analysis** | Frequency spectrum, amplitude distribution, RR intervals, and a measured quality report (SDNN, RMSSD, noise reduction). |
| **Pipeline** | How a processing chain is structured: source → disturbance → cleanup → detection → presentation. |
| **API** | API-first thinking: endpoints that return real responses from the same signal core. |
| **Sessions** | Fictional session summaries, the kind of list a real system pages through. |

## Try it in 10 seconds

Open `index.html`, or serve the folder:

```bash
python3 -m http.server 8000
# visit http://localhost:8000
```

Then try the **"Preset: noisy ward"** button and see how much filter
strength it takes to rescue the trace without flattening the peaks.
That trade-off — clean vs. truthful — is half of biomedical signal
processing in one slider. 🙂

## Mini exercises for students

1. **Find the breaking point.** Raise noise until peak detection starts
   missing beats. What fails first: the filter, or the detector?
2. **Filter honesty.** At maximum filter strength the trace looks beautiful.
   Check the detected peak height and SDNN — what did the beauty cost?
3. **Spectrum detective.** In Analysis, watch which frequencies the cleanup
   removes and which it must keep to preserve the QRS shape.
4. **Rate check.** Set 120 bpm and confirm the detected rate follows.
   Where does the refractory period in peak detection matter?
5. **Read the core.** `src/signal.js` is pure and commented. Trace one
   sample from generation to the quality report.

## Architecture

The project is deliberately built the way a small professional system would
be, so it doubles as a software-design example:

```
┌────────────────┐   ┌──────────────────┐   ┌────────────────────┐
│  Signal core   │ → │  Quality report  │ → │  Views (5 panels)  │
│  src/signal.js │   │  peaks · HRV     │   │  monitor · analysis│
│  pure, no DOM  │   │  spectrum · hist │   │  pipeline · API    │
└────────────────┘   └──────────────────┘   └────────────────────┘
        ↑                                              │
        └──────────── tests (Node) ────────────────────┘
```

- **Separation of concerns:** the core knows nothing about the DOM; the view
  only renders what the core returns.
- **API-first:** the API view exposes the core through endpoint-shaped
  responses, the way a service boundary would.
- **Measured, not eyeballed:** every visual claim has a number behind it.
- **Tested:** `node tests/signal.test.mjs` exercises generation, filtering,
  peak detection, HRV, spectrum, and histogram without a browser.
- **Multilingual:** the full interface speaks English, Arabic (with
  right-to-left layout), French, German, Spanish, and Italian — pick from
  the language selector; the choice is remembered. Strings live in
  `src/i18n.js`, and `node tests/i18n.test.mjs` enforces key parity.

## Honest scope

- 100% synthetic data, generated locally. No patient or device data, ever.
- An **educational visualization**, not a medical device or diagnostic tool.
  Amplitudes are relative, not millivolts.
- A standalone open project, written from scratch for learning and fun.

## About the author

**Mohammad Yousef Samir Dayoub** — biomedical engineer (2025) building
medical and clinic systems, API-first, with six years of hands-on
electronics repair behind him. Still learning, still building, and happy if
this helps another student see signals a little more clearly.

## License

MIT — see [LICENSE](LICENSE). Use it, fork it, learn from it.
