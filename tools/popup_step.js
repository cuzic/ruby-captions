// Runs in popup.html opened as a tab: point the popup at the Netflix tab, read its list, pick arguments[0].
await new Promise(r => setTimeout(r, 1000)); // let the page's own popup.js run finish first
const nf = (await chrome.tabs.query({})).find(t => /netflix\.com\/watch/.test(t.url || ''));
const info = await chrome.tabs.sendMessage(nf.id, {type: 'ruby-captions:tracks'});
// the Netflix tab was activated by cpopup.sh, so popup.js finds it as the active tab
const sel = document.getElementById('second'); sel.disabled = false; sel.length = 1; document.getElementById('note').textContent = '';
await new Promise(r => { const s = document.createElement('script'); s.src = 'popup.js'; s.onload = r; document.body.append(s); });
await new Promise(r => setTimeout(r, 500));
const options = [...sel.options].map(o => o.value + '=' + o.text);
if (arguments.length) { sel.value = arguments[0]; sel.dispatchEvent(new Event('change', {bubbles: true})); await new Promise(r => setTimeout(r, 300)); }
return {movieId: info.movieId, failed: info.failed, note: document.getElementById('note').textContent, options, stored: (await chrome.storage.local.get('settings')).settings};
