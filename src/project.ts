/**
 * Follows a project page. One stream carries what happens in the project's chat and in all of its threads, a small note at
 * a time: who is working, with which tools, and what was posted. The names of the fields come from a report of the real
 * page. `tools` has the last three or so, each with an id, a name, a status and when it started and ended. Other likely
 * forms are read as well, should that change. No page access here.
 */
import { isLetter } from './acts'
import type { News } from './news'

/** The chat itself, which has no thread. */
const CHAT = ''
type Said = News extends infer One ? (One extends News ? Omit<One, 'id' | 'isBeside'> : never) : never
/** `isAtIt` is there if the list itself says that it still runs. */
type Tool = { id: string; name: string; isOver: boolean; isAtIt?: true; isBad?: true; took?: number }
/** What starts an agent, and what each agent calls when it is done. The list has the agents' own tools in it as well. */
const STARTS = /^(Agent|Task|Workflow)$/
const HANDS_BACK = /^SubagentHandback$/
/**
 * `by` has the sessions at work in it, `agents` the calls of those that go on in the background, the first first, `back`
 * the calls of those that have handed back, and `past` the tools that are over, as a list may go on naming
 * them.
 */
type Room = { agents: Set<string>; back: Set<string>; since: Map<string, number>; isOn: boolean; by: Set<string>; tools: Map<string, string>; past: Set<string> }

const textOf = (...all: unknown[]): string | undefined => all.find((one): one is string => typeof one === 'string' && one !== '')
/** For a tool that is told of in words, such as `Ran a command`: one of the same kind. The words themselves go no further. */
const LIKE: readonly (readonly [RegExp, string])[] = [
  [/\b(web|brows|internet|site|page)/i, 'WebSearch'],
  [/\b(sub)?agent/i, 'Agent'],
  [/\b(messag|thread|coordinator)/i, 'SendMessage'],
  [/\b(writ|wrote|edit|creat|updat|sav|publish)/i, 'Edit'],
  [/\b(read|search|look|list|find|found|load|fetch|check|view)/i, 'Read'],
]
const nameIn = (words: string): string => (/^[\w.:-]+$/.test(words) ? words : (LIKE.find(([kind]) => kind.test(words))?.[1] ?? 'Bash'))
/** Every tool of a list, whether it has names, or objects with one, or ids that lead to either. */
export const toolsOf = (given: unknown): Tool[] => {
  if (typeof given !== 'object' || given === null) return []
  const all: [string | undefined, unknown][] = Array.isArray(given) ? given.map(one => [undefined, one]) : Object.entries(given)
  const count = new Map<string, number>()

  return all.flatMap(([key, one]): Tool[] => {
    if (Array.isArray(one)) return toolsOf(one)
    const tool = typeof one === 'object' && one !== null ? (one as Record<string, any>) : {}
    const said = typeof one === 'string' ? one : textOf(tool.name, tool.tool_name, tool.tool, tool.tool?.name, tool.label, tool.title, tool.display_name, tool.summary, tool.description, tool.text, tool.kind, tool.type)
    if (said === undefined) return []
    const name = nameIn(said)
    count.set(name, (count.get(name) ?? 0) + 1)
    const status = textOf(tool.status, tool.state) ?? ''
    const isOver = /^(done|completed?|success|succeeded|finished|failed|error|errored|stopped|cancell?ed|ended)$/.test(status) || [tool.done, tool.finished, tool.completed].includes(true) || [tool.ended_at, tool.finished_at, tool.completed_at, tool.done_at].some(at => at !== undefined && at !== null)

    const took = Date.parse(tool.ended_at) - Date.parse(tool.started_at)

    return [{ id: textOf(tool.tool_use_id, tool.id, key) ?? `${name} ${count.get(name)}`, name, isOver, ...(/^(running|in_progress|pending)$/.test(status) && { isAtIt: true as const }), ...(/^(failed|error|errored)$/.test(status) && { isBad: true as const }), ...(isOver && Number.isFinite(took) && { took }) }]
  })
}

/** Rows older than this were there before the page was opened. In milliseconds. */
const PAST = 120_000
/** The same letter may be told of by the tool and by the row that it leaves. */
const SAME = 10_000
/** How long the page may take to connect again, and then to be told who is working. */
const COMES_BACK = 15_000
const TOLD = 5000
/** A thread that only thinks may have nothing told of it for long, not even after the page has connected again. */
const FORGOTTEN = 600_000
const WRITES = 3000
/** No agent is done this soon. If its call is over by then, it goes on in the background. */
const LAUNCHED = 5000
/** Stands for the session of a thread that has only just been started, until its own is heard of. */
const STARTING = 'starting'

export class Project {
  private rooms = new Map<string, Room>()
  /** The thread that is open beside the chat, or in place of it, if there is one. */
  private shown: string | undefined
  /** The threads that have a helper in the chat. */
  private helpers = new Set<string>()
  private letterAt = new Map<string, number>()
  private letters = 0
  private waiting: ReturnType<typeof setTimeout> | undefined
  /** Those that were at work when the connection was gone, and since when nothing was heard of them. */
  private unsure = new Map<string, number>()
  private resting = new Map<string, ReturnType<typeof setTimeout>>()

  /** `where` is the thread that the page shows, if it shows one. The chat and that one are told of with a number each. */
  constructor(private id: number, private besideId: number, private send: (news: News) => void, private where: () => string | undefined, private now: () => number = Date.now) {}

  private room(root: string): Room {
    const room = this.rooms.get(root) ?? { isOn: false, by: new Set(), agents: new Set(), back: new Set(), since: new Map(), tools: new Map(), past: new Set() }
    this.rooms.set(root, room)

    return room
  }
  private isSeen(root: string): boolean {
    return root === CHAT || root === this.shown
  }
  private tell(root: string, news: Said): void {
    this.send(root === CHAT ? ({ ...news, id: this.id } as News) : ({ ...news, id: this.besideId, isBeside: true } as News))
  }
  /** Someone may have opened another thread. */
  look(): void {
    const shown = this.where()
    const { shown: was } = this
    if (shown === was) return
    if (was !== undefined && this.room(was).isOn) {
      for (const tool of this.room(was).tools.keys()) this.tell(was, { k: 'result', tool, isBad: false })
      for (const task of this.room(was).agents) this.tell(was, { k: 'ended', task, how: 'completed' })
      this.tell(was, { k: 'end', how: 'old' })
    }
    this.shown = shown
    if (was !== undefined) this.help(was, this.room(was).isOn)
    if (shown === undefined) return
    this.help(shown, false)
    const { isOn, tools, agents } = this.room(shown)
    if (!isOn) return
    this.tell(shown, { k: 'start', isLong: true })
    agents.forEach(task => this.tell(shown, { k: 'left', task, what: 'agent' }))
    tools.forEach((name, tool) => this.tell(shown, { k: 'tool', tool, name }))
  }
  /** Every other thread that works is a helper in the chat. */
  private help(root: string, isOn: boolean): void {
    if (isOn === this.helpers.has(root)) return
    isOn ? this.helpers.add(root) : this.helpers.delete(root)
    this.tell(CHAT, isOn ? { k: 'left', task: root, what: 'agent' } : { k: 'ended', task: root, how: 'completed' })
  }
  private begin(root: string, session: string): void {
    const room = this.room(root)
    room.by.add(session)
    if (room.isOn) return
    room.isOn = true
    this.isSeen(root) ? this.tell(root, { k: 'start', isLong: true }) : this.help(root, true)
  }
  /** Without a session, all of them are over. */
  private end(root: string, reason: unknown, isOld = false, session?: string): void {
    const room = this.room(root)
    session === undefined ? room.by.clear() : room.by.delete(session)
    if (room.by.size > 0) return
    ;[...room.tools.keys()].forEach(tool => this.finish(root, tool))
    ;[...room.agents].forEach(task => this.handBack(root, task))
    if (!room.isOn) return
    room.isOn = false
    clearTimeout(this.resting.get(root))
    const why = String(reason ?? '')
    const how = isOld ? 'old' : /limit|usage/.test(why) ? 'limit' : /stop|interrupt|cancel|abort/.test(why) ? 'cut' : /error|fail/.test(why) ? 'error' : 'done'
    this.isSeen(root) ? this.tell(root, { k: 'end', how }) : this.help(root, false)
  }
  /** It is at work as far as is known, though it says nothing itself yet: its machine may still be starting. */
  private expect(root: string): void {
    if (root === CHAT || this.rooms.has(root)) return
    this.begin(root, STARTING)
    this.unsure.set(root, this.now())
    this.waiting ??= setTimeout(() => this.giveUp(), COMES_BACK)
  }
  private handBack(root: string, task: string): void {
    if (this.room(root).agents.delete(task) && this.isSeen(root)) this.tell(root, { k: 'ended', task, how: 'completed' })
  }
  /** `goesOn` is for an agent whose call is over, or no longer on the list, while it is still at work. */
  private finish(root: string, tool: string, goesOn = false): void {
    const { tools, agents, since } = this.room(root)
    const name = tools.get(tool) ?? ''
    tools.delete(tool)
    since.delete(tool)
    if (goesOn) {
      agents.add(tool)
      if (this.isSeen(root)) this.tell(root, { k: 'left', task: tool, what: 'agent', tool })
    }
    // One that was told of already is no second letter.
    if (this.isSeen(root)) this.tell(root, { k: 'result', tool, isBad: isLetter(name) && !this.isNew(root, 'out') })
    if (root !== CHAT && name.endsWith('message_coordinator')) this.letter(CHAT, 'in')
  }
  private isNew(root: string, way: 'in' | 'out'): boolean {
    const isSame = this.now() - (this.letterAt.get(`${way} ${root}`) ?? Number.NEGATIVE_INFINITY) < SAME
    if (!isSame) this.letterAt.set(`${way} ${root}`, this.now())

    return !isSame
  }
  /** `to` is the thread it is for, which may have a helper to throw it to. */
  private letter(root: string, way: 'in' | 'out', to?: string): void {
    // Only someone who is at work can have written one.
    if (!this.isSeen(root) || (way === 'out' && !this.room(root).isOn) || !this.isNew(root, way)) return
    if (way === 'in') return this.tell(root, { k: 'letter' })
    const tool = `letter ${this.letters++}`
    this.tell(root, { k: 'tool', tool, name: 'SendMessage', ...(to !== undefined && { to }) })
    this.tell(root, { k: 'result', tool, isBad: false })
  }
  /** He writes, or has just written. If nothing else comes, he is back at his thoughts in a while. */
  private write(root: string): void {
    this.tell(root, { k: 'text' })
    clearTimeout(this.resting.get(root))
    this.resting.set(root, setTimeout(() => {
      if (this.room(root).isOn && this.isSeen(root)) this.tell(root, { k: 'thinking' })
    }, WRITES))
  }

  /**
   * Whoever isn't heard of again after the connection was gone has stopped meanwhile. For the chat and the open thread that
   * shows at once, and if it is wrong, the page's stop button puts it right. Nothing does that for a helper, so it stays longer.
   */
  open(): void {
    clearTimeout(this.waiting)
    for (const [root, { isOn }] of this.rooms) if (isOn && !this.unsure.has(root)) this.unsure.set(root, this.now())
    this.waiting = setTimeout(() => this.giveUp(), TOLD)
  }
  close(): void {
    this.open()
    clearTimeout(this.waiting)
    this.waiting = setTimeout(() => this.giveUp(), COMES_BACK)
  }
  private giveUp(): void {
    this.waiting = undefined
    for (const [root, since] of this.unsure) {
      if (!this.isSeen(root) && this.now() - since < FORGOTTEN) continue
      this.unsure.delete(root)
      this.end(root, undefined, true)
    }
    if (this.unsure.size > 0) this.waiting = setTimeout(() => this.giveUp(), COMES_BACK)
  }

  /** Whether it was a note of a project's at all. */
  hear(given: any): boolean {
    if (typeof given !== 'object' || given === null) return false
    this.look()
    if ('thread_root_id' in given && 'session_id' in given) {
      const root = textOf(given.thread_root_id) ?? CHAT
      const session = String(given.session_id)
      this.unsure.delete(root)
      this.room(root).by.delete(STARTING)
      if ('working' in given) given.working && given.clear !== true ? this.begin(root, session) : this.end(root, given.reason, false, session)
      else if ('tools' in given) this.hearTools(root, session, toolsOf(given.tools))
      else if ('text' in given) {
        this.begin(root, session)
        if (this.isSeen(root) && textOf(given.text) !== undefined) this.write(root)
      } else if ('model_started_at' in given) this.begin(root, session)

      return true
    }
    if ('body' in given && 'attachments' in given) {
      this.hearRow(given)
      return true
    }
    return 'channel_id' in given && 'read_state' in given
  }
  /** Each list takes the place of the last one. */
  private hearTools(root: string, session: string, listed: Tool[]): void {
    const { tools, past, since, agents, back } = this.room(root)
    const before = [...tools]
    const isNew = ({ id, isOver }: Tool): boolean => !isOver && !tools.has(id) && !past.has(id)
    const added = listed.filter(isNew)
    if (added.length > 0) this.begin(root, session)
    for (const { id, name } of added) {
      tools.set(id, name)
      since.set(id, this.now())
      if (this.isSeen(root)) this.tell(root, { k: 'tool', tool: id, name })
    }
    for (const [id, name] of before) {
      const now = listed.find(one => one.id === id)
      // Where the list keeps those that are over without saying so, the next one tells. An agent may go on beside others.
      const isPassed = added.length > 0 && now?.isAtIt !== true && !STARTS.test(name)
      const goesOn = STARTS.test(name) && (now === undefined || (now.isBad !== true && (now.took ?? this.now() - (since.get(id) ?? 0)) < LAUNCHED))
      if (now === undefined || now.isOver || isPassed) this.finish(root, id, goesOn)
      // Without an id of its own, a tool that is used again has the same one.
      if (now !== undefined && !tools.has(id)) past.add(id)
    }
    for (const { id, name } of listed) {
      if (!HANDS_BACK.test(name) || back.has(id)) continue
      back.add(id)
      // Which one it was is not said, so it is the one that has been at it longest.
      const [first] = agents
      if (first !== undefined) this.handBack(root, first)
    }
    for (const id of back) if (!listed.some(one => one.id === id)) back.delete(id)
    for (const id of past) if (!listed.some(one => one.id === id)) past.delete(id)
  }
  /**
   * Something was posted. Of a note about a message between threads, only which way it went is looked at, and whether it
   * was to or from another thread than the chat.
   */
  private hearRow({ body, created_at: at, id, thread_root_id, author_agent_id: author, thread_any_session_working: isWorking }: any): void {
    // The first message of a thread says how the thread is.
    if (isWorking === false && this.unsure.delete(String(id))) this.end(String(id), undefined, true)
    if (typeof body !== 'string' || !(this.now() - Date.parse(at) < PAST)) return
    const given = textOf(thread_root_id) ?? CHAT
    const root = given === id ? CHAT : given
    if (!body.startsWith('{')) {
      if (textOf(author) !== undefined && this.isSeen(root) && this.room(root).isOn) this.write(root)
      return
    }
    let note: any
    try {
      note = JSON.parse(body)
    } catch {
      return
    }
    // One that was moved here from elsewhere has nothing to do yet.
    if (note?.kind === 'thread_started' && note.standalone !== true) this.expect(textOf(note.thread_root_id) ?? CHAT)
    if (note?.kind !== 'activity' || note.tool !== 'send_message') return
    const isIn = note.direction === 'received'
    if (!isIn && note.direction !== 'sent') return
    // The thread that it is in has it this way round, and the chat, if that is the other end, the other way.
    this.letter(root, isIn ? 'in' : 'out')
    if (root === CHAT || note.peer_thread_id !== undefined || note.link_thread_id !== undefined) return
    isIn ? this.letter(CHAT, 'out', root) : this.letter(CHAT, 'in')
  }
}
