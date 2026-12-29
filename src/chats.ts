/**
 * Keeps what goes on in each chat of a site that sends its page news of more than one, and tells only of the chat that the
 * page shows. No page access here.
 */
import type { News } from './news'

type How = Extract<News, { k: 'end' }>['how']
type Doing = 'thinking' | 'text' | 'wait' | 'stuck' | 'compact'
/** `isLong` is for a chat that always says when its answer is over, so that the stop button need not be asked. */
type Chat = { isOn: boolean; isLong: boolean; doing: Doing; tools: Map<string, string>; past: Set<string>; left: Map<string, 'shell' | 'agent'> }
type Said = News extends infer One ? (One extends News ? Omit<One, 'id' | 'isBeside'> : never) : never
const REMEMBERED = 100

export class Chats {
  private all = new Map<string, Chat>()
  private shown: string | undefined
  private letters = 0

  /** `isShown` says whether the page shows the chat with this id. */
  constructor(private id: number, private send: (news: News) => void, private isShown: (chat: string) => boolean) {}

  private at(id: string): Chat {
    const chat = this.all.get(id) ?? { isOn: false, isLong: false, doing: 'thinking', tools: new Map(), past: new Set(), left: new Map() }
    this.all.set(id, chat)

    return chat
  }
  private tell(id: string, news: Said): void {
    if (id === this.shown) this.send({ ...news, id: this.id } as News)
  }
  /** Someone may have gone to another chat, or a new one may have got its address. Says whether that was so. */
  look(): boolean {
    const shown = [...this.all.keys()].find(id => this.isShown(id))
    if (shown === this.shown) return false
    if (this.shown !== undefined) {
      const { isOn, left } = this.at(this.shown)
      if (isOn) this.tell(this.shown, { k: 'end', how: 'old' })
      for (const task of left.keys()) this.tell(this.shown, { k: 'ended', task, how: 'completed' })
    }
    this.shown = shown
    if (shown === undefined) return true
    const { isOn, isLong, doing, tools, left } = this.at(shown)
    left.forEach((what, task) => this.tell(shown, { k: 'left', task, what }))
    if (!isOn) return true
    this.tell(shown, { k: 'start', isLong })
    if (tools.size === 0 && doing !== 'thinking') this.tell(shown, { k: doing })
    tools.forEach((name, tool) => this.tell(shown, { k: 'tool', tool, name }))

    return true
  }
  isOn(id: string): boolean {
    return this.all.get(id)?.isOn === true
  }
  /** Those with an answer going on. */
  on(): string[] {
    return [...this.all].filter(([, { isOn }]) => isOn).map(([id]) => id)
  }
  begin(id: string, isLong: boolean): void {
    const chat = this.at(id)
    Object.assign(chat, { isOn: true, isLong, doing: 'thinking' })
    chat.tools.clear()
    // Then it has just been told.
    if (this.look() && id === this.shown) return
    this.tell(id, { k: 'start', isLong })
  }
  end(id: string, how: How): void {
    const chat = this.at(id)
    if (!chat.isOn) return
    this.look()
    chat.isOn = false
    chat.tools.clear()
    chat.past.clear()
    this.tell(id, { k: 'end', how })
  }
  /** He thinks, writes, waits and so on. Told once, however often it is said. */
  does(id: string, doing: Doing): void {
    const chat = this.at(id)
    if (!chat.isOn) return
    if (chat.doing === doing && chat.tools.size === 0) return void this.look()
    for (const tool of [...chat.tools.keys()]) this.result(id, tool)
    if (chat.doing === 'compact') this.tell(id, { k: 'compacted', isGood: true })
    chat.doing = doing
    if (this.look() && id === this.shown) return
    this.tell(id, { k: doing })
  }
  tool(id: string, tool: string, name: string): void {
    const chat = this.at(id)
    if (!chat.isOn || chat.tools.has(tool) || chat.past.has(tool)) return
    chat.doing = 'thinking'
    chat.tools.set(tool, name)
    if (this.look() && id === this.shown) return
    this.tell(id, { k: 'tool', tool, name })
  }
  result(id: string, tool: string, isBad = false): void {
    const chat = this.at(id)
    if (!chat.tools.delete(tool)) return
    this.look()
    chat.past.add(tool)
    if (chat.past.size > REMEMBERED) chat.past.delete([...chat.past][0]!)
    this.tell(id, { k: 'result', tool, isBad })
  }
  /** A message that came from someone else than the person, or went to `to`. One that goes out is part of an answer. */
  letter(id: string, to?: string): void {
    const { isOn, doing, tools } = this.at(id)
    this.look()
    if (to === undefined) return this.tell(id, { k: 'letter' })
    if (!isOn) return
    const tool = `letter ${this.letters++}`
    this.tell(id, { k: 'tool', tool, name: 'send_message', to })
    this.tell(id, { k: 'result', tool, isBad: false })
    // He goes on with what he was at.
    if (tools.size === 0 && doing !== 'thinking') this.tell(id, { k: doing })
  }
  /** The tools that are running, the oldest first. */
  running(id: string): string[] {
    return [...this.at(id).tools.keys()]
  }
  isPast(id: string, tool: string): boolean {
    return this.at(id).past.has(tool)
  }
  /** Something that goes on in the background, whether or not there is an answer. */
  leave(id: string, task: string, what: 'shell' | 'agent'): void {
    const { left } = this.at(id)
    if (left.has(task)) return
    left.set(task, what)
    if (this.look() && id === this.shown) return
    this.tell(id, { k: 'left', task, what })
  }
  finish(id: string, task: string, how: 'completed' | 'failed' | 'stopped' = 'completed'): void {
    if (!this.at(id).left.delete(task)) return
    this.look()
    this.tell(id, { k: 'ended', task, how })
  }
  /** What goes on in the background there. */
  left(id: string): string[] {
    return [...this.at(id).left.keys()]
  }
}
