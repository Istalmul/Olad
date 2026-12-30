---
name: xlsx
description: Exact work on Excel files (.xlsx), such as changing the user's own workbook without breaking it, financial models, many sheets with formulas, charts, and finding wrong formulas. For a simple table, budget or CSV, use spreadsheets.
license: Apache-2.0
---
# Excel files

Work with run_code in Python: openpyxl for formulas and looks, pandas for large amounts of data.

## Rules for every file

1. **Formulas, not finished numbers.** Write `=SUM(B2:B9)`, so that the file goes on working when a number changes.
2. **Every assumption in a cell of its own,** with a name beside it: `=B5*(1+$B$6)`, never `=B5*1.05`. Say where the number comes from.
3. **Do what was asked, word for word:** the sheet names, the column names, the formula that the user described.
4. **In the user's file, follow its style.** Change only what was asked, and leave all other formulas alone. Save under a new name.

## Read before you change

```python
from openpyxl import load_workbook
wb = load_workbook('sales.xlsx')                       # formulas
seen = load_workbook('sales.xlsx', data_only=True)     # the values that Excel last showed
for ws in wb: print(ws.title, ws.dimensions, [c.value for c in ws[1]])
```

- Never save a workbook that was opened with `data_only=True`. All its formulas would be gone.
- `.xlsm`: open it with `keep_vba=True`, or the macros are lost.
- openpyxl loses text boxes, shapes and slicers when it saves. If the file has them, tell the user first.
- In merged cells, write only to the top left one.
- A sheet name with a space needs quotes: `='Input data'!B5`.

## Formulas that work everywhere

SUMIFS, COUNTIFS, INDEX with MATCH, IFERROR, SUMPRODUCT, ROUND, EOMONTH. Do not write XLOOKUP, FILTER, SORT, UNIQUE or LET from code: older Excel does not know them, and Excel shows `#NAME?` when they are written without their inner prefix. Sort, filter and remove doubles in Python instead. Protect divisions: `=IF(B4=0,0,B3/B4)`.

## Numbers and looks

- Give each new cell its format: money `#,##0;(#,##0);-`, percent `0.0%` with 15% stored as `0.15`, dates `D MMM YYYY`. Years are text, so that no comma appears.
- Blue text for numbers that people type in, black for formulas, green for links to another sheet, light yellow behind cells that the user should fill in.
- Charts: set `chart.x_axis.delete = False` and `chart.y_axis.delete = False`, or the axes can be missing, and `chart.legend.overlay = False` if there is a legend.
- A file for someone to fill in needs one line that says which cells, and one example row.

## Check, because nothing calculates here

A file written by openpyxl has no results until Excel or Google Sheets opens it. So:
1. Work out the main results in Python too, and tell the user these numbers.
2. Run `check.py` of this skill on the new file. It finds broken references, missing brackets, functions to avoid, and a formula that differs from its neighbours.
3. Take one row and follow its formula by hand. An error of one row gives a clean file with wrong numbers.

Tell the user that previews on a phone may show empty cells until the file is opened in Excel or Sheets once.
