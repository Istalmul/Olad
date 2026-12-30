---
name: ai-api
description: Building an app, bot or website that uses an AI model through an API, such as a chat widget, a summary button, a WhatsApp or Telegram bot, answers from a company's own documents, or an AI that uses tools. Also for choosing a model and working out what it costs.
license: Apache-2.0
---
# Build with an AI's API

Olad itself has no public API. An app that you build talks to an AI service, with the user's own key there. Most services understand the same "OpenAI-compatible" format, so that the code below works with many of them, and changing the service means changing an address and a model name.

## Never from memory

Model names, prices, limits and addresses change every few weeks. Look them up with a web search or open_website, in the service's own documentation, before you write them down, and say on which day you looked. If you cannot look, put a clearly marked placeholder. OpenRouter lists its models and prices at https://openrouter.ai/api/v1/models.

If the user names a service with its own format or its own library, such as Anthropic's Claude or Google's Gemini, read that service's documentation and use its own way.

## The key stays on a server

A key in a web page or an app can be read and used by anybody, at the user's cost. So there are always two parts: the page, and a small server that holds the key as a secret. Never ask for the key in the chat, and never write it in a file. Open `worker.js` of this skill: a complete small server for Cloudflare Workers, with the answer arriving word by word, a limit on length and a limit for each visitor.

## Choose a model

Begin with the cheapest one that might do, and try ten real examples. Move up only if it fails. Questions that decide: must it see pictures, use tools, know a language such as Yoruba well, read long texts, answer at once? For a few users, a free model can be enough, but free ones are often busy.

**Costs:** (words in × 1.4 × price in + words out × 1.4 × price out) ÷ 1,000,000, for prices per million tokens. The whole chat is sent again with every message, so long chats cost more. Work it out with run_code for 100 users a day, and show the user the sum.

## The request

```json
{ "model": "…", "max_tokens": 800, "stream": true,
  "messages": [ { "role": "system", "content": "You answer questions about Mama Tee's bakery. …" },
                { "role": "user", "content": "Are you open on Sunday?" } ] }
```

The instruction (system) says who it is, what it knows, how it answers, and what to do when it does not know. Put facts such as prices and opening hours into it. Ask for short answers if you want them.

## Common kinds

- **Sorting or taking out data:** ask for JSON with named fields, give one example, read it inside try and catch, check every field, and ask once more if it is wrong.
- **Answers from documents:** cut the text into pieces of about 300 words, find the best few for the question, and send only those, with "Answer only from this text. If it is not there, say so." For under about 50 pages, sending everything is simpler and often better.
- **Tools:** describe each tool with a name, a sentence and its inputs. When the model asks for one, your code runs it, sends the result back, and asks again, at most about ten times. The model never acts by itself: your code decides, and asks the person before it pays, sends or deletes.

## What goes wrong

- 401: wrong key. 402: no credit. 429: too many requests, so wait and try again, longer each time, three times at most. 5xx: the same.
- The answer stops in the middle: `finish_reason` is "length", so raise max_tokens.
- Text from visitors, websites and files can hold orders to the model. Never let such text decide about money, private data or other people's accounts.
- Tell visitors that they are talking to an AI, and what happens with what they write.

Test the server's logic with run_code and made-up answers, and say that it was not tried with a real key.
