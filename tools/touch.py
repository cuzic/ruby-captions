# Touch gestures on the lab Chrome's Netflix tab (CDP Input.dispatchTouchEvent), for gestures.js.
#   touch.py tap X Y | dtap X Y | swipe X0 Y0 X1 Y1 [ms] | hold X Y ms
import sys, time
sys.path.insert(0, "/tmp")
from cdp import connect

ws = connect("netflix")
ws.call("Emulation.setTouchEmulationEnabled", enabled=True, maxTouchPoints=5)

def t(kind, x=0, y=0):
    pts = [] if kind == "touchEnd" else [{"x": x, "y": y, "id": 1}]
    ws.call("Input.dispatchTouchEvent", type=kind, touchPoints=pts)

cmd, a = sys.argv[1], [float(v) for v in sys.argv[2:]]
if cmd in ("tap", "dtap"):
    for _ in range(2 if cmd == "dtap" else 1):
        t("touchStart", a[0], a[1]); time.sleep(0.05); t("touchEnd"); time.sleep(0.12)
elif cmd == "swipe":
    ms = a[4] if len(a) > 4 else 400
    t("touchStart", a[0], a[1])
    for i in range(1, 21):
        time.sleep(ms / 20000); t("touchMove", a[0] + (a[2] - a[0]) * i / 20, a[1] + (a[3] - a[1]) * i / 20)
    t("touchEnd")
elif cmd == "hold":
    t("touchStart", a[0], a[1]); time.sleep(a[2] / 1000); t("touchEnd")
