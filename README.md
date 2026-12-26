# Olad

A personal chatbot that uses your own OpenRouter API key. The page is `public/index.html` and the account server is `src/index.js`. There is no build step.

You type the key into the page. It is saved in that browser only and sent only to OpenRouter. Never put the key in this repository.

## Put it online with Cloudflare

1. In the Cloudflare dashboard, open **Workers & Pages** and select **Create application**.
2. Select **GitHub**, then choose this repository.
3. Keep the name `olad`, leave the build command empty, and keep the deploy command `npx wrangler deploy`.
4. Select **Save and Deploy**, then open the `workers.dev` link.

Every later push to the production branch updates the site.

## Accounts

Visitors enter their email first. A new email gets "Create your account"; an email that already has an account gets "Log in to your email". Both use a password.

- Accounts are stored in a Cloudflare Durable Object, which the first deploy creates. Passwords are stored only as salted scrypt hashes.
- Chats and OpenRouter keys are not stored on the server. They stay in each browser, separately for each account.
- Olad sends no email, so addresses are not verified and there is no "forgot password".
- To see or delete accounts, open **Durable Objects** in the Cloudflare dashboard, select the `Accounts` class, open **Data Studio** and enter the name `accounts`. The table is `users`. Deleting a row lets that email sign up again as a new account; chats saved under the old one will no longer show.

To run it on a computer: `npx wrangler dev`.
