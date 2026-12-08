import json, os, sys, time
OUT = os.environ.get("QA_OUT", "/tmp/browser-qa"); os.makedirs(OUT, exist_ok=True)
from selenium import webdriver
from selenium.webdriver.webkitgtk.options import Options
GAMES = "checkers backgammon morris ludo reversi fourrow mancala dots gomoku go halma hearts dominoes ur hex tafl yacht liars eights xiangqi foxgeese chess shogi spades gin".split()
w, h = int(sys.argv[1]), int(sys.argv[2])
games = sys.argv[3].split(",") if len(sys.argv) > 3 and sys.argv[3] else GAMES
custom = "--custom" in sys.argv
tag = f"webkit-{w}x{h}"
js = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "inpage.js")).read()
o = Options()
o.binary_location = "/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser"
o.add_argument("--automation")
d = webdriver.WebKitGTK(options=o)
d.set_window_size(w, h)
d.set_script_timeout(600)
print("UA:", d.execute_script("return navigator.userAgent"), "viewport", d.execute_script("return [innerWidth, innerHeight]"), flush=True)
out = {}
for g in games:
    d.get(f"http://localhost:4173/{g}.html")
    time.sleep(1)
    d.execute_script(js)
    try:
        r = d.execute_async_script("const done = arguments[arguments.length-1]; window.__qa({custom: %s, customMs: 150000}).then(done, e => done({fatal: String(e && e.stack || e)}));" % ("true" if custom else "false"))
    except Exception as e:
        r = {"fatal": str(e)[:500]}
    d.save_screenshot(f"{OUT}/{tag}-{g}.png")
    out[g] = r
    print(g, json.dumps({k: r.get(k) for k in ("issues", "errors", "replays", "steps", "custom", "fatal")}), flush=True)
json.dump(out, open(f"{OUT}/out-{tag}{'-custom' if custom else ''}.json", "w"), indent=1)
d.quit()
