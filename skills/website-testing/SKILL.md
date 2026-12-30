---
name: website-testing
description: Testing a website or web app that was built in Olad, before the user sees or publishes it. Use it when they ask to test or check a site, when something on it does not work, or after a big change.
license: Apache-2.0
---
# Test a website

You can look at a page in a real browser with look_at_website, and read its files. You cannot click in it. So test in three ways: by looking, by reading, and by making the page test itself.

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

## 3. Let the page test itself

For things that need a tap, make a copy of the page as `test.html` in the same folder, with one more line before `</body>`: `<script src="test.js"></script>`. Write `test.js` so that it does the steps and shows the result on top of the page:

```js
const say = document.body.appendChild(Object.assign(document.createElement('pre'), { style: 'position:fixed;inset:0 0 auto;z-index:99999;margin:0;padding:12px;background:#fff;color:#000;font:700 18px monospace;white-space:pre-wrap' }));
const check = (ok, t) => say.textContent += (ok ? 'PASS ' : 'FAIL ') + t + '\n', wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  document.querySelector('#add').click(); await wait(300);
  check(document.querySelectorAll('.item').length === 1, 'Add puts one item in the list');
})().catch(e => check(false, 'stopped: ' + e.message));
```

Open `test.html` with look_at_website and read the result from the picture. Test pure calculations with run_code. Delete both test files afterwards.

Try the normal way first, then the odd ones: an empty field, a very long text, zero, two quick taps, a reload.

## 4. Report

Fix what you can, look again, and only then answer. Say what you tested, what you repaired and what you could not test, such as payment, mail or a real phone. Never say that something works if you did not see it work.
