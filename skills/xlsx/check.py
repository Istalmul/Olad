# Looks for mistakes in the formulas of a workbook. Usage: put this at the top of your code, then print(check('file.xlsx'))
import re
from openpyxl import load_workbook
from openpyxl.formula.translate import Translator

AVOID = ('XLOOKUP', 'XMATCH', 'FILTER', 'SORT', 'SORTBY', 'UNIQUE', 'SEQUENCE', 'LET', 'LAMBDA')

def check(path):
    wb = load_workbook(path); names = {ws.title.lower() for ws in wb}; out = []; n = 0
    for ws in wb:
        def f(r, c):
            v = ws.cell(r, c).value if r > 0 and c > 0 else None
            return v if isinstance(v, str) and v.startswith('=') else None
        for row in ws.iter_rows():
            for c in row:
                v, at = c.value, f"{ws.title}!{c.coordinate}"
                if isinstance(v, str) and re.match(r'#(REF|NAME|VALUE|DIV/0|N/A|NUM|NULL)', v): out.append(f'{at}: holds the error {v}')
                if not isinstance(v, str) or not v.startswith('='): continue
                n += 1; bare = re.sub(r'"[^"]*"', '""', v); code = re.sub(r"'(?:[^']|'')*'", 'S', bare)
                if '#REF!' in v: out.append(f'{at}: points to something that was deleted: {v}')
                if code.count('(') != code.count(')'): out.append(f'{at}: brackets do not match: {v}')
                for w in AVOID:
                    if re.search(rf'(?<![\w.]){w}\(', code.upper()): out.append(f'{at}: {w} does not work in every Excel: {v}')
                for a, b in re.findall(r"(?:'((?:[^']|'')+)'|\b([A-Za-z_][\w.]*))!", bare):
                    s = (a or b).replace("''", "'")
                    if not s.startswith('[') and s.lower() not in names: out.append(f'{at}: there is no sheet "{s}": {v}')
                if re.search(rf'(?<![A-Z$!:]){re.escape(c.coordinate)}(?!\d)', code.replace('$', '')): out.append(f'{at}: counts itself: {v}')
                r, k = c.row, c.column   # the same formula on both sides, but not here
                for (r1, k1), (r2, k2) in (((r, k - 1), (r, k + 1)), ((r - 1, k), (r + 1, k))):
                    a, b = f(r1, k1), f(r2, k2)
                    if a and b:
                        A, B = ws.cell(r1, k1).coordinate, ws.cell(r2, k2).coordinate
                        if Translator(a, A).translate_formula(B) == b and Translator(a, A).translate_formula(c.coordinate) != v: out.append(f'{at}: differs from its neighbours: {v}'); break
    return '\n'.join([f'{n} formulas'] + (out[:60] or ['No problems found. Still follow one row by hand.']))
