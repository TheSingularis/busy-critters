/** Turns what the page says Claude is doing into upstream's `Doing`, which is all the character knows. No page access here. */
import type { Act, Cut, Doing, OwnWork } from 'upstream-types'
import { actForTool } from 'upstream/acts'

/** What `tap.ts` reports. Never any text: only that something began or ended, and the names of tools. */
export type News =
  | { k: 'start'; id: number }
  | { k: 'thinking'; id: number }
  | { k: 'text'; id: number }
  | { k: 'tool'; id: number; tool: string; name: string }
  | { k: 'result'; id: number; tool: string; isBad: boolean }
  | { k: 'end'; id: number; how: 'done' | 'cut' | 'error' | 'limit' | 'offline' }

/** claude.ai's own tools, where upstream's rules (made for Claude Code) would show something else. */
const HERE: readonly (readonly [RegExp, Act])[] = [
  [/^(artifacts?|repl|str_replace|create_file|present_files)$/, 'code'],
  [/image_search|extended_search/, 'web'],
]
export const actFor = (tool: string): Act | undefined => HERE.find(([name]) => name.test(tool))?.[1] ?? actForTool(tool)

/** The stop button has to be there, or gone, this long before it counts, in milliseconds. */
const SURE = 1200
const KEPT = 24

export class Brain {
  private act: Act = 'idle'
  private task: OwnWork | null = null
  private computer = 0
  private born = 0
  private isAtDesk = false
  private open = new Set<number>()
  private running = new Map<string, Act>()
  private helpers = new Map<string, number>()
  private cut: { id: number; how: Cut }[] = []
  /** The page's own signs, for when there is no stream to follow, such as after a reload. */
  private isByPage = false
  private sawStop = false
  private changedAt = 0
  private wasBusy = false

  constructor(private tell: (doing: Doing) => void, private random: () => number = Math.random) {}

  now(): Doing {
    return { act: this.act, task: this.task, computer: this.computer, helpers: [...this.helpers.values()], born: this.born, ...(this.cut.length > 0 && { cut: [...this.cut] }) }
  }
  private show(act: Act): void {
    if (act === 'command' || act === 'reply' || act === 'code' || act === 'read' || act === 'web') this.task = act
    if (act !== 'ponder' && act !== 'idle' && act !== 'done' && act !== 'spent') this.isAtDesk = true
    this.act = act
    this.tell(this.now())
  }
  private think(): void {
    this.show([...this.running.values()].findLast(act => act !== 'team') ?? (this.helpers.size > 0 ? 'team' : this.isAtDesk ? 'think' : 'ponder'))
  }
  private begin(): void {
    // Another request right after the last one carries on with it, at the same computer.
    if (this.act === 'idle' || this.act === 'done' || this.act === 'pause' || this.act === 'lost' || this.act === 'spent') {
      this.computer = Math.floor(this.random() * 5)
      this.isAtDesk = false
    }
    this.think()
  }
  private finish(act: Act, how?: Cut): void {
    this.running.clear()
    if (how !== undefined) this.cut = [...this.cut, ...[...this.helpers.values()].map(id => ({ id, how }))].slice(-KEPT)
    this.helpers.clear()
    this.isByPage = this.sawStop = false
    this.show(act)
  }

  hear(news: News): void {
    if (news.k === 'start') {
      this.open.add(news.id)
      this.isByPage = this.sawStop = false
      return this.begin()
    }
    // One that was given up on may still have something to say.
    if (!this.open.has(news.id)) return
    if (news.k === 'thinking') this.think()
    else if (news.k === 'text') this.show('reply')
    else if (news.k === 'tool') {
      const act = actFor(news.name)
      if (act === undefined) return
      this.running.set(news.tool, act)
      if (act === 'team') this.helpers.set(news.tool, this.born++)
      this.show(act)
    } else if (news.k === 'result') {
      const helper = this.helpers.get(news.tool)
      if (helper !== undefined && news.isBad) this.cut = [...this.cut, { id: helper, how: 'failed' as const }].slice(-KEPT)
      this.helpers.delete(news.tool)
      this.running.delete(news.tool)
      this.think()
    } else {
      this.open.delete(news.id)
      if (this.open.size > 0) return
      if (news.how === 'done') this.finish('done')
      else if (news.how === 'cut') this.finish(this.isAtDesk ? 'pause' : 'idle', 'stopped')
      else this.finish(news.how === 'limit' ? 'spent' : 'lost', 'failed')
    }
  }

  /**
   * What the page itself shows, told every so often: whether there is a stop button, and whether an answer is being
   * written. Answers the streams that are to be let go of, because the page has stopped while they still run.
   */
  look(isBusy: boolean, isWriting: boolean, at: number): number[] {
    if (isBusy !== this.wasBusy) this.changedAt = at
    this.wasBusy = isBusy
    const isSure = at - this.changedAt >= SURE
    if (this.open.size > 0) {
      this.sawStop ||= isBusy
      if (isBusy || !this.sawStop || !isSure) return []
      const ids = [...this.open]
      this.open.clear()
      this.finish(this.isAtDesk ? 'pause' : 'idle', 'stopped')
      return ids
    }
    if (isBusy && isSure) {
      if (!this.isByPage) {
        this.isByPage = true
        this.begin()
      }
      if (isWriting && this.act !== 'reply') this.show('reply')
    } else if (!isBusy && this.isByPage) this.finish('done')
    return []
  }
}
