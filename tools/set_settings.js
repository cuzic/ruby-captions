// Runs in popup.html (via popup.sh): merges arguments[0] (JSON) into the stored settings.
const s = (await chrome.storage.local.get('settings')).settings || {};
Object.assign(s, JSON.parse(arguments[0]));
await chrome.storage.local.set({settings: s});
return s;
