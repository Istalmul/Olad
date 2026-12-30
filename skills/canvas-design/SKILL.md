---
name: canvas-design
description: Posters, covers, album art, prints and other single pieces of art that should look made by a master. Use it when the user asks for a poster, a cover, wall art or a striking static design. Not for photos, charts or websites.
license: Apache-2.0
---
# Design on a canvas

Two steps: first an idea of how the piece looks and feels, then the piece itself.

## 1. The idea

Find a name of one or two words for the style, such as "Chromatic Silence" or "Concrete Poetry". Then settle these for yourself, one line each:

- **Space and form:** what is large, what is empty, what repeats.
- **Colour and material:** three to five colours with their hex codes, and what they come from (ink, clay, neon, sea).
- **Rhythm and scale:** the largest and the smallest thing, and how the eye travels.
- **The quiet reference:** one detail from the subject that people who know it will feel, without it being announced.

Tell the user the name and one sentence about it. Only write the whole idea in a file if they ask.

Examples of a direction:
- *Concrete Poetry:* huge blocks of colour, one giant word, tiny labels.
- *Chromatic Language:* zones of colour carry the meaning, words only anchor it.
- *Analog Meditation:* paper grain, ink bleeding, great empty space.
- *Organic Systems:* round forms that cluster like cells, few labels.
- *Geometric Silence:* a strict grid, stark shapes, very precise small type.

## 2. The piece

Make it with draw_picture. SVG is best for posters, type and geometry. Use JavaScript for thousands of marks or texture. Use Python only when a picture from the chat has to be changed.

- Size: 1600 by 2000 for a poster, 1600 by 1600 for a cover, unless the user says otherwise.
- About nine tenths picture, one tenth words. Few words, exact, and part of the composition.
- Set the margin first (at least 6% of the short side) and let nothing cross it by accident.
- Build depth by repeating a simple mark many times with small changes, in a loop, rather than by adding different things.
- There is no internet in the drawing, so no outside fonts or pictures. Use `Georgia, serif`, `Helvetica, Arial, sans-serif` or `monospace`, or draw the large letters as shapes.
- In SVG, words do not wrap: break lines yourself, and give long lines a `textLength` or a smaller size so that they stay inside.
- Do not copy the work of a living artist. Take a period or a technique instead.

## 3. The second look

Look at the finished picture before you answer. Ask: does anything touch or overlap that should not? Is any word cut off, or too small on a phone? Is there one clear thing to see first? Then improve what is there. Do not add more. Send the better version with "replace".

For several pieces, keep the same idea and change its scale, crop or colour each time, so that they belong together without being copies.
