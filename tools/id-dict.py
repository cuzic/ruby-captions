# Builds assets/id/e.txt: for the 30,000 most frequent subtitle words that WikiPron has, the words with an e that WikiPron reads e or ɛ (not ə).
# A line is `word TAB pattern`: one char per letter e of the word, in order: 1 = e/ɛ, 0 = ə (or no vowel at all: sekarang).
# A word with several readings gets, per e, the majority of its readings (a tie: the first reading).
# Then each root R in the table is checked against the WikiPron words that lib/id.ts would read through R (the same affix cuts: berikan, memberi -> beri): if most of them
# read an e of R as ə, that e becomes ə (all ə: R leaves the table). WikiPron's first reading of a root is often the bare word (beri bəri / beri), the derived words say what the root's e is
# once affixed. Every change goes to stderr. Last, tools/id-extra.tsv (`word TAB pattern`, written by hand: frequent words WikiPron lacks or gets wrong) overrides.
# Inputs (outside the repo; sources: see assets/id/LICENSE.txt):
#   ind_latn_broad.tsv  https://github.com/CUNY-CL/wikipron/blob/master/data/scrape/tsv/ind_latn_broad.tsv   (spelling TAB phonemes separated by spaces)
#   id_50k.txt          https://github.com/hermitdave/FrequencyWords/blob/master/content/2018/id/id_50k.txt   ("word count" lines)
# Run: python3 -I tools/id-dict.py ind_latn_broad.tsv id_50k.txt 30000 > assets/id/e.txt
# tools/id-check.ts has the same alignment (spelling vs phonemes); keep the two in step.
import os, re, sys

# the alphabet shared with lib/id.ts: N=ŋ Y=ɲ S=ʃ X=x C=t͡ʃ J=d͡ʒ y=j, ə and e (e/ɛ) kept apart
REF = {'ŋ': 'N', 'ɲ': 'Y', 'ʃ': 'S', 'x': 'X', 't͡ʃ': 'C', 'd͡ʒ': 'J', 'j': 'y', 'ɡ': 'g', 'ʔ': 'k', 'k̚': 'k', 't̚': 't', 'p̚': 'p', 't̪': 't',
       'i̯': 'i', 'ɪ': 'i', 'u̯': 'u', 'ʊ': 'u', 'ɔ': 'o', 'a̯': 'a', 'ä': 'a', 'ɑ': 'a', 'ɛ': 'e', 'ə̂': 'ə', 'ɘ': 'ə', 'ʌ': 'ə', 'ʒ': 'J'}
KEEP = set('abdfghiklmnoprstuvwzeə')
SP = [('ng', 'N'), ('ny', 'Y'), ('sy', 'S'), ('kh', 'X'), ('c', 'C'), ('j', 'J'), ('y', 'y'), ('q', 'k'), ('x', 'ks')]

def skel(w):
    out, i = [], 0
    while i < len(w):
        for a, b in SP:
            if w.startswith(a, i):
                out += list(b); i += len(a); break
        else:
            out.append('E' if w[i] == 'e' else w[i]); i += 1
    return out

def ref(ph):
    out = [REF.get(p, p) for p in ph]
    out = [p for i, p in enumerate(out) if not (p == 'd' and i + 1 < len(out) and out[i + 1] == 'J')]  # d + d͡ʒ or d + ʒ: one J
    return out if all(p in KEEP or p in 'NYSXCJy' for p in out) else None

def pattern(word, ph):
    a, b = skel(word), ph
    n, m = len(a), len(b)
    INF = 10 ** 9
    d = [[INF] * (m + 1) for _ in range(n + 1)]
    d[0][0] = 0
    def sub(x, y):
        if x == 'E': return 0 if y in 'eə' else 1
        return 0 if x == y else 1
    for i in range(n + 1):
        for j in range(m + 1):
            if i and j: d[i][j] = min(d[i][j], d[i - 1][j - 1] + sub(a[i - 1], b[j - 1]))
            if i: d[i][j] = min(d[i][j], d[i - 1][j] + (0.5 if a[i - 1] == 'E' else 1))
            if j: d[i][j] = min(d[i][j], d[i][j - 1] + 1)
    res, i, j = [], n, m
    while i or j:
        if i and j and d[i][j] == d[i - 1][j - 1] + sub(a[i - 1], b[j - 1]):
            if a[i - 1] == 'E': res.append('1' if b[j - 1] == 'e' else '0')
            i -= 1; j -= 1
        elif i and d[i][j] == d[i - 1][j] + (0.5 if a[i - 1] == 'E' else 1):
            if a[i - 1] == 'E': res.append('0')
            i -= 1
        else:
            j -= 1
    return ''.join(reversed(res))

# ---- the affix cuts of lib/id.ts (cuts / root there): keep the two in step
PREFIX = [('meny', 's'), ('meng', 'k'), ('mem', 'p'), ('men', 't'), ('me', ''), ('peny', 's'), ('peng', 'k'), ('pem', 'p'), ('pen', 't'), ('pe', ''),
          ('ber', ''), ('be', ''), ('ter', ''), ('te', ''), ('per', ''), ('ke', ''), ('se', ''), ('di', '')]
SUFFIX = ['kan', 'an', 'i', 'nya', 'lah', 'kah', 'pun', 'ku', 'mu']
LOST = {'meny', 'mem', 'men', 'peny', 'pem', 'pen'}

def cuts(p, repl, rest):
    if p not in LOST: return [rest, repl + rest] if repl else [rest]
    if rest[:1] in list('aiueo'): return [repl + rest]
    return [] if p in ('men', 'pen') and rest[:1] == 't' else [rest]

def find(w, table, depth, top=True):
    """(root in table, number of e in the prefixes taken off) as lib/id.ts root() finds it; the word itself does not count at the top"""
    if not top and w in table: return w, 0
    if not depth: return None
    for s in SUFFIX:
        if w.endswith(s) and len(w) - len(s) >= 4:
            r = find(w[:-len(s)], table, depth - 1, False)
            if r: return r
    for p, repl in PREFIX:
        if w.startswith(p):
            for c in cuts(p, repl, w[len(p):]):
                if len(c) >= 4:
                    r = find(c, table, depth - 1, False)
                    if r: return r[0], r[1] + p.count('e')
    return None

def majority(pats):
    """per letter e: the majority over the readings' patterns, a tie goes to the first reading"""
    n = len(pats[0])
    pats = [p for p in pats if len(p) == n]
    return ''.join('1' if 2 * sum(p[i] == '1' for p in pats) > len(pats) or (2 * sum(p[i] == '1' for p in pats) == len(pats) and pats[0][i] == '1') else '0' for i in range(n))

def main(tsv, freq, top):
    readings = {}
    skipped = 0
    for l in open(tsv, encoding='utf-8').read().split('\n'):
        w, _, p = l.partition('\t')
        if not (re.fullmatch(r'[a-z]+', w) and p and 'e' in w): continue
        ph = ref(p.split(' '))
        if ph is None: skipped += 1; continue
        readings.setdefault(w, []).append(pattern(w, ph))
    pat = {w: majority(r) for w, r in readings.items()}
    words = [l.split(' ')[0] for l in open(freq, encoding='utf-8').read().split('\n')[:int(top)]]
    table = {}
    for w in words:
        if w in pat and '1' in pat[w] and w not in table: table[w] = pat[w]
    # the inflected words that read through each root
    votes = {}
    for w, pw in pat.items():
        r = find(w, table, 3)
        if r and r[0] != w: votes.setdefault(r[0], []).append((w, pw[r[1]:r[1] + len(table[r[0]])]))
    changed = 0
    for r, own in list(table.items()):
        new = list(own)
        for i in range(len(own)):
            v = [x[1][i] for x in votes.get(r, []) if len(x[1]) == len(own)]
            if v and 2 * v.count('0') > len(v): new[i] = '0'  # only toward ə: the bare root's e/ɛ is the thing in doubt
        new = ''.join(new)
        if new != own:
            changed += 1
            print(f'M1 {r}\t{own} -> {new if "1" in new else "(out)"}\t' + ' '.join(f'{w}:{p}' for w, p in votes[r][:12]), file=sys.stderr)
            if '1' in new: table[r] = new
            else: del table[r]
    extra = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'id-extra.tsv')
    for l in open(extra, encoding='utf-8').read().split('\n') if os.path.exists(extra) else []:
        w, _, p = l.partition('\t')
        if not w or w.startswith('#'): continue
        assert len(p) == w.count('e') and set(p) <= set('01'), l
        old = table.pop(w, None)
        print(f'extra {w}\t{old} -> {p}', file=sys.stderr)
        if '1' in p: table[w] = p
    for w, p in table.items(): print(f'{w}\t{p}')
    print(f'{len(table)} words, {changed} roots changed by the inflected words, {skipped} readings skipped (unknown phoneme)', file=sys.stderr)

main(*sys.argv[1:4])
