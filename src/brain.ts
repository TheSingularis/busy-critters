/** Turns what the page says Claude is doing into upstream's `Doing`, which is all the character knows. No page access here. */
import type { Act, Cut, Doing, Mail, OwnWork, Shell } from 'upstream-types'
import { actFor, isLetter } from './acts'
import type { News } from './news'

/** The stop button has to be there, or gone, this long before it counts, in milliseconds. */
const SURE = 1200
/** How long he goes on by the page alone, while what someone types hides whether Claude still works. */
const HIDDEN = 120_000
const KEPT = 24
const LETTERS_KEPT = 8
/** How long the page may say nothing of agents that it has shown, in milliseconds. */
const UNSEEN = 10_000
/** What the page says that Claude does may be over in no time. It is shown for this long, in milliseconds. */
const GLIMPSE = 2000
/** The page may list a thread as at work a little before or after the stream tells of it, in milliseconds. */
const LISTED = 3000
/** The id of a project's thread, as `project.ts` gives it to a helper. */
const THREAD = /^cmsg_/

export class Brain {
  private act: Act = 'idle'
  private task: OwnWork | null = null
  private computer = 0
  private born = 0
  private isAtDesk = false
  /** The streams with an answer going on, and whether each is a thread's. */
  private open = new Map<number, boolean>()
  private running = new Map<string, Act>()
  /** The agents at work, by the call that started each, and the number that each was given. */
  private helpers = new Map<string, number>()
  /** Every number by what the agent may be written to as: its call, its task and its name. */
  private numbers = new Map<string, number>()
  /** Agents and commands that go on in the background, by task. An agent has its call with it. */
  private left = new Map<string, string | undefined>()
  private shell: Shell | undefined
  private cut: { id: number; how: Cut }[] = []
  private mail: Mail[] = []
  /** Messages on their way out, by call, and whom each is for. */
  private sending = new Map<string, string | undefined>()
  private hasLetter = false
  private isCompacted: boolean | undefined
  /** The helpers that are only known from the page's own list of agents. */
  private sights: string[] = []
  /** The same for a project's threads, and since when the page has listed more than there are. */
  private crew: string[] = []
  private listedAt: number | undefined
  private sighted = 0
  private sightedAt = 0
  /** What the page itself says that Claude does. */
  private sight: Act | undefined
  /** What was shown of that in this answer, what the page last said was over, and what is shown now, and until when. */
  private shown = new Set<Act>()
  private wasOver: Act[] = []
  private glimpsed: { act: Act; until: number } | undefined
  /** The page's own signs, for when there is no stream to follow, such as after a reload. */
  private isByPage = false
  private sawStop = false
  /** How much is typed in the message box, when that last changed, and since when it has had the stop button's place. */
  private draft = 0
  private typedAt = Number.NEGATIVE_INFINITY
  private coveredAt: number | undefined
  private isBySight = false
  private changedAt = 0
  private at = 0
  private wasBusy = false

  constructor(private tell: (doing: Doing) => void, private random: () => number = Math.random) {}

  now(): Doing {
    const { act, task, computer, helpers, born, cut, mail, shell, isCompacted } = this

    return {
      act, task, computer, helpers: [...helpers.values()], born,
      ...(cut.length > 0 && { cut: [...cut] }),
      ...(mail.length > 0 && { mail: [...mail] }),
      ...(shell !== undefined && { shell }),
      ...(isCompacted !== undefined && { isCompacted }),
    }
  }
  private show(act: Act): void {
    if (act === 'command' || act === 'reply' || act === 'code' || act === 'read' || act === 'web') this.task = act
    if (act !== 'ponder' && act !== 'idle' && act !== 'done' && act !== 'spent' && act !== 'compact') this.isAtDesk = true
    this.act = act
    this.tell(this.now())
  }
  private think(): void {
    const acts = [...this.running.values()]
    this.show(acts.findLast(act => act !== 'team') ?? acts.at(-1) ?? (this.isByPage && this.sight !== 'think' ? this.sight : undefined) ?? (this.sights.length > 0 && this.sight === undefined ? 'team' : this.isAtDesk ? 'think' : 'ponder'))
  }
  private begin(): void {
    // Another request right after the last one carries on with it, at the same computer.
    if (this.helpers.size === 0 && ['idle', 'done', 'pause', 'lost', 'spent', 'compact'].includes(this.act)) {
      this.computer = Math.floor(this.random() * 5)
      this.isAtDesk = false
    }
    if (this.hasLetter) this.post('in')
    this.think()
  }
  private finish(act: Act, how?: Cut): void {
    this.running.clear()
    this.sending.clear()
    this.sights = []
    this.sight = undefined
    this.shown.clear()
    this.glimpsed = undefined
    // Those in the background go on without him.
    const goOn = new Set(this.left.values())
    for (const [call, id] of this.helpers) {
      if (goOn.has(call)) continue
      this.helpers.delete(call)
      if (how !== undefined) this.cutOff(id, how)
    }
    this.isByPage = this.sawStop = false
    // The stop button may take a moment to go as well.
    this.changedAt = this.at
    this.show(this.helpers.size > 0 && (act === 'done' || act === 'idle') ? 'team' : act)
  }
  private cutOff(id: number, how: Cut): void {
    this.cut = [...this.cut, { id, how }].slice(-KEPT)
  }
  private join(call: string, ...names: (string | undefined)[]): void {
    const id = this.helpers.get(call) ?? this.numbers.get(call) ?? this.born++
    this.helpers.set(call, id)
    for (const name of [call, ...names]) if (name !== undefined) this.numbers.set(name, id)
    this.cut = this.cut.filter(one => one.id !== id)
  }
  /** A message went out or came in. He sits down to it. */
  private post(way: Mail['way'], to?: number): void {
    this.hasLetter = false
    this.mail = [...this.mail, { id: (this.mail.at(-1)?.id ?? 0) + 1, way, ...(to !== undefined && { to }) }].slice(-LETTERS_KEPT)
    this.isAtDesk = true
  }

  hear(news: News): void {
    if (news.k === 'start') {
      const isKnown = this.open.has(news.id)
      this.open.set(news.id, news.isLong === true)
      this.isByPage = this.sawStop = false
      return isKnown ? this.think() : this.begin()
    }
    if (this.hearAnytime(news)) return
    // One that was given up on may still have something to say.
    if (!this.open.has(news.id)) return
    if (news.k === 'thinking') this.think()
    else if (news.k === 'text') {
      this.isBySight = false
      this.show('reply')
    }
    else if (news.k === 'wait') this.show('pause')
    else if (news.k === 'stuck') this.show('stuck')
    else if (news.k === 'limit') this.show('spent')
    else if (news.k === 'tool') {
      const act = actFor(news.name)
      if (isLetter(news.name)) this.sending.set(news.tool, news.to)
      if (act === undefined) return
      this.running.set(news.tool, act)
      if (act === 'team') this.join(news.tool, news.named)
      this.show(act)
    } else if (news.k === 'result') {
      if (this.sending.has(news.tool)) {
        const to = this.sending.get(news.tool)
        if (!news.isBad) this.post('out', to === undefined ? undefined : this.numbers.get(to))
        this.sending.delete(news.tool)
      }
      const helper = this.helpers.get(news.tool)
      if (helper !== undefined && news.isBad) this.cutOff(helper, 'failed')
      if (news.isBad || ![...this.left.values()].includes(news.tool)) this.helpers.delete(news.tool)
      this.running.delete(news.tool)
      this.think()
    } else if (news.k === 'end') {
      this.open.delete(news.id)
      if (this.open.size > 0) return
      if (news.how === 'done') this.finish('done')
      else if (news.how === 'old') this.finish('idle')
      else if (news.how === 'cut') this.finish(this.isAtDesk ? 'pause' : 'idle', 'stopped')
      else this.finish(news.how === 'limit' ? 'spent' : 'lost', 'failed')
    }
  }
  /** What may also happen between two answers. Says whether it was any of that. */
  private hearAnytime(news: News): boolean {
    const isAnswering = this.open.size > 0
    if (news.k === 'letter') {
      this.hasLetter = true
      if (!isAnswering) return true
      this.post('in')
      this.act === 'ponder' ? this.think() : this.tell(this.now())
    } else if (news.k === 'compact') {
      this.isCompacted = false
      this.show('compact')
    } else if (news.k === 'compacted') {
      this.isCompacted = news.isGood
      if (this.act !== 'compact') this.tell(this.now())
      else isAnswering ? this.think() : this.show('idle')
    } else if (news.k === 'left') {
      if (news.what === 'agent') {
        const call = news.tool ?? news.task
        this.left.set(news.task, call)
        this.join(call, news.task)
        if (!isAnswering && !this.isByPage) this.act = 'team'
      } else {
        this.left.set(news.task, undefined)
        this.shell = 'running'
      }
      this.show(this.act)
    } else if (news.k === 'ended') {
      if (!this.left.has(news.task)) return true
      const call = this.left.get(news.task)
      this.left.delete(news.task)
      if (call !== undefined) {
        const id = this.helpers.get(call)
        this.helpers.delete(call)
        if (id !== undefined && news.how !== 'completed') this.cutOff(id, news.how)
        // Nobody is left for him to keep an eye on.
        if (!isAnswering && this.act === 'team' && this.helpers.size === 0) this.act = 'idle'
        // Only the last command shows how it went.
      } else if (![...this.left.values()].includes(undefined)) this.shell = news.how
      this.tell(this.now())
    } else return false

    return true
  }

  /**
   * What the page itself shows: how many agents are at work, which only counts while no other helper is known of, and what
   * Claude does, which only counts while no stream is heard. The page may also only say it once it is `over`.
   */
  see(seen: number, said?: Act, over: Act[] = []): void {
    const { sights, helpers } = this
    const act = this.glimpse(said, over)
    if (seen > 0) this.sightedAt = this.at
    // Agents go on in the background while Claude writes, and the page says nothing of them until he is done.
    const count = seen === 0 && this.isByPage && this.at - this.sightedAt < UNSEEN ? sights.length : seen
    const isNew = act !== this.sight
    this.sight = act
    const wanted = helpers.size > sights.length + this.crew.length ? 0 : count
    if (wanted === sights.length) {
      if (isNew && this.isByPage && (act !== undefined || this.act !== 'reply')) this.think()
      return
    }
    while (sights.length < wanted) {
      const call = `sight ${this.sighted++}`
      sights.push(call)
      this.join(call)
    }
    for (const call of sights.splice(wanted)) helpers.delete(call)
    ;(act !== undefined || this.act !== 'reply') && (this.isByPage || (this.open.size > 0 && /^(think|ponder|team)$/.test(this.act))) ? this.think() : this.tell(this.now())
  }
  /** How many threads the page itself lists as at work. Those that the stream has told of are among them. */
  seeThreads(count: number, at: number): void {
    const { crew } = this
    const wanted = Math.max(0, count - [...this.left.keys()].filter(task => THREAD.test(task)).length)
    if (wanted <= crew.length) this.listedAt = undefined
    else this.listedAt ??= at
    if (this.listedAt !== undefined && at - this.listedAt >= LISTED) {
      while (crew.length < wanted) {
        const task = `listed ${this.sighted++}`
        crew.push(task)
        this.hear({ k: 'left', id: 0, task, what: 'agent' })
      }
    }
    for (const task of crew.splice(wanted)) this.hear({ k: 'ended', id: 0, task, how: 'completed' })
  }
  /** What to show of what the page says. Something short, or that was missed, gets its time. */
  private glimpse(said: Act | undefined, over: Act[]): Act | undefined {
    const { shown, wasOver, at } = this
    const isWork = (act: Act | undefined): act is Act => act !== undefined && !/^(think|team|reply)$/.test(act)
    const missed = this.isByPage ? over.find(act => !wasOver.includes(act) && !shown.has(act)) : undefined
    this.wasOver = over
    const next = isWork(said) ? said : missed
    if (next !== undefined) {
      if (next !== this.glimpsed?.act || missed !== undefined) this.glimpsed = { act: next, until: at + GLIMPSE }
      shown.add(next)
    }
    if (this.glimpsed !== undefined && at >= this.glimpsed.until && next === undefined) this.glimpsed = undefined

    return isWork(said) ? said : (this.glimpsed?.act ?? said)
  }
  /** Whether an answer is going on, as far as he knows. */
  isAtWork(): boolean {
    return this.open.size > 0 || this.isByPage
  }
  /**
   * What the page itself shows, told every so often: whether there is a stop button, and whether an answer is being
   * written, and how much is typed in the message box. Answers the streams that are to be let go of, because the page has stopped while they still run.
   */
  look(isBusy: boolean, isWriting: boolean, at: number, draft = 0): number[] {
    this.at = at
    if (isBusy !== this.wasBusy) this.changedAt = at
    this.wasBusy = isBusy
    if (draft !== this.draft) this.typedAt = at
    this.draft = draft
    const isSure = at - this.changedAt >= SURE
    // As someone types, the stop button makes way for another, though Claude goes on.
    if (isBusy || draft === 0) this.coveredAt = undefined
    else if (this.coveredAt === undefined && !isSure && this.typedAt >= this.changedAt - SURE) this.coveredAt = at
    const isCovered = this.coveredAt !== undefined
    if (this.open.size > 0) {
      // A thread says by itself when it is over.
      if ([...this.open.values()].includes(true)) {
        // Not every page is told what its own chat does, but its words can be seen.
        const isAtIt = this.running.size === 0
        if (isWriting && isAtIt && (this.act === 'think' || this.act === 'ponder')) {
          this.isBySight = true
          this.show('reply')
        } else if (!isWriting && this.isBySight) {
          this.isBySight = false
          if (isAtIt && this.act === 'reply') this.think()
        }
        return []
      }
      this.sawStop ||= isBusy
      if (isBusy || isCovered || !this.sawStop || !isSure) return []
      const ids = [...this.open.keys()]
      this.open.clear()
      this.finish(this.isAtDesk ? 'pause' : 'idle', 'stopped')
      return ids
    }
    if (isWriting && isCovered) this.coveredAt = at
    if ((isBusy && isSure) || (this.isByPage && isCovered && at - this.coveredAt! < HIDDEN)) {
      if (!this.isByPage) {
        this.isByPage = true
        this.begin()
      }
      // Where the page says what Claude does, that counts for more than words that come or a sign that they do.
      const isReply = this.sight === undefined ? isWriting : this.sight === 'reply'
      if (isReply !== (this.act === 'reply')) isReply ? this.show('reply') : this.think()
    } else if (!isBusy && this.isByPage && (draft === 0 || isSure)) this.finish('done')
    return []
  }
}
