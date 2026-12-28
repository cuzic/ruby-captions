#!/usr/bin/env python3
"""Step 1 of the French model: French word -> one IPA (step 2, tools/fr-model.ts, learns from it).

usage: python3 tools/fr-dict.py fra_latn_broad.tsv fr_50k.txt [N] > full.tsv
       node tools/fr-model.ts full.tsv > assets/fr-ipa/fr.txt
  fra_latn_broad.tsv  WikiPron's French, broad (Wiktionary), pinned commit:
    https://raw.githubusercontent.com/CUNY-CL/wikipron/d282e848a211ea31cfd730f0ced8bc8cdab9e83d/data/scrape/tsv/fra_latn_broad.tsv
  fr_50k.txt          OpenSubtitles word frequencies (FrequencyWords, pinned commit):
    https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/fr/fr_50k.txt
Keeps the N most frequent subtitle words that WikiPron has (lower case spelling), one IPA each, no stress (WikiPron has none:
tools/fr-model.ts and lib/fr.ts stress the last syllable). Elided forms in the frequency list (l' j' c' ...) are not words.
Which variant: WikiPron lists several (liaison forms, regional ones); drop liaison forms (a final ‿) and anything outside
standard French sounds; of the rest see pick(), except for PICK.
"""
import re, sys

N = int(sys.argv[3]) if len(sys.argv) > 3 else 30000
# nasal vowels as one letter plus a tilde; sounds French has (WikiPron's rarer symbols mark foreign or regional readings)
OK = set('aɑeɛəioɔuyøœ') | set('pbtdkɡfvszʃʒmnɲlʁjwɥŋ')
FIX = {'ã': 'ɑ̃', 'ẽ': 'ɛ̃', 'õ': 'ɔ̃', 'r': 'ʁ', 'g': 'ɡ', 'ɛː': 'ɛ', 'ɑː': 'ɑ', 'œː': 'œ', 'ɔː': 'ɔ'}
# the saying meant on its own (numbers say their last letter; est/tous/plus as the common ones)
PICK = {'huit': 'ɥit', 'six': 'sis', 'dix': 'dis', 'cinq': 'sɛ̃k', 'sept': 'sɛt', 'fils': 'fis', 'plus': 'plys', 'est': 'ɛ', 'tous': 'tu',
        'août': 'u', 'tout': 'tu', 'monsieur': 'məsjø',
        # WikiPron's first reading is a casual or regional one
        'dans': 'dɑ̃', 'peut': 'pø', 'nuit': 'nɥi', 'il': 'il', 'ils': 'il', 'elle': 'ɛl', 'être': 'ɛtʁ', 'sur': 'syʁ', 'comme': 'kɔm',
        'avoir': 'avwaʁ', 'quand': 'kɑ̃', "aujourd'hui": 'oʒuʁdɥi', 'très': 'tʁɛ', 'mais': 'mɛ', 'fait': 'fɛ', 'nous': 'nu', 'vous': 'vu', 'bien': 'bjɛ̃', 'je': 'ʒə', 'de': 'də'}

def clean(ipa):
    if ipa.endswith('‿'): return None  # a liaison form
    s = ipa.replace(' ', '').replace('‿', '').replace('\u0361', '')
    for a, b in FIX.items(): s = s.replace(a, b)
    base = s.replace('\u0303', '')
    if not base or any(c not in OK for c in base): return None
    if re.search(r'[^ɑɛœɔ]\u0303|^\u0303', s): return None  # a tilde on anything but ɑ ɛ œ ɔ
    return s

def pick(ok):
    # a schwa inside the word (petit pəti, le lə: the full form), not a final one (rouge ʁuʒ, not the southern ʁuʒə), else the first
    inner = [c for c in ok if 'ə' in c[:-1] or c == 'ə' or re.fullmatch(r'[^aɑeɛəioɔuyøœ]+ə', c)]
    ok = [c for c in ok if 'ŋ' not in c] or ok  # ɑŋ: a regional nasal
    inner = [c for c in inner if c in ok]
    return (inner or [c for c in ok if not c.endswith('ə')] or ok)[0]

def main(dict_path, freq_path):
    words = {}
    for line in open(dict_path, encoding='utf-8'):
        w, ipa = line.rstrip('\n').split('\t', 1)
        if re.fullmatch(r"[a-zàâäçéèêëîïôöùûüÿœæ']+", w) and not w.endswith("'"):
            words.setdefault(w, []).append(ipa)
    n = 0
    for line in open(freq_path, encoding='utf-8'):
        w = line.split(' ')[0]
        if w not in words: continue
        ok = [c for c in map(clean, words[w]) if c]
        if not ok: continue
        print(f'{w}\t{PICK.get(w) or pick(ok)}')
        n += 1
        if n >= N: break

if __name__ == '__main__':
    main(*sys.argv[1:3])
