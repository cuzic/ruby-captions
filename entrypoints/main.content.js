// Page (MAIN world) script: see lib/main.js.
import {install} from '../lib/main.js';

export default defineContentScript({matches: ['https://www.netflix.com/*'], world: 'MAIN', runAt: 'document_start', main: install});
