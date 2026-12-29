/**
 * Follows an Open WebUI, someone's own server. Its page has one socket.io connection for all of its chats. The names come from
 * the source code of version 0.14.3, and from a server that ran here. No page access here.
 */
import { Chats } from './chats'
import type { News } from './news'

/** A message of socket.io with an event in it. One that wants an answer has a number as well. */
const EVENT = /^42\d*(?=\[)/
/** After the connection is back, how long the page may hear nothing of an answer before that is taken to be over, in milliseconds. */
const COMES_BACK = 15_000
const CHILDREN = /\/api\/v1\/chats\/([^/]+)\/children$/
const COMPACTS = 'open_webui:context_compaction'

export class WebUI {
  private chats: Chats
  private waiting: ReturnType<typeof setTimeout> | undefined
  private unsure = new Set<string>()

  constructor(id: number, send: (news: News) => void, isShown: (chat: string) => boolean) {
    this.chats = new Chats(id, send, isShown)
  }
  look(): void {
    this.chats.look()
  }
  /** The page says that it is connecting again. Then it gets what it has missed, or the answer was over meanwhile. */
  close(): void {
    clearTimeout(this.waiting)
    for (const chat of this.chats.on()) {
      this.unsure.add(chat)
      this.chats.does(chat, 'stuck')
    }
  }
  open(): void {
    clearTimeout(this.waiting)
    this.waiting = setTimeout(() => {
      this.unsure.forEach(chat => this.chats.end(chat, 'old'))
      this.unsure.clear()
    }, COMES_BACK)
  }
  /** One message of the connection, as it came. */
  hear(message: string): boolean {
    if (!EVENT.test(message)) return false
    let given: any
    try {
      given = JSON.parse(message.replace(EVENT, ''))
    } catch {
      return false
    }
    const [name, event] = given
    const { type, data } = event?.data ?? {}
    // What others do in a chat that is shared is not his.
    if (name !== 'events' || typeof event?.chat_id !== 'string' || typeof type !== 'string' || event.shared === true) return false
    const { chat_id: chat } = event
    const { chats } = this
    if (this.unsure.delete(chat)) chats.does(chat, 'thinking')
    if (type === 'chat:active') this.hearActive(chat, data ?? {})
    else if (type === 'response:completion') this.hearPart(chat, data ?? {})
    else if (type === 'chat:completion') this.hearOutput(chat, data?.output)
    else if (/^request:(user_input|elicitation)$|^(confirmation|input)$/.test(type)) chats.does(chat, 'wait')
    else if (type === 'request:interaction:done') chats.does(chat, 'thinking')
    else if (type === 'chat:message:error') chats.end(chat, 'error')
    else if (type === 'chat:runs:cancel') chats.end(chat, 'cut')

    return true
  }
  /** The answer is over as well when it waits for a yes, or for the answer to a question. Then he goes on waiting. */
  private hearActive(chat: string, { active, pending_approval: waits }: any): void {
    if (waits === true) this.chats.does(chat, 'wait')
    else if (active === true) return this.chats.begin(chat, true)
    if (active !== true) this.chats.end(chat, waits === true ? 'cut' : 'done')
  }
  private hearPart(chat: string, { type, item }: any): void {
    const { chats } = this
    if (type === 'response.output_text.delta') return chats.does(chat, 'text')
    if (type === 'response.output_item.added') {
      if (item?.type === 'reasoning') chats.does(chat, 'thinking')
      else if (item?.type === 'message') chats.does(chat, 'text')
      else if (item?.type === 'function_call') chats.tool(chat, String(item.call_id ?? item.id), String(item.name))
      else if (item?.type === 'open_webui:code_interpreter') chats.tool(chat, String(item.id), 'execute_code')
    } else if (type === 'response.output_item.done') {
      if (item?.type === 'function_call_output') chats.result(chat, String(item.call_id))
      else if (item?.type === 'open_webui:code_interpreter') chats.result(chat, String(item.id))
    }
  }
  /** All that there is of the answer so far. Only this says that the conversation is being compacted. */
  private hearOutput(chat: string, output: unknown): void {
    const last = Array.isArray(output) ? output.at(-1) : undefined
    if (last?.type === COMPACTS) this.chats.does(chat, last.status === 'in_progress' ? 'compact' : 'thinking')
    // One that needs a yes first.
    else if (last?.type === 'function_call' && last.status === 'pending') this.chats.does(chat, 'wait')
  }
  /** What the page asks for every few seconds while something goes on in the background: the subagents and commands of a chat. */
  hearChildren(path: string, given: unknown): void {
    const chat = CHILDREN.exec(path)?.[1]
    if (chat === undefined || !Array.isArray(given)) return
    const running = new Map<string, 'agent' | 'shell'>()
    for (const { id, type, status } of given) {
      if (/^(running|waiting)$/.test(status) && /^(subagent|process)$/.test(type)) running.set(String(id), type === 'subagent' ? 'agent' : 'shell')
    }
    running.forEach((what, task) => this.chats.leave(chat, task, what))
    for (const task of this.chats.left(chat)) if (!running.has(task)) this.chats.finish(chat, task)
  }
  static asksForChildren(path: string): boolean {
    return CHILDREN.test(path)
  }
}
