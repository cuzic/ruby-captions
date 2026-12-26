# Minimal Marionette client, run inside the container: python3 mn.py <cmd> [arg]
# cmds: shot <out.png> | chromeshot <out.png> (whole window) | url | go <url> | js <script> | chromejs <script>
import base64, json, socket, sys

s = socket.create_connection(("127.0.0.1", 2828))
buf = b""

def recv():
    global buf
    while b":" not in buf:
        buf += s.recv(65536)
    n, _, rest = buf.partition(b":")
    n = int(n)
    while len(rest) < n:
        rest += s.recv(1 << 20)
    buf = rest[n:]
    return json.loads(rest[:n])

mid = 0
def call(name, params=None):
    global mid
    mid += 1
    msg = json.dumps([0, mid, name, params or {}]).encode()
    s.sendall(str(len(msg)).encode() + b":" + msg)
    r = recv()
    if r[2]:
        raise SystemExit(f"error: {r[2]}")
    return r[3]

recv()  # hello
call("WebDriver:NewSession", {"capabilities": {}})
cmd = sys.argv[1]
if cmd in ("shot", "chromeshot"):
    if cmd == "chromeshot":
        call("Marionette:SetContext", {"value": "chrome"})
    png = call("WebDriver:TakeScreenshot", {"full": False})["value"]
    open(sys.argv[2], "wb").write(base64.b64decode(png))
elif cmd == "url":
    print(call("WebDriver:GetCurrentURL")["value"])
elif cmd == "go":
    call("WebDriver:Navigate", {"url": sys.argv[2]})
elif cmd == "jsf":
    print(json.dumps(call("WebDriver:ExecuteScript", {"script": open(sys.argv[2]).read(), "args": sys.argv[3:]})["value"], ensure_ascii=False, indent=1))
elif cmd in ("js", "chromejs"):
    if cmd == "chromejs":
        call("Marionette:SetContext", {"value": "chrome"})
    v = call("WebDriver:ExecuteScript", {"script": sys.argv[2], "args": []})["value"]
    print(json.dumps(v, ensure_ascii=False, indent=1))
def ptr(acts):
    call("WebDriver:PerformActions", {"actions": [{"type": "pointer", "id": "m", "parameters": {"pointerType": "mouse"}, "actions": acts}]})
if cmd == "clicksel":
    import time
    ptr([{"type": "pointerMove", "x": 600, "y": 300, "origin": "viewport", "duration": 50}, {"type": "pointerMove", "x": 620, "y": 320, "origin": "viewport", "duration": 50}])
    time.sleep(0.5)
    xy = call("WebDriver:ExecuteScript", {"script": "const e=document.querySelector(arguments[0]); if(!e) return null; const r=e.getBoundingClientRect(); return [Math.round(r.x+r.width/2), Math.round(r.y+r.height/2)]", "args": [sys.argv[2]]})["value"]
    print("at", xy)
    if xy:
        ptr([{"type": "pointerMove", "x": xy[0], "y": xy[1], "origin": "viewport", "duration": 50}, {"type": "pointerDown", "button": 0}, {"type": "pointerUp", "button": 0}])
if cmd in ("move", "click"):
    x, y = int(sys.argv[2]), int(sys.argv[3])
    acts = [{"type": "pointerMove", "x": x, "y": y, "origin": "viewport", "duration": 100}]
    if cmd == "click":
        acts += [{"type": "pointerDown", "button": 0}, {"type": "pointerUp", "button": 0}]
    call("WebDriver:PerformActions", {"actions": [{"type": "pointer", "id": "m", "parameters": {"pointerType": "mouse"}, "actions": acts}]})
elif cmd == "key":
    k = {"ESC": "\ue00c", "SPACE": " "}.get(sys.argv[2], sys.argv[2])
    call("WebDriver:PerformActions", {"actions": [{"type": "key", "id": "k", "actions": [{"type": "keyDown", "value": k}, {"type": "keyUp", "value": k}]}]})
if cmd == "install":
    print(call("Addon:Install", {"path": sys.argv[2], "temporary": len(sys.argv) > 3}))
elif cmd == "uninstall":
    call("Addon:Uninstall", {"id": sys.argv[2]})
call("WebDriver:DeleteSession")
