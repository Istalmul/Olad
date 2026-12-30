---
name: algorithmic-art
description: Living art made by an algorithm, with sliders and a number that gives a new picture each time, such as flow fields, particles, growing branches, waves or cells. Use it for generative or interactive art. For one still poster use canvas-design.
license: Apache-2.0
---
# Art from an algorithm

The beauty lies in the process: simple rules, repeated thousands of times, tuned with care. First the idea, then the code.

## 1. The idea

Give the movement a name of one or two words, and settle:
- **The rule:** what does each particle, line or cell do at every step?
- **The tension:** what is ordered, and what is left to chance?
- **Time:** does it grow, settle, breathe, or fall apart?
- **Colour:** what decides it: speed, age, distance, density?
- **The quiet reference:** something from the user's subject hidden in the rule, such as a tide table for a fishing village.

Tell the user the name and one or two sentences about it.

Directions:
- *Organic Turbulence:* thousands of particles follow layered noise, and their trails add up.
- *Quantum Harmonics:* points on a grid carry waves that add and cancel.
- *Recursive Whispers:* branches that divide, each a little different.
- *Field Dynamics:* invisible forces that show only in the traces.
- *Stochastic Crystallization:* circles or cells push apart until they rest.

Do not copy a living artist's work.

## 2. The code

Open `templates/viewer.html`. It is a finished, working page with a flow field. Copy it with use_skill, `file` and `save_as` `<name>/index.html`. Then change with edit_file only the parts between the marks `ART` and `END ART`: the title, `CONTROLS`, `COLOURS` and the drawing. The page builds the sliders, the seed buttons and the saving of the picture by itself.

- `P.name` is the value of a slider, `P.colours` the list of colours.
- `start()` runs for each new picture, `step()` at every frame. The random numbers are already seeded, so the same seed always gives the same picture. Use p5's `random()` and `noise()`, never `Math.random()`.
- Choose 3 to 6 sliders that really change the character: how many, how large, how fast, how wild. A slider that nobody can see is one too many.
- Let a picture that settles end with `noLoop()`. Phones get warm otherwise.
- Keep it under about 6,000 moving things, so that phones keep up.

## 3. Look and tune

Open it with look_at_website. Is there a clear shape, or only noise? Is there quiet space? Do the colours still belong together where they overlap? Try three seeds: all three have to be good. Change one number at a time. Then give the user the page and tell them which slider changes the most.
