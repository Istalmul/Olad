---
name: web-app-builder
description: Larger web apps with several screens, shared data and parts that repeat, made with React-style components, such as a shop manager, booking tool, quiz platform or dashboard with tabs. For a one-screen tool or game, web-app is enough. For a website with text and pictures, use website-design.
license: Apache-2.0
---
# Build a larger web app

Olad cannot run npm or a build step. So use components without a build: Preact with htm, which works like React (the same hooks, almost the same writing), from one small file on a CDN. The app runs as soon as the page opens, and can be put online anywhere.

Open `starter.html` of this skill. It is a small, finished app with two screens, saved data, a form and a dialog. Start from it: use_skill with `file` and `save_as` `<name>/index.html` copies it into the user's files.

## Steps

1. **Agree on the app.** Who uses it, the three things they do most, what has to be kept. Ask with ask_choice only what changes the plan. List the screens.
2. **Data first.** Write down one example of each kind of thing, such as `{ id, name, price, sold }`. Everything else follows from it.
3. **Write the files** with write_file into one folder:
   - `index.html`: the head, the styles link and `<script type="module" src="js/app.js">`
   - `js/store.js`: the data, how it is saved, and all changes to it
   - `js/parts.js`: buttons, cards, dialogs and other parts that repeat
   - `js/screens/….js`: one file for each screen
   - `css/style.css`: colours and sizes as variables, then the parts
4. **One screen at a time.** Finish it, look with look_at_website, then the next.
5. **Test** as the skill website-testing says.

## How it differs from React with JSX

- Write ``html`<div class="card">${name}</div>` `` instead of `<div className="card">{name}</div>`.
- A component: ``html`<${Card} item=${x} onSave=${save} />` ``. It closes with `<//>`: ``html`<${Card}>text<//>` ``.
- Lists: ``${items.map(i => html`<${Row} key=${i.id} item=${i} />`)}``.
- Text in `${…}` is safe. Never use dangerouslySetInnerHTML with words from a user.

## Rules

- Change data only through the store, always as a new object, and never keep the same thing twice. A total is worked out, not saved.
- Screens are addresses, such as `#/orders`, so that the back button works.
- Every list has an empty state that says what to do first. Every form says beside the field what is wrong.
- Money in the smallest unit as whole numbers, shown with Intl.NumberFormat.
- Phone first. Tabs at the bottom on a phone, at the side on a computer.
- Avoid the look of a template: no purple gradients, not everything centred, not the same round card everywhere. See the skill frontend-design.
- Data is kept in this one browser. If the user needs accounts, several devices or payments, say that this needs a server, and name one way to get it, such as Supabase.
- If the user wants a real React project with npm, write the files and put them on GitHub, and say that it was not run here.
