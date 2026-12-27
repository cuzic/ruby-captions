# Reload the unpacked extension from /config/caption-gear-ext (via chrome://extensions), then the Netflix tab.
curl -s -X PUT '127.0.0.1:9222/json/new?chrome://extensions' > /tmp/exttab.json; sleep 1.5
python3 /tmp/cdp.py ext 'new Promise(r => chrome.developerPrivate.reload("mbdkncaacmlhlhdmkhckklojibkemdlo", {failQuietly: false}, () => r(chrome.runtime.lastError ? chrome.runtime.lastError.message : "reloaded")))'
curl -s "127.0.0.1:9222/json/close/$(python3 -c 'import json; print(json.load(open("/tmp/exttab.json"))["id"])')" >/dev/null
