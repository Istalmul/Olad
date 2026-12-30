# Helpers for PowerPoint files with python-pptx.
import copy
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION
from pptx.enum.text import MSO_ANCHOR
from pptx.util import Inches, Pt

def _shapes(shapes):
    for s in shapes:
        yield s
        if s.shape_type == 6: yield from _shapes(s.shapes)   # a group

def _frames(slide):
    for s in _shapes(slide.shapes):
        if s.has_text_frame: yield s.text_frame
        elif getattr(s, 'has_table', False) and s.has_table:
            for row in s.table.rows:
                for c in row.cells: yield c.text_frame
    if slide.has_notes_slide and slide.notes_slide.notes_text_frame is not None: yield slide.notes_slide.notes_text_frame

def outline(prs):
    out = []
    for i, s in enumerate(prs.slides, 1):
        out.append(f'Slide {i} [{s.slide_layout.name}]')
        for x in _shapes(s.shapes): out.append(f'  {x.name}: ' + (x.text_frame.text[:120].replace('\n', ' / ') if x.has_text_frame else '(chart)' if getattr(x, 'has_chart', False) and x.has_chart else '(table)' if getattr(x, 'has_table', False) and x.has_table else f'({x.shape_type})'))
    return '\n'.join(out)

def replace(prs, words):
    count = dict.fromkeys(words, 0)
    for s in prs.slides:
        for f in _frames(s):
            for p in f.paragraphs:
                runs = list(p.runs)
                for old, new in words.items():
                    at = 0
                    while True:
                        i = ''.join(r.text for r in runs).find(old, at)
                        if not old or i < 0: break
                        pos, end, first = 0, i + len(old), True
                        for r in runs:
                            t = r.text; a, b = max(i - pos, 0), min(end - pos, len(t)); pos += len(t)
                            if a < b: r.text = t[:a] + (new if first else '') + t[b:]; first = False
                        count[old] += 1; at = i + len(new)
    return count

def copy_slide(prs, number):
    src = prs.slides[number - 1]
    if any(getattr(s, 'has_chart', False) and s.has_chart for s in _shapes(src.shapes)): raise ValueError('This slide has a chart and cannot be copied. Make a new one with Deck.chart.')
    new = prs.slides.add_slide(src.slide_layout); ids = {}
    for s in list(new.shapes): s._element.getparent().remove(s._element)
    for rid, rel in src.part.rels.items():
        if not rel.reltype.endswith(('/slideLayout', '/notesSlide')): ids[rid] = new.part.relate_to(rel.target_ref if rel.is_external else rel.target_part, rel.reltype, is_external=rel.is_external)
    bg = src._element.cSld.find('{http://schemas.openxmlformats.org/presentationml/2006/main}bg')
    if bg is not None: new._element.cSld.insert(0, copy.deepcopy(bg))
    for s in src.shapes: new.shapes._spTree.append(copy.deepcopy(s._element))
    for e in new._element.iter():
        for k, v in list(e.attrib.items()):
            if k.startswith('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}') and v in ids: e.set(k, ids[v])
    return new

def drop_slide(prs, number):
    l = prs.slides._sldIdLst; x = l[number - 1]; prs.part.drop_rel(x.rId); l.remove(x)

class Deck:
    def __init__(self, dark='1E2761', light='FFFFFF', accent='F96167', head='Cambria', body='Calibri'):
        self.prs = Presentation(); self.prs.slide_width, self.prs.slide_height = Inches(13.333), Inches(7.5)
        self.dark, self.light, self.accent, self.head, self.body = dark, light, accent, head, body
    def _slide(self, back, title, notes, color):
        s = self.prs.slides.add_slide(self.prs.slide_layouts[5]); s.background.fill.solid(); s.background.fill.fore_color.rgb = RGBColor.from_string(back)
        t = s.shapes.title; t.left, t.top, t.width, t.height = Inches(.8), Inches(.6), Inches(11.7), Inches(1.4)
        self._put(t.text_frame, [title], 34, color, self.head, True); t.text_frame.vertical_anchor = MSO_ANCHOR.TOP
        if notes: s.notes_slide.notes_text_frame.text = notes
        return s
    def _put(self, f, lines, size, color, font, bold=False, gap=0):
        f.word_wrap = True
        for i, line in enumerate(lines):
            p = f.paragraphs[0] if i == 0 else f.add_paragraph(); p.alignment = 1; p.space_after = Pt(gap); r = p.add_run(); r.text = str(line)
            r.font.size, r.font.bold, r.font.name, r.font.color.rgb = Pt(size), bold, font, RGBColor.from_string(color)
    def _box(self, s, x, y, w, h, *a, **k):
        b = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)); self._put(b.text_frame, *a, **k); return b
    def title(self, title, under='', notes=''):
        s = self._slide(self.dark, title, notes, self.light); t = s.shapes.title; t.top, t.height = Inches(2.2), Inches(2.2); t.text_frame.vertical_anchor = MSO_ANCHOR.BOTTOM
        for r in t.text_frame.paragraphs[0].runs: r.font.size = Pt(48)
        if under: self._box(s, .8, 4.6, 11.7, 1, [under], 24, self.light, self.body)
    def points(self, title, points, notes=''):
        s = self._slide(self.light, title, notes, self.dark); h = min(1.05, 4.6 / max(1, len(points)))
        for i, p in enumerate(points):
            y = 2.3 + i * h; dot = s.shapes.add_shape(9, Inches(.9), Inches(y + .13), Inches(.24), Inches(.24)); dot.fill.solid(); dot.fill.fore_color.rgb = RGBColor.from_string(self.accent); dot.line.fill.background()
            self._box(s, 1.4, y, 10.9, h, [p], 24 if len(points) < 5 else 20, self.dark, self.body)
    def number(self, number, words, title='', notes=''):
        s = self._slide(self.dark, title or words, notes, self.light)
        if not title: s.shapes.title.top = Inches(4.7)
        self._box(s, .7, 1.6 if not title else 2.4, 12, 2.6, [number], 138, self.accent, self.head, True)
        if title: self._box(s, .8, 5.4, 11.7, 1.2, [words], 24, self.light, self.body)
    def chart(self, title, names, series, kind='bar', notes=''):
        s = self._slide(self.light, title, notes, self.dark); data = CategoryChartData(); data.categories = names
        for k, v in series.items(): data.add_series(k, v)
        c = s.shapes.add_chart({'bar': XL_CHART_TYPE.COLUMN_CLUSTERED, 'line': XL_CHART_TYPE.LINE, 'row': XL_CHART_TYPE.BAR_CLUSTERED}[kind], Inches(.8), Inches(2.1), Inches(11.7), Inches(4.8), data).chart
        c.has_title = False; c.has_legend = len(series) > 1; c.font.size, c.font.name = Pt(16), self.body; c.value_axis.major_gridlines.format.line.color.rgb = RGBColor.from_string('D9DCE3'); c.value_axis.format.line.fill.background()
        if c.has_legend: c.legend.position, c.legend.include_in_layout = XL_LEGEND_POSITION.BOTTOM, False
        for x, color in zip(c.plots[0].series, [self.accent, self.dark, '8A93A6', 'C9A227']):
            f = x.format.line if kind == 'line' else x.format.fill
            if kind == 'line': f.color.rgb = RGBColor.from_string(color); f.width = Pt(3)
            else: f.solid(); f.fore_color.rgb = RGBColor.from_string(color)
        if len(series) == 1: p = c.plots[0]; p.has_data_labels = True; p.data_labels.show_value = True
        if kind != 'line': c.plots[0].gap_width = 60
    def picture(self, title, file, notes=''):
        s = self._slide(self.light, title, notes, self.dark); p = s.shapes.add_picture(file, 0, 0); k = min(Inches(11.7) / p.width, Inches(4.9) / p.height); p.width, p.height = int(p.width * k), int(p.height * k); p.left, p.top = int((self.prs.slide_width - p.width) / 2), Inches(2.1)
    def save(self, name): self.prs.save(name)
