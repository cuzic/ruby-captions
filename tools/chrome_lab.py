# Starts the lab Chrome with caption-gear loaded unpacked, then stays alive holding the DevTools pipe.
# Google Chrome 137+ ignores --load-extension; Extensions.loadUnpacked works only over --remote-debugging-pipe.
# Run inside the container as abc (detached):  python3 chrome_lab.py [extension dir] [url]
# The extension stays loaded only while this Chrome runs; port 9222 stays open for cdp.py.
import json, os, subprocess, sys, time

ext = sys.argv[1] if len(sys.argv) > 1 else "/config/caption-gear-ext"
url = sys.argv[2] if len(sys.argv) > 2 else "https://www.netflix.com/browse"

to_chrome_r, to_chrome_w = os.pipe()
from_chrome_r, from_chrome_w = os.pipe()
def child_fds():  # Chrome reads commands on fd 3 and writes replies on fd 4
    os.dup2(to_chrome_r, 3)
    os.dup2(from_chrome_w, 4)
chrome = subprocess.Popen([
    "google-chrome", "--no-sandbox",  # the container cannot create the sandbox namespaces
    "--user-data-dir=/config/chrome-profile", "--remote-debugging-pipe", "--remote-debugging-port=9222",
    "--enable-unsafe-extension-debugging", "--ozone-platform=wayland", "--no-first-run",
    "--no-default-browser-check", "--lang=ja",
    "--disable-blink-features=AutomationControlled",  # navigator.webdriver stays false: hulu.jp's Akamai refuses its login page otherwise
    url,
], preexec_fn=child_fds, pass_fds=(3, 4), stdout=open("/tmp/chrome.log", "w"), stderr=subprocess.STDOUT)
os.close(to_chrome_r); os.close(from_chrome_w)

reader = os.fdopen(from_chrome_r, "rb")
def reply():
    buf = b""
    while not buf.endswith(b"\0"):
        c = reader.read(1)
        if not c:
            raise SystemExit("chrome closed the pipe")
        buf += c
    return json.loads(buf[:-1])

os.write(to_chrome_w, json.dumps({"id": 1, "method": "Extensions.loadUnpacked", "params": {"path": ext}}).encode() + b"\0")
while True:
    r = reply()
    if r.get("id") == 1:
        print("loadUnpacked:", r, flush=True)
        break
chrome.wait()
