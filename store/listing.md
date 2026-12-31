# Store listing

## Name

Busy Critters

## Short description

A small animal on the message box of claude.ai and other AI sites that acts out what the AI is doing. Unofficial fan project.

## Description

Busy Critters puts a small pixel animal on the message box at claude.ai. It acts out what Claude is doing: it thinks under a bubble, types your reply, works in a terminal, reads, loads web pages, and hops when it is done. When Claude uses subagents, small helpers join in. When its threads write to each other, letters go through the screen. While it waits for you it has a coffee, reads a book, or falls asleep.

Beta: it can also live on ChatGPT, Gemini, Grok and your own Open WebUI. These are off until you turn them on in the settings, and it knows less there than on claude.ai.

Pick one of nine characters: a grey tabby, a black cat, a ginger cat, a Siamese, a calico, a dog, a penguin, a rabbit or an owl. Dress it up with a ready-made outfit, or mix hats, clothes and accessories. You can change the size, or hide it.

Private: it works only inside your browser, makes no network requests, and never keeps or sends your messages.

Unofficial fan project. Not made, endorsed or supported by Anthropic, OpenAI, Google, xAI or Open WebUI. Built on busy-clawd by samyin999 (MIT licence).

Source code: https://github.com/TheSingularis/busy-critters

## Category

- Chrome: Fun
- Edge: Entertainment
- Firefox: Other

If a store has changed its categories, use the nearest one.

## Links

- Privacy policy: https://github.com/TheSingularis/busy-critters/blob/main/PRIVACY.md
- Support: https://github.com/TheSingularis/busy-critters/issues

## Privacy answers

**Single purpose:** Shows an animated character on the message box of AI chat sites that acts out what the AI is doing.

**Why `storage`:** Keeps the character, the outfit, the size, the on/off setting, which other sites are on, and the address of the person's Open WebUI.

**Why `scripting`:** Registers the extension's own two scripts on the other sites that the person turns on. It runs no other code.

**Why access to claude.ai:** The extension draws the character on the message box there. It reads a copy of the reply stream in the browser to know which animation to show.

**Why optional access to other sites:** ChatGPT, Gemini and Grok are off until the person turns them on, and the browser asks for each one. Open WebUI runs at an address that only the person knows, often in their own network, so the optional list has `https://*/*` and `http://*/*`. The extension only ever asks for the one address that the person types.

**Remote code:** No.

**Data:** The extension handles website content on the computer only. It does not collect, keep or send it. Read each question in the form and answer it for this behaviour. For Firefox, the manifest declares that no data is collected.

## Notes for reviewers

Sign in to claude.ai and open a chat. The character stands at the top right of the message box. Send a message that makes Claude search the web, and the character changes with each step. To see it on another site, open the settings, open **Other AI sites (beta)**, turn on a site, accept the browser's question, and reload the site.

The character without any reply can be seen on https://claude.ai/new.

## Pictures

| File | Size | For |
|---|---|---|
| `store/screenshot-1.png`, `store/screenshot-2.png` | 1280 x 800 | Chrome, Edge, Firefox |
| `store/promo-small.png` | 440 x 280 | Chrome, Edge |
| `store/logo-300.png` | 300 x 300 | Edge |
