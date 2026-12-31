/** What there is to pick from, in both menus, and what is kept of it. */
import type { Everyone, Look } from 'upstream-types'
import { everyoneFrom, isSameLook, WARDROBE } from './wardrobe'

export type Slot = keyof Look
export type Outfit = { name: string; look: Look }

/** In the order they are offered in. The menu on the critter has room for the first twelve. */
export const OUTFITS: readonly Outfit[] = (
  [
    ['Chef', 'chef', 'chef', 'moustache'],
    ['Builder', 'hard', 'hivis', 'pencil'],
    ['Doctor', 'mirror', 'lab', 'stethoscope'],
    ['Scientist', 'bulb', 'lab', 'glasses'],
    ['Coder', 'headphones', 'hoodie', 'glasses'],
    ['Pirate', 'pirate', 'breton', 'patch'],
    ['Wizard', 'wizard', 'wizard', 'beard'],
    ['Astronaut', 'space', 'space', 'medal'],
    ['Cowboy', 'cowboy', 'sheriff', 'bandana'],
    ['Superhero', '', 'hero', 'mask'],
    ['Royal', 'crown', 'robe', 'monocleChain'],
    ['Top hat', 'top', 'suit', 'monocleGlass'],
    ['Graduate', 'graduate', 'gown', ''],
    ['Bee', 'antennae', 'bee', 'wings'],
    ['Party', 'party', 'tuxedo', ''],
    ['Beach', 'straw', 'hawaii', 'shades'],
    ['Rainy day', 'umbrella', 'raincoat', ''],
    ['Cosy', 'beanie', 'hoodie', ''],
    ['Halloween', 'pumpkin', 'skeleton', 'bat'],
    ['Christmas', 'santa', 'santa', 'beard'],
  ] as const
).map(([name, hat, clothes, accessory]) => ({ name, look: { ...(hat && { hat }), ...(clothes && { clothes }), ...(accessory && { accessory }) } }))

/** Those that make another animal of him. They clash with the ears and the faces that ours have already. */
const LEFT_OUT: Readonly<Record<Slot, readonly string[]>> = {
  hat: ['cat', 'bunny', 'pig', 'cow', 'sheep', 'hen'],
  clothes: ['penguin', 'duckling'],
  accessory: ['whiskers', 'snout', 'beak'],
}
/** Upstream's names, but for one that says who wears it. */
const RENAMED: Readonly<Record<string, string>> = { pencil: 'Pencil behind the ear' }
const piecesFor = (slot: Slot): readonly { id: string; name: string }[] =>
  Object.entries(WARDROBE[slot]).flatMap(([id, { name }]) => (LEFT_OUT[slot].includes(id) ? [] : [{ id, name: RENAMED[id] ?? name }]))
export const PIECES = { hat: piecesFor('hat'), clothes: piecesFor('clothes'), accessory: piecesFor('accessory') }

/** Only what there is to wear, whatever was kept. */
export const lookFrom = (kept: unknown): Look => everyoneFrom({ him: kept }).him
/** His helpers wear the same as he does. */
export const crewIn = (kept: unknown): Everyone => {
  const look = lookFrom(kept)

  return { him: look, minis: [look, look, look, look, look] }
}
const anyOf = <T,>(all: readonly T[]): T => all[Math.floor(Math.random() * all.length)]!
/** Any hat with any clothes, and now and then something more. Never what he has on already. */
export const surprise = (now: Look): Look => {
  for (;;) {
    const look = { hat: anyOf(PIECES.hat).id, clothes: anyOf(PIECES.clothes).id, ...(Math.random() < 0.5 && { accessory: anyOf(PIECES.accessory).id }) }
    if (!isSameLook(look, now)) return look
  }
}
