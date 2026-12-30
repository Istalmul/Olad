---
name: internal-comms
description: Messages inside a company, school, church or team, such as weekly updates, status reports, newsletters, notes from the boss, answers to common questions and reports about something that went wrong. Not for adverts or messages to customers.
license: Apache-2.0
---
# Messages inside a team

First find the kind of message, then open its file:
- `examples/weekly-update.md`: what was done, what comes next, what is in the way
- `examples/newsletter.md`: news for everybody
- `examples/common-questions.md`: questions that many people ask, with answers
- `examples/incident.md`: something went wrong

For anything else, use the rules here.

## Before writing

You need four things: who reads it, what they should know or do afterwards, which days it covers, and the facts. Look in the files and notes of the project first, and in connected apps if there are any. Ask for the rest with ask_choice, in one go. If the facts are thin, ask the user to paste rough notes. Spelling does not matter there.

## Rules

- The most important thing first. Someone who reads only the first two lines knows what matters.
- Numbers instead of praise: "42 orders, 9 more than last week", not "a great week".
- Say who does what by when.
- Bad news plainly and early, with what happens next. Never blame one person.
- Leave out what the readers cannot use. Explain short forms that a new person would not know.
- Never invent a number, a name or a date. Write `[to check]` instead.
- Match the place: short lines and few symbols for WhatsApp or Slack, a clear subject line for email, make_file for something to print.
