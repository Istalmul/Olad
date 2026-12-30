# Olad's skills

Guides that teach Olad how to do a kind of job well. Each folder is one skill, with a `SKILL.md` that says when to use it and how.

**To add them:** paste `https://github.com/Istalmul/Olad/tree/HEAD/skills` in Olad under Settings, Skills (for yourself), or Admin, Skills (for everyone). Then tap "Add all".

| Skill | For |
|---|---|
| [olad-guide](olad-guide) | Explaining Olad to the people who use it |
| [frontend-design](frontend-design) | Websites with a look of their own |
| [website-testing](website-testing) | Checking a website before it goes out |
| [canvas-design](canvas-design) | Posters, covers and prints |
| [algorithmic-art](algorithmic-art) | Living art with sliders |
| [gif-maker](gif-maker) | Animated GIFs and stickers |
| [theme-factory](theme-factory) | Making a theme of colours and fonts for one subject |
| [brand-guidelines](brand-guidelines) | Olad's own colours, type and tone |
| [web-app-builder](web-app-builder) | Web apps with several screens |
| [ai-api](ai-api) | Apps and bots that use an AI model |
| [docx](docx) | Changing Word files |
| [pdf](pdf) | Forms, tables and stamps in PDF files |
| [pptx](pptx) | Changing PowerPoint files, decks in exact colours |
| [xlsx](xlsx) | Excel files with formulas that hold |
| [write-together](write-together) | Writing long documents step by step |
| [internal-comms](internal-comms) | Updates and news inside a team |
| [second-look](second-look) | Questions that help users check an answer |
| [skill-creator](skill-creator) | Making more skills |
| [mcp-builder](mcp-builder) | Connecting a new service to AI apps |

For new documents, slides and simple tables, Olad has skills built in (`src/skills.js`). `docx`, `pdf`, `pptx` and `xlsx` are for the harder work on files that the user already has.

These files are not part of the website. Changing them changes Olad only when somebody adds them again.

## Where they come from

Adapted from [anthropics/skills](https://github.com/anthropics/skills) by Anthropic, under the Apache License 2.0 ([LICENSE](LICENSE)). The texts were changed: rewritten for Olad and its tools, shortened, and with Olad's own colours, fonts for the themes, examples and scripts. `write-together` was written new, because its counterpart there has no licence file. `ai-api` takes the place of the skill about Anthropic's own API, and is about AI services in general. `mcp-builder/reference` is almost unchanged. Olad is not made or approved by Anthropic.
