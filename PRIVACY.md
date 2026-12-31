# Privacy policy

Last updated: 29 December 2026

Busy Critters does not collect, store, sell or share any personal data. It makes no network requests of its own.

## What it reads

The extension runs on `https://claude.ai`, and on the other sites that you turn on in the settings. See [Other AI sites](#other-ai-sites). To know what Claude is doing, it reads a copy of what the page receives about Claude's work, inside your browser. That includes the text of the messages.

The extension uses only these parts of it:

- the type of each event, such as "thinking", "text" or "tool"
- the names of the tools that Claude uses, such as `web_search`, and their ids
- the names and ids of subagents, and which one a message is for
- whether a message comes from another thread. To know this, it looks at how the message begins
- whether a reply finished, stopped or failed

It does not keep the text of your messages or of the replies, and does not pass it on. It also looks at the page to find the message box and the stop button, at the line that says what Claude is doing, such as "Running a command" or "4 agents", at the number of working threads that a project's overview shows, and at how much text there is on the page, to know when a reply is being written.

When you open the settings, they check whether the browser allows the extension on claude.ai and on the other sites that you turned on, and ask each open tab of those sites whether it has a critter. They look at no other tabs.

The page's console has a command, `busyCritters()`, for reports of problems. It runs only if you type it, and shows kinds of events, names of tools and labels of buttons. It sends nothing.

## Other AI sites

ChatGPT, Gemini, Grok and Open WebUI are off until you turn them on. Your browser then asks you to allow that site. When you turn a site off, the extension gives back its access.

- **ChatGPT and Gemini:** The extension looks only at the page: the message box, the stop button, how much text there is, and on ChatGPT a few status words such as "Searching the web". It does not read what the site sends or receives.
- **Grok and Open WebUI:** The extension also reads a copy of what the page receives, inside your browser. It uses the types of events, the names of tools, the ids and times of chats, answers and helpers, whether one Grok Bot wrote to another, and whether an answer finished, stopped or failed. It does not keep or pass on the text.
- **Open WebUI:** You can run Open WebUI at any address, so the browser's list of optional access has all sites. The extension asks only for the address that you type.

## What it stores

It stores these settings in your browser's own extension storage:

- the character that you picked
- the outfit that you picked
- the size
- whether the character is shown
- which other sites you turned on, and the address of your Open WebUI if you typed one
- which entrance was used last

To delete them, remove the extension.

## Contact

Open an issue at https://github.com/TheSingularis/busy-critters/issues.
