const done = arguments[arguments.length - 1];
(async () => {
  const tabs = await browser.tabs.query({});
  let nf = null;
  for (const t of tabs) { try { await browser.tabs.sendMessage(t.id, {type: 'caption-gear:tracks'}); nf = t; break; } catch (e) {} }
  await browser.storage.local.set({settings: {second: {lang: 'xx', cc: false}, position: 'top', fontScale: 100, offsetMs: 0, defaultRate: 1}});
  browser.tabs.query = async () => [nf];
  const sel = document.getElementById('second'); sel.disabled = false; sel.length = 1;
  await new Promise(r => { const s = document.createElement('script'); s.src = 'popup.js'; s.onload = r; document.body.append(s); });
  await new Promise(r => setTimeout(r, 500));
  const note = document.getElementById('note').textContent, value = sel.value;
  const fs = document.getElementById('fontScale'); fs.value = 120; fs.dispatchEvent(new Event('input', {bubbles: true}));
  await new Promise(r => setTimeout(r, 300));
  const kept = (await browser.storage.local.get('settings')).settings.second;
  fs.value = 100; fs.dispatchEvent(new Event('input', {bubbles: true}));
  sel.value = 'ja'; sel.dispatchEvent(new Event('change', {bubbles: true}));
  await new Promise(r => setTimeout(r, 300));
  done({kept, note, value, after: document.getElementById('note').textContent, stored: (await browser.storage.local.get('settings')).settings});
})().catch(e => done('ERR ' + e));
