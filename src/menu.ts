/** What comes up on a right click on him, or when a finger stays on him: some outfits, and off with them. */
import type { Look } from 'upstream-types'
import { HOST } from './life'
import { OUTFITS, surprise } from './outfits'
import { portrait } from './portrait'

const ACROSS = 264
/** Pixels between the menu and the edges of the page. */
const EDGE = 8
/** How much of a picture there is above his feet, for the tallest hat. */
const TALL = 40

/** Whether the page around an element is dark. The page may have a setting of its own for that, so this looks at what is there. */
const isDark = (from: Element): boolean => {
  const ink = document.createElement('canvas').getContext('2d')
  for (let one: Element | null = from; one !== null && ink !== null; one = one.parentElement) {
    ink.clearRect(0, 0, 1, 1)
    ink.fillStyle = getComputedStyle(one).backgroundColor
    ink.fillRect(0, 0, 1, 1)
    const [r = 0, g = 0, b = 0, a = 0] = ink.getImageData(0, 0, 1, 1).data
    if (a > 127) return r * 0.3 + g * 0.6 + b * 0.1 < 128
  }
  return matchMedia('(prefers-color-scheme: dark)').matches
}

let close: (() => void) | undefined
export const isMenuOpen = (): boolean => close !== undefined
export const closeMenu = (): void => close?.()
/** Whether something happened on the menu, and so not on the critter that is under it. */
export const isOnMenu = (event: Event): boolean => close !== undefined && event.target instanceof HTMLElement && event.target.dataset.menu === ''

/**
 * Opens over `foot`, as far across as `x`. It never takes the cursor out of the message box. All its styles are on the
 * elements, because a page can forbid a style sheet.
 */
export const openMenu = ({ x, foot, box, now, wear }: { x: number; foot: number; box: Element; now: Look; wear: (look: Look) => void }): void => {
  closeMenu()
  const host = document.createElement(HOST)
  host.dataset.menu = ''
  host.style.cssText = `all:initial;position:fixed;z-index:2147483647;visibility:hidden;width:${ACROSS}px;max-height:calc(100vh - ${EDGE * 2}px);overflow:auto;border-radius:12px`
  const [paper, ink, line, over] = isDark(box) ? ['#30302e', '#f5f4ef', '#ffffff26', '#ffffff1a'] : ['#ffffff', '#1f1e1d', '#00000026', '#0000000f']
  const make = (tag: string, css: string, ...inside: (Node | string)[]): HTMLElement => {
    const one = document.createElement(tag)
    one.style.cssText = css
    one.append(...inside)
    return one
  }
  const button = (name: string, act: () => void, ...before: Node[]): HTMLElement => {
    const one = make('button', 'all:unset;box-sizing:border-box;min-height:32px;padding:5px 2px;border-radius:8px;text-align:center;cursor:pointer;-webkit-tap-highlight-color:transparent', ...before, name)
    one.setAttribute('role', 'menuitem')
    one.addEventListener('pointerenter', () => (one.style.background = over))
    one.addEventListener('pointerleave', () => (one.style.background = ''))
    one.addEventListener('click', () => {
      act()
      closeMenu()
    })
    return one
  }
  const outfits = OUTFITS.slice(0, 12).map(({ name, look }) => {
    const picture = document.createElement('canvas')
    portrait(picture, look, TALL, Math.max(2, Math.ceil(1.25 * devicePixelRatio)))
    picture.style.cssText = 'display:block;width:55px;height:50px;margin:0 auto 2px;image-rendering:pixelated'
    return button(name, () => wear(look), picture)
  })
  const menu = make('div', `box-sizing:border-box;padding:8px;background:${paper};color:${ink};border:1px solid ${line};border-radius:12px;font:12px system-ui,sans-serif;user-select:none;-webkit-user-select:none`,
    make('div', 'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px', ...outfits),
    make('div', `display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:6px;padding-top:6px;border-top:1px solid ${line};font-size:13px`, button('Surprise me', () => wear(surprise(now))), button('Remove', () => wear({}))),
    make('div', 'padding:4px 2px 2px;text-align:center;opacity:.7', 'Mix your own in the extension’s settings'))
  menu.setAttribute('role', 'menu')
  menu.setAttribute('aria-label', 'Outfits')
  host.attachShadow({ mode: 'closed' }).append(menu)

  const life = new AbortController()
  const { signal } = life
  close = () => {
    close = undefined
    life.abort()
    host.remove()
  }
  // Or the message box would lose the cursor.
  host.addEventListener('mousedown', event => event.preventDefault())
  host.addEventListener('contextmenu', event => event.preventDefault())
  window.addEventListener('pointerdown', event => { if (event.target !== host) closeMenu() }, { capture: true, signal })
  // The page would take it as well, and stop the reply.
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopImmediatePropagation()
    closeMenu()
  }, { capture: true, signal })
  for (const gone of ['blur', 'resize'] as const) window.addEventListener(gone, closeMenu, { signal })

  document.documentElement.append(host)
  const { height } = host.getBoundingClientRect()
  Object.assign(host.style, {
    left: `${Math.max(EDGE, Math.min(x - ACROSS / 2, document.documentElement.clientWidth - ACROSS - EDGE))}px`,
    top: `${Math.max(EDGE, Math.min(foot - height, innerHeight - height - EDGE))}px`,
    boxShadow: '0 6px 24px #0004',
    visibility: 'visible',
  })
}
