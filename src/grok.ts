/**
 * Follows grok.com. One WebSocket carries Grok's own chats, one event at a time, and another says what each Grok Bot is at.
 * The names come from a recording of the real page of 29 December 2026. Stopping, a lost connection and approvals were not in
 * it, so for those the page's stop button counts. No page access here.
 */
import { Chats } from './chats'
import type { News } from './news'

/** What a tool card has beside its tool. */
const NO_TOOL = /^(tool_usage_card_id|init_terminal_session)$/
/** After it says that nothing streams any more, the end of the answer may still be on its way, in milliseconds. */
const ENDS = 5000
const nameIn = (card: any): string | undefined => {
  const [kind, inner] = Object.entries<any>(card).find(([key]) => !NO_TOOL.test(key)) ?? []
  const own = inner?.tool_name ?? inner?.args?.tool_name

  return typeof own === 'string' ? own : kind
}

export class Grok {
  private chats: Chats
  /** The conversation of each session, as only the first events of a session name it. */
  private of = new Map<string, string>()
  private asked = new Set<string>()
  private ending = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(id: number, send: (news: News) => void, isShown: (chat: string) => boolean) {
    this.chats = new Chats(id, send, isShown)
  }
  look(): void {
    this.chats.look()
  }
  /** Whether it was an event of a chat at all. */
  hear(given: any): boolean {
    const event = given?.event
    if (typeof event?.type !== 'string') return false
    if (event.type === 'conversation.live.updated') {
      this.live(String(event.conversation_id), event.streaming === true)
      return true
    }
    const session = String(given.session_id)
    const named = event.conversation?.id ?? event.session?.x_grok?.conversation_id
    if (typeof named === 'string') this.of.set(session, named)
    const chat = this.of.get(session)
    if (chat === undefined) return true
    const { chats } = this
    if (event.type === 'response.created') {
      clearTimeout(this.ending.get(chat))
      this.asked.delete(chat)
      chats.begin(chat, false)
    } else if (event.type === 'response.chunk') this.chunk(chat, event.chunk ?? {})
    else if (event.type === 'response.done') {
      const status = event.response?.status
      // A question ends the answer. He goes on waiting at the desk, as he does when he was stopped.
      this.end(chat, this.asked.has(chat) || status === 'cancelled' ? 'cut' : status === 'failed' ? 'error' : 'done')
    } else if (event.type === 'task.backgrounded') chats.leave(chat, String(event.task_id), 'shell')
    else if (event.type === 'task.completed') chats.finish(chat, String(event.task_id), event.exit_code === 0 ? 'completed' : 'failed')

    return true
  }
  private end(chat: string, how: 'done' | 'cut' | 'error'): void {
    clearTimeout(this.ending.get(chat))
    this.ending.delete(chat)
    this.chats.end(chat, how)
  }
  private live(chat: string, isStreaming: boolean): void {
    clearTimeout(this.ending.get(chat))
    if (!isStreaming && this.chats.isOn(chat)) this.ending.set(chat, setTimeout(() => this.end(chat, 'cut'), ENDS))
  }
  private chunk(chat: string, { phase_marker: marker, text, tool_usage_card: card, tool_result: result, user_input_request: question }: any): void {
    const { chats } = this
    if (marker?.kind === 'KIND_THINKING_START') chats.does(chat, 'thinking')
    else if (marker?.kind === 'KIND_RESPONSE_START' || text?.channel === 'CHANNEL_ASSISTANT_RESPONSE') chats.does(chat, 'text')
    else if (question !== undefined) {
      if (chats.isOn(chat)) this.asked.add(chat)
      chats.does(chat, 'wait')
    } else if (card !== undefined) {
      const name = nameIn(card)
      if (name !== undefined) chats.tool(chat, String(card.tool_usage_card_id), name)
    } else if (result !== undefined) {
      const tool = String(result.tool_call_id)
      // If a result goes by another number than its card, it is that of the tool that has been running longest.
      const first = chats.running(chat).includes(tool) ? tool : chats.isPast(chat, tool) ? undefined : chats.running(chat)[0]
      if (first !== undefined) chats.result(chat, first)
    }
  }
}

/** Each bot is a chat of its own. While one is shown, the others that work are its helpers, as a project's threads are. */
export class Bots {
  private chats: Chats
  private at = new Map<string, string>()
  private known = new Set<string>()
  private working = new Set<string>()
  private count = 0

  constructor(id: number, send: (news: News) => void, private isShown: (bot: string) => boolean) {
    this.chats = new Chats(id, send, isShown)
  }
  look(): void {
    this.chats.look()
    this.help()
  }
  hear(given: any): boolean {
    const { params, result } = given ?? {}
    const one = params?.channel === 'agent-upserted' ? params.event?.agent : undefined
    // The page also asks for all of them at once, such as when it is opened.
    const all = one !== undefined ? [one] : Array.isArray(result) ? result : []
    for (const bot of all) if (typeof bot?.id === 'string' && typeof bot.isRunning === 'boolean') this.hearBot(bot)
    this.look()

    return given?.jsonrpc !== undefined
  }
  private hearBot({ id, isRunning, isComposingMessage, currentActivity: activity, awaitingUserResponse: waits }: any): void {
    const { chats } = this
    this.known.add(id)
    if (!isRunning) {
      this.working.delete(id)
      this.at.delete(id)
      return chats.end(id, waits ? 'cut' : 'done')
    }
    this.working.add(id)
    if (!chats.isOn(id)) chats.begin(id, true)
    const now = waits ? 'wait' : isComposingMessage === true ? 'text' : activity?.kind === 'tool' ? `tool ${activity.tool}` : 'thinking'
    // The same is said again and again.
    if (this.at.get(id) === now) return
    this.at.set(id, now)
    for (const tool of chats.running(id)) chats.result(id, tool)
    if (now === 'wait' || now === 'text' || now === 'thinking') chats.does(id, now)
    else chats.tool(id, `${id} ${this.count++}`, String(activity.tool))
  }
  private help(): void {
    const { chats, known, working } = this
    for (const bot of known) {
      if (!this.isShown(bot)) continue
      for (const other of working) if (other !== bot) chats.leave(bot, other, 'agent')
      for (const other of chats.left(bot)) if (!working.has(other)) chats.finish(bot, other)
    }
  }
}
