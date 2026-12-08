# Browser QA

Plays every prepared game of every rule preset step by step in a real browser
engine, presses every control, opens the drawer and its tabs, and checks for
script errors, a blank board, sideways scrolling and a stale address-bar link.

Serve a build first: `npm run build && npx vite preview site --port 4173`
(or `python3 -m http.server 4173` inside `dist/`).

- `node scripts/browser-qa/devices.cjs "iPhone 15" [checkers,go]` runs Chromium
  with a Playwright device profile (touch, phone viewport), including real taps.
- `xvfb-run -a python3 scripts/browser-qa/webkit.py 1440 900 [games] [--custom]`
  runs WebKit (the Safari engine) through WebKitGTK's WebDriver
  (`apt install webkit2gtk-driver xvfb`, `pip install selenium`). `--custom`
  also plays one in-browser game per page in the web worker.

Results and screenshots go to `$QA_OUT` (default `/tmp/browser-qa`). Timing
checks (drawer slide-in) can flake when many runs share one machine.
