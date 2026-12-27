// Content script (ISOLATED world). Import order is load order: each file reads the globals of the ones before it.
import '../lib/settings';
import '../lib/vtt';
import '../lib/kana';
import '../lib/content.js';
import '../lib/gestures';

export default defineContentScript({matches: ['https://www.netflix.com/*'], runAt: 'document_start', main() {}});
