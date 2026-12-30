---
name: docx
description: Changing or reading a Word file (.docx) that the user already has, such as finding and replacing words, filling in a template or letterhead, taking out tables or adding parts, and Word files that need an exact layout. For writing a new report or letter from nothing, use documents.
license: Apache-2.0
---
# Word files

| The user wants | Do this |
|---|---|
| A new, well-designed document | make_file with format "word". It is quicker and looks better than building it in code. |
| Something changed in their file | run_code with python-docx, on a copy. See below. |
| A template filled in | The same, with `replace` from `word.py`. |
| To know what is in it | Read the attached text, or print it with the code below. |

Old `.doc` files cannot be opened. Ask the user to save it as `.docx`.

## Change a file

Open `word.py` of this skill and put it at the top of your code.

```python
doc = Document('contract.docx')
print(outline(doc))                                  # look first: every paragraph with its number and style
n = replace(doc, {'[NAME]': 'Ada Obi', '2025': '2026'})   # keeps bold, size and colour; also in tables, headers and footers
print(n)                                             # how often each one was found. 0 means: not found
p = after(doc.paragraphs[4], 'The deposit is paid back within 14 days.')   # a new paragraph in the same style
doc.save('contract-new.docx')
```

- Never set `paragraph.text = …`. It wipes out bold, links and pictures in that paragraph. Use `replace`, or change `run.text`.
- Word cuts sentences into many pieces inside. That is why a simple search often finds nothing, and `replace` finds it.
- Use the styles that the file already has: `doc.add_paragraph('…', style='List Bullet')`. Print `[s.name for s in doc.styles]` if you are not sure.
- Tables: `t = doc.tables[0]`, `t.cell(1, 2)`, and `t.add_row().cells`. Copy the look of a row above rather than inventing one.
- A picture: `doc.add_picture('picture1.png', width=Cm(12))`.
- Save under a new name. Never overwrite the user's file.

## What this cannot do

- Tracked changes and comments: python-docx cannot write them properly. Offer a list of the changes, with old and new words, as a table under your answer.
- A table of contents gets its page numbers only when the user opens the file in Word and updates it.
- You do not see the pages. Say so if the layout matters, and ask the user to look at it.

## Check

Open the new file again, print the changed paragraphs, and make sure that no `[` placeholder is left. Tell the user what was changed and how often.
