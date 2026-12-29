# Olad

A chatbot, coding agent and AI agent that you run on your own Cloudflare account. One admin adds the API keys, picks the models and writes the overall instructions; everybody else gets a clean chat page. There is no build step.

- `public/app.js` is the chat page, with `md.js` (Markdown), `draw.js` and `draw.html` (pictures made with code), `video.js` (still frames from videos), `files.js` (pictures, videos and files), `docs.js` (PDF and Word), `slides.js` (presentations), `design.js` (their looks, covers and charts), `convert.js` (which message asks for a file, and of which text) and `web.js` (web search and reading websites).
- `src/index.js` is the account server, `src/web.js` opens websites for it, and `src/run.js` writes the replies. `public/talk.js` is the conversation with a model. It runs on the server, and in the page only for messages over 12 MB.
- `src/drive.js` keeps the user's files and folders, `src/crawl.js` downloads websites into them, `src/links.js` changes the addresses inside pages and styles, and `src/pack.js` makes .zip and .tar archives. `public/disk.js` gives all of that to the model as tools.
- `src/shared.js` keeps the admin's settings and shared keys, `src/skills.js` the built-in skills, `src/connect.js` works in the user's other apps, `src/ical.js` reads calendars and `src/bridge.js` talks to Blender and to the Olad Phone app.
- `src/tasks.js` runs scheduled tasks, `public/tasks.js` is their page, and `public/when.js` works out their times.
- `src/push.js` sends notifications (Web Push, locked for each device), `public/notify.js` is the switch, and `public/sw.js` shows them.
- `src/getskill.js` reads skills from a GitHub link, and `public/skills.js` is where users add them.
- `public/admin.js` is the admin page, `public/projects.js` the projects, `public/links.js` the connections, and `public/plan.js` the tools for steps, choices, notes and helper chats. `public/olad-blender.py` is the Blender add-on.
- `public/device.js` is full access to the user's phone or computer.
- `android/` is the Olad Phone app, in plain Java. `public/olad.apk` is the built app that users download.
- `public/vendor` and `public/fonts` hold copies of open source libraries and fonts, listed in `public/vendor/LICENSES.txt`.

The admin types the keys into the admin page. Never put a key in this repository.

## The admin page

The admin is the oldest account of this Olad. To choose another one, add a secret named `ADMIN_EMAIL` to the Worker with that account's email. The admin sees "Admin" in the menu, or opens `/admin`.

- **API keys:** these answer every user, so their use is charged to the admin. They are stored in the `Accounts` object, not encrypted with a password, because the server must use them for everybody. So whoever can open this Cloudflare account can read them. They are never sent to a page: the admin sees only the last letters.
- **Add API:** any other service that is "OpenAI-compatible" can be added with a name, its base URL and a key (`src/apis.js`). Olad asks it for its models before it is saved; for a service without such a list, the admin types the names. Its models then stand in the model list beside the others. The base URL must start with `https://`. An added service writes replies; it does not make pictures.
- **Models:** the model for all users, and switches for paid models, paid web search and paid pictures. All three start off. Each user can send 100 messages a day; that number can be changed.
- **Training:** the overall instructions, which every reply follows. They are added on the server, and users cannot see them. Replies that repeat a large part of them get that part hidden, and the model's thoughts are not shown to users while there are overall instructions. This does not retrain a model.
- **Skills:** short guides that the model reads when a job needs one, such as website design or spreadsheets. The admin can turn them off, change them and write new ones.
- **Test chat:** the same chat with model names, costs and thoughts. Its chats are kept apart.

On the first visit, the instructions that the admin had in their own account are moved to the overall ones. Keys in the admin's own account are moved only when the admin taps the button.

Users see no model names, keys or overall instructions. They have their own instructions, memory, projects and connections. A key that a user added before the admin page came keeps working for them.

The Overview tab lists the limits that were reached lately: which service, for chat or pictures, and when it starts again. Users only read that the free amount is used up and at what time it starts again.

## What it does

- **Projects:** chats that share instructions, files and notes. The model saves decisions as notes, shows its steps, asks with buttons, and can start helper chats that work at the same time.
- **Coding:** the model writes, edits and searches files in folders, runs JavaScript and Python in the page's sandbox, builds websites, looks at the result in a real browser on phone and computer size, and fixes what it sees. A new website is checked like that once by itself. There is no Linux server behind it, so it cannot run programs such as npm or Docker; Cloudflare Containers need the paid plan.
- **Full access:** the button beside the message box lets the model use the device that the page is open on, as far as a browser allows it: files in folders that the user picks, the screen (computers only, to look at), the location, photos, contacts that the user picks (Android), the clipboard, and opening other apps with everything filled in.
  - It is off until the user turns it on, for one browser, and ends when they turn it off, log out or close Olad. An amber bar shows that it is on. Each reply lists what was used. Nobody else can turn it on, and the admin page knows nothing about it.
  - While it is on, the system message says so, with what it covers and which folders are shared. Without a folder, the model can show a button to choose one (`device_folder`), and the amber bar has that button too.
  - Deleting a file, photos, the screen, contacts, reading the clipboard and opening an app always wait for the user's tap. Once a website's or an app's words are in the reply, every step on the device does. A file that is changed is first copied to "Olad backups" in the same folder.
  - What the model reads goes to the AI service and into the chat, like an attached file. Scheduled tasks, helper chats and the second and third model never get the device.
  - A website cannot tap or type in other apps. On Android the Olad Phone app can. An iPhone does not allow it.
- **Olad Phone (Android 11 and newer):** an app from Olad's own page that lets the user's chats see the screen of the phone, tap, type, scroll and open apps. Users add it under Settings, Connections, Android phone. It is not on Google Play, because Google does not allow apps there in which an AI acts through Accessibility by itself.
  - The user turns it on in the app. A red Stop button is on the screen the whole time. It turns off with that button, when the screen locks, and after 20 minutes without work.
  - The phone itself asks before each task, and again before a tap on a button such as Send, Pay or Delete, a button without a name, or anything in the phone's settings. The server and the model cannot skip these cards.
  - It does not read password fields, and it stays out of bank, money, password and installer apps that it knows by name (`Rules.java`). Other private apps are not known to it, and buttons in other languages than English are mostly not recognised as Send or Pay.
  - What is on the screen goes to the AI service that writes the reply. The code that joins the phone to an account is made on the phone and kept in the user's encrypted account. Scheduled tasks, helper chats and the second and third model never get the phone. A reply can take up to 40 steps.
  - To build it: `KEYSTORE=/path/key.jks KEYPASS=… android/build.sh public/olad.apk`. An update needs a higher `versionCode` and the same key. The key is not in this repository, and must never be. `.github/workflows/android.yml` tries the app on simulated phones when it changes.
- **Scheduled tasks:** a user can have 10, once or every hour, day, weekday, week or month. They run on the server (`src/tasks.js`, started by a Durable Object alarm) while Olad is closed, and each answer waits for up to 14 days and opens as a new chat. The model can offer a task in a chat; the user turns it on.
  - The user's data opens only with their login, so a task keeps its own copy of its words, the user's instructions and those of its project. This copy is not locked with the password. The user's name and memory stay out of it. Only if the user turns it on for a task, the keys to their files and connected apps are kept there too.
  - The answers are locked: only the user's login opens them.
  - A run counts as one message. Tasks pause when the user has not opened Olad for 14 days. Tools that need the page, such as Python and drawing, finish when Olad is opened. Tasks use the admin's keys and Cloudflare's models, not a user's own keys.
- **Connections:** GitHub (repositories, files, branches, pull requests, issues), calendars by their secret iCal address, Blender on the user's computer, and apps with a remote MCP server, such as Notion or Linear. Olad asks before it changes something in an app, unless the user chose "Always". That choice does not count once words from a website or an app are in the conversation. Tokens are in the user's encrypted account.
  - **GitHub by signing in:** the owner taps "Set up GitHub" once, under Admin, Connections. That makes a GitHub App with everything filled in. From then on users tap Connect, sign in, and choose the repositories. Without it, users can paste a token. A chat can offer the button too, and goes on by itself after connecting. Scheduled tasks can use GitHub only with a token, because a sign-in has to be renewed by the user's browser.
- **Skills from GitHub:** paste a link to a repository or a folder with a `SKILL.md`, in Settings for yourself or in Admin for everyone, or ask for it in a chat. The text can be read before it is added. A skill is at most 60 KB with its files.
- **Notifications:** a switch in Settings, Account, and on the Scheduled page. They say that a reply or a scheduled task is ready, with the title of the chat, and never the answer itself. Nothing is shown while Olad is open on that device. On an iPhone, Olad has to be on the Home Screen.
  - Google's own services need an OAuth client that the admin makes in Google Cloud and adds under Connections.
  - Blender: `public/olad-blender.py` asks Olad for work every few seconds while it is connected, and asks the user before each script. It works from Blender 4.2.

- **Files:** add pictures, videos, PDF, Word and text files, up to 20 MB each. Which ones work depends on the model, and the page says so before sending. PDF and Word files work with every model, because the page reads their text when the model cannot.
- **Drawing:** the AI can make pictures with any text model. It writes SVG, JavaScript or Python (Pillow, Matplotlib and others), the page runs that code, and the finished picture appears in the chat. The code runs at `/draw`, a sandbox with no internet and no access to the account. Python comes from Pyodide on jsdelivr.net the first time it is used, and every file is checked against a fingerprint in `draw.js`. Moving to another Pyodide version means changing the version and all the fingerprints.
- **Pictures from Pollinations:** with a [Pollinations](https://enter.pollinations.ai/keys) key, any chat model that can use tools can make photos and art, and change pictures in the chat, with `generate_picture`. For models without tools, the app sends the user's words to Pollinations itself. The server makes the picture, so it is finished even when Olad is closed. The model list has a choice of picture model; the usual one is FLUX.1 schnell. Each picture is charged to the user's key. Pictures sent to be changed are made smaller first, and Pollinations may keep large ones for about two days.
- **Videos:** a model that takes videos gets the video. Other models that see pictures get still frames with their times, without sound. OpenRouter refuses whole videos from accounts with less than $1 of credit, so then frames are sent too. Of videos over 20 MB, only still frames are kept.
- **Instructions:** Settings has a place to say how the AI should act. The system message holds the admin's overall instructions, the list of skills, and the user's name, instructions, project and memory (with parts of other chats). For deep research it also gets a few lines that say how to research. When the user asks for a PDF or Word file, their message gets one line that says the app makes the file. When the user asks a model without tools for a picture, it gets a line that says the app can draw code.
- **Replies that go on:** the server writes each reply, in a Durable Object of its own, so it goes on when the user opens another chat or closes the app. Several chats can work at once. The finished reply waits on the server, encrypted, until the page has saved it to the chat, for up to 14 days. Drawings and files that a model asks for need the page, so those parts finish when Olad is opened again. This works on Cloudflare's free plan.
  - Keys and app tokens of a user's own are sent with each message. The server keeps those in memory only, never in storage or logs.
  - When a model stops too early, Olad tries again up to two times and goes on from what was already written. A free model that the user picked is replaced by another free one, and a paid model that the user picked is never replaced. A reply that reaches the model's length limit is continued up to three times.
- **Automatic:** the first choice for new users. `public/pick.js` works out what a message needs (chat, code, a website, a hard question or a picture), and `src/picks.js` sorts OpenRouter's models for each, from the test scores, votes, prices and speeds that OpenRouter publishes. A free model without scores is judged by the price of its paid version. The next model takes over when one fails, stops, or says nothing for 30 seconds, and goes on from what is already written. It uses only OpenRouter's free models until the user turns on "Let Automatic use paid models". Then it uses all of the user's keys, with models up to $3 per million tokens of reply for chat, $20 for bigger jobs and $60 for pictures. The name of the model that answered is under each reply.
  - **Free backups:** when the first models have nothing left, Olad goes on by itself with the free models of Google Gemini, Z.ai and Groq, if the owner added a key for them, and then with Cloudflare. Google and Groq are used only after the owner turns them on under Admin, API keys, because those accounts can also have billing. The list is `SPARE` in `public/pick.js`.
  - **Pictures:** Pollinations with a key, then Cloudflare's free model, then Pollinations' free address without a key. That last one makes one picture every 45 seconds, smaller and with a mark on it.
- **Quick replies:** OpenRouter models that think first are asked to think less, except in deep research. The switch is in the model list.
- **Memory:** after some messages, the chosen model is asked for lasting facts about the user. Only what the user typed is read, never files or replies. The user can see, add, delete and turn off memory. The page also looks through the user's other chats (`public/recall.js`, no AI request) and gives the model a short list of recent ones and the parts that fit the message. It also keeps a short portrait of what kind of person the user is, from how they write, so that replies fit them. The user can read, change and empty it. That is part of memory too: the same switch turns it off.
- **Web:** the model can search the web and open websites while it writes a reply. The Web button turns this off, or picks deep research for one message: up to 15 searches and 15 pages, with links to the sources. Each reply lists what was searched and opened, and with OpenRouter models what it cost.
  - Searches use OpenRouter's web plugin with the user's OpenRouter key, also when the chat uses another service's model. They cost credit, about $0.007 each plus a little for a small model, even with free models.
  - Websites are opened by the server. When the look of a site matters, the model also gets its layout, colours, fonts and technology, and a picture taken with Cloudflare Browser Run. Cloudflare's free plan allows 10 minutes of that a day, and one picture every 10 seconds; without a picture, the rest still works.
  - Models that cannot use tools get the search results and pages added to the message instead.
- **PDF, Word and presentations:** the app designs them, not the model. The model writes Markdown, with a few extra blocks for big numbers, charts, timelines, steps and coloured boxes (`design.js` reads them). There are seven looks, and the palette button in the preview changes the look of a finished file without the model. Without a chosen look, the app picks one from the words in the text. Slides get their layout from what is on them, and too much text goes on to another slide. The preview is always the PDF; Word and PowerPoint use fonts that everybody has, so lines can break in slightly different places there. Slides download as PowerPoint, with real text, tables and charts, or as PDF. "convert it to PDF" turns the text or files already in the chat into a file at once, without the model. For a new document the model writes the text and the chat shows only the file. If a model says that it cannot make files, the app uses the text in the chat, or asks once more without naming the file type. Models with tools can also call `make_file`.
- **Artifacts:** web pages open full screen, and documents open as PDF or Word. Everything can be downloaded, and the Library lists it all.
- **Whole websites and folders:** the model can download a website of hundreds of files, build websites of several pages, and read, move and delete files, in storage that stays from chat to chat. The result is a card in the chat: it opens the website full screen, shows its files, and downloads everything as .zip, .tar or .tar.gz. In Chrome and Edge it can also be saved as a real folder. "My files" in the menu shows all folders.
  - A download starts at one address, follows links and redirects, and takes the pages of that website with their styles, scripts, pictures and fonts, also from other servers. Links are changed to the downloaded copies. Files are sorted into css, js, images, fonts and media, or kept in the website's own folders. It does not log in, and pages that are made only by scripts can be missing or empty. It does not read robots.txt.
  - The most for one website is 1,500 files, 500 pages and 150 MB, with files up to 20 MB. A user can keep 250 MB and 6,000 files, and download 30 websites a day. Cloudflare's free plan has 5 GB for all users of Olad together, and allows 50 requests to the internet for each run, so a download is cut into many short runs. It goes on when Olad is closed. If Cloudflare restarts it, it goes on when the user opens Olad's files again.
  - Models without tools get the download done by the app when the message clearly asks for one. With several models at once, only the first uses the files.
- **App:** "Download the app" installs Olad on a phone or computer, with its own icon and no browser bar. It is the same site, so every deploy updates the app, and it needs the internet. `public/manifest.webmanifest` holds its name and icons.
- **Cloudflare's free models:** Olad works without any key through Workers AI (`src/workersai.js`), which uses the Cloudflare account that Olad runs on. Its free 10,000 neurons a day are shared by all users. Olad counts them in the accounts object and stops at 9,500, so an account on the paid plan is not charged for more; other Workers on the same account are not counted. Automatic turns to them when OpenRouter's free models fail (GLM 4.7 Flash first for a website without pictures, then Gemma 4), and pictures use FLUX.1 Schnell there when there is no Pollinations key or it has no credit.
- **Other AI services:** keys for OpenAI, Anthropic, Google Gemini, Groq, Mistral, DeepSeek and xAI add their models to the list, and a key for Pollinations adds picture models. For lists of models, key checks and memory, OpenRouter is called straight from the browser, and the others go through `/api/relay/`, which passes the call on and keeps nothing.
- **Several keys and models:** a user can keep up to 10 keys for each service. If one is refused, out of credit or over its limit, the next one is tried. Up to 3 models can answer the same message at the same time, each with its own key and its own charge. The chat continues from the answer that is open.

Websites in the user's files run at `/see/`, with a secret in the address that works for 12 hours and opens only that folder. Web pages that the AI writes in the chat run at `/preview`, and its drawing code at `/draw`. `src/index.js` puts the first and `public/_headers` the other two in a sandbox, so their code cannot reach the account, keys, chats or cookies. Keep that file.

## Safety when opening websites

- Opening websites works only for logged-in users, with a limit per hour. It refuses private addresses, on every redirect too, and never sends the user's cookies or keys.
- Pages are read without running their code. The model is told that their text is not from the user.
- The model can open only addresses that the user typed or that a search or page showed, and plain home pages. So a page cannot make it send private words out inside an address.
- Downloads of websites follow the same rules for addresses. Once a website's words are in the conversation, files can be replaced, moved or deleted only in folders that the chat made or the user named.
- Once a search result or page is in the conversation, the user's name and memory are left out of the rest of that reply. The current chat and the user's instructions stay in.

## Put it online with Cloudflare

1. In the Cloudflare dashboard, open **Workers & Pages** and select **Create application**.
2. Select **GitHub**, then choose this repository.
3. Keep the name `olad`, leave the build command empty, and keep the deploy command `npx wrangler deploy`.
4. Select **Save and Deploy**, then open the `workers.dev` link.

Every later push to the production branch updates the site.

## Accounts

Visitors enter their email first. A new email gets "Create your account"; an email that already has an account gets "Log in to your email". Both use a password. The eye of the big logo follows the typing and closes for a hidden password (`look` in `public/app.js`).

- Accounts are stored in a Cloudflare Durable Object, which the first deploy creates. Passwords are stored only as salted scrypt hashes.
- Each account keeps its own API keys, model, instructions, memory, chats and files, so they appear on every device after login. They are encrypted with a key that only the user's password or a current login can open. If a password is lost, that data cannot be recovered.
- Files are kept in a separate object for each user, up to 150 MB, encrypted in the same way.
- Folders and downloaded websites are in one more object for each user, also encrypted, names included. Its name is `drive ` and a hash.
- The browser keeps a working copy, which logging out removes.
- Olad sends no email, so addresses are not verified and there is no "forgot password".
- To see or delete accounts, open **Durable Objects** in the Cloudflare dashboard, select the `Accounts` class, open **Data Studio** and enter the name `accounts`. The table is `users`. Deleting a row lets that email sign up again as a new, empty account. That user's files stay in the object named `files ` and the user's `id`, and their folders in the one named `drive ` and the SHA-256 of `drive ` and the `id`.

To run it on a computer: `npx wrangler dev`.
