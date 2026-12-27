/**
 * Follows one thread of a project or of Claude Code on the web. Its stream carries Claude Code's own messages, as the Agent
 * SDK describes them, in one of a few envelopes, and goes on from one answer to the next. No page access here.
 */
import { newsOf, newsOfBlock } from './news'
import type { News } from './news'

const KINDS = ['system', 'assistant', 'user', 'result', 'stream_event', 'tool_progress', 'rate_limit_event'] as const
/** Takes a message out of whatever it came in, or answers `undefined` if this is something else. */
export const unwrap = (given: any, depth = 0): any => {
  if (typeof given !== 'object' || given === null || depth > 3) return undefined
  const at = given.created_at ?? given.timestamp
  if (KINDS.includes(given.type)) {
    // The API's own events have types as well, but none of these.
    if (given.type === 'stream_event' ? typeof given.event === 'object' : given.type !== 'assistant' || typeof given.message === 'object') return given
  }
  for (const kind of KINDS) {
    const { [kind]: inner } = given
    if (typeof inner === 'object' && inner !== null && ('uuid' in inner || 'internal_anthropic_catchall' in inner)) return { at, ...inner, ...inner.internal_anthropic_catchall, type: kind }
  }
  const inner = unwrap(given.payload ?? given.data ?? given.message, depth + 1)

  return inner && { at, ...inner }
}

/** How another thread's message begins. Only this much of it is looked at. */
const LETTER = /^\s*<(relay|coordinator-relay|cross-session-message)\b|^\s*<wake reason="spawn"/
const isLetter = ({ origin, message }: any): boolean => {
  if (origin?.kind === 'peer') return origin.senderTaskId === undefined
  if (/^(peer-send-message|projects-relay|session-inbox)$/.test(origin?.subkind)) return true
  const { content } = message ?? {}
  const text = Array.isArray(content) ? content.find(({ type }: any) => type === 'text')?.text : content

  return typeof text === 'string' && LETTER.test(text.slice(0, 200))
}
const whatIs = (type: unknown): 'shell' | 'agent' | undefined => (/bash|shell/.test(String(type)) ? 'shell' : /agent|workflow|teammate/.test(String(type)) ? 'agent' : undefined)
const ENDS: Readonly<Record<string, 'completed' | 'failed' | 'stopped'>> = { completed: 'completed', failed: 'failed', killed: 'stopped', stopped: 'stopped' }

/** Events older than this are the past, sent again to a page that has just been opened, in milliseconds. */
const PAST = 120_000
/** How long the note of how a task ended may take after it is off the list, and how long a stream may take to come back. */
const NOTED = 10_000
const COMES_BACK = 15_000
const REMEMBERED = 500

export class Thread {
  private isOn = false
  private isOut = false
  private tasks = new Map<string, { what: 'shell' | 'agent'; tool?: string; isLeft: boolean }>()
  private known = new Set<string>()
  /** The latest messages, since a page that connects again, or twice, is sent some of them again. */
  private heard = new Set<string>()
  private closing: ReturnType<typeof setTimeout> | undefined

  constructor(private id: number, private tell: (news: News) => void, private now: () => number = Date.now) {}

  private begin(isNew = false): void {
    if (this.isOn && !isNew) return
    this.isOn = true
    this.tell({ k: 'start', id: this.id, isLong: true })
  }
  private end(how: Extract<News, { k: 'end' }>['how']): void {
    if (!this.isOn) return
    this.isOn = this.isOut = false
    this.known.clear()
    this.tell({ k: 'end', id: this.id, how })
  }
  private leave(task: string, isLeft: boolean, what = this.tasks.get(task)?.what, tool = this.tasks.get(task)?.tool): void {
    const was = this.tasks.get(task)
    if (what === undefined) return
    this.tasks.set(task, { what, isLeft: isLeft || was?.isLeft === true, ...(tool !== undefined && { tool }) })
    if (isLeft && was?.isLeft !== true) this.tell({ k: 'left', id: this.id, task, what, ...(tool !== undefined && { tool }) })
  }
  private finish(task: string, how: 'completed' | 'failed' | 'stopped'): void {
    const was = this.tasks.get(task)
    this.tasks.delete(task)
    if (was?.isLeft === true) this.tell({ k: 'ended', id: this.id, task, how })
  }

  /** The connection is there, or gone. The page opens a new one by itself, so only a long silence ends an answer. */
  open(): void {
    clearTimeout(this.closing)
  }
  close(): void {
    clearTimeout(this.closing)
    this.closing = setTimeout(() => {
      this.end('cut')
      ;[...this.tasks.keys()].forEach(task => this.finish(task, 'stopped'))
    }, COMES_BACK)
  }

  /** Whether it was a message of a thread at all. */
  hear(given: unknown): boolean {
    const message = unwrap(given)
    if (message === undefined) return false
    clearTimeout(this.closing)
    if (typeof message.uuid === 'string') {
      if (this.heard.has(message.uuid)) return true
      this.heard.add(message.uuid)
      if (this.heard.size > REMEMBERED) this.heard.delete([...this.heard][0]!)
    }
    const { id, tell } = this
    const isPast = this.now() - Date.parse(message.at ?? message.created_at ?? message.timestamp) > PAST
    // What an agent does itself shows in its helper, not in him.
    if (typeof message.parent_tool_use_id === 'string') return true

    if (message.type === 'stream_event') {
      const news = newsOf(id, message.event)
      if (message.event?.type === 'message_start' || news !== undefined) this.begin()
      this.pass(news)
    } else if (message.type === 'assistant') {
      this.begin()
      for (const block of message.message?.content ?? []) this.pass(newsOfBlock(id, block))
    } else if (message.type === 'user') {
      const { content } = message.message ?? {}
      const results = Array.isArray(content) ? content.map(block => newsOfBlock(id, block)).filter(news => news?.k === 'result') : []
      if (results.length > 0) this.begin()
      results.forEach(news => this.pass(news))
      if (results.length === 0 && !isPast && isLetter(message)) tell({ k: 'letter', id })
    } else if (message.type === 'tool_progress') {
      // The page was opened while this was already running.
      if (!this.known.has(message.tool_use_id)) {
        this.begin()
        this.pass({ k: 'tool', id, tool: String(message.tool_use_id), name: String(message.tool_name) })
      }
    } else if (message.type === 'rate_limit_event') this.isOut = message.rate_limit_info?.status === 'rejected'
    else if (message.type === 'result') {
      const { subtype, is_error: isBad, terminal_reason: why, api_error_status: status } = message
      const isLimit = this.isOut || status === 429 || why === 'blocking_limit' || why === 'five_hour_line_reached'
      this.end(isPast ? 'old' : /^aborted/.test(why) ? 'cut' : isBad === true && isLimit ? 'limit' : subtype === 'success' ? (isBad === true ? 'error' : 'done') : status || /^(api|model)_error$/.test(why) ? 'error' : 'cut')
    } else this.hearSystem(message)

    return true
  }
  private pass(news: News | undefined): void {
    if (news === undefined) return
    if (news.k === 'tool') this.known.add(news.tool)
    this.tell(news)
  }
  private hearSystem(message: any): void {
    const { id, tell } = this
    const { subtype, status, task_id: task } = message
    if (subtype === 'status') {
      if (status === 'compacting') tell({ k: 'compact', id })
      else if (message.compact_result !== undefined) tell({ k: 'compacted', id, isGood: message.compact_result === 'success' })
      if (status === 'requesting') this.begin(true)
    } else if (subtype === 'compact_boundary') tell({ k: 'compacted', id, isGood: true })
    else if (subtype === 'api_retry') {
      if (message.usage_limit !== undefined) tell({ k: 'limit', id })
      // One failed try is often put right by the next.
      else if (message.attempt >= 2) tell({ k: 'stuck', id })
    } else if (subtype === 'session_state_changed') {
      if (message.state === 'requires_action') tell({ k: 'wait', id })
      else if (message.state === 'running') this.isOn ? tell({ k: 'thinking', id }) : this.begin()
      else if (message.state === 'idle') this.end('done')
    } else if (subtype === 'task_started') {
      // Those of an agent's own, and those that are only housekeeping, are not his.
      if (message.parent_task_id === undefined && message.ambient !== true && message.skip_transcript !== true) this.leave(task, message.is_backgrounded === true, whatIs(message.task_type), message.tool_use_id)
    } else if (subtype === 'task_updated') {
      const how = ENDS[message.patch?.status]
      if (message.patch?.is_backgrounded === true) this.leave(task, true)
      if (how !== undefined) this.finish(task, how)
    } else if (subtype === 'task_notification') this.finish(task, ENDS[status] ?? 'stopped')
    else if (subtype === 'background_tasks_changed' && Array.isArray(message.tasks)) {
      const listed = new Set<string>()
      for (const one of message.tasks) {
        listed.add(one.task_id)
        if (one.parent_task_id === undefined && one.ambient !== true) this.leave(one.task_id, true, whatIs(one.task_type))
      }
      // The note that says how one ended may only come after this.
      const gone = [...this.tasks].filter(([one, { isLeft }]) => isLeft && !listed.has(one)).map(([one]) => one)
      if (gone.length > 0) setTimeout(() => gone.forEach(one => this.finish(one, 'completed')), NOTED)
    }
  }
}
