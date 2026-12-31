// Content script (ISOLATED world): the overlay and speed keys (content.ts), and touch gestures (gestures.ts).
import {install} from '../lib/content';
import '../lib/gestures';
import {MATCHES} from '../lib/sites';

export default defineContentScript({matches: MATCHES, runAt: 'document_start', main() { install(); }});
