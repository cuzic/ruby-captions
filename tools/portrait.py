# Screenshot the Netflix tab as a portrait phone (CDP device metrics override, held for this session only).
#   portrait.py out.png [seconds]
import base64, sys, time
sys.path.insert(0, "/tmp")
from cdp import connect
ws = connect("netflix")
ws.call("Emulation.setDeviceMetricsOverride", width=412, height=915, deviceScaleFactor=2, mobile=False)
time.sleep(float(sys.argv[2]) if len(sys.argv) > 2 else 3)
r = ws.call("Page.captureScreenshot", format="png")
open(sys.argv[1], "wb").write(base64.b64decode(r["data"]))
ws.call("Emulation.clearDeviceMetricsOverride")
