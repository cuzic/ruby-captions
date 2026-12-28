#!/usr/bin/env python3
"""Step 1 of the French model: French word -> its candidate IPAs (step 2, tools/fr-model.ts, picks one and learns from it).

usage: python3 tools/fr-dict.py fra_latn_broad.tsv fr_50k.txt [N] > full.tsv
       node tools/fr-model.ts full.tsv > assets/fr-ipa/fr.txt
  fra_latn_broad.tsv  WikiPron's French, broad (Wiktionary), pinned commit:
    https://raw.githubusercontent.com/CUNY-CL/wikipron/d282e848a211ea31cfd730f0ced8bc8cdab9e83d/data/scrape/tsv/fra_latn_broad.tsv
  fr_50k.txt          OpenSubtitles word frequencies (FrequencyWords, pinned commit):
    https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/fr/fr_50k.txt
Keeps the N most frequent subtitle words that WikiPron has (lower case spelling), no stress (WikiPron has none:
tools/fr-model.ts and lib/fr.ts stress the last syllable). Elided forms in the frequency list (l' j' c' ...) are not words.
A line is `word TAB IPA` or, where WikiPron has several readings, `word TAB IPA IPA ...` (space between). It lists the readings
as they are but drops liaison forms (a final ‿), anything outside standard French sounds and readings with no vowel (oeufs z).
WikiPron orders the readings alphabetically, so the first means nothing: tools/fr-model.ts picks the one nearest to what a model
learned from the one-reading words says (so votre is vɔtʁ, not the casual vɔt). PICK (one reading) settles what that gets wrong:
numbers said on their own, words whose reading depends on the part of speech.
"""
import re, sys

N = int(sys.argv[3]) if len(sys.argv) > 3 else 30000
# nasal vowels as one letter plus a tilde; sounds French has (WikiPron's rarer symbols mark foreign or regional readings)
VOWELS = 'aɑeɛəioɔuyøœ'
OK = set(VOWELS) | set('pbtdkɡfvszʃʒmnɲlʁjwɥŋ')
FIX = {'ã': 'ɑ̃', 'ẽ': 'ɛ̃', 'õ': 'ɔ̃', 'r': 'ʁ', 'g': 'ɡ', 'ɛː': 'ɛ', 'ɑː': 'ɑ', 'œː': 'œ', 'ɔː': 'ɔ'}
# the saying meant on its own (numbers say their last letter; est/tous/plus as the common ones), and what the nearest-reading
# rule gets wrong in the 2,000 most frequent words (parts of speech: content, président ... as the noun or adjective)
PICK = {'huit': 'ɥit', 'six': 'sis', 'dix': 'dis', 'cinq': 'sɛ̃k', 'sept': 'sɛt', 'fils': 'fis', 'plus': 'plys', 'est': 'ɛ', 'tous': 'tu',
        'août': 'u', 'tout': 'tu', 'monsieur': 'məsjø',
        # the weak words' full forms, the nouns and adjectives (not the verb forms: président, content, évident, fier), the full words
        'de': 'də', 'le': 'lə', 'ce': 'sə', 'me': 'mə', 'ils': 'il', 'trop': 'tʁo', 'depuis': 'dəpɥi', 'sens': 'sɑ̃s', 'super': 'sypɛʁ',
        'hier': 'jɛʁ', 'ben': 'bɛn', 'président': 'pʁezidɑ̃', 'content': 'kɔ̃tɑ̃', 'évident': 'evidɑ̃', 'fier': 'fjɛʁ', 'bus': 'bys',
        'but': 'byt', 'ours': 'uʁs', 'san': 'san', 'os': 'ɔs', 'chut': 'ʃyt', 'excellent': 'ɛkselɑ̃', 'œufs': 'ø',
        # letters said as a word in subtitles (WikiPron spells them out as the long word), and ya (y'a typed without the apostrophe)
        'bd': 'bede', 'ko': 'kao', 'ya': 'ja'}

def clean(ipa):
    if ipa.endswith('‿'): return None  # a liaison form
    s = ipa.replace(' ', '').replace('‿', '').replace('\u0361', '')
    for a, b in FIX.items(): s = s.replace(a, b)
    base = s.replace('\u0303', '')
    if not base or any(c not in OK for c in base) or not any(c in VOWELS for c in base): return None
    if re.search(r'[^ɑɛœɔ]\u0303|^\u0303', s): return None  # a tilde on anything but ɑ ɛ œ ɔ
    return s

def main(dict_path, freq_path):
    words = {}
    for line in open(dict_path, encoding='utf-8'):
        w, ipa = line.rstrip('\n').split('\t', 1)
        if re.fullmatch(r"[a-zàâäçéèêëîïôöùûüÿœæ']+", w) and not w.endswith("'"):
            words.setdefault(w, []).append(ipa)
    n = 0
    for line in open(freq_path, encoding='utf-8'):
        w = line.split(' ')[0]
        if w not in words and w not in PICK: continue
        ok = [c for c in map(clean, words.get(w, [])) if c]
        if not ok and w not in PICK: continue
        ok = [c for c in dict.fromkeys(ok) if 'ŋ' not in c] or ok  # ɑŋ: a regional nasal
        print(f'{w}\t{PICK.get(w) or " ".join(ok)}')
        n += 1
        if n >= N: break

if __name__ == '__main__':
    main(*sys.argv[1:3])
