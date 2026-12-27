// Content script (ISOLATED world): the overlay and speed keys (content.ts), and touch gestures (gestures.ts).
import {install} from '../lib/content';
import '../lib/gestures';

export default defineContentScript({matches: ['https://www.netflix.com/*'], runAt: 'document_start', main() { install(); }});
