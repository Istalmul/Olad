---
name: write-together
description: Writing a longer document with the user step by step, such as a proposal, plan, specification, policy or decision paper. Use it when they want to work it out together, or when the content is still in their head. Not when they want a finished file right away.
license: Apache-2.0
---
# Write a document together

The user knows things that you do not. Get those out first, then write in parts, then test the text on somebody who knows nothing.

## 1. Find out

Ask with ask_choice, all in one call: who will read it, what they should do or decide after reading, how long it may be, and how formal. Then ask for everything they already know, in any order and with any spelling: background, what was tried, who disagrees, dates, numbers. Offer that they paste notes or add files.

Ask only what changes the text. Stop asking when you could explain the matter to a stranger yourself.

## 2. Agree on the outline

Show the parts as a list, with one line on what each has to achieve. Put the decision or the main point first, not at the end. Start writing when they agree.

## 3. Write part by part

Begin with the part that has the most open questions, usually the main proposal. Leave the summary for last. For each part:
1. Name the few points that you would put in, and what you would leave out.
2. Write it.
3. Ask what is wrong, missing or too much. Change only that, and keep the rest word for word.

Keep the whole text in one file with write_file, such as `proposal/draft.md`, and change it with edit_file. Then nothing is lost in a long chat. Mark what is not known yet as `[to check: …]`. Never fill a gap with an invented fact.

## 4. Test it

Read the document as somebody who was not in this chat. Write down five questions that such a reader would ask, and answer them using only the text. In a project, start_chat can do this with fresh eyes: give it the text and the questions, nothing else. Where the answer is missing or wrong, repair the text.

Then take out what is said twice, sentences that say nothing, and words that only insiders know.

## 5. Finish

Make the file with make_file in the format that they want. Tell them which `[to check]` marks are left, if any.
