#!/usr/bin/env python3
"""Step 1 of the German model: German word -> one IPA (step 2, tools/de-model.ts, learns from it).

usage: python3 tools/de-dict.py de.txt de_full.txt > full.tsv
       node tools/de-model.ts full.tsv extra.tsv > assets/de-ipa/de.txt   (extra.tsv: tools/de-extra.ts)
  de.txt       ipa-dict's German (https://github.com/open-dict-data/ipa-dict, data/de.txt), from german-ipa-dict / Wiktionary
  de_full.txt  OpenSubtitles word frequencies (https://github.com/hermitdave/FrequencyWords, content/2018/de/de_full.txt)
Keeps the words among the TOP most frequent in subtitles (all case forms: Weg veːk and weg vɛk differ), one IPA each.
"""
import re, sys

TOP = 100_000
# Same spelling, two sayings, both in one entry: the one meant more often in subtitles (index into the entry's list)
PICK = {
    'übersetzen': 1,   # translate ˌyːbɐˈzɛt͡sn̩, not ferry across
    'wiederholen': 1,  # repeat ˌviːdɐˈhoːlən, not fetch back
    'Montage': 1,      # Mondays ˈmoːntaːɡə, not assembly
}

def choose(word, ipas):
    if word in PICK and PICK[word] < len(ipas): return ipas[PICK[word]]
    ok = list(ipas)
    if any(i.endswith('ɪç') for i in ok): ok = [i for i in ok if not i.endswith('ɪk')] or ok  # -ig as ɪç (König), the stage standard
    plain = [i for i in ok if 'm̩' not in i and 'ŋ̍' not in i]  # geben ɡeːbn̩, not the assimilated ɡeːbm̩
    return (plain or ok)[0]

def main(dict_path, freq_path):
    keep = set()
    for n, line in enumerate(open(freq_path, encoding='utf-8')):
        if n >= TOP: break
        keep.add(line.split(' ')[0])
    for line in open(dict_path, encoding='utf-8'):
        word, rest = line.rstrip('\n').split('\t', 1)
        if not re.fullmatch(r'[A-Za-zÄÖÜäöüß]+', word) or word.lower() not in keep: continue
        ipas = [p.strip().strip('/') for p in rest.split(', ')]
        print(f'{word}\t{choose(word, ipas)}')

if __name__ == '__main__':
    main(*sys.argv[1:3])
