#!/usr/bin/env python3
"""Step 1 of the Portuguese model: Portuguese word -> its candidate IPAs (step 2, tools/pt-model.ts, picks one and learns from it).

usage: python3 -I tools/pt-dict.py por_latn_bz_broad.tsv pt_br_50k.txt [N] > full.tsv
       node tools/pt-model.ts full.tsv > assets/pt-ipa/pt.txt
  por_latn_bz_broad.tsv  WikiPron's Brazilian Portuguese, broad (Wiktionary), pinned commit:
    https://raw.githubusercontent.com/CUNY-CL/wikipron/d282e848a211ea31cfd730f0ced8bc8cdab9e83d/data/scrape/tsv/por_latn_bz_broad.tsv
  pt_br_50k.txt          OpenSubtitles word frequencies (FrequencyWords, pinned commit):
    https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/pt_br/pt_br_50k.txt
Keeps the N most frequent subtitle words that WikiPron has (lower case spelling). WikiPron has no stress marks: lib/pt.ts stresses by
the spelling. A line is `word TAB IPA` or, where WikiPron has several readings, `word TAB IPA IPA ...` (space between).
WikiPron gives a word's regional readings side by side (r as ʁ ɾ ɻ ɹ h χ ɦ x, final e/i, o/u, ti as t͡ʃi or ti, mesmo as z/ʒ/ʁ ...), so
each reading is first brought to the standard Brazilian one (research_notes/kana-pt.md):
  - every r that is strong (word-initial, rr, after a consonant) or at the end of a syllable is ʁ (kana: ハ行 as an onset, ル as a
    coda); only the tap between vowels and in an onset cluster (caro, trabalho) is ɾ. A weak r between vowels written ɻ ɹ r is the
    caipira reading: the reading is dropped. A weak r written ɻ ɹ r straight after p b t d k g f v and before a vowel is ɾ (treze, not
    the Portugal tʁɐz).
  - a nasal vowel before a nasal consonant that starts the next syllable (senhor, cama) is oral: the nasal consonant says it.
  - a word that ends in e o es os without an accent ends in i u (is us): cidade, todos. A nasal vowel straight before a vowel is dropped.
  - a syllable-final l is w (Brasil); a syllable-final ʃ ʒ is s z; a word-final t͡ʃ d͡ʒ gets its i back (noite).
Then the readings are ranked: the ones with a final unstressed e or o (cidade -e, mesmo -o: standard Brazil says i and u), with t d
before i (not t͡ʃ d͡ʒ), and with a glide for the i u of a spelled í ú (miúdo mjudu) lose to the ones without. What is left goes to tools/pt-model.ts, which picks the one nearest to what a model
learned from the one-reading words says. PICK (one reading) settles what that gets wrong in the 2,000 most frequent words.
"""
import re, sys, unicodedata

N = int(sys.argv[3]) if len(sys.argv) > 3 else 30000
V = set('aɐeɛioɔu')  # vowels (a nasal one has the tilde)
GLIDE = {'j', 'w'}
OK = V | GLIDE | set('pbtdkɡfvszʃʒmnɲlʎɾʁ') | {'t͡ʃ', 'd͡ʒ'}
FIX = {'a\u0303': 'ɐ\u0303', 'ɛ\u0303': 'e\u0303', 'ɔ\u0303': 'o\u0303', 'g': 'ɡ'}  # nasal vowels as letter + U+0303 (NFD)
STRONG = {'ʁ', 'h', 'χ', 'ɦ', 'x', 'ɣ'}
WEAK = {'ɻ', 'ɹ', 'r'}
CLUSTER = set('pbtdkɡfv')
# words the nearest-reading rule gets wrong in the 2,000 most frequent (looked at by eye)
PICK = {'você': 'vose', 'sob': 'sob', 'porque': 'puʁke', 'oh': 'o', 'hey': 'ʁej', 'okay': 'okej', 'bye': 'baj'}

def isv(t):  # a vowel token (not a glide)
    return t[0] in V

def final_fix(w, c):  # an unstressed word-final e o (spelled e o es os: no accent) is i u in Brazil: cidade, todos
    if not (isv(c[-1]) or len(c) > 1 and c[-1] in ('s', 'z') and isv(c[-2])): return c
    k = len(c) - 1 if isv(c[-1]) else len(c) - 2
    if re.search(r'es?$', w) and c[k] in ('e', 'ɛ'): c = c[:k] + ['i'] + c[k + 1:]
    if re.search(r'os?$', w) and c[k] in ('o', 'ɔ'): c = c[:k] + ['u'] + c[k + 1:]
    return c

def norm(tokens):
    t = [FIX.get(x, x) for x in (unicodedata.normalize('NFD', x) for x in tokens) if x != '‿']
    n = len(t)
    def onset_next(i):  # a vowel (or a glide and a vowel) follows
        return i + 1 < n and (isv(t[i + 1]) or (t[i + 1][0] in GLIDE and i + 2 < n and isv(t[i + 2])))
    out = []
    for i, x in enumerate(t):
        if x in STRONG: x = 'ʁ'
        elif x in WEAK:
            if onset_next(i) and i and isv(t[i - 1]): return None  # a weak r between vowels: not standard
            # a weak r before a vowel after p b t d k g f v is the tap of the cluster (treze); else strong (honra)
            x = 'ɾ' if onset_next(i) and i and t[i - 1] in CLUSTER else 'ʁ'
        elif x == 'ɾ' and not onset_next(i): x = 'ʁ'
        elif x == 'l' and not onset_next(i): x = 'w'
        elif x in ('ʃ', 'ʒ') and not onset_next(i): x = 's' if x == 'ʃ' else 'z'
        out.append(x)
    # a vowel nasalised only by a nasal consonant that starts the next syllable (senhor, cama, mesmo) is just the vowel
    out = [x[0] if '\u0303' in x and isv(x) and i + 2 < len(out) + 1 and out[i + 1:i + 2] in (['m'], ['n'], ['ɲ']) and isv(out[i + 2] if i + 2 < len(out) else 'x') else x
           for i, x in enumerate(out)]
    if out and out[-1] in ('t͡ʃ', 'd͡ʒ'): out.append('i')
    if any('\u0303' in a and isv(a) and isv(b) for a, b in zip(out, out[1:])): return None  # a nasal vowel straight before a vowel (ũa for uma)
    base = lambda x: x.replace('\u0303', '')
    if any(base(x) not in OK for x in out) or not any(isv(x) for x in out): return None
    if any('\u0303' in x and not (isv(x) or x in ('j\u0303', 'w\u0303')) for x in out): return None
    return out

def rs_ok(w, c):  # the r letters (rr is one) and the r sounds agree: not a reading that drops or adds an r
    return len(re.findall(r'r+', w)) == sum(x in ('ʁ', 'ɾ') for x in c)

def cost(w, c):  # how far from standard Brazil: final e o, t d before i, a glide for the i u of a spelled í ú (miúdo)
    n = 0
    if re.search('[iu][íú]', w): n += sum(1 for a, b in zip(c, c[1:]) if a in GLIDE and b[0] in 'iu')
    if c[-1] in ('e', 'o'): n += 1
    n += sum(1 for a, b in zip(c, c[1:]) if a in ('t', 'd') and b in ('i', 'ĩ'))
    return n

def main(dict_path, freq_path):
    words = {}
    for line in open(dict_path, encoding='utf-8'):
        w, ipa = line.rstrip('\n').split('\t', 1)
        if re.fullmatch(r'[a-zàáâãçéêíóôõúü]+', w):
            words.setdefault(w, []).append(ipa.split(' '))
    n = 0
    for line in open(freq_path, encoding='utf-8'):
        w = line.split(' ')[0]
        if w not in words and w not in PICK: continue
        ok = [c for c in (norm(x) for x in words.get(w, [])) if c]
        ok = [final_fix(w, c) for c in ok]
        ok = [c for c in ok if rs_ok(w, c)] or ok
        if not ok and w not in PICK: continue
        if ok:
            best = min(cost(w, c) for c in ok)
            ok = list(dict.fromkeys(''.join(c) for c in ok if cost(w, c) == best))
        print(f'{w}\t{PICK.get(w) or " ".join(ok)}')
        n += 1
        if n >= N: break

if __name__ == '__main__':
    main(*sys.argv[1:3])
