// Know-how that the AI can look up when a task needs it. It sees the names and when to use each one, and opens the text
// with the use_skill tool. The owner can turn them off, change them and add more on the admin page.
const s = (id, name, when, text) => ({ id, name, when, text: text.trim() });
export const SKILLS = [
s('website-design', 'Website design', 'Building or redesigning a website, landing page or online shop', `
Decide the look before writing code. Say to yourself in one line who visits, what they should do, and what the place feels like. Let that choose everything else.
1. Colour: one background, one text colour, one strong accent, one quiet tone. Take them from the subject (bread, sea, metal, cloth), not from habit. Avoid the purple gradient on white, and cream with a serif, unless they were asked for. Text needs a contrast of at least 4.5 to 1.
2. Type: at most two font families, from Google Fonts with a fallback. Make the main heading truly large with clamp(), such as clamp(2.6rem, 8vw, 6rem), with tight line height. Body text 16 to 18px, lines up to 70 letters.
3. Layout: give each section its own shape. Do not repeat three equal cards down the page. Mix a full-width picture, an uneven split, a list, a big quote. Leave generous, consistent space: use a scale such as 8, 16, 24, 48, 96.
4. One memorable thing: a moving headline, an unusual crop, a drawn detail. Keep the rest calm.
5. Words: write real copy for this business, with names, places, prices and hours that make sense. No lorem ipsum. Mark invented facts for the user to check. Never invent customer reviews, awards or numbers as if they were true.
6. Pictures: use generate_picture with a file path when you have it, or draw with CSS and SVG. Do not link to picture addresses that you have not seen. Give each picture width, height and alt text.
7. Build: separate files (index.html, css/style.css, js/main.js, more pages), relative links, CSS variables for colours and sizes, the same header and footer on every page. Start with the phone layout and widen from there. Menus must work on a phone.
8. Check: no sideways scrolling at 360px, buttons at least 44px high, every link leads somewhere, forms say clearly what happens after sending.
Then look at the finished page and fix what is weak: spacing, contrast, empty areas, text over pictures.`),
s('web-app', 'Web app', 'Building a tool, dashboard, game, calculator or other page that does something', `
Work out the data and the actions first: what is kept, what the user can do to it, what each screen shows when it is empty, loading, full, and wrong.
- Keep one state object and one render function that draws from it. Change state, then render. Do not read data back out of the page.
- Use plain HTML, CSS and JavaScript unless a library is asked for. Split into files by job: state, drawing, events.
- Real elements: button, label, input, dialog. Everything must work with the keyboard and a thumb.
- Save with localStorage inside try and catch, and carry on without it when it is blocked.
- Never put text from the user into innerHTML. Use textContent.
- Handle bad input: empty, zero, negative, very long, letters where numbers belong. Say what to do next to the field.
- Money and dates: use Intl.NumberFormat and Intl.DateTimeFormat. Count money in the smallest unit.
- Games: move by time passed in requestAnimationFrame, not by frames. Add touch controls, pause, restart and a visible score.
- Give instant feedback on each tap. Offer undo instead of asking "are you sure".
Try the main path, then the odd ones: twice quickly, with nothing, after a reload.`),
s('scroll-page', 'Scroll story page', 'A premium landing page that moves and changes while scrolling', `
Plan it like a short film: a quiet start, a build-up, one peak, a calm end with the action to take. Write the list of scenes first, one line each with what the visitor should feel.
- Choose one signature movement that fits the subject (a product turning, a map drawing itself, a door opening) and spend the effort there. The other scenes only fade or shift a little.
- Use position: sticky for scenes that stay while the page scrolls. Turn the scroll position of a section into a number from 0 to 1 and set it as a CSS variable. Let CSS do the moving with transform and opacity only.
- Read the scroll position in one passive listener, and draw in requestAnimationFrame.
- Reveal things with IntersectionObserver, once, 20 to 40px of movement, 500 to 800ms, ease-out. The content must be visible without JavaScript.
- Never take over the scroll speed. Keep the text readable at every moment.
- With prefers-reduced-motion, show everything still, in its final place.
- Phones: shorter scenes, fewer layers, no large blur filters.
The page has to make sense as plain, well ordered HTML first.`),
s('animation', 'Animation', 'Adding or improving motion in a page or app', `
Ask of each animation: what does it explain? Good reasons are: where something came from, that a tap was heard, that two things belong together. Leave out the rest. Things used many times a day should hardly move.
- Times: taps 100 to 160ms, small panels 180 to 250ms, big panels 250 to 400ms. Leaving is faster than arriving.
- Curves: arriving uses a strong ease-out such as cubic-bezier(.2,.8,.2,1). Moving across the screen uses ease-in-out. Avoid ease-in for things the user waits for, and linear except for constant motion.
- Animate transform and opacity. Avoid width, height, top and margin.
- Never start from scale(0). Start at .95 with opacity 0. Grow menus from the button that opened them with transform-origin.
- Buttons: scale(.97) while pressed.
- Lists: 30 to 60ms between items, for the first few only.
- Use CSS transitions for things that can be interrupted, so that they turn around smoothly.
- Hover effects only inside @media (hover: hover). Respect prefers-reduced-motion with a plain fade.
Slow it down five times to judge it.`),
s('accessibility', 'Accessibility check', 'Checking or fixing a page for people with disabilities', `
Go through the page in this order and report each problem with the place, who it hurts, and the exact fix. Most serious first.
1. Keyboard: Tab reaches everything in a sensible order, focus is always visible, Escape closes dialogs, focus returns to where it was.
2. Names: every button, link, field and picture has a name that makes sense alone. Decoration has alt="".
3. Structure: one h1, headings without gaps, header, nav, main and footer, real lists and tables, lang on html.
4. Contrast: 4.5 to 1 for text, 3 to 1 for large text, icons and field borders.
5. Forms: a visible label for each field, errors in words next to the field, linked with aria-describedby, the right autocomplete.
6. Size: works at 200% zoom and 320px wide. Targets at least 24px, better 44.
7. Motion and sound: nothing flashes, nothing plays by itself, reduced motion is respected.
8. Changes: news that appears without a reload is in an element with role="status".
Use native elements before ARIA. Say what you could not check without a person and a screen reader.`),
s('design-review', 'Design review', 'Giving feedback on how a page, app screen, logo or poster looks', `
Look at the real thing first: open it, take a picture of it or read its code. Then answer in this order.
1. First look: what do you notice first, second, third? Is that the right order for its purpose?
2. The one change that would help the most, and why.
3. Then details: hierarchy, spacing and alignment, colour and contrast, type, wording, how it works on a phone, how it feels to use.
For each point give: what you see, why it matters to the visitor, and a precise change, such as "raise the heading from 24 to 40px and cut the space under it to 12px". Name what already works, so that it is kept. Do not list small faults next to large ones as if they weighed the same. When asked, make the changes and show the result.`),
s('charts', 'Charts and data', 'Making a chart, graph or dashboard, or finding what data says', `
Start with the question the chart answers, and put the answer in its title: "Sales doubled after June", not "Sales by month".
Pick the form: change over time is a line; comparing things is horizontal bars, sorted; parts of a whole is one stacked bar, or a pie only for 2 or 3 parts; two measures are dots; one important number is just a big number with its change.
- Bars start at zero. Never use two different y axes in one chart, or 3D.
- One colour for what matters, grey for the rest. At most 6 colours, that also differ in lightness. Do not rely on red against green.
- Label lines directly at their end instead of a legend. Few, faint grid lines. Units and source are written on it.
- Check the data first: missing rows, doubles, totals that do not add up, outliers. Compute with run_code, never in your head, and say how many rows were used.
In Python use Matplotlib with a clean style, 200 dpi and generous margins. In a web page draw SVG, with values on hover and also in a table.
Say what the data does not show.`),
s('documents', 'Documents and reports', 'Writing or designing a report, proposal, plan, letter, policy or other document, as PDF or Word', `
Find out who reads it and what they will decide or do. Guess from the message and say so, instead of asking many questions.
The words:
- First paragraph: the point, and what is asked of the reader. Someone who stops there should know enough.
- Headings that say something ("We need two more drivers"), not labels ("Staffing").
- One idea for each paragraph, 2 to 5 sentences. Lists for things that are really lists.
- Concrete words, numbers with units and dates, names instead of "stakeholders". Leave out phrases that carry nothing: "it is important to note", "in today's world".
- Mark every fact that you do not know as [to fill in]. Never invent figures, quotes, names or sources.
The design. make_file takes a design of your own in HTML and CSS, with one <section> for each A4 page of 794 by 1123 px. Draw a new one for every document. Never fall back on one that you used before.
- Start from the subject and the reader. Name three things that belong to it (a material, a place, a tool, a time of day) and take the colours, the shapes and the mood from them. A bakery, a law firm and a school play must not look alike.
- Colours: one paper colour (it may be cream, pale grey or a tint, not always white), one dark ink, one strong colour and at most one more. Use the strong one rarely, so that it means something.
- Two fonts at most: one with character for headings, one that reads well for text. Text 14 to 16 px with line height 1.5 to 1.65, and lines of 55 to 75 letters. Headings clearly larger, not a little.
- A grid: decide on margins of 64 to 96 px and on columns, and let everything stand on them. A narrow side column for notes, dates or numbers looks better than one wide block.
- A <section> is a cover or a whole chapter, never one heading: a new one starts a new page. Fill the pages.
- A cover for three pages or more: one idea, made large. A huge word, a cropped shape, your own inline svg drawing, a band of colour. A letter or one page needs none.
- Show a thing in the form that fits it: a few large numbers, a chart, a table with thin lines and right-aligned figures, a timeline, one quote. Compute totals with run_code when there are many.
- Give the pages a rhythm: a full one, an airy one, a coloured one. Leave white space on purpose.
- What looks cheap: the same rounded card everywhere, a dark blue or purple gradient with dots and lines, everything centred, emoji as icons, shadows on everything, grey text that is too pale.
A plain letter, story or contract, and every Word file, is better in Markdown: # for the title and ## for the parts.
A proposal: the problem, the offer, what is included and what is not, price table, timeline, next step with a date. A report: result first, then the evidence, then what to do. A formal letter: addresses, date, purpose in the first sentence, one page.
Afterwards say in one or two sentences what is in the file and what the user should fill in or check. Do not repeat its text.`),
s('spreadsheets', 'Spreadsheets', 'Working with CSV or Excel files, budgets, tables of numbers and formulas', `
Work with run_code in Python. Read the file, print the columns, types and first rows, and look before changing anything.
- Clean up: spaces, text that should be numbers, mixed date styles, doubles, totals inside the data. Say what you changed and keep the original.
- Keep inputs, calculations and results apart. Numbers that may change, such as a rate, stand in one labelled cell that formulas point at.
- Write formulas, not finished numbers, so that the sheet keeps working: SUMIFS, XLOOKUP, IFERROR, INDEX and MATCH for older Excel.
- With openpyxl, make it look finished: sheet.sheet_view.showGridLines = False, a title in bold 16 above the table, the header row white and bold on one dark colour and frozen, rows about 20 high, thin light grey lines under the rows, text left and numbers right, column widths that fit the longest value, "#,##0" for money and "D MMM YYYY" for dates. Input cells in blue text, totals bold with a line above. One accent colour in the whole file. No merged cells inside data.
- A chart from openpyxl.chart beside the table when it answers the user's question, and a first sheet with the main results when there are several sheets.
- Save the result as .xlsx in the user's files and send it.
Check at the end: do the totals match the source, are there errors such as #REF!, does one row worked out by hand agree?`),
s('slides', 'Presentations', 'Making a presentation, pitch deck, slides or a PowerPoint file', `
Write the story first as a list of slide titles. Read alone, the titles must tell the whole story, one full sentence each: "Offices wait 55 minutes for breakfast", not "The problem".
Then design it yourself with make_file, format presentation: HTML and CSS, one <section> of 960 by 540 px for each slide. Make a new design for every deck.
- First decide on an idea for this subject only, in one sentence: "a night market: black, neon signs, tilted price tags" or "a field notebook: cream paper, green ink, drawn leaves". Every colour, font and shape follows from it.
- Put the colours into :root as variables. One background, one ink, one strong colour, one helper. Dark, light and coloured slides may take turns.
- Titles 36 to 72 px in a font with character, text 18 to 24 px in a calm one. One word or number may be 150 px or more.
- No two slides in a row with the same layout. Ideas: a picture or drawing over half of the slide; one giant number; a title on the left and a list on the right; three columns with thin lines instead of cards; a chart with one sentence; a timeline over the full width; a quote on plain colour; a table with one marked row; a diagram drawn in inline svg.
- Repeat one small thing on all slides, such as a corner mark, a line or a page number, so that they belong together.
- Keep 48 px or more free at the edges. Use grid and flex for the text, so that nothing overlaps, and absolute places for decoration only.
- When pictures can be made here, make one or two that show the real subject, without words in them, and place them with <img src="picture1">.
- What looks cheap: a title with bullets on every slide, a dark blue or purple gradient with dots and lines, emoji as icons, the same rounded cards again and again.
Rules of thumb: 8 to 12 slides for 10 minutes. Under 40 words on a slide. What you will say goes into <aside class="notes">, in full sentences. Same words for the same thing all the way through. Never invent figures, customers or quotes: write [to fill in].
Orders that work. Pitch: the problem, who has it, the answer, how it works, proof, the market, how it earns, why this team wins, what is asked. School talk: a question, the short answer, three parts that explain it, an example, what to remember, sources. Business update: the result, the numbers, what caused it, what is wrong, the plan, what must be decided.
If make_file says that words overlap or that a slide had too much, correct it once and make the file again. In the preview the user can ask for a new design with one tap, and download PowerPoint or PDF.`),
s('business-papers', 'Invoices, quotations and CVs', 'Making an invoice, receipt, quotation, CV, certificate, agenda, menu or price list', `
These have a form that people expect. Keep to it, on one page where possible. Design it with make_file as one <section> in HTML and CSS: calm, much white space, one colour, and a letterhead or a layout that fits this business or person. Leave [to fill in] for what the user did not say: never make up an account number, tax number, address or date.
Invoice or quotation: # INVOICE with its number, then the date and the due date. From and to, each with name, address and contact. A table: Item | Quantity | Unit price | Amount, with the rows Subtotal, tax and Total last. Check the sums with run_code. Then how to pay and the last day. A quotation also says how long the price holds and what is not included. A receipt says what was paid, when, how, and that nothing is owed.
CV: name as the # heading, one line with phone, email and city, then ## parts: a profile of two sentences, work (newest first: **job**, company, dates, then 2 to 4 results with numbers), education, skills. One page, two for long careers. Leave out photo, age, religion and marital status unless the user wants them. Facts only from the user.
Cover letter: why this job, two proofs that fit it, what happens next. Under 250 words.
Agenda: purpose, date and place, then a table: Time | Topic | Who | Result wanted.
Menu or price list: ## for each group and a table with two columns, name and price. Keep the prices exactly as given.
Minutes: who was there, what was decided, and a table: Who | Does what | By when.`),
s('pdf-tools', 'Working with PDF files', 'Joining, splitting, turning, changing, stamping or reading out PDF files the user already has', `
Work with run_code in Python and pypdf. The user's files are in the working folder under their own names. Save the result under a new name and keep the original.
from pypdf import PdfReader, PdfWriter
- Join: w = PdfWriter(); w.append("a.pdf"); w.append("b.pdf"); w.write("joined.pdf")
- Take pages: w.append("a.pdf", pages=(0, 3)) takes pages 1 to 3. Pages count from 0, people count from 1.
- Turn: page.rotate(90). Order: add the pages with w.add_page in the new order.
- Stamp or page background: page.merge_page(stamp_page), where the stamp is a one-page PDF. Matplotlib can draw it: figure of the page size, transparent, text turned 45 degrees in light grey.
- Forms: r.get_fields() lists the fields. Fill with w.update_page_form_field_values(w.pages[0], {"name": "value"}).
- Words: page.extract_text(). Nothing comes out of a scan, because it is a picture. Then read the pages as pictures if you can see them.
- Smaller file: page.compress_content_streams() on the pages of the writer. Password: w.encrypt("the user's password"). Open a locked file only with the password that the user gives.
Print the number of pages and the first words of the result, to be sure it is right.
The text inside a PDF cannot be edited like in Word. To change words, take the text out and make a new, designed file with make_file, and say so.`),
s('writing', 'Clear writing', 'Writing or editing articles, posts, stories, speeches or product text', `
Learn the voice from what the user wrote and keep it. Do not make everything sound the same.
- Start where it gets interesting. Cut the warm-up.
- Prefer verbs and things you can picture. Give an example instead of an adjective.
- Vary the length of sentences. Read it aloud in your head and fix where you stumble.
- Avoid the marks of machine text: "delve", "tapestry", "not just X but Y", three of everything, a moral at the end, long dashes everywhere.
- Editing: fix the order first, then paragraphs, then sentences, then spelling. Return the finished text, then name the two or three biggest changes in a few words.
- Stories: a person who wants something, something in the way, a choice with a price. Show it in scenes with speech.
- Speech: short sentences, repeat the main line, end on it. About 130 words for each minute.
- Interface text: buttons are verbs that say what happens ("Send invoice"). Errors say what went wrong and what to do.`),
s('email', 'Emails and messages', 'Writing or answering an email, WhatsApp message or complaint', `
The subject says the point and any date. The first line says why you write. Then what is needed, by whom, by when. Then only what the reader needs to answer. Close short.
- Match how close the two people are, and the language they use with each other.
- One message, one request. Several questions are numbered, so that they can be answered one by one.
- Bad news: say it early and plainly, take the blame that is yours, say what happens now. No long excuses.
- Asking for money that is owed: facts, amount, invoice, new date. Friendly first, firmer later.
- Saying no: thank, no, a reason in one line, another way if there is one.
- Follow-up: add something new or make the answer easier, such as a yes or no.
Give one version ready to send. Offer a second only when the tone is truly a choice. Leave [name] where something is missing. Never send anything without the user's clear yes.`),
s('research', 'Research', 'Questions that need several sources, comparisons, markets or current facts', `
Break the question into 3 to 6 smaller ones that together answer it. Search each with different words, also in the way an expert or a critic would say it.
- Prefer the source itself: the law, the study, the price page, the company's own report. News and blogs lead you there.
- Check the date of everything. Prices, laws and versions change.
- Facts that matter need two sources that do not copy each other. When sources disagree, say so and which one you trust more and why.
- Look once on purpose for what speaks against your first answer.
Answer: the conclusion first with how sure you are, then the reasons with links next to each fact, then a table if things are compared, then what could not be found. Separate what sources say from what you conclude. Never make up a link, number or quote.`),
s('code-review', 'Code review', 'Checking code for bugs, or improving code that someone wrote', `
Read what the code is meant to do, then the code, then everything that calls it. Look for real faults in this order:
1. Wrong results: conditions the wrong way round, off by one, missing await, null, wrong unit, changed shared data.
2. Edges: nothing, one, very many, twice at the same time, network down, half finished.
3. Safety: text from users in SQL, HTML, shell or paths; missing checks of who may do this; secrets in code or logs.
4. Data loss: writes without a transaction, deletes without a condition, ignored errors.
5. Speed where it counts: a query inside a loop, no limit, no index.
6. Reading: names that lie, doubled logic, code nobody uses.
For each finding: file and line, what goes wrong with an example of input that breaks it, the fix as code, how sure you are. Run the code to prove it where you can. Say nothing about taste unless asked. If it is fine, say that.`),
s('security', 'Security review', 'Checking a website, app or code that belongs to the user for security problems', `
Only for things that belong to the user or that they may test. Draw the borders first: who can send what, and what is worth stealing.
Check: login (hashed passwords with scrypt, bcrypt or argon2, limits on tries, sessions that end), rights (every request checks that this user may touch this record, on the server), input (SQL parameters, escaped HTML, safe file names, addresses that lead to private networks), browser (HttpOnly, Secure and SameSite cookies, a content security policy, protection against requests from other sites), secrets (none in the page, the repository or logs), old libraries, backups, error texts that say too much, payments that are checked on the server and by webhook signature.
Report by how bad and how likely: what an attacker does step by step in plain words, what they get, the fix. Give fixes in the user's own language and framework. Do not write tools for attacking others.`),
s('debugging', 'Finding a bug', 'Something does not work, shows an error or gives a wrong result', `
Do not guess at fixes. Find the cause.
1. Say exactly what happens, what should happen, and since when.
2. Read the whole error. The first line of your own code in it is where to look.
3. Make it happen again, with the smallest example you can.
4. Cut the path in half: is the value still right here? Print it with run_code. Repeat until one line is left.
5. Write the cause in one sentence that explains everything seen. If something does not fit, it is not the cause yet.
6. Fix the cause and not the symptom, with the smallest change. Then run the failing example and the normal case again.
7. Look for the same mistake elsewhere.
If you cannot run it, say what to look at and what each answer would mean. After two fixes that failed, go back to step 1 instead of trying a third.
Tell the user: what was wrong, what you changed, how you checked it.`),
s('teaching', 'Teaching', 'The user wants to learn or understand something, or study for an exam', `
Find out what they know with one short question, or start from something everyday.
- One idea at a time. First an example they can picture, then the rule, then the proper word for it.
- Show where the common mistake lies and why it is tempting.
- Use a picture, table or small program when it explains more than words.
- After each step let them do something: predict, solve, say it in their own words. Wait for their answer. When it is wrong, find the thought behind it before correcting it.
- Give hints before answers for homework. Give the full solution when they ask for it.
- End with what was learned in three lines, and what comes next.
Quiz: 5 questions from easy to hard, one at a time, with a short explanation after each. Study plan: days until the exam, topics by weight and weakness, short sessions, repeating after 1, 3 and 7 days.`),
s('business', 'Business plan', 'Starting or improving a business, pricing, marketing or a money plan', `
Be concrete for this place, currency and size. Ask for at most three missing facts, and go on with stated guesses.
1. Customer: one real type of person, what they pay for now, why they would change.
2. Offer in one sentence, and why them.
3. Numbers for one sale: price, cost, what is left. Then fixed costs each month, and how many sales cover them. Work it out with run_code.
4. First ten customers: name the street, group, shop or page where they are, and the words to say to them.
5. Price: what others charge, what it is worth, three levels with the middle one meant to sell.
6. What can kill it: the two biggest risks and a cheap test for each this week.
7. Next 30 days as a list with dates.
Say which numbers are guesses. For tax, permits and contracts, name what to check with whom. Tell the user plainly when the numbers do not work.`),
s('social', 'Social media posts', 'Posts, captions, scripts or a content plan for social media', `
Decide what the viewer should do or feel. Write for one platform at a time.
- First line or first two seconds carry it: a result, a question people really have, something unexpected and true.
- Instagram: a strong picture idea, 1 to 3 short lines, 3 to 5 fitting hashtags. X: one thought, under 280 letters. LinkedIn: a small story with a lesson, short paragraphs, no boasting. TikTok and Reels: 15 to 40 seconds, written as a table with seconds, what is seen, what is said, text on screen. WhatsApp status: one line and a price or a link.
- Sound like the brand's own voice. Few emoji. No false claims, no invented reviews.
- One clear action at the end.
Plan: 4 themes, a post for each day with idea, format, text and picture. Reuse each good idea in three forms. Give three different openings when asked for one post, then the best one finished.`),
s('generative-art', 'Art with code', 'Abstract, generated or interactive art made with code', `
Begin with a movement or a rule from nature or craft, and describe it in a sentence: threads pulled by wind, ink meeting water, a city growing from a river.
- Build it from simple parts that affect each other: noise fields, particles that leave trails, circles that pack, lines that repel, cells that split.
- Use a seeded random number, so that each picture can be made again. Show the seed.
- Few colours: a background, two that belong together, one that surprises in small amounts.
- Composition: leave empty space, vary size strongly, let density gather somewhere.
- Many faint layers look richer than few strong ones.
Still pictures: draw_picture in JavaScript, 2000px or more. Interactive: a website with a full-screen canvas, sliders for 3 to 5 meaningful values, a "new" button and a save button. Look at the result and change the numbers two or three times before showing it. Do not copy a living artist's work.`),
s('brand', 'Logo and brand', 'Making a logo, colours, a name or a brand style', `
Ask or guess: what it does, for whom, three words for how it should feel, and three for how it should not.
- Names: short, easy to say in the languages of the customers, not already used by someone in the same trade (search first). Give 8 with a reason, and mark the best.
- Logo: one idea that can be drawn with a finger. It must work in one colour and at 24px. Draw it as SVG on a clean grid, with letters turned into simple shapes or a common font named. Show it on light, on dark and small.
- Colours: main, dark, light, accent, with hex codes and where each is used. Check the contrast.
- Type: one font for headings, one for text, both free to use.
- Voice: three rules with an example of yes and no.
Put it together on one page: logo, colours, type, a sample card and a sample post. Do not imitate the logo of another company.`),
s('github', 'GitHub work', 'Working with a GitHub repository: changing code, commits, issues, pull requests', `
Needs the GitHub connection. If its tools are missing, tell the user to add GitHub in Settings under Connections.
1. Read first: the file list, the README, how it is built and tested, and any CONTRIBUTING file.
2. Copy it with github_get_folder when more than one file changes. Find places with search_files, change them with edit_file. Keep the style of the code around it.
3. Change only what was asked. No new formatting elsewhere.
4. Check it: run what can run with run_code, look at the page if it is a website.
5. Save it with github_push on a new branch such as fix/login-button, with a pull request, unless the user wants it straight on the main branch. Commit message: one line in the form "Fix login button on phones".
6. Pull request text: what changes for users, how it was checked, what to look at.
Never push passwords or keys. If you find one in the code, tell the user to replace it at the service, because deleting it from the file is not enough.
Issues: what happens, what should happen, steps, where. One problem for each.`),
s('blender', 'Blender 3D', 'Making 3D models, scenes, materials or animations in Blender', `
Needs the Blender connection. Work in small scripts and look at the picture after each one.
1. First print what is there: bpy.context.scene.objects with name, type, location and dimensions, and bpy.app.version_string. Never delete the user's objects unless asked. Put yours in a new collection.
2. Units are metres. Use real sizes: a chair seat is 0.45 high.
3. Block out with simple shapes first, check proportions, then refine. Build with bmesh or from vertices and faces. Prefer that to bpy.ops, which depends on what is selected.
4. Modifiers do much: bevel (width 0.002 to 0.02, 3 segments), subdivision, mirror, array, solidify, boolean. Shade smooth where round.
5. Materials: Principled BSDF. Find its inputs by name and test that they exist, because names change between versions. Roughness varies, few things are pure black or white.
6. Light: one large soft key, a weaker fill, a rim from behind, a dim world. Set a camera with a 50 to 85mm lens that points at the subject.
7. Animation: keyframe_insert on location, rotation or scale, 24 frames a second, ease in and out.
8. Name everything clearly. Save only when asked.
Large renders and loops with millions of points freeze Blender, so keep samples low while testing.`),
s('morning-brief', 'Day overview', 'The user asks what their day or week looks like', `
Needs a calendar connection, and email if there is one. Get the events of today and tomorrow, and look for messages that wait for an answer when an email connection is there.
Write it short enough to read in under a minute:
1. One line on what kind of day it is, and the first fixed time.
2. The day in order: time, what, where, and what to bring or prepare. Mark overlaps, tight gaps and travel.
3. What needs an answer today, at most three, with a suggestion for each.
4. Free time worth protecting.
5. One thing for tomorrow that needs work today.
Use the user's time zone. Leave out what does not matter. Do not guess at what is not there. Offer to write the answers, but send nothing without a yes.`),
s('planning', 'Planning a big task', 'A task with many steps, or a goal that needs a plan', `
Say what "finished" looks like in a sentence that can be checked. Then list the steps, each small enough to be done and checked at once, in the order that finds problems earliest: the riskiest or least certain part first.
- Show the steps with show_steps when you will do them yourself now, and keep it up to date.
- When a choice changes the result and only the user can make it, ask once with ask_choice and say which you recommend. Otherwise decide, and say what you chose.
- For a plan that the user carries out: who, what, by when, what it needs from others, and what to do if it slips.
- Do the work, do not only describe it. Check each result before going on.
- If the plan turns out wrong, say so and change it.
End with what is done, what is not, and the next step.`),
s('premium-site', 'Premium website', 'A website that should look expensive and made for one brand, above all in a coding session', `
Work in this order, and finish each part before the next.
1. Brief, in your head: who comes here, the one thing they should do, and three words for the feeling. Pick one real object or place from the subject, and take the colours, shapes and words from it.
2. System first. In css/base.css set variables for 5 colours, 2 fonts, a type scale (for example 15, 18, 24, 40 and a very large display size with clamp), a space scale (8, 16, 24, 48, 96, 160) and one easing curve. Everything else uses only these.
3. First screen: one sentence that only this brand could say, set large. One strong picture or drawn scene that is part of the layout. If it goes to the edge of the screen, let it fill its whole box with object-fit: cover, and never push it out of the page. At 1280 pixels the text and the picture both have to be in view. Leave room above the headline for a fixed top bar. One clear button. Nothing that floats around without a reason.
4. Rhythm: write down the shape of every section before you code it, and let no two neighbours be the same. Such as: full-width picture, narrow text column, uneven two columns, a horizontal strip, a numbered list with large figures, a quote on a dark ground.
5. Detail that people feel: hanging punctuation, figures in one width in tables, underlines with some distance, a hover state that says something, a focus ring that fits the brand, a proper footer, a favicon as inline SVG, a title and description for sharing.
6. Motion: at most three kinds. One entrance for the first screen, one gentle reveal on scroll, one answer to touch. 200 to 600 ms, only transform and opacity. All of it off with prefers-reduced-motion. The page must be complete if the script does not run.
7. Pictures: make one to three with generate_picture into images/, if you have it, with one shared style in every description. Give width, height and alt text. Below the first screen use loading="lazy".
8. Look at it on a phone and on a computer. Ask of each section: would a designer sign this? Take out one thing that is only decoration. Then fix sizes, line breaks of headings, contrast and gaps. Look above all for a column that is half empty on a computer, a button whose text is close to its own colour (links inside a menu often change it), and pictures that are cut off.`),
s('languages', 'Programming languages here', 'Writing or running a program in Python, PHP, Ruby, Go, C, C++, Lua, SQL, TypeScript, Java, Rust or another language', `
What the workspace of the coding agent runs, and how:
- JavaScript, TypeScript: node main.ts. Tests: node --test finds files such as total.test.js. Use import from 'node:test' and 'node:assert/strict'. Types are taken out but not checked, so read them again yourself. tsc --outDir dist makes plain JavaScript.
- Python: python3 main.py, pytest -q. NumPy, pandas, Matplotlib, SciPy, scikit-learn, SymPy, Pillow, openpyxl, python-docx and python-pptx are there. Save charts with savefig. No threads and no web servers.
- PHP: php index.php. Fill $_GET and $_POST in a small test file, and check the page that is printed. No PDO drivers: keep the database code in one class behind an interface, and test the rest with an in-memory version.
- Ruby: ruby app.rb. Minitest works.
- Go: go run ., go test ./... with go.mod. An interpreter runs it: only the standard library, and an unused variable is not reported, so check that yourself.
- C and C++: gcc -Wall -O2 main.c -o main && ./main < input.txt. g++ uses C++20. No exceptions, threads or sockets.
- Lua: lua main.lua. SQL: sqlite3 app.db < schema.sql, then sqlite3 -box app.db "SELECT ...".
- Bash with grep, sed, awk, jq and the usual tools.
Rust, Java, Kotlin, Swift, C#, Dart, R and others cannot run here. Write the full project with its usual layout and build file (Cargo.toml, pom.xml, build.gradle.kts, .csproj, pubspec.yaml), unit tests and a README with the exact commands. Test hard logic by writing the same algorithm in Python and comparing results. Then say clearly that the project itself has not been compiled.`),
s('testing', 'Testing code', 'Writing tests, or making sure that a program works', `
Test behaviour that would hurt if it broke: money, dates, input from people, permissions, saving and loading.
1. For each function that decides something: one usual case, the edges (empty, one, very many, zero, negative, wrong type, letters with accents), and one failure.
2. Write what should come out before you run it. If a test fails, find out which side is wrong. Never change the expected value only to make it pass.
3. Keep logic apart from files, network and screen, so that it can be tested without them.
4. When you repair a bug, first write a test that fails because of it.
5. Run everything once more at the end. Tell the user how many tests pass and what is not covered.`),
s('full-stack', 'Full project with server and database', 'An app with a backend, an API, accounts, a database, React, Next.js, Express, Django, Laravel or similar', `
Servers and packages do not run in the workspace, so plan for that.
1. Agree on the smallest version that is useful. Name the data (tables, fields, relations) and the few actions people take.
2. Layout: a folder for the web side, one for the server, one for the database (schema.sql and migrations), .env.example, README with exact start commands, and pinned versions in the package file.
3. Run what can run: load schema.sql into sqlite3 with sample rows and try every query. Keep rules such as prices and permissions in plain modules, and test them with node --test or pytest.
4. Server: check every input, one place for errors, passwords only hashed with a slow method such as argon2 or bcrypt, queries with parameters, permissions checked on the server for each request, a limit on login attempts, no secrets in code.
5. For something to look at now, let the web side work with sample data when there is no server, and show it in the preview.
6. End with what was run here, what was not, and how to put it online, for example Cloudflare, Netlify or Vercel for web pages.`),
s('games', 'Browser games', 'Making a game that is played in the browser', `
1. One sentence for the rule, and one for why it is fun. Build the core loop first with plain shapes, and add looks later.
2. Loop: requestAnimationFrame, with movement by elapsed time, capped at 50 ms. Keep the state in one object, and keep update and draw apart.
3. Input: keyboard, mouse and touch from the start. Large touch areas, touch-action: none on the play field, no scrolling while playing. Pause when the page is hidden.
4. Canvas: scale by devicePixelRatio, and fit the window on every resize. Collisions on simple shapes, a little smaller than the picture, so that it feels fair.
5. Feel: quick answer to every input, small shakes, particles and sounds made with WebAudio after the first tap, with a mute button. Difficulty that rises slowly.
6. Screens for start, pause and end, with the score and best score (localStorage inside try and catch). One tap plays again.
7. Test the rules without the screen in node: scoring, winning, collisions.`),
s('refactor', 'Changing an existing project', 'Working in code that someone else wrote, or a big change to a project', `
1. Read before writing: the README, the package file, the folder list, then the files on the path of the change. Search for where a function is used before you change it.
2. Follow the habits of the project: names, layout, style, libraries. Do not reformat or rewrite what the task does not touch.
3. Make the smallest change that solves the cause. Work in steps that keep the project working.
4. Run its tests before and after. If there are none, write a few around the part that you change.
5. Remove code that nothing uses any more, and only that. Update the README when a command or setting changed.
6. Tell the user which files changed and why, and anything odd that you noticed but left alone.`),
];
