# Minimal Chrome DevTools Protocol client (stdlib only), run inside the lab container.
# usage: python3 cdp.py <cmd> [args]   target tab = first page whose URL contains $CDP_TAB (default "netflix")
# cmds: tabs | url | go <url> | js <expr> | jsf <file> [args...] | shot <png> | click x y | move x y | key <k|ESC|SPACE>
#       ext <expr>   (runs on a chrome://extensions tab, which can call chrome.developerPrivate)
import base64, json, os, socket, struct, sys, time, urllib.request

PORT = 9222

def tabs():
    return json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json/list"))

class WS:
    def __init__(self, url):
        host, path = url[len("ws://"):].split("/", 1)
        h, p = host.split(":")
        self.s = socket.create_connection((h, int(p)))
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f"GET /{path} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                        f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        resp = b""
        while b"\r\n\r\n" not in resp:
            resp += self.s.recv(4096)
        if b" 101 " not in resp.split(b"\r\n")[0]:
            raise SystemExit(f"handshake failed: {resp[:200]!r}")
        self.buf = resp.split(b"\r\n\r\n", 1)[1]
        self.id = 0

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.s.recv(1 << 20)
            if not chunk:
                raise SystemExit("connection closed")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send(self, text):
        data = text.encode()
        head = bytes([0x81])
        n = len(data)
        head += bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n) if n < 65536 else bytes([0x80 | 127]) + struct.pack(">Q", n)
        mask = os.urandom(4)
        self.s.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def recv(self):
        msg = b""
        while True:
            b0, b1 = self._read(2)
            n = b1 & 0x7F
            if n == 126: n = struct.unpack(">H", self._read(2))[0]
            elif n == 127: n = struct.unpack(">Q", self._read(8))[0]
            payload = self._read(n)
            msg += payload
            if b0 & 0x80:
                return msg.decode()

    def call(self, method, **params):
        self.id += 1
        self.send(json.dumps({"id": self.id, "method": method, "params": params}))
        while True:
            r = json.loads(self.recv())
            if r.get("id") == self.id:
                if "error" in r:
                    raise SystemExit(f"error: {r['error']}")
                return r["result"]

def connect(match):
    t = next((t for t in tabs() if t["type"] == "page" and match in t["url"]), None)
    if not t:
        raise SystemExit(f"no tab with {match!r} in its URL")
    return WS(t["webSocketDebuggerUrl"])

def evaluate(ws, expr):
    r = ws.call("Runtime.evaluate", expression=expr, awaitPromise=True, returnByValue=True)
    if "exceptionDetails" in r:
        raise SystemExit(f"js error: {r['exceptionDetails'].get('exception', {}).get('description') or r['exceptionDetails']}")
    return r["result"].get("value")

def mouse(ws, x, y, click):
    ws.call("Input.dispatchMouseEvent", type="mouseMoved", x=x, y=y)
    if click:
        ws.call("Input.dispatchMouseEvent", type="mousePressed", x=x, y=y, button="left", clickCount=1)
        ws.call("Input.dispatchMouseEvent", type="mouseReleased", x=x, y=y, button="left", clickCount=1)

KEYS = {"ESC": ("Escape", "Escape", 27), "SPACE": (" ", "Space", 32)}

def key(ws, k):
    name, code, vk = KEYS.get(k, (k, "", ord(k.upper()) if len(k) == 1 else 0))
    text = name if len(name) == 1 else ""
    ws.call("Input.dispatchKeyEvent", type="keyDown", key=name, code=code, windowsVirtualKeyCode=vk, text=text)
    ws.call("Input.dispatchKeyEvent", type="keyUp", key=name, code=code, windowsVirtualKeyCode=vk)

def main(argv):
    cmd, args = argv[1], argv[2:]
    if cmd == "tabs":
        for t in tabs():
            print(t["type"], t["id"], t["url"][:100])
        return
    ws = connect("chrome://extensions" if cmd == "ext" else os.environ.get("CDP_TAB", "netflix"))
    if cmd == "url":
        print(evaluate(ws, "location.href"))
    elif cmd == "go":
        ws.call("Page.navigate", url=args[0])
    elif cmd in ("js", "ext"):
        print(json.dumps(evaluate(ws, args[0]), ensure_ascii=False, indent=1))
    elif cmd == "jsf":
        body = open(args[0]).read()
        expr = f"(async function() {{ {body} }}).apply(null, {json.dumps(args[1:])})"
        print(json.dumps(evaluate(ws, expr), ensure_ascii=False, indent=1))
    elif cmd == "shot":
        png = ws.call("Page.captureScreenshot", format="png")["data"]
        open(args[0], "wb").write(base64.b64decode(png))
    elif cmd in ("click", "move"):
        mouse(ws, int(args[0]), int(args[1]), cmd == "click")
    elif cmd == "key":
        key(ws, args[0])
    else:
        raise SystemExit(f"unknown command {cmd}")

if __name__ == "__main__":
    main(sys.argv)
