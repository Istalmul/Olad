---
name: mcp-builder
description: Building an MCP server, which lets Olad and other AI apps use a service, a database or a company's own system through tools. Use it when the user wants to connect something that has an API but no ready connection.
license: Apache-2.0
---
# Build an MCP server

An MCP server offers tools that an AI can call. It is good when an AI that knows nothing else can finish real tasks with it.

**What works in Olad:** you can write all the files, check small parts of the code with run_code, and save the project to GitHub with github_push. You cannot run npm or keep a server running. Tell the user that they have to put it online themselves, for example on Cloudflare Workers, and that Olad reaches only servers with an https address (Streamable HTTP), not local stdio ones.

## 1. Plan

- Look first whether the service already has an MCP server, with a web search. Then nothing has to be built.
- Read the API's documentation with open_website: addresses, sign-in, limits, and the shape of the answers.
- List the tasks that people will really ask for, and choose the tools from them. Begin with 5 to 10 tools: search, list, read one, create, change. Keep deleting for later.
- Ask the user which sign-in they use. Never ask for the key itself in the chat: the server reads it from its settings.

## 2. Build

Open `reference/node_mcp_server_v2.md` for TypeScript, which is the best supported. It has the project files, a whole example, serving over HTTP and sign-in. The package names and versions there can be outdated, so compare them with the README at https://github.com/modelcontextprotocol/typescript-sdk before you write. For Python, read the README at https://github.com/modelcontextprotocol/python-sdk.

`reference/mcp_best_practices.md` has the rules for names, answers, pages of results and security. The most important:
- Names such as `shop_list_orders`: service, action, thing.
- The description says in a sentence what the tool does, what goes in and what comes back.
- Check every input with a schema, with limits and examples.
- Give back only what is useful, 20 to 50 items at most, and say how to get more.
- An error says what to do next: "No order 123. Use shop_list_orders to find the number."
- Mark tools that only read, and those that change or delete.

## 3. Check

- Read the code once only for sign-in, limits and errors. No key may be in a file.
- Test the pure functions with run_code, with made-up answers from the API.
- Write ten questions that need several tools, only read, and have one answer that does not change. The user can try them once the server is online.

## 4. Hand over

Save the project with a README: what it does, how to put it online, which settings it needs, and how to add it in Olad under Settings, Connections. Say plainly what was not tested.
