---
name: pptx
description: Changing or reading a PowerPoint file (.pptx) that the user already has, filling in a company template, or building slides in exact colours with real charts. For a new presentation in one of Olad's own looks, use slides.
license: Apache-2.0
---
# PowerPoint files

| The user wants | Do this |
|---|---|
| A new presentation | make_file with format "presentation". See the skill `slides`. |
| Words or numbers changed in their file | run_code with python-pptx, `replace` from `deck.py`. |
| Their template filled in | Copy and delete slides with `copy_slide` and `drop_slide`, then `replace`. |
| A new deck in exact colours, or charts that can be edited in PowerPoint | Build it with the pieces in `deck.py`. |

`deck.py` of this skill is ready to import: start your code with `from deck import *`.

## Change a file

```python
prs = Presentation('talk.pptx')
print(outline(prs))                       # look first: each slide with its boxes
print(replace(prs, {'2025': '2026'}))     # keeps the look
copy_slide(prs, 3)                        # a copy of slide 3, at the end
drop_slide(prs, 5)
prs.save('talk-new.pptx')
```

- First copy, delete and order the slides. Then change the words.
- Never set `text_frame.text = …`. It wipes out the look. Use `replace`, or change `run.text`.
- A template with four places and only three people: delete the fourth place with its picture. Do not leave it empty.
- Slides with charts cannot be copied safely with `copy_slide`. It says so.

## Build a new one

```python
d = Deck(dark='1E2761', light='FFFFFF', accent='F96167', head='Cambria', body='Calibri')
d.title('Fresh bread before the traffic', 'Plan for four new shops')
d.points('Most customers pass before we open', ['68% walk by before 6:30', 'Bread is sold out by 9:00'], notes='Tell the story of the queue.')
d.number('68%', 'of customers would come before 6:30')
d.chart('Sales doubled in a year', ['Q1', 'Q2', 'Q3', 'Q4'], {'Loaves a day': [410, 520, 700, 830]})
d.save('bakery.pptx')
```

- One message on each slide, and the title says it as a sentence, without a full stop.
- Choose colours that fit only this subject. One colour leads, one supports, one is for the single thing that matters.
- Vary the slides: points, a number, a chart, a picture. Not three alike in a row.
- Fonts that everybody has: Arial, Calibri, Cambria, Times New Roman. Titles 32 to 40, text 18 to 24.
- No line under titles. No text on a busy picture.
- A talk needs about one slide for every two minutes.
- What is said goes into the notes, not on the slide.

## Check

Print `outline(prs)` of the new file: no sample words left, no empty boxes, nothing that is too long for its place. You cannot see the slides, so tell the user to page through them once.
