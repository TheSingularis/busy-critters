<p align="center"><img src="static/icon128.png" width="128" alt=""></p>

<h1 align="center">Busy Critters</h1>

<p align="center">A small animal on the message box of claude.ai, and in beta of other AI sites, that acts out what the AI is doing.</p>

<p align="center"><img src="docs/characters.png" width="576" alt="Nine small pixel animals work at their computers: five cats, a dog, a penguin, a rabbit and an owl"></p>

<p align="center">
  <a href="https://github.com/TheSingularis/busy-critters/actions/workflows/ci.yml"><img src="https://github.com/TheSingularis/busy-critters/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-blue" alt="MIT licence"></a>
</p>

> Unofficial. Not made, endorsed or supported by Anthropic, OpenAI, Google, xAI or Open WebUI.
>
> Built on [busy-clawd](https://github.com/samyin999/busy-clawd) by [samyin999](https://github.com/samyin999), which made the animation engine and inspired this project. See [NOTICE.md](NOTICE.md).

## What it does

| Claude | Your critter |
|---|---|
| Thinks | Stands or sits under a thought bubble |
| Writes a reply | Types, and a page fills with lines |
| Runs code | Works in a terminal |
| Writes a file or an artifact | Changes a line of code |
| Reads or searches | Follows a highlighted line |
| Uses the web | Loads a page |
| Uses subagents, or has project threads at work | Gets a small helper for each one |
| Messages a subagent | Sends a paper plane, or calls |
| Messages another thread, or starts one | Hands over a letter through the screen |
| Hears from another thread | Takes a letter from the screen and reads it |
| Leaves a command running | Keeps a small terminal beside it |
| Compacts the conversation | Presses lines of text flat |
| Asks you something | Waits at the desk |
| Can't get through | Watches a signal that does not arrive |
| Finishes | Hops with a few sparks |
| Is stopped | Waits at the desk |
| Runs out of usage | Puts on a nightcap and has cocoa |
| Waits for you | Does one of 24 small idles, then falls asleep |

Right-click your critter, or hold a finger on it, to give it an outfit. In the settings you can mix hats, clothes and accessories.

It follows ordinary chats, project chats and their threads, and Claude Code on the web. With a thread open beside a project's chat, each message box has a critter of its own.

Click or tap your critter and it waves.

## Other AI sites (beta)

Your critter can also live on these sites. They are off until you turn them on.

| Site | What your critter goes by | What it shows |
|---|---|---|
| Open WebUI | The page's own connection | Thinking, tools, writing, questions, helpers for subagents, stops and errors |
| Grok and Grok Bot | The page's own connection | Thinking, tools, writing, questions, helpers for other bots at work, and letters between bots |
| ChatGPT | The stop button, the text on the page and a few status lines | Thinking, writing, done, and web searches (in English only) |
| Gemini | The stop button and the text on the page | Thinking, writing and done |

This is a beta. Open WebUI was tested with version 0.14.3. The others were only tested on pages that stand in for the real ones, and the names of the parts of Gemini's page are not confirmed.

To turn on a site:

1. Select the extension's icon.
2. Open **Other AI sites (beta)**.
3. For Open WebUI, type its address, such as `192.168.1.10:3000`.
4. Select the site, and accept the browser's question. If the settings close, open them again.
5. Reload any open tabs of the site.

To turn off a site, clear its box. The extension then gives back its access to the site.

## Characters

<img src="docs/standing.png" width="576" alt="Grey tabby, black cat, ginger cat, Siamese, calico, dog, penguin, rabbit and owl">

Grey tabby, black cat, ginger cat, Siamese, calico, dog, penguin, rabbit and owl.

To change the character, select the extension's icon in the toolbar and select an animal. In Firefox for Android, open the menu, then **Extensions**, then **Busy Critters**. The change is immediate. You can also change the size, or hide the critter.

A sprite sheet for each character is in [`docs/sprites`](docs/sprites). [`index.json`](docs/sprites/index.json) names the rows.

## Install

| Browser | Lowest version |
|---|---|
| Chrome, Edge, Brave and other Chromium browsers | 111 |
| Firefox | 140 (Android: 142) |
| Safari (experimental, not tested in the browser) | 18 |

Get the ZIP file for your browser from [Releases](https://github.com/TheSingularis/busy-critters/releases).

### Chrome, Edge, Brave and other Chromium browsers

1. Unzip `busy-critters-chromium-<version>.zip` into a folder that you will keep.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Select **Load unpacked**, then select the folder.
5. Reload any open claude.ai tabs.

### Firefox

If the release has an `.xpi` file, it is signed by Mozilla. Open it with Firefox to install it.

If not, install the ZIP file for one session:

1. Open `about:debugging#/runtime/this-firefox`.
2. Select **Load Temporary Add-on**.
3. Select `busy-critters-firefox-<version>.zip`.
4. Reload any open claude.ai tabs.

Firefox Developer Edition, Nightly and ESR can keep an unsigned version:

1. Open `about:config` and set `xpinstall.signatures.required` to `false`.
2. Open `about:addons`.
3. Select the gear icon, then **Install Add-on From File**.
4. Select the ZIP file.

### Safari

You need a Mac with Xcode. Run `npm ci`, `npm run build` and `bash scripts/safari.sh`. Then open the project in `artifacts/safari` with Xcode, set your team, and run it.

### If your critter does not appear

1. Select the extension's icon.
2. If there is an **Allow on claude.ai** button, select it, and accept the browser's question.
3. Reload any open claude.ai tabs.

## Privacy

The extension reads a copy of the reply stream inside your browser. It uses the event types, the tool names, and whether a message comes from another thread. It never keeps or passes on the text. It makes no network requests. Its permissions are `storage`, for your settings, `scripting`, to put your critter on the other sites that you turn on, and access to claude.ai. It has access to another site only if you turn that site on. See [PRIVACY.md](PRIVACY.md).

## Development

You need [Node.js](https://nodejs.org) 22.2 or newer, and git.

```
npm ci
npm test
```

| Command | Function |
|---|---|
| `npm run build` | Builds `dist/chromium`, `dist/firefox`, `dist/safari` and the gallery |
| `npm test` | Builds, checks the types, and runs the unit tests |
| `npm run test:chromium` | Tests the extension in Chromium. First run `npx playwright-core install chromium` |
| `npm run test:firefox` | Tests the extension in Firefox, also at the size of a phone and with touch |
| `npm run test:android` | Tests the extension in Firefox for Android. First connect a phone or an emulator with `adb`, and install Firefox on it. You also need [geckodriver](https://github.com/mozilla/geckodriver/releases) on your path |
| `npm run coverage` | Runs the unit tests and shows the coverage |
| `npm run lint:firefox` | Runs Mozilla's checks |
| `npm run sprites` | Draws the sprite sheets, the icons and the pictures in this file |
| `npm run package` | Makes the ZIP files for the stores in `artifacts/` |
| `npm run update` | Moves to the newest busy-clawd |

After a build, open `dist-dev/gallery.html` to see every animation for every character.

### How it fits together

This repository is a layer on busy-clawd, not a copy of it. The build gets busy-clawd at the commit in `upstream.json`, applies `patches/`, and gives its scenes our characters to draw.

| Path | Function |
|---|---|
| `upstream.json` | The commit of busy-clawd in use |
| `patches/` | Our changes to its files, one patch for each file |
| `src/characters.ts` | The characters |
| `src/skin.ts`, `src/wardrobe.ts` | Take the place of the `pixels` and `wardrobe` modules of busy-clawd |
| `src/tap.ts` | Reads a copy of the reply streams and WebSockets in the page |
| `src/thread.ts` | Follows the messages of a project thread or a Claude Code session |
| `src/project.ts` | Follows the chat and the threads of a project page |
| `src/sites.ts` | The other sites: their addresses, and what to look for on their pages |
| `src/webui.ts`, `src/grok.ts` | Follow the connections of Open WebUI and Grok |
| `src/chats.ts` | Keeps apart the chats that come over one connection |
| `src/background.ts` | Puts the critter on the other sites that are turned on |
| `src/acts.ts` | Says which action goes with each tool |
| `src/brain.ts` | Changes events into actions |
| `src/pet.ts` | Draws on a canvas and keeps time |
| `src/content.ts` | Finds the message box and puts the critter on it |
| `src/outfits.ts` | The outfits, and the single pieces to mix |
| `src/menu.ts` | The menu that a right click on the critter opens |
| `src/popup.ts` | The settings |
| `scripts/targets.mjs` | What is different for each browser |

### Add a character

1. Add an entry to `CHARACTERS` in `src/characters.ts`. For a cat, call `cat()` with new colours.
2. Add its id to the list in `test/unit/drawing.test.mjs`, and change the number of characters there.
3. Run `npm run sprites` and `npm test`.
4. Look at it in `dist-dev/gallery.html`.

Do not change the id of a character after a release. People have it saved.

### Get new content from busy-clawd

```
npm run update
```

This gets the newest version, applies the patches, and runs the tests. `upstream.json` changes only if all of it works. The `Upstream` workflow does the same each Monday and opens a pull request.

If the script lists drawing code to review, look at it in the gallery. Then run `npm run reviewed`.

If a patch does not apply:

1. Open the files with conflict marks in `.upstream/hooks`.
2. Fix the marked lines.
3. Run `npm run patch:save`.
4. Run `npm run update` again.

### If claude.ai changes

- **The critter does not appear:** correct `PAGE.input` in `src/page.ts`.
- **It appears but does not react:** correct `PATH` in `src/tap.ts`, `src/project.ts` for projects, or `src/thread.ts` for Claude Code. Until then it follows the stop button and the text that grows on the page.
- **On another site:** correct its `page` in `src/sites.ts`, or `src/webui.ts` or `src/grok.ts`.
- **It does the wrong thing for a tool:** correct `src/acts.ts`.

To see what the page receives:

1. Open claude.ai, or the other site, while the AI works.
2. Open the browser console.
3. Run `copy(busyCritters())`.
4. Paste the result into an issue.

The result contains connection addresses without ids, the kinds of events and their field names, the names of tools and connectors, and the labels of the buttons in the message box. It does not contain chat text. Read it before you share it.

### Not included

The wardrobe of busy-clawd.

## Release

A version tag on `main` makes a release. [PUBLISHING.md](PUBLISHING.md#send-an-update) has the steps and the rules, and tells you how to connect the stores.

## Build notes for store reviewers

Requirements: any operating system, Node.js 22.2 or newer (tested with 22 and 24), and npm. The source package includes the patched busy-clawd files in `.upstream/`, so git is not needed.

```
npm ci
npm run build -- --as-is
```

The Firefox extension is then in `dist/firefox`, identical to the submitted package. [esbuild](https://esbuild.github.io) puts the modules together and removes the types. The code is not minified.

## Support

If you like Busy Critters, you can [support it on Ko-fi](https://ko-fi.com/thesingularis).

## Licence

[MIT](LICENSE). The animation engine is copyright samyin999. Keep `LICENSE` with any copy that you share. [NOTICE.md](NOTICE.md) has the credits.
