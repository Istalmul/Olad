# Helpers for changing Word files with python-docx, without losing their look.
import copy
from docx import Document
from docx.shared import Cm, Pt, RGBColor

def _blocks(part):
    for p in part.paragraphs: yield p
    seen = set()
    for t in part.tables:
        for row in t.rows:
            for c in row.cells:
                if c._tc not in seen: seen.add(c._tc); yield from _blocks(c)

def paragraphs(doc):
    yield from _blocks(doc)
    seen = set()
    for s in doc.sections:
        for part in (s.header, s.footer, s.first_page_header, s.first_page_footer, s.even_page_header, s.even_page_footer):
            if not part.is_linked_to_previous and part._element not in seen: seen.add(part._element); yield from _blocks(part)

def outline(doc):
    return '\n'.join(f'{i} [{p.style.name}] {p.text[:90]}' for i, p in enumerate(doc.paragraphs) if p.text.strip()) + f'\n{len(doc.tables)} tables'

def replace(doc, words):
    count = dict.fromkeys(words, 0)
    for p in paragraphs(doc):
        runs = [r for item in p.iter_inner_content() for r in (item.runs if hasattr(item, 'runs') else [item])]
        for old, new in words.items():
            at = 0
            while True:
                text = ''.join(r.text for r in runs); i = text.find(old, at)
                if not old or i < 0: break
                pos, end, first = 0, i + len(old), True
                for r in runs:
                    t = r.text; a, b = max(i - pos, 0), min(end - pos, len(t)); pos += len(t)
                    if a < b: r.text = t[:a] + (new if first else '') + t[b:]; first = False
                count[old] += 1; at = i + len(new)
    return count

def after(paragraph, text):
    new = copy.deepcopy(paragraph._p); paragraph._p.addnext(new)
    p = type(paragraph)(new, paragraph._parent); runs = p.runs
    for r in runs[1:]: r._r.getparent().remove(r._r)
    if runs: runs[0].text = text
    else: p.add_run(text)
    return p
