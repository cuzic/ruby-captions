import {defineConfig} from 'wxt';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const enKana = createRequire(import.meta.url).resolve('en-kana/package.json').replace(/package\.json$/, '');

export default defineConfig({
  outDir: 'dist',
  outDirTemplate: 'extension{{modeSuffix}}', // build: dist/extension (Saya packs this path), dev: dist/extension-dev
  manifest: {
    name: 'Ruby Captions',
    description: 'Netflix の再生速度の変更、2 本目の字幕の同時表示、英語字幕へのカタカナ発音フリガナ',
    permissions: ['storage'],
    host_permissions: ['https://www.netflix.com/*'],
    minimum_chrome_version: '111',
    action: {default_title: 'Ruby Captions', default_icon: {16: 'icons/icon16.png', 32: 'icons/icon32.png'}},
    icons: {128: 'icons/icon128.png', 48: 'icons/icon48.png', 16: 'icons/icon16.png'},
    web_accessible_resources: [{resources: ['en.bin', 'ngsl.bin', 'ar.bin', 'id.txt', 'th.bin', 'de.bin', 'fr.bin', 'pt.bin', 'zh.bin', 'ko/*', 'demo.vtt', 'fonts/*'], matches: ['https://www.netflix.com/*'], use_dynamic_url: true}],
  },
  hooks: {
    // bundled data kept outside public/: the packed dictionaries (tools/dict-pack.ts, tools/en-pack.ts: English, NGSL, German, French and Portuguese IPA, the Arabic spelling table, the Thai words and exceptions, CC-CEDICT; the texts they are made from stay out), the Korean hanja tables, the Indonesian e table, the kana font
    'build:publicAssets': (_, files) => {
      const add = (src: string, dest: string) => files.push({absoluteSrc: resolve(src), relativeDest: dest});
      add('assets/en/en.bin', 'en.bin');
      add(`${enKana}data/cmudict.LICENSE`, 'licenses/cmudict.txt');
      add('assets/en/LICENSE.txt', 'licenses/en.txt');
      add(`${enKana}data/uk.LICENSE`, 'licenses/en-uk.txt'); // the British word lists (Britfone MIT, WikiPron CC BY-SA 4.0)
      add('assets/ngsl/ngsl.bin', 'ngsl.bin');
      add('assets/ngsl/LICENSE.txt', 'licenses/ngsl.txt');
      add('assets/de-ipa/de.bin', 'de.bin');
      add('assets/de-ipa/LICENSE.txt', 'licenses/de-ipa.txt');
      add('assets/fr-ipa/fr.bin', 'fr.bin');
      add('assets/fr-ipa/LICENSE.txt', 'licenses/fr-ipa.txt');
      add('assets/ar/ar.bin', 'ar.bin');
      add('assets/ar/LICENSE.txt', 'licenses/ar.txt');
      add('assets/id/e.txt', 'id.txt');
      add('assets/id/LICENSE.txt', 'licenses/id.txt');
      add('assets/th/th.bin', 'th.bin');
      add('assets/th/LICENSE.txt', 'licenses/th.txt');
      add('assets/pt-ipa/pt.bin', 'pt.bin');
      add('assets/pt-ipa/LICENSE.txt', 'licenses/pt-ipa.txt');
      add('assets/cedict/zh.bin', 'zh.bin');
      add('assets/cedict/LICENSE.txt', 'licenses/cedict.txt');
      for (const f of ['ko', 'hj', 'freq', 'chars']) add(`assets/ko/${f}.tsv.gz`, `ko/${f}.tsv.gz`); // Korean hanja (tools/ko-hanja-dict.ts), gzip text read whole
      add('assets/ko/LICENSE.txt', 'licenses/ko.txt');
      add('assets/fonts/kana-multi.woff2', 'fonts/kana-multi.woff2');
      add('assets/fonts/OFL.txt', 'fonts/OFL.txt');
    },
  },
});
