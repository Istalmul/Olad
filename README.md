# Olad

A personal chatbot that uses your own OpenRouter API key. It is one page, `public/index.html`, with no build step.

You type the key into the page. It is saved in that browser only and sent only to OpenRouter. Never put the key in this repository.

## Put it online with Cloudflare

1. In the Cloudflare dashboard, open **Workers & Pages** and select **Create application**.
2. Select **GitHub**, then choose this repository.
3. Keep the name `olad`, leave the build command empty, and keep the deploy command `npx wrangler deploy`.
4. Select **Save and Deploy**, then open the `workers.dev` link.

Every later push to the production branch updates the site.
