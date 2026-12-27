# Prints console messages of the Netflix tab (including content scripts) for N seconds while a shell command runs.
#   console.py SECONDS 'command'
import json, select, subprocess, sys, time
sys.path.insert(0, "/tmp")
from cdp import connect
ws = connect("netflix")
ws.call("Runtime.enable")
p = subprocess.Popen(sys.argv[2], shell=True)
end = time.time() + float(sys.argv[1])
while time.time() < end:
    if not ws.buf and not select.select([ws.s], [], [], 0.5)[0]: continue
    m = json.loads(ws.recv())
    if m.get("method") == "Runtime.consoleAPICalled":
        a = m["params"]["args"]
        txt = " ".join(str(x.get("value", x.get("description", ""))) for x in a)
        if "cgdbg" in txt or "ruby-captions" in txt: print(txt)
p.wait()
