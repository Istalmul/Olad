# Olad

A personal chatbot that uses your own API keys. There is no build step.

- `public/app.js` is the chat page, with `md.js` (Markdown), `files.js` (pictures, videos and files) and `docs.js` (PDF and Word).
- `src/index.js` is the account server.
- `public/vendor` and `public/fonts` hold copies of open source libraries and fonts, listed in `public/vendor/LICENSES.txt`.

You type your keys into the page. They are saved encrypted in your Olad account. Never put a key in this repository.

## What it does

- **Files:** add pictures, videos, PDF, Word and text files, up to 20 MB each. Which ones work depends on the model, and the page says so before sending. PDF and Word files work with every model, because the page reads their text when the model cannot.
- **Instructions:** Settings has a place to say how the AI should act. Olad adds no rules of its own. The system message holds only the user's name, instructions and memory. When the user asks for a PDF or Word file, it also gets one line that says the reply becomes a file.
- **Memory:** after some messages, the chosen model is asked for lasting facts about the user. Only what the user typed is read, never files or replies. The user can see, add, delete and turn off memory.
- **Artifacts:** web pages open full screen, and documents open as PDF or Word. Everything can be downloaded, and the Library lists it all.
- **App:** "Download the app" installs Olad on a phone or computer, with its own icon and no browser bar. It is the same site, so every deploy updates the app, and it needs the internet. `public/manifest.webmanifest` holds its name and icons.
- **Other AI services:** keys for OpenAI, Anthropic, Google Gemini, Groq, Mistral, DeepSeek and xAI add their models to the list. OpenRouter is called straight from the browser. The others go through `/api/relay/`, which passes the call on and keeps nothing.
- **Several keys and models:** a user can keep up to 10 keys for each service. If one is refused, out of credit or over its limit, the next one is tried. Up to 3 models can answer the same message at the same time, each with its own key and its own charge. The chat continues from the answer that is open.

Web pages that the AI writes run at `/preview`. `public/_headers` puts that address in a sandbox, so their code cannot reach the account, keys, chats or cookies. Keep that file.

## Put it online with Cloudflare

1. In the Cloudflare dashboard, open **Workers & Pages** and select **Create application**.
2. Select **GitHub**, then choose this repository.
3. Keep the name `olad`, leave the build command empty, and keep the deploy command `npx wrangler deploy`.
4. Select **Save and Deploy**, then open the `workers.dev` link.

Every later push to the production branch updates the site.

## Accounts

Visitors enter their email first. A new email gets "Create your account"; an email that already has an account gets "Log in to your email". Both use a password.

- Accounts are stored in a Cloudflare Durable Object, which the first deploy creates. Passwords are stored only as salted scrypt hashes.
- Each account keeps its own API keys, model, instructions, memory, chats and files, so they appear on every device after login. They are encrypted with a key that only the user's password or a current login can open. If a password is lost, that data cannot be recovered.
- Files are kept in a separate object for each user, up to 150 MB, encrypted in the same way.
- The browser keeps a working copy, which logging out removes.
- Olad sends no email, so addresses are not verified and there is no "forgot password".
- To see or delete accounts, open **Durable Objects** in the Cloudflare dashboard, select the `Accounts` class, open **Data Studio** and enter the name `accounts`. The table is `users`. Deleting a row lets that email sign up again as a new, empty account. That user's files stay in the object named `files ` and the user's `id`.

To run it on a computer: `npx wrangler dev`.
