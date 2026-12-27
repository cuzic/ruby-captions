// Page (MAIN world) script: see lib/main.ts.
import {install} from '../lib/main';

export default defineContentScript({matches: ['https://www.netflix.com/*'], world: 'MAIN', runAt: 'document_start', main: install});
