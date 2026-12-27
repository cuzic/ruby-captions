// Content script (ISOLATED world). Import order is load order: each file reads the globals of the ones before it.
import '../lib/settings.js';
import '../lib/vtt.js';
import '../lib/kana.js';
import '../lib/content.js';
import '../lib/gestures.js';

export default defineContentScript({matches: ['https://www.netflix.com/*'], runAt: 'document_start', main() {}});
