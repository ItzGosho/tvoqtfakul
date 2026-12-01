"""ПУ: минимални балове от PDF-ите „минимални балове N-то класиране“ (2022–2024).

Употреба: python3 pu_parse.py <файл.pdf> <година> <класиране> <url на PDF-а> >> data/minimums/PU.csv
Изисква pypdf. Колоните се разпознават по x-координатата на числата:
 2022 — Мъже | Жени | Платено (стойност само в „Мъже“ = общо класиране);
 2023–2024 — числото между „Мъже“ и „Жени“ = общо, вляво = мъже, вдясно = жени, най-вдясно = платено.
Проверено: за 2024, 1-во класиране дава същите редове като извлечените по-рано в PU.csv.
"""
import sys, csv, re, urllib.parse
from pypdf import PdfReader

def frags(path):
    r = PdfReader(path)
    for pi, p in enumerate(r.pages, 1):
        out = []
        def v(text, cm, tm, fd, fs):
            if text.strip():
                x = tm[4]*cm[0]+tm[5]*cm[2]+cm[4]; y = tm[4]*cm[1]+tm[5]*cm[3]+cm[5]
                out.append((pi, round(y, 1), x, text.strip()))
        p.extract_text(visitor_text=v)
        yield from out

def fmt(v):
    s = ('%.3f' % v).rstrip('0').rstrip('.')
    return s

def parse(path, year):
    # колони: граници по x
    if year == 2022:
        cols = [(0, 450, 'M'), (450, 500, 'F'), (500, 999, 'P')]
    else:
        cols = [(0, 425, 'M'), (425, 450, 'C'), (450, 480, 'F'), (480, 999, 'P')]
    lines = {}
    allf = list(frags(path))
    anchors = [(pi, y) for pi, y, x, t in allf if x < 70 and re.fullmatch(r'\d{1,3}', t)]
    for pi, y, x, t in allf:
        cand = [a for a in anchors if a[0] == pi and abs(a[1] - y) < 7]
        if not cand:
            if re.fullmatch(r'\d+[.,]\d+', t): print('WARN orphan number', pi, y, x, t, file=sys.stderr)
            continue
        a = min(cand, key=lambda a: abs(a[1] - y))
        lines.setdefault(a, []).append((x, t))
    rows = []
    for key in sorted(lines, key=lambda k: (k[0], -k[1])):
        items = sorted(lines[key], key=lambda it: it[0])
        texts = [t for x, t in items]
        if not texts or not re.fullmatch(r'\d{1,3}', texts[0]):
            # ред без код (напр. заглавие) - проверка за пропуснати данни
            nums = [t for x, t in items if re.fullmatch(r'\d+[.,]\d+', t)]
            if nums: print('WARN no code', key, texts, file=sys.stderr)
            continue
        code = texts[0]
        name_parts, form, vals = [], None, {}
        for x, t in items[1:]:
            if re.fullmatch(r'\d+[.,]\d+', t):
                col = next(c for lo, hi, c in cols if lo <= x < hi)
                if col in vals: print('WARN dup', key, texts, file=sys.stderr)
                vals[col] = float(t.replace(',', '.'))
            elif t in ('Р', 'З', '3') and x > 300:
                form = 'З' if t == '3' else t
            else:
                name_parts.append(t)
        name = re.sub(r'\s+', ' ', ' '.join(name_parts)).strip()
        if form is None:
            # 2022: формата е в края на името
            m = re.match(r'(.*\S)\s+([РЗ])$', name)
            if m: name, form = m.group(1), m.group(2)
        if form is None:
            print('WARN no form', key, texts, file=sys.stderr); continue
        rows.append((code, name, 'редовна' if form == 'Р' else 'задочна', vals))
    return rows

def groups(vals, year):
    out = []
    m, f, c, p = vals.get('M', 0), vals.get('F', 0), vals.get('C', 0), vals.get('P', 0)
    if year == 2022:
        if m > 0 and f > 0:
            out += [('мъже', m), ('жени', f)]
        elif m > 0:
            out.append(('общо', m))
        elif f > 0:
            print('WARN only F', vals, file=sys.stderr); out.append(('жени', f))
    else:
        if c > 0: out.append(('общо', c))
        if m > 0: out.append(('мъже', m))
        if f > 0: out.append(('жени', f))
    if p > 0: out.append(('платено', p))
    return out

if __name__ == '__main__':
    path, year, rnd, url = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]
    w = csv.writer(sys.stdout, lineterminator='\n')
    for code, name, form, vals in parse(path, year):
        for g, v in groups(vals, year):
            w.writerow(['PU', name, form, year, rnd, g, fmt(v), url])
