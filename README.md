# Busy Owl

A small owl on the claude.ai message box. He acts out what Claude is doing.

This is an unofficial browser extension. Anthropic did not make it and does not support it. The animation engine is [busy-clawd](https://github.com/samyin999/busy-clawd) by samyin999 (MIT). The owl replaces Clawd, because the MIT licence of busy-clawd does not include that character.

## Install in Chrome, Chromium, Brave or Edge

1. Unzip `busy-owl-extension.zip` into a folder that you will keep.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Select **Load unpacked**.
5. Select the folder.
6. Reload any open claude.ai tabs.

Select the extension icon to change the size or to hide the owl.

## Install in Firefox 128 or newer (not tested)

1. Open `about:debugging#/runtime/this-firefox`.
2. Select **Load Temporary Add-on**.
3. Select `manifest.json` in the unzipped folder.
4. Open `about:addons` and give the extension access to claude.ai, if Firefox did not.

Firefox removes a temporary add-on when it closes.

## Build

You need Node.js 22 or newer, and git.

```
npm install
npm test
```

This gets upstream at the commit in `upstream.json`, applies `patches/`, builds, and runs the tests. The extension is in `dist/`. Open `dist-dev/gallery.html` to see every animation.

## Get new content from upstream

```
npm run update
```

The script gets the newest upstream, applies the patches, builds, and runs the tests. It changes `upstream.json` only if all of this works. Then reload the extension in the browser.

If the script lists drawing code to review:

1. Open `dist-dev/gallery.html` and look at the new animations.
2. If they look correct, run `npm run reviewed`.
3. If they do not, change `src/skin.ts`.

If a patch does not apply:

1. Open the files with conflict marks in `.upstream/hooks`.
2. Fix the marked lines.
3. Run `npm run patch:save`.
4. Run `npm run update` again.

To use a specific version, run `npm run update -- <commit>`.

## How it fits together

| Path | Function |
|---|---|
| `upstream.json` | The upstream commit in use |
| `patches/` | Our changes to upstream files, one patch for each file |
| `src/skin.ts`, `src/wardrobe.ts` | The owl. The build gives these to upstream in place of its own `pixels` and `wardrobe` |
| `src/tap.ts` | Reads a copy of the reply stream in the page |
| `src/brain.ts` | Changes stream events into actions |
| `src/pet.ts` | Draws on a canvas and keeps time |
| `src/content.ts` | Finds the message box. All claude.ai selectors are in `PAGE` at the top |

New idles, arrivals and scenes that upstream adds appear without changes here. A new type of event, or a change to how upstream's modules connect, needs work in `src/`.

## If claude.ai changes

- **The owl does not appear:** correct `PAGE.input` in `src/content.ts`.
- **The owl appears but does not react:** correct `PATH` in `src/tap.ts`. Until then he follows the stop button, `PAGE.stop`.

## Privacy

The extension runs only on claude.ai. It reads a copy of the reply stream in the page, which includes the text of the reply. It uses only the event types, the tool names and the tool ids. It does not keep the text or send anything. It stores the size, the on/off setting and the last entrance.

## Not included

The upstream wardrobe, the letters between sessions, the background terminal and the compaction animation. claude.ai gives no confirmed signal for the last three.
