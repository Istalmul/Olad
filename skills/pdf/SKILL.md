---
name: pdf
description: Harder work on PDF files that the user has, such as taking tables out into Excel, filling in a form or writing on a form without fields, page numbers, a watermark, and a scan without text. For joining or splitting, pdf-tools is enough. For a new PDF, use documents.
license: Apache-2.0
---
# PDF files

A new PDF is made with make_file. For the user's own PDF, use run_code in Python with pypdf, and Matplotlib to draw on pages. `sheets.py` of this skill is ready to import.

```python
from sheets import *
r = PdfReader('form.pdf')
print(look(r))     # pages, sizes, fields, and whether there is text or only a scan
```

## Fill in a form

`look` lists the fields with their kind and choices.

```python
fill('form.pdf', 'form-filled.pdf', {'Name': 'Ada Obi', 'Agree': True})
```

If there are no fields, write on the page. Points are counted from the top left, and an A4 page is 595 by 842.

```python
write_on('form.pdf', 'form-filled.pdf', {1: [(120, 210, 'Ada Obi'), (120, 240, '12 May 2026', 10)]})
```

To find the right place, `where(r.pages[0], 'Name')` gives the position of printed words. Put the answer to the right of them, a little further than the words are long. Fill in only what the user said. Never sign for somebody.

## Take a table out

```python
rows = table(r.pages[0])       # words sorted into rows and columns by where they stand
```

Print it and compare it with the page before you go on. If the columns are wrong, change `gap` (12 is normal, less for narrow tables). Then clean the numbers and save as `.xlsx`. Add up a column and compare it with the total that is printed in the PDF.

## Page numbers and watermark

`stamp('a.pdf', 'b.pdf', number='Page {n} of {all}')` or `stamp('a.pdf', 'b.pdf', mark='DRAFT')`.

## A scan

If `look` says that there is no text, the pages are pictures. You can read them only if you are able to see pictures: ask the user for photos or screenshots of the pages, and type out what you see. There is no text recognition program here. Mark words that you cannot read with [?].

## Take care

- Save under a new name and keep the original.
- Open a locked file only with the password that the user gives. Do not try to break it.
- A black box drawn over words does not remove them: they can still be copied out. Say so if the user wants to hide something, and offer to make a new PDF without those words.
- At the end, open the result again and print `look` once more.
