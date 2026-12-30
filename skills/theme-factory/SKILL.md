---
name: theme-factory
description: Ten ready colour and font themes, and how to make a new one, for a website, poster, chart, table or presentation. Use it when the user wants a theme, a colour palette, matching fonts, or the same look over several things.
license: Apache-2.0
---
# Themes

1. If the user named a mood or a business, suggest the two or three themes that fit best. Otherwise ask with ask_choice, with the names and a few words for each. To show them, draw a sheet with the colours and a sample heading with draw_picture (SVG).
2. Open `themes.md` and take the colours and fonts of the chosen one.
3. Use them everywhere in the same way, as described below.

| Theme | Feels like |
|---|---|
| Ocean Depths | calm, trustworthy: finance, advice, reports |
| Sunset Boulevard | warm, lively: events, food, travel |
| Forest Canopy | grounded: farming, nature, wellbeing |
| Modern Minimalist | neutral, clear: technology, architecture |
| Golden Hour | cosy, rich: hotels, crafts, autumn |
| Arctic Frost | cool, exact: health, science |
| Desert Rose | soft, elegant: fashion, beauty, weddings |
| Tech Innovation | loud, sharp: launches, games, software |
| Botanical Garden | fresh: gardens, food, schools |
| Midnight Galaxy | dramatic: music, night events, film |

## How to use a theme

- Six parts in ten the background, three in ten the second colour, one in ten the accent. The accent is only for what matters.
- Check the contrast of words: 4.5 to 1, or 3 to 1 for large headings. If a pair is too weak, make the text darker or lighter and keep the theme colour for areas.
- Website: put the colours in CSS variables and load the fonts from Google Fonts.
- Drawings and charts have no internet, so use the fallback font there.
- Presentation in exactly these colours: make it with python-pptx in run_code. make_file has seven looks of its own, and is quicker when a close one is good enough: executive for Ocean Depths, fresh for Forest or Botanical, sunset for Desert Rose, bold for Sunset Boulevard, modern for Tech.

## A theme of your own

Take the colours from the subject: a photo of the user, their logo, a place, a material. Choose one dark, one light, one main colour and one accent, and test the pairs that carry words. Choose a heading font with character and a quiet one for text. Give the theme a name, show it, and use it after the user agrees. In a project, save it with save_note so that later chats use the same.
