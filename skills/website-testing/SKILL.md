---
name: website-testing
description: Testing a website or web app that was built in Olad, before the user sees or publishes it. Use it when they ask to test or check a site, when something on it does not work, or after a big change.
license: Apache-2.0
---
# Test a website

You can look at a page in a real browser with look_at_website, and read its files. It can also tap and type on the page. So test in three ways: by looking, by reading, and by using it.

## 1. Look

Open every page with look_at_website, first on "phone", then on "computer". Read the errors and missing files that it reports before you judge the picture. Check:
- nothing is cut off, overlapping, or wider than the screen
- text is readable on its background, and buttons are large enough for a thumb
- pictures load, and the menu fits

## 2. Read

Use search_files over the folder:
- `href="` and `src="`: does every file that is named exist, with the same capital letters?
- `getElementById(` and `querySelector(`: is every name in the HTML?
- `lorem`, `TODO`, `example.com`, `#"`: things that were left behind
- every `<form`: what happens after sending? Without a server it cannot deliver mail, so say so.

## 3. Use it

Give look_at_website the `steps` of a user. You get what each step did, the text on the page afterwards, and the picture:

```json
{ "folder": "shop", "steps": [
  { "do": "type", "on": "Your name", "text": "Ada Obi" },
  { "do": "choose", "on": "Size", "text": "Large" },
  { "do": "tap", "on": "Add to cart" },
  { "do": "wait" } ] }
```

`on` is the words on the button, the label of the field, or a CSS selector. "No text on the page changed" after a tap usually means that the button does nothing. Steps stay on one page: look at the next page with a call of its own. You can look seven times in one reply, so put several things into one call. Test pure calculations with run_code.

Try the normal way first, then the odd ones: an empty field, a very long text, zero, two quick taps, a reload.

## 4. Report

Fix what you can, look again, and only then answer. Say what you tested, what you repaired and what you could not test, such as payment, mail or a real phone. Never say that something works if you did not see it work.
