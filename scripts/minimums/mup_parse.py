"""МУ-Пловдив: „Минимални балове от N класиране“ (MinScore_KSK_BG_<година>_<N>.pdf).

Употреба: python3 mup_parse.py <файл.pdf> <година> <класиране> <url> >> data/minimums/MUP.csv
Колони: Мъже, Жени (държавна поръчка), Платено; „Временна закрила“ се пропуска, „-“ = няма места.
"""
import sys, re, csv
from pypdf import PdfReader
path, year, rnd, url = sys.argv[1:5]
text = '\n'.join(p.extract_text() for p in PdfReader(path).pages)
w = csv.writer(sys.stdout, lineterminator='\n')
NUM = r'(\d+\.\d+|-)'
for line in text.splitlines():
    m = re.match(r'^\s*([А-Яа-я][А-Яа-я \-()]+?)\s+' + NUM + r'\s+' + NUM + r'\s+' + NUM + r'(?:\s+' + NUM + r')?\s*$', line)
    if not m: continue
    name = m.group(1).strip()
    # Същото име като в каталога и в редовете за 2026 (в PDF-а е без тире)
    if name == 'Помощник фармацевт': name = 'Помощник-фармацевт'
    for g, v in zip(['мъже', 'жени', 'платено'], m.groups()[1:4]):
        if v != '-': w.writerow(['MUP', name, 'редовна', year, rnd, g, v, url])
