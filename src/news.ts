/**
 * What `tap.ts` reports. Never any words: only that something began or ended, the names of tools, and who a message is for.
 * `isBeside` is for what goes on in a thread that is open beside its project's chat.
 */
export type News = Kind & { isBeside?: true }
type Kind =
  /** `isLong` is for a thread, whose stream goes on from one answer to the next and says itself when each is over. */
  | { k: 'start'; id: number; isLong?: boolean }
  | { k: 'thinking'; id: number }
  | { k: 'text'; id: number }
  /** `named` is what an agent goes by, and `to` whom a message is for. */
  | { k: 'tool'; id: number; tool: string; name: string; named?: string; to?: string }
  | { k: 'result'; id: number; tool: string; isBad: boolean }
  /** Claude waits for the person, can't get through, or has to wait for more usage. */
  | { k: 'wait' | 'stuck' | 'limit'; id: number }
  /** A message from another thread. */
  | { k: 'letter'; id: number }
  | { k: 'compact'; id: number }
  | { k: 'compacted'; id: number; isGood: boolean }
  /** Something that goes on in the background. An agent's `tool` is the call that started it. */
  | { k: 'left'; id: number; task: string; what: 'shell' | 'agent'; tool?: string }
  | { k: 'ended'; id: number; task: string; how: 'completed' | 'failed' | 'stopped' }
  /** `old` is one that was over long before the page heard of it. */
  | { k: 'end'; id: number; how: 'done' | 'cut' | 'error' | 'limit' | 'offline' | 'old' }

/** One event of an answer as the Claude API streams it, by its type alone. */
export const newsOf = (id: number, event: any): News | undefined => (event?.type === 'content_block_start' ? newsOfBlock(id, event.content_block) : undefined)
export const newsOfBlock = (id: number, block: any): News | undefined => {
  const { type, id: tool, name, tool_use_id: of, is_error: isBad, input } = block ?? {}
  if (type === 'thinking' || type === 'redacted_thinking') return { k: 'thinking', id }
  if (type === 'text') return { k: 'text', id }
  if (typeof type !== 'string') return undefined
  if (type.endsWith('tool_result')) return { k: 'result', id, tool: String(of), isBad: isBad === true }
  if (!type.endsWith('tool_use')) return undefined
  const named = /^(Agent|Task)$/.test(name) && typeof input?.name === 'string' ? { named: input.name } : {}
  const to = name === 'SendMessage' && typeof input?.to === 'string' ? { to: input.to } : {}

  return { k: 'tool', id, tool: String(tool), name: String(name), ...named, ...to }
}
