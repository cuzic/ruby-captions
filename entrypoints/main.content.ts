// Page (MAIN world) script: see lib/main.ts.
import {install} from '../lib/main';
import {MATCHES} from '../lib/sites';

export default defineContentScript({matches: MATCHES, world: 'MAIN', runAt: 'document_start', main: install});
