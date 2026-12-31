/**
 * How the two halves notice that the extension is gone, or that a newer one has come.
 *
 * On removal, Firefox stops `content.ts` at once, without a word, and leaves what it drew on the page. `tap.ts` is part of the
 * page and goes on. So it asks every so often whether anyone is there, and clears up when nobody is. Chromium lets both go on.
 */
const ASK = 'busy-critters-ask'
const OVER = 'busy-critters-over'
export const HOST = 'busy-critters'
/** What the two halves call their messages to each other. Up to 0.2.0 it was `busy-critters`, and that `tap.ts` goes on in open tabs after an update. */
export const NEWS = 'busy-critters-news'
export const BACK = 'busy-critters-back-2'
/** What the settings ask a tab, to know whether it has a critter or needs a reload. */
export const HERE = 'busy-critters-here'

/** Answers `isAnswered`, for as long as `signal` lets it. */
export const answer = (signal: AbortSignal): void => window.addEventListener(ASK, event => event.preventDefault(), { signal })
/** Whether `content.ts` is there. An event is heard before this goes on, so slow timers in a tab at the back don't matter. */
export const isAnswered = (): boolean => !window.dispatchEvent(new Event(ASK, { cancelable: true }))

/** Sends an older `tap.ts` away, and has this one go when a newer one comes. */
export const takeOver = (leave: () => void, signal: AbortSignal): void => {
  window.dispatchEvent(new Event(OVER))
  window.addEventListener(OVER, leave, { signal })
}
/** Has `tap.ts` leave the page, where he is not wanted. */
export const sendAway = (): void => void window.dispatchEvent(new Event(OVER))
/** Takes away what extensions that are gone have left. One that is still there puts its own back. */
export const clear = (): void => document.querySelectorAll(HOST).forEach(one => one.remove())
