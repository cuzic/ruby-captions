#!/usr/bin/env python3
"""Arabic spelling -> IPA table for lib/ar.ts: assets/ar/ar.txt (a line is `spelling TAB IPA`, and for a spelling read first as a verb form `TAB IPA after ال`; phonemes separated by a space).

usage: python3 -I tools/ar-dict.py ara_arab_broad.tsv ar_50k.txt tools/ar-extra.tsv [N] > assets/ar/ar.txt
  ara_arab_broad.tsv  WikiPron's Arabic (Wiktionary, CC BY-SA), broad; spellings have no vowel marks, so a spelling is a word as subtitles write it:
    https://raw.githubusercontent.com/CUNY-CL/wikipron/master/data/scrape/tsv/ara_arab_broad.tsv
  ar_50k.txt          OpenSubtitles word frequencies (FrequencyWords, `word count` lines):
    https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/ar/ar_50k.txt
  ar-extra.tsv        ours (tools/ar-extra.tsv): frequent words WikiPron lacks, and a few it reads wrong first. Its line wins over WikiPron's.
Where WikiPron has several readings the first line is used (Wiktionary's order, usually the main reading); for a spelling without ال whose first
reading is a verb form (ends in a), a third column holds the first reading that does not (the noun: after ال, القلب). A ة word loses its final h,
a final i j j is iː. Keeps the spellings that the N (default 30,000) most frequent subtitle words are looked up by (lib/ar.ts arLookup, the same
order: the word whole as written; a stem as written with a suffix off, then a prefix off, then both; the same normalized to the most frequent
spelling among those in the frequency list), plus all of ar-extra.tsv. Written in order of the spelling's frequency: lib/ar.ts reads a
normalized spelling as the first one of its section (the most frequent).
"""
import re, sys, unicodedata

H = re.compile('[\u064B-\u0652\u0670\u0640]')
nh = lambda w: re.sub('[أإآ]', 'ا', w).replace('ى', 'ي')
N = int(sys.argv[4]) if len(sys.argv) > 4 else 30000

def clean(w, ph):  # a WikiPron/extra reading as the table keeps it
    if w.endswith('ة') and ph[-1:] == ['h']: ph = ph[:-1]  # the ة is a, not h (ħajaːh)
    if ph[-3:] == ['i', 'j', 'j'] or ph[-2:] == ['i', 'jː']: ph = ph[:-3 if ph[-1] == 'j' else -2] + ['iː']  # a final ي: ʕarabiː, not ʕarabijj
    return ph

readings = {}
for l in open(sys.argv[1], encoding='utf8'):
    w, p = l.rstrip('\n').split('\t')
    r = readings.setdefault(w, [])
    p = ' '.join(clean(w, p.split(' ')))
    if p not in r: r.append(p)
d = {}
for w, r in readings.items():
    # with ال the noun, not the verb form the first reading may be (القلب): the first reading that does not end in a short a
    d[w] = next((p for p in r if p.split(' ')[-1] != 'a'), r[0]) if w.startswith('ال') and len(w) > 3 else r[0]
alt = {}  # after ال the reading is a noun's: a spelling read first as a verb form (ends in a) has a third column, its first reading that does not
for w, r in readings.items():
    if not w.startswith('ال') and not w.endswith('ة') and d[w].split(' ')[-1] == 'a':
        a = next((p for p in r if p.split(' ')[-1] != 'a'), None)
        if a: alt[w] = a
for l in open(sys.argv[3], encoding='utf8'):
    if l.strip() and not l.startswith('#'):
        w, p = l.rstrip('\n').split('\t')
        d[w] = ' '.join(clean(w, p.split(' ')))
        alt.pop(w, None)
fr = [l.split() for l in open(sys.argv[2], encoding='utf8')]
rank = {w: i for i, (w, n) in enumerate(fr)}
key = lambda w: rank.get(w, 10 ** 9)
extra = set(l.split('\t')[0] for l in open(sys.argv[3], encoding='utf8') if l.strip() and not l.startswith('#'))
nd = {}  # a normalized spelling reads as the most frequent of its spellings, among those that are in the frequency list (or ours)
for w in sorted((w for w in d if key(w) < len(fr) or w in extra), key=lambda w: (key(w), w)):
    nd.setdefault(nh(w), w)

SUF = ['هما', 'كما', 'ها', 'هم', 'هن', 'كم', 'كن', 'نا', 'ني', 'ك', 'ه', 'ي']
PRES = sorted((p1 + p2 + (('ل' if p2 == 'ل' else 'ال') if art else '') for p1 in ('', 'و', 'ف') for p2 in ('', 'ب', 'ل', 'ك', 'س') for art in (False, True) if art or p2 != 'ك'), key=len)[1:]

def parses(w):  # the same cuts in the same order as arParses in lib/ar.ts: a suffix alone, a prefix alone, both
    for s in SUF:
        if w.endswith(s) and len(w) - len(s) >= 2: yield w[:-len(s)], s
    for p in PRES:
        if w.startswith(p) and len(w) - len(p) >= 2: yield w[len(p):], ''
    for p in PRES:
        for s in SUF:
            if w.startswith(p) and w.endswith(s) and len(w) - len(p) - len(s) >= 2: yield w[len(p):-len(s)], s

def used(w):  # the spelling arLookup reads for w: the whole as written, a stem as written, the whole normalized, a stem normalized
    exact = lambda k: k if k in d else None
    norm = lambda k: k if k in d else nd.get(nh(k))
    def stem(get):
        for st, s in parses(w):
            k = get(st) or (get(st[:-1] + 'ة') if s and st.endswith('ت') else None)
            if k: return k
    return exact(w) or stem(exact) or norm(w) or stem(norm)

keep = set(extra)
sep = False
for w, n in fr[:N]:
    w = unicodedata.normalize('NFC', H.sub('', w))
    if re.fullmatch('[\u0621-\u064A]+', w):
        k = used(w)
        if k: keep.add(k)
allowed = lambda w: key(w) < len(fr) or w in extra
# two sections, a blank line between: the spellings a normalized word may be read at (nd above), then the others (read only as written or as a stem)
for w in sorted(keep, key=lambda w: (not allowed(w), key(w), w)):
    if not allowed(w) and not sep:
        sys.stdout.write('\n'); sep = True
    sys.stdout.write(f'{w}\t{d[w]}' + (f'\t{alt[w]}' if w in alt else '') + '\n')
