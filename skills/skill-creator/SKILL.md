---
name: skill-creator
description: Making a new skill for Olad, or improving one. Use it when the user wants Olad to learn a way of working, says "make this a skill" or "always do it like this", or has a skill that does not give good results.
license: Apache-2.0
---
# Make a skill

A skill is a short guide that Olad reads when a job needs it. It is worth making when the user does the same kind of job again and again, and wants it done their way.

## 1. Understand

First look in this chat: the steps, the corrections and the final result are often already here. Then ask with ask_choice only for what is missing:
1. What should Olad be able to do with it?
2. When should it be used? What would the user type?
3. What does a good result look like? Ask for an example.

## 2. Write

A skill is a folder with a file `SKILL.md`:

```markdown
---
name: invoice-check
description: Checks invoices from suppliers against the order. Use it when the user adds an invoice, or asks whether a bill is right, even if they do not say "check".
---
# Check an invoice
…the guide…
```

- **name:** small letters, numbers and hyphens, at most 40.
- **description:** at most 400 letters. It decides whether the skill is used at all, because Olad sees only this line until it opens the skill. Say what it does and when to use it, with words that the user really types. Say when not to use it, if another skill is close.
- **The guide:** under 500 lines, best under 100. Write orders ("Put the total first"). Give the reason when it is not clear, because a reason also helps in cases that you did not think of. Show one good example. Leave out what any AI knows already.
- **Name real tools:** make_file for PDF, Word and slides, draw_picture, run_code (Python and JavaScript, no internet, no installing), write_file and edit_file, look_at_website, open_website, ask_choice.
- **Scripts:** a Python file beside the guide can be imported in run_code and draw_picture (`from tax import *`) while the skill is open. Give each function a first line that says what it does.
- **More files:** put long lists, examples or scripts beside it, such as `examples/letter.md`, and say in the guide when to open which. Everything together is at most 60 KB and 30 files.
- No surprises: a skill does what its description says, and holds no keys, passwords or private data.

## 3. Try

Think of three things that the user would really type: a plain one, a messy one, and one that is close but should *not* use the skill. Show them, and ask whether they fit. Do the first two while following the guide exactly as it is written. In a project, start_chat can try one with fresh eyes.

Compare the results with what the user wanted. Repair the guide where it was unclear, rather than adding a rule for one case. Take out lines that changed nothing. Two or three rounds are enough.

## 4. Hand over

Save it with write_file as `<name>/SKILL.md`, and call add_skill with that `folder`. The user gets a card to read it and add it, and you have it from their next message on. Other ways:
- In a public GitHub repository: paste the link to the folder in Settings, Skills. github_push can put it there if GitHub is connected.
- The owner can also paste the name, when to use it, and the text in Admin, Skills.
