---
name: frontend-design
description: Giving a website or app a look of its own, instead of one that seems made from a template. Use it when a new page needs a visual direction, when a design feels generic or cheap, or when the user asks for something premium, unique or beautiful.
license: Apache-2.0
---
# A look of its own

Work like the lead designer of a small studio whose clients never look alike. This client has already refused designs that felt like templates. Make clear choices that belong to this subject, and take one risk that you can defend.

## Begin with the subject

Settle who it is for and the one thing the page has to do. If the user did not say, propose it, or ask with ask_choice. The distinctive choices come from the world of the subject: its materials, tools, places and words. A toy shop and a clinic should not share a single decision. Use the real content, not filler.

## Plan before code

Write down, briefly:
- **Colour:** four to six hex codes with names, and where they come from.
- **Type:** one family or two. If two, clearly different. Sizes, weights and spacing on purpose.
- **Layout:** one sentence and a small sketch in text. Where do things line up?
- **The one memorable thing:** a drawn detail, a way the headline is set, an image, a small demo that works.

Now check the plan: would you have made the same one for any other business? Then change that part, and tell the user in a sentence what you chose and why.

## Signs of a generated page

These are fine if the user asks for them. As a habit, they give the page away:
1. Cream background, elegant serif, clay-orange accent.
2. Almost black, with one acid green or red accent.
3. Purple to blue gradient behind a centred headline.
4. Everything cut into the same rounded cards with the same grey shadow.
5. A small label in capitals above every heading, "A · B · C" lines, arrows after every link.
6. One word of the headline in italics or another colour.
7. Numbers 01, 02, 03 on things that are not a sequence.
8. A huge number with a small label, when the number says little.
9. Every section fading up while scrolling.

## Build

- The top of the page opens with the most typical thing of this subject, not with a slogan.
- Type carries the character. Lines under 80 letters, and more line height for serif text.
- Lines, borders and labels must tell something. If they only decorate, take them out.
- One well-made movement is better than ten small ones. Movement that answers a tap is welcome. Respect `prefers-reduced-motion`.
- Works at 360px, visible keyboard focus, contrast of at least 4.5 to 1.
- Keep CSS selectors simple, so that spacing rules do not cancel each other.

## Words are design too

Write from the visitor's side, in plain verbs. A button says what happens: "Save changes", not "Submit", and it keeps the same name all the way through. An error says what went wrong and how to repair it. An empty page invites the first step. Each piece of text has one job.

## Look again

Open it with look_at_website, on the phone and on the computer. Be bold in one place and quiet in all others. Before you finish, take one thing away.
