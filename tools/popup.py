# Opens caption-gear's popup.html in a new tab, runs a step script there (see popup_step.js: it points
# the popup at the Netflix tab), saves /tmp/popup.png, closes the tab.
# usage: python3 popup.py <moz-extension uuid> <step.js>   (Firefox needs MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1)
import sys, time, base64, json
uuid, step = sys.argv[1], sys.argv[2]
sys.argv = ['x', 'none']
exec(open('/tmp/mn.py').read().split('cmd = sys.argv[1]')[0])
main = call('WebDriver:GetWindowHandle')['value']
before = set(call('WebDriver:GetWindowHandles'))
call('Marionette:SetContext', {'value': 'chrome'})
call('WebDriver:ExecuteScript', {'script': f'gBrowser.selectedTab = gBrowser.addTrustedTab("moz-extension://{uuid}/popup.html"); return 1', 'args': []})
call('Marionette:SetContext', {'value': 'content'})
time.sleep(1.5)
h = [x for x in call('WebDriver:GetWindowHandles') if x not in before][0]
call('WebDriver:SwitchToWindow', {'handle': h})
print(json.dumps(call('WebDriver:ExecuteAsyncScript', {'script': open(step).read(), 'args': []})['value'], ensure_ascii=False, indent=1))
time.sleep(0.5)
open('/tmp/popup.png', 'wb').write(base64.b64decode(call('WebDriver:TakeScreenshot', {'full': False})['value']))
call('WebDriver:CloseWindow')
call('WebDriver:SwitchToWindow', {'handle': main})
call('WebDriver:DeleteSession')
