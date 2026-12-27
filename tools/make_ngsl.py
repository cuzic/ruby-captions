# Builds assets/ngsl/ngsl.txt from the NGSL 1.2 downloads (CC BY-SA 4.0, newgeneralservicelist.com):
#   python3 -I tools/make_ngsl.py NGSL_12_stats.csv NGSL_12_lemmatized_for_research.csv > assets/ngsl/ngsl.txt
# Output: line n = the word forms of the lemma ranked n, space separated. The downloads are untrusted:
# only plain lowercase words pass.
import csv, re, sys

WORD = re.compile(r"^[a-z][a-z'-]*$")
ranks = {}
with open(sys.argv[1], encoding="utf-8") as f:
    for row in csv.DictReader(f):
        lemma, rank = row["Lemma"].strip().lower(), row["SFI Rank"].strip()
        if WORD.match(lemma) and rank.isdigit():
            ranks.setdefault(lemma, int(rank))
forms = {}
with open(sys.argv[2], encoding="utf-8") as f:
    for line in f:
        if line.startswith("#"):
            continue
        ws = [w.strip().lower() for w in line.split(",")]
        ws = [w for w in ws if WORD.match(w)]
        if ws and ws[0] in ranks:
            forms[ws[0]] = list(dict.fromkeys(ws))
out = []
for lemma, _ in sorted(ranks.items(), key=lambda kv: kv[1]):
    out.append(" ".join(forms.get(lemma, [lemma])))
assert len(out) > 2500, len(out)
sys.stdout.write("\n".join(out) + "\n")
