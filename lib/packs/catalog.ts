// Written by tools/pack.ts from the files under assets/: do not edit (test/packs.test.ts checks it against them).
import type {PackDef} from './store.ts';

export const PACKS: Record<string, PackDef> = {
  "ko-hanja": {
    "id": "ko-hanja",
    "rev": "f2c3498eecae",
    "dir": "assets/ko/",
    "files": [
      {
        "name": "ko.tsv.gz",
        "bytes": 828428,
        "sha256": "b49f7c8115b9da1c53d79cc04b8d906626d2f725240a143d812123bae300f559"
      },
      {
        "name": "hj.tsv.gz",
        "bytes": 386916,
        "sha256": "b33e68234cee909d3d085163f26ff8976329dd8d183f41c3f44f9f8b446af911"
      },
      {
        "name": "freq.tsv.gz",
        "bytes": 4634,
        "sha256": "f8595d862c386804766d08987da37f551aa930a2ca04b81754fe631966487aeb"
      },
      {
        "name": "chars.tsv.gz",
        "bytes": 73297,
        "sha256": "e6294056e65645777d190da48326a32e41bbdda0ce4cd56db28bda57c97ebc3e"
      }
    ],
    "license": "licenses/ko.txt"
  },
  "ja-accent": {
    "id": "ja-accent",
    "rev": "0fb50e594fb0",
    "dir": "assets/ja/",
    "files": [
      {
        "name": "ja.bin",
        "bytes": 1026960,
        "sha256": "ddfc7a5cf9c9c23f0bbfd85ba1f6403d8f78c9bebf26b953894c0118687b160a"
      }
    ],
    "license": "licenses/ja.txt"
  },
  "gloss-en-ja": {
    "id": "gloss-en-ja",
    "rev": "010f7f4ce699",
    "dir": "assets/gloss/",
    "files": [
      {
        "name": "en-ja.tsv.gz",
        "bytes": 495503,
        "sha256": "107a7aba09454eae3b0ed4d0d9a6424abe72c61d4e2015d86775932ef209753c"
      }
    ],
    "license": "licenses/gloss.txt"
  },
  "gloss-ko-ja": {
    "id": "gloss-ko-ja",
    "rev": "954862e4e90a",
    "dir": "assets/gloss/",
    "files": [
      {
        "name": "ko-ja.tsv.gz",
        "bytes": 604848,
        "sha256": "275c3df45b9662e62bc838ff0cbfb558d71e628f72c11e6f73f2873c87838262"
      }
    ],
    "license": "licenses/gloss.txt"
  },
  "gloss-zh-ja": {
    "id": "gloss-zh-ja",
    "rev": "3ca0b2ef4f49",
    "dir": "assets/gloss/",
    "files": [
      {
        "name": "zh-ja.tsv.gz",
        "bytes": 281662,
        "sha256": "eae4051a3990768b14b047a460d6630e1ba053cc664cecc89db58e2042a7f6da"
      }
    ],
    "license": "licenses/gloss.txt"
  }
};
