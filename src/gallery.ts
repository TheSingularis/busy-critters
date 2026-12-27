/**
 * Every animation there is, side by side. Add `?who=ginger` to the address for someone else, `?t=20` to hold them all at
 * one moment, and `?dark` for a dark page.
 */
import { become, CHARACTERS } from './characters'
import { paintParts } from './pet'
import { ANIMATIONS } from './animations'

const asked = new URLSearchParams(location.search)
document.body.classList.toggle('dark', asked.has('dark'))
const { id } = become(asked.get('who'))
const held = asked.get('t')
const nav = document.querySelector('nav')!
CHARACTERS.forEach(one => {
  const link = document.createElement(one.id === id ? 'b' : 'a')
  link.textContent = one.name
  if (link instanceof HTMLAnchorElement) link.href = `?who=${one.id}${asked.has('dark') ? '&dark' : ''}`
  nav.append(link)
})
const canvases = ANIMATIONS.map(({ name }) => {
  const [figure, canvas, caption] = [document.createElement('figure'), document.createElement('canvas'), document.createElement('figcaption')]
  caption.textContent = name
  figure.append(canvas, caption)
  document.querySelector('main')!.append(figure)
  return canvas
})
const draw = (t: number): void => ANIMATIONS.forEach(({ width, draw }, i) => paintParts(canvases[i]!, draw(t), width, 2))
if (held !== null) draw(Number(held))
else setInterval(() => draw((performance.now() / 100) % 6000), 33)
