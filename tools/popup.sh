# usage: cpopup.sh <step.js> [arg]  — opens caption-gear's popup.html as a tab, runs the step, closes it
ID=mbdkncaacmlhlhdmkhckklojibkemdlo
curl -s -X PUT "127.0.0.1:9222/json/new?chrome-extension://$ID/popup.html" > /tmp/newtab.json
sleep 1.5
curl -s "127.0.0.1:9222/json/activate/$(curl -s 127.0.0.1:9222/json/list | python3 -c "import json,sys; print([t[\"id\"] for t in json.load(sys.stdin) if t[\"type\"] == \"page\" and \"netflix.com/watch\" in t[\"url\"]][0])")" >/dev/null
CDP_TAB=popup.html python3 /tmp/cdp.py jsf "$@"
curl -s "127.0.0.1:9222/json/close/$(python3 -c 'import json; print(json.load(open("/tmp/newtab.json"))["id"])')" >/dev/null
