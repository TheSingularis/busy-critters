/**
 * Follows a project page. One stream carries what happens in the project's chat and in all of its threads, a small note at
 * a time: who is working, with which tools, and what was posted. The names of the fields come from a report of the real
 * page. What is inside `tools` was not in it, so that is read in any likely form. No page access here.
 */
import { isLetter } from './acts'
import type { News } from './news'

/** The chat itself, which has no thread. */
const CHAT = ''
type Tool = { id: string; name: string; isOver: boolean }
/** `past` has the tools that are over, as a list may go on naming them. */
type Room = { isOn: boolean; tools: Map<string, string>; past: Set<string> }

const textOf = (...all: unknown[]): string | undefined => all.find((one): one is string => typeof one === 'string' && one !== '')
/** Every tool of a list, whether it has names, or objects with one, or ids that lead to either. */
export const toolsOf = (given: unknown): Tool[] => {
  if (typeof given !== 'object' || given === null) return []
  const all: [string | undefined, unknown][] = Array.isArray(given) ? given.map(one => [undefined, one]) : Object.entries(given)
  const count = new Map<string, number>()

  return all.flatMap(([key, one]) => {
    const tool = typeof one === 'object' && one !== null ? (one as Record<string, unknown>) : {}
    const name = typeof one === 'string' ? one : textOf(tool.name, tool.tool_name, tool.tool, tool.type)
    if (name === undefined) return []
    count.set(name, (count.get(name) ?? 0) + 1)
    const status = textOf(tool.status, tool.state) ?? ''
    const isOver = /^(done|completed?|success|succeeded|finished|failed|error|errored|stopped|cancell?ed|ended)$/.test(status) || [tool.done, tool.finished, tool.completed].includes(true) || [tool.ended_at, tool.finished_at, tool.completed_at, tool.done_at].some(at => at !== undefined && at !== null)

    return [{ id: textOf(tool.tool_use_id, tool.id, key) ?? `${name} ${count.get(name)}`, name, isOver }]
  })
}

/** Rows older than this were there before the page was opened. In milliseconds. */
const PAST = 120_000
/** The same letter may be told of by the tool and by the row that it leaves. */
const SAME = 10_000
/** How long the page may take to connect again, and then to be told who is working. */
const COMES_BACK = 15_000
const TOLD = 5000

export class Project {
  private rooms = new Map<string, Room>()
  private here: string | undefined
  /** The threads that have a helper in the project's chat. */
  private helpers = new Set<string>()
  private letterAt = { in: Number.NEGATIVE_INFINITY, out: Number.NEGATIVE_INFINITY }
  private letters = 0
  private waiting: ReturnType<typeof setTimeout> | undefined
  private unsure = new Set<string>()

  /** `where` is the thread that the page shows, if it shows one. */
  constructor(private id: number, private tell: (news: News) => void, private where: () => string | undefined, private now: () => number = Date.now) {}

  private room(root: string): Room {
    const room = this.rooms.get(root) ?? { isOn: false, tools: new Map(), past: new Set() }
    this.rooms.set(root, room)

    return room
  }
  /** Someone may have opened another thread. What went on in the last one is not his any more. */
  look(): void {
    const here = this.where() ?? CHAT
    if (here === this.here) return
    const { id, tell } = this
    if (this.here !== undefined && this.room(this.here).isOn) tell({ k: 'end', id, how: 'old' })
    for (const root of this.helpers) tell({ k: 'ended', id, task: root, how: 'completed' })
    this.helpers.clear()
    this.here = here
    const { isOn, tools } = this.room(here)
    if (isOn) {
      tell({ k: 'start', id, isLong: true })
      tools.forEach((name, tool) => tell({ k: 'tool', id, tool, name }))
    }
    for (const [root, room] of this.rooms) this.help(root, room.isOn)
  }
  /** In the project's chat, every thread that works is a helper. */
  private help(root: string, isOn: boolean): void {
    if (this.here !== CHAT || root === CHAT || isOn === this.helpers.has(root)) return
    isOn ? this.helpers.add(root) : this.helpers.delete(root)
    this.tell(isOn ? { k: 'left', id: this.id, task: root, what: 'agent' } : { k: 'ended', id: this.id, task: root, how: 'completed' })
  }
  private begin(root: string): void {
    const room = this.room(root)
    if (room.isOn) return
    room.isOn = true
    if (root === this.here) this.tell({ k: 'start', id: this.id, isLong: true })
    else this.help(root, true)
  }
  private end(root: string, reason: unknown, isOld = false): void {
    const room = this.room(root)
    ;[...room.tools.keys()].forEach(tool => this.finish(root, tool))
    if (!room.isOn) return
    room.isOn = false
    const why = String(reason ?? '')
    const how = isOld ? 'old' : /limit|usage/.test(why) ? 'limit' : /stop|interrupt|cancel|abort/.test(why) ? 'cut' : /error|fail/.test(why) ? 'error' : 'done'
    if (root === this.here) this.tell({ k: 'end', id: this.id, how })
    else this.help(root, false)
  }
  private finish(root: string, tool: string): void {
    const { tools } = this.room(root)
    const name = tools.get(tool) ?? ''
    tools.delete(tool)
    if (root === this.here) {
      if (isLetter(name)) this.letterAt.out = this.now()
      this.tell({ k: 'result', id: this.id, tool, isBad: false })
    } else if (this.here === CHAT && name.endsWith('message_coordinator')) this.letter('in')
  }
  private letter(way: 'in' | 'out'): void {
    const { id, tell } = this
    if (this.now() - this.letterAt[way] < SAME) return
    this.letterAt[way] = this.now()
    if (way === 'in') return tell({ k: 'letter', id })
    const tool = `letter ${this.letters++}`
    tell({ k: 'tool', id, tool, name: 'SendMessage' })
    tell({ k: 'result', id, tool, isBad: false })
  }

  /** Whoever isn't heard of again after the connection was gone has stopped meanwhile. */
  open(): void {
    clearTimeout(this.waiting)
    this.unsure = new Set([...this.rooms].filter(([, { isOn }]) => isOn).map(([root]) => root))
    this.waiting = setTimeout(() => this.giveUp(), TOLD)
  }
  close(): void {
    this.open()
    clearTimeout(this.waiting)
    this.waiting = setTimeout(() => this.giveUp(), COMES_BACK)
  }
  private giveUp(): void {
    this.unsure.forEach(root => this.end(root, undefined, true))
    this.unsure.clear()
  }

  /** Whether it was a note of a project's at all. */
  hear(given: any): boolean {
    if (typeof given !== 'object' || given === null) return false
    this.look()
    if ('thread_root_id' in given && 'session_id' in given) {
      const root = textOf(given.thread_root_id) ?? CHAT
      this.unsure.delete(root)
      if ('working' in given) given.working && given.clear !== true ? this.begin(root) : this.end(root, given.reason)
      else if ('tools' in given) this.hearTools(root, toolsOf(given.tools))
      else if ('text' in given) {
        this.begin(root)
        if (root === this.here && textOf(given.text) !== undefined) this.tell({ k: 'text', id: this.id })
      } else if ('model_started_at' in given) this.begin(root)

      return true
    }
    if ('body' in given && 'attachments' in given) {
      this.hearRow(given)
      return true
    }
    return 'channel_id' in given && 'read_state' in given
  }
  /** Each list takes the place of the last one. */
  private hearTools(root: string, listed: Tool[]): void {
    const { tools, past } = this.room(root)
    const before = [...tools]
    const isNew = ({ id, isOver }: Tool): boolean => !isOver && !tools.has(id) && !past.has(id)
    const added = listed.filter(isNew)
    if (added.length > 0) this.begin(root)
    for (const { id, name } of added) {
      tools.set(id, name)
      if (root === this.here) this.tell({ k: 'tool', id: this.id, tool: id, name })
    }
    for (const [id, name] of before) {
      const now = listed.find(one => one.id === id)
      // Where the list keeps those that are over without saying so, the next one tells. An agent may go on beside others.
      const isPassed = added.length > 0 && !/^(Agent|Task|Workflow)$/.test(name)
      if (now === undefined || now.isOver || isPassed) this.finish(root, id)
      // Without an id of its own, a tool that is used again has the same one.
      if (now !== undefined && !tools.has(id)) past.add(id)
    }
    for (const id of past) if (!listed.some(one => one.id === id)) past.delete(id)
  }
  /** Something was posted. Of a note about a message between threads, only which way it went is looked at. */
  private hearRow({ body, created_at: at, id, thread_root_id, thread_id, thread_ts }: any): void {
    if (typeof body !== 'string' || !body.startsWith('{') || !(this.now() - Date.parse(at) < PAST)) return
    const root = textOf(thread_root_id, thread_id, thread_ts) ?? CHAT
    if ((root === id ? CHAT : root) !== this.here) return
    let note: any
    try {
      note = JSON.parse(body)
    } catch {
      return
    }
    if (note?.kind !== 'activity' || note.tool !== 'send_message') return
    if (note.direction === 'received') this.letter('in')
    else if (note.direction === 'sent' && this.room(root).isOn) this.letter('out')
  }
}
