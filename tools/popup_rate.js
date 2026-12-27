const s = (await chrome.storage.local.get('settings')).settings || {};
await chrome.storage.local.set({settings: {...s, second: {lang: 'ja', cc: false}, defaultRate: Number(arguments[0])}});
return (await chrome.storage.local.get('settings')).settings;
