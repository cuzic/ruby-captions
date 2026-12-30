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
    "rev": "9a44f0fbf22b",
    "dir": "assets/ja/",
    "files": [
      {
        "name": "ja.bin",
        "bytes": 1026849,
        "sha256": "034ef3d29b4666c361931fe37a200b408feb043f95c999c99fc01ef560b4abee"
      }
    ],
    "license": "licenses/ja.txt"
  }
};
