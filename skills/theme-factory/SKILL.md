---
name: theme-factory
description: Making a new theme of colours and fonts for one business, brand or subject, to use in the same way on a website, posters and charts. Use it only when the user asks for a theme, a colour palette or matching fonts. Not for one presentation or document, where each file gets a design of its own.
license: Apache-2.0
---
# A theme of its own

There is no list of ready themes. Every theme is made for its subject.

1. Name three real things that belong to the subject: a place, a material, a tool, a season, the logo or a photo of the user. Take the colours from them, not from habit. Dark blue with purple is a habit.
2. Choose one dark, one light, one main colour and one accent. Test the pairs that carry words: contrast 4.5 to 1, or 3 to 1 for large headings. If a pair is too weak, make the text darker or lighter.
3. Choose a heading font with character and a quiet one for text.
4. Give the theme a name. Show it with draw_picture (SVG): the colours, a sample heading and a line of text. Change it until the user agrees.
5. In a project, save it with save_note so that later chats use the same.

## How to use it

- Six parts in ten the background, three in ten the second colour, one in ten the accent. The accent is only for what matters.
- Website: put the colours in CSS variables and load the fonts from Google Fonts.
- Drawings and charts have no internet, so use the fallback font there.
- Presentation or PDF, when the user wants this theme in it: design it with make_file in HTML and CSS, with the colours and fonts in :root as variables. The layout is new each time.
