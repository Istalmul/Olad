# Helpers for PDF files. Needs pypdf and Matplotlib.
import io
from pypdf import PdfReader, PdfWriter

def _words(page):
    out = []; high = float(page.mediabox.top); left = float(page.mediabox.left)
    def see(text, cm, tm, font, size):
        x = tm[4] * cm[0] + tm[5] * cm[2] + cm[4]; y = tm[4] * cm[1] + tm[5] * cm[3] + cm[5]
        t = text.replace('\n', ' ').strip(); s = abs((size or 10) * (tm[3] or 1) * (cm[3] or 1))
        if t: out.append((x - left, high - y, t, s))
    page.extract_text(visitor_text=see); return out

def look(r):
    if r.is_encrypted and not r.decrypt(''): return 'Locked. Ask the user for the password.'
    text = [p.extract_text() or '' for p in r.pages]; out = [f'{len(r.pages)} pages, {float(r.pages[0].mediabox.width):.0f} by {float(r.pages[0].mediabox.height):.0f} points']
    empty = [i for i, t in enumerate(text, 1) if len(t.strip()) < 15]
    if empty: out.append(f'Hardly any text on pages {empty}: probably a scan or a picture')
    for k, f in (r.get_fields() or {}).items():
        kind = {'/Tx': 'text', '/Btn': 'box to tick', '/Ch': 'list', '/Sig': 'signature'}.get(f.get('/FT'), '?'); pick = f.get('/_States_') or f.get('/Opt')
        out.append(f'Field "{k}": {kind}, now {f.get("/V")!r}' + (f', choices {list(pick)}' if pick else ''))
    return '\n'.join(out + ['First words: ' + ' '.join(text[0].split())[:300]])

def fill(a, b, values):
    r = PdfReader(a); w = PdfWriter(); w.append(r); fields = r.get_fields() or {}; missing = [k for k in values if k not in fields]
    if missing: raise ValueError(f'No such fields: {missing}. There are: {list(fields)}')
    v = {k: ([s for s in (fields[k].get('/_States_') or ['/Yes']) if s != '/Off'] or ['/Yes'])[0] if x is True else '/Off' if x is False else str(x) for k, x in values.items()}
    for p in w.pages:
        if '/Annots' in p: w.update_page_form_field_values(p, v, auto_regenerate=False)
    w.set_need_appearances_writer(True); w.write(b)

def _sheet(page, draw):
    import matplotlib; matplotlib.use('agg'); import matplotlib.pyplot as plt
    w, h = float(page.mediabox.width), float(page.mediabox.height); fig = plt.figure(figsize=(w / 72, h / 72)); fig.patch.set_alpha(0)
    ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, w); ax.set_ylim(h, 0); ax.axis('off'); draw(ax, w, h); f = io.BytesIO(); fig.savefig(f, format='pdf', transparent=True); plt.close(fig); f.seek(0); return PdfReader(f).pages[0]

def _over(page, draw):
    from pypdf import Transformation
    if page.rotation: page.transfer_rotation_to_content()
    page.merge_transformed_page(_sheet(page, draw), Transformation().translate(float(page.mediabox.left), float(page.mediabox.bottom)))

def write_on(a, b, notes):
    w = PdfWriter(); w.append(a)
    for n, items in notes.items(): _over(w.pages[n - 1], lambda ax, W, H: [ax.text(i[0], i[1], str(i[2]), fontsize=i[3] if len(i) > 3 else 11, va='baseline', parse_math=False) for i in items])
    w.write(b)

def stamp(a, b, number='', mark=''):
    w = PdfWriter(); w.append(a); all_ = len(w.pages)
    for n, p in enumerate(w.pages, 1):
        def draw(ax, W, H):
            if number: ax.text(W / 2, H - 24, number.format(n=n, all=all_), fontsize=9, ha='center', color='#555')
            if mark: ax.text(W / 2, H / 2, mark, fontsize=min(110, W / max(3, len(mark)) * 1.3), ha='center', va='center', rotation=50, color='#888', alpha=.25, weight='bold', parse_math=False)
        _over(p, draw)
    w.write(b)

def where(page, word):
    return [(round(x), round(y), t) for x, y, t, s in _words(page) if word.lower() in t.lower()]

def table(page, gap=12):
    words = sorted(_words(page), key=lambda w: (w[1], w[0])); lines = []
    for w in words:
        if lines and abs(lines[-1][0][1] - w[1]) < max(3, w[3] * .45): lines[-1].append(w)
        else: lines.append([w])
    starts = []
    for x in sorted(w[0] for l in lines if len(l) > 1 for w in l):
        if not starts or x - starts[-1][-1] > gap: starts.append([x])
        else: starts[-1].append(x)
    edge = [s[0] - 1 for s in starts] or [0]; out = []
    for l in lines:
        row = [''] * len(edge)
        for x, y, t, s in sorted(l): i = max([k for k, e in enumerate(edge) if x >= e] or [0]); row[i] = (row[i] + ' ' + t).strip()
        out.append(row)
    return out
