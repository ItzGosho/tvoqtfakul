"""МУ-София: минимален бал на приетите от анонимните списъци (Google Drive, линкнати от etr0.mu-sofia.bg).

Употреба: python3 mus_parse.py <файл.pdf> <година> <url> >> data/minimums/MUS.csv
Взима най-ниския бал с „Общо основание“ (без квотите по чл. 68, ал. 3 — ТЕЛК, близнаци,
възстановени права). Класирането се чете от заглавието (ПЪРВО … ПЕТО, ДОПЪЛНИТЕЛНО → „доп“).
Разделя секциите по заглавията (вкл. две колони мъже | жени една до друга).
"""
import sys, re, csv
from pypdf import PdfReader

ROUNDS = {'ДОПЪЛНИТЕЛНО': 'доп', 'ПЪРВО': '1', 'ВТОРО': '2', 'ТРЕТО': '3', 'ЧЕТВЪРТО': '4', 'ПЕТО': '5'}
PROG = [('ДЕНТАЛНА МЕДИЦИНА', 'Дентална медицина'), ('ФАРМАЦИЯ', 'Фармация'), ('МЕДИЦИНА', 'Медицина')]
SCORE = re.compile(r'^\d{2}[.,]\d{1,2}$')

def frags(path):
    out = []
    for pi, p in enumerate(PdfReader(path).pages, 1):
        def v(text, cm, tm, fd, fs):
            if text.strip():
                x = tm[4]*cm[0]+tm[5]*cm[2]+cm[4]; y = tm[4]*cm[1]+tm[5]*cm[3]+cm[5]
                out.append((pi, -y, x, text.strip()))
        p.extract_text(visitor_text=v)
    return sorted(out)

def prog_of(t):
    u = re.sub(r'\s+', ' ', t.upper())
    for k, v in PROG:
        if k in u: return v
    return None

def gender_of(t):
    u = t.upper()
    if 'МЪЖЕ' in u: return 'мъже'
    if 'ЖЕНИ' in u: return 'жени'
    return None

def parse(path):
    fr = frags(path)
    full = ' '.join(t for *_, t in fr).upper()
    rnd = next((r for k, r in ROUNDS.items() if re.search(k + r'\s+КЛАСИРАНЕ', full)), None)
    # редове: (page, y) -> списък от (x, text)
    rows = {}
    for pi, ny, x, t in fr:
        key = next((k for k in rows if k[0] == pi and abs(k[1] - ny) < 3), (pi, ny))
        rows.setdefault(key, []).append((x, t))
    sections = []  # (page, ny, x_from, x_to, prog, gender)
    result = {}
    for (pi, ny), items in sorted(rows.items()):
        items.sort()
        line = ' '.join(t for x, t in items)
        if 'КЛАСИРАНЕ' in line.upper() and not prog_of(line):
            continue
        if prog_of(line) and gender_of(line) and not any(SCORE.match(t) for x, t in items):
            # заглавие на секция; може да има две една до друга (мъже | жени)
            heads = []
            buf = []
            for x, t in items:
                buf.append((x, t))
                txt = ' '.join(b[1] for b in buf)
                if gender_of(t):
                    heads.append((buf[0][0], prog_of(txt) or (heads[-1][1] if heads else None), gender_of(t)))
                    buf = []
            if len(heads) == 1:
                sections.append((pi, ny, -1e9, 1e9, heads[0][1], heads[0][2]))
            else:
                bounds = [h[0] for h in heads[1:]]
                for i, (hx, pr, g) in enumerate(heads):
                    lo = -1e9 if i == 0 else bounds[i-1] - 5
                    hi = 1e9 if i == len(heads) - 1 else bounds[i] - 5
                    sections.append((pi, ny, lo, hi, pr, g))
            continue
        for i, (x, t) in enumerate(items):
            if not SCORE.match(t): continue
            # основание: текстът след бала до следващото число
            basis = []
            for x2, t2 in items[i+1:]:
                if re.match(r'^\d', t2): break
                basis.append(t2)
            basis = ' '.join(basis).strip()
            cand = [s for s in sections if (s[0] < pi or (s[0] == pi and s[1] < ny)) and s[2] <= x < s[3]]
            if not cand:
                print('WARN no section', path, line, file=sys.stderr); continue
            sec = max(cand, key=lambda s: (s[0], s[1]))
            k = (sec[4], sec[5])
            ok = basis == '' or basis.lower() == 'общо основание'
            result.setdefault(k, {'ok': [], 'quota': []})['ok' if ok else 'quota'].append((float(t.replace(',', '.')), basis))
    return rnd, result

if __name__ == '__main__':
    year, url = sys.argv[2], sys.argv[3]
    rnd, res = parse(sys.argv[1])
    w = csv.writer(sys.stdout, lineterminator='\n')
    for (prog, g), d in res.items():
        if not d['ok']: continue
        mn = min(v for v, _ in d['ok'])
        print(f'# {sys.argv[1].split("/")[-1]} r{rnd} {prog} {g}: n={len(d["ok"])} min={mn:.2f} quota={[b for _, b in d["quota"]]}', file=sys.stderr)
        w.writerow(['MUS', prog, 'редовна', year, rnd, g, f'{mn:.2f}', url])
