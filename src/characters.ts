/**
 * Everyone he can be. Each is drawn from rectangles in his own small pixels, over a head 24 wide with a body that `skin.ts`
 * draws, and brings only what makes it itself: a coat, ears, a face, perhaps a tail. Every movement comes from upstream.
 */

/** Draws one rectangle. `x` and `y` count from the top left of the body, or of the head for what is on the face. */
export type Draw = (x: number, y: number, w: number, h: number, color: string) => void

export type Character = {
  id: string
  name: string
  /** The coat, the tips of the arms, the feet, and the colour that screens use for a highlight. */
  body: string
  hand: string
  foot: string
  accent: string
  /** Under his chin: his paws, his chest, what is in the shade and what marks his coat, if it is not made up from the others. */
  paw?: string
  chest?: string
  shade?: string
  marks?: string
  /** Patches on him, from the top left of his head. */
  spots?: Readonly<Record<'sits' | 'stands', readonly (readonly [x: number, y: number, w: number, h: number, color: string])[]>>
  /** All one round body, with wings for arms and two small feet. The others have a head, and sit under it. */
  isBird?: true
  /** A thin line around him, for a coat that would be lost on a light or a dark page. */
  rim?: string
  /** What is around the pupil while the eyes are open, and what the eyes are drawn with while they are not. */
  iris?: string
  lid?: string
  /** How far the ears stand above the head, and from where to where they are on it. */
  tall: number
  ears: readonly (readonly [from: number, to: number])[]
  /** Behind the body: a tail. `h` is how high the body is. */
  behind?: (d: Draw, h: number) => void
  /** On top of the head, seen from the front and from behind. */
  top: (d: Draw) => void
  /** On the front. It goes round with him as he turns, and is cut off at his sides. */
  front: (d: Draw, h: number) => void
  /** Over the front but not cut off, such as ears that hang down his sides. */
  over?: (d: Draw) => void
  /** Between the eyes, and moves with them: `x` counts from the middle between them, `y` from their top. */
  nose: (d: Draw) => void
  /** The same for a helper, whose head is only `w` wide. Its hat is in the middle, from 2 pixels in. */
  small: (d: Draw, w: number) => void
}

/** Draws something on both sides of the head. */
const both = (d: Draw, w: number, x: number, y: number, across: number, down: number, color: string): void => {
  d(x, y, across, down, color)
  d(w - x - across, y, across, down, color)
}

// ---- Cats ----

type Coat = {
  id: string
  name: string
  body: string
  hand: string
  foot: string
  accent: string
  rim?: string
  iris: string
  lid?: string
  ear?: string
  inner: string
  tail?: string
  tip?: string
  stripe?: string
  mask?: string
  patches?: readonly [string, string]
  muzzle: string
  nose: string
  whisker: string
  chest: string
  shade?: string
}
const PUPIL = '#1f1e1d'
const cat = (coat: Coat): Character => {
  const { id, name, body, hand, foot, accent, rim, iris, lid, inner, stripe, mask, patches, muzzle, nose, whisker, chest, shade } = coat
  const { ear = body, tail = hand, tip = tail } = coat

  return {
    id,
    name,
    body,
    hand,
    foot,
    accent,
    chest,
    ...(shade !== undefined && { shade }),
    ...(stripe !== undefined && { marks: stripe }),
    ...(patches !== undefined && { spots: { sits: [[2, 15, 4, 3, patches[0]], [18, 16, 4, 2, patches[1]]], stands: [[3, 14, 5, 3, patches[0]], [10, 17, 3, 2, patches[1]]] } as const }),
    iris,
    ...(rim !== undefined && { rim }),
    ...(lid !== undefined && { lid }),
    tall: 6,
    ears: [[0, 7], [17, 24]],
    behind: (d, h) => {
      d(-7, h - 3, 8, 2, tail)
      d(-9, h - 11, 2, 9, tail)
      d(-8, h - 13, 2, 3, tip)
    },
    top: d => {
      both(d, 24, 0, -2, 7, 3, ear)
      both(d, 24, 0, -4, 5, 2, ear)
      both(d, 24, 0, -6, 2, 2, ear)
      if (stripe === undefined) return
      d(8, 0, 2, 3, stripe)
      d(11, 0, 2, 4, stripe)
      d(14, 0, 2, 3, stripe)
      both(d, 24, 0, 6, 2, 1, stripe)
    },
    front: d => {
      both(d, 24, 2, -2, 3, 2, inner)
      if (patches !== undefined) {
        d(1, 0, 9, 7, patches[0])
        d(16, 0, 7, 5, patches[1])
      }
      if (mask !== undefined) {
        d(2, 3, 20, 8, mask)
        d(5, 2, 14, 11, mask)
      }
      d(8, 9, 9, 4, muzzle)
      both(d, 24, 3, 9, 4, 0.5, whisker)
      both(d, 24, 3, 11, 4, 0.5, whisker)
    },
    nose: d => {
      d(-1, 4, 2, 2, nose)
      d(-2, 7, 1, 1, PUPIL)
      d(-1, 6, 2, 1, PUPIL)
      d(1, 7, 1, 1, PUPIL)
    },
    small: (d, w) => {
      both(d, w, 0, -2, 3, 2, ear)
      both(d, w, 0, -3, 1, 1, ear)
      if (patches !== undefined) {
        d(1, 0, 4, 4, patches[0])
        d(w - 4, 0, 3, 3, patches[1])
      }
      d(1, 1, w - 2, 4, mask ?? (lid === undefined ? body : '#8d8a9c'))
      if (stripe !== undefined) d(w / 2 - 1, 0, 2, 2, stripe)
      d(w / 2 - 2, 4, 4, 2, muzzle)
      d(w / 2 - 1, 4, 2, 1, nose)
    },
  }
}

export const CHARACTERS: readonly [Character, ...Character[]] = [
  cat({ id: 'tabby', name: 'Grey tabby', body: '#8f959e', hand: '#6c727c', foot: '#5d636d', accent: '#6c727c', stripe: '#5d636d', inner: '#e8a0ae', muzzle: '#f4f1ea', nose: '#d9778b', iris: '#b9d66b', whisker: '#4d525a', chest: '#b9bdc4' }),
  cat({ id: 'black', name: 'Black cat', body: '#45434f', hand: '#33313b', foot: '#33313b', accent: '#7d7990', rim: '#8d8a9c', inner: '#94707f', muzzle: '#64616f', nose: '#c08090', iris: '#f2c744', lid: '#f2c744', whisker: '#b9b7c4', chest: '#5b5868', shade: '#393743' }),
  cat({ id: 'ginger', name: 'Ginger cat', body: '#eda54a', hand: '#cf842c', foot: '#cf842c', accent: '#cf842c', stripe: '#c4761f', inner: '#f0a9a0', muzzle: '#fdf6e8', nose: '#d9778b', iris: '#a8cf7a', whisker: '#8a5417', chest: '#f8cd8e' }),
  cat({ id: 'siamese', name: 'Siamese', body: '#eadcc4', hand: '#5b4639', foot: '#5b4639', accent: '#8a6f5b', rim: '#bfae93', ear: '#5b4639', mask: '#a08470', inner: '#a88076', muzzle: '#6d5545', nose: '#2b211b', iris: '#6cb8f0', whisker: '#fff8ea', chest: '#f8f0e0', shade: '#c9b496' }),
  cat({ id: 'calico', name: 'Calico', body: '#f7f2e8', hand: '#cfc4b2', foot: '#b5a994', accent: '#e39a3f', rim: '#b5a994', tail: '#3f3b3a', tip: '#e39a3f', patches: ['#e39a3f', '#57514f'], inner: '#e8a0ae', muzzle: '#fffdf8', nose: '#d9778b', iris: '#b9d66b', whisker: '#9b9284', chest: '#fffdf8', shade: '#d8cebd' }),
  {
    id: 'dog',
    name: 'Dog',
    body: '#c99a5b',
    hand: '#a87b40',
    foot: '#a87b40',
    accent: '#a87b40',
    paw: '#f3e6cf',
    chest: '#f3e6cf',
    tall: 0,
    ears: [],
    behind: (d, h) => {
      d(-6, h - 4, 7, 2, '#a87b40')
      d(-7, h - 8, 2, 5, '#a87b40')
    },
    top: () => undefined,
    front: d => {
      d(13, 1, 9, 8, '#f3e6cf')
      d(6, 8, 12, 6, '#f3e6cf')
    },
    over: d => {
      both(d, 24, -2, 0, 5, 2, '#6e4a2a')
      both(d, 24, -3, 1, 4, 9, '#6e4a2a')
    },
    nose: d => {
      d(-2, 4, 4, 2, PUPIL)
      d(-0.5, 6, 1, 2, PUPIL)
      d(-1, 8, 3, 2, '#ee8fb4')
    },
    small: (d, w) => {
      d(w / 2 + 1, 1, w / 2 - 2, 4, '#f3e6cf')
      d(w / 2 - 2, 4, 4, 3, '#f3e6cf')
      d(w / 2 - 1, 4, 2, 1, PUPIL)
      both(d, w, -1, 0, 2, 5, '#6e4a2a')
    },
  },
  {
    id: 'penguin',
    name: 'Penguin',
    isBird: true,
    body: '#2f4058',
    hand: '#22304a',
    foot: '#f0a63a',
    accent: '#3d6ea8',
    rim: '#6f86a6',
    tall: 1,
    ears: [[7, 17]],
    top: d => d(7, -1, 10, 1, '#2f4058'),
    front: (d, h) => {
      d(2, 3, 9, 7, '#fbf8f0')
      d(13, 3, 9, 7, '#fbf8f0')
      d(4, 8, 16, h - 8, '#fbf8f0')
    },
    nose: d => {
      d(-2.5, 3, 5, 2, '#f0a63a')
      d(-1, 5, 2, 1, '#d98a22')
    },
    small: (d, w) => {
      d(1, 1, w - 2, 4, '#fbf8f0')
      d(2, 5, w - 4, 3, '#fbf8f0')
      d(w / 2 - 1, 0, 2, 2, '#2f4058')
      d(w / 2 - 1, 4, 2, 1, '#f0a63a')
    },
  },
  {
    id: 'rabbit',
    name: 'Rabbit',
    body: '#d9cfc4',
    hand: '#b9aa9b',
    foot: '#a89888',
    chest: '#f3ece2',
    accent: '#d08a9c',
    rim: '#a89888',
    tall: 9,
    ears: [[4, 9], [15, 20]],
    behind: (d, h) => d(-3, h - 4, 4, 4, '#fbf8f0'),
    top: d => {
      both(d, 24, 4, -8, 5, 9, '#d9cfc4')
      both(d, 24, 5, -9, 3, 1, '#d9cfc4')
    },
    front: d => {
      both(d, 24, 5.5, -7, 2, 7, '#eea3b8')
      d(7, 8, 10, 5, '#fbf8f0')
    },
    nose: d => {
      d(-1, 4, 2, 2, '#e0708f')
      d(-1, 6.5, 2, 0.5, PUPIL)
      d(-1, 7, 2, 2, '#ffffff')
    },
    small: (d, w) => {
      both(d, w, 0, -5, 2, 5, '#d9cfc4')
      d(w / 2 - 2, 4, 4, 2, '#fbf8f0')
      d(w / 2 - 1, 4, 2, 1, '#e0708f')
    },
  },
  {
    id: 'owl',
    name: 'Owl',
    isBird: true,
    body: '#6f60a8',
    hand: '#4d4183',
    foot: '#e8a33d',
    accent: '#6f60a8',
    tall: 5,
    ears: [[0, 5], [19, 24]],
    top: d => {
      both(d, 24, 0, -2, 5, 3, '#6f60a8')
      both(d, 24, 0, -4, 3, 2, '#6f60a8')
    },
    front: (d, h) => {
      d(5, 10, 14, h - 10, '#8d7fc4')
      d(2, 2, 20, 8, '#f1e8d8')
      d(1, 3, 22, 6, '#f1e8d8')
      if (h < 15) return
      d(6, 12, 2, 1, '#9d90cf')
      d(11, 13, 2, 1, '#9d90cf')
      d(16, 12, 2, 1, '#9d90cf')
    },
    nose: d => d(-1, 4, 2, 2, '#e8a33d'),
    small: (d, w) => {
      both(d, w, 0, -2, 2, 2, '#6f60a8')
      d(1, 1, w - 2, 4, '#f1e8d8')
      d(w / 2 - 1, 4, 2, 1, '#e8a33d')
    },
  },
]
export const DEFAULT = CHARACTERS[0].id

let now: Character = CHARACTERS[0]
export const current = (): Character => now
/** Whoever is asked for, or the first if there is nobody of that name, such as one kept by a newer version. */
export const become = (id: unknown): Character => (now = CHARACTERS.find(one => one.id === id) ?? CHARACTERS[0])
