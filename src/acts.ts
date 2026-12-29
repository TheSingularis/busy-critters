/** What to act out for a tool, by its name alone. */
import type { Act } from 'upstream-types'
import { actForTool } from 'upstream/acts'

/** A connector's tool without the connector's name in front, which would say the wrong thing: `Todoist__add-tasks` is no list. */
const ownName = (tool: string): string => tool.replace(/^mcp__.+?__(?=.)/, '')

/** Tools that write to another thread or session, or start one. A letter goes out once they are done. */
const LETTERS = /^(SendMessage|send_message|mcp__.*__(message_thread|message_coordinator|start_thread|start_session|create_session)|mcp__(claude-code-remote|ccd_session_mgmt)__send_message)$/
export const isLetter = (tool: string): boolean => LETTERS.test(tool)

/** He waits for an answer from whoever is at the keyboard. */
const ASKS = /^(AskUserQuestion|ExitPlanMode)$|^ask_user/
/** Over in a moment, with nothing in it worth acting out. */
const QUIET = /^(Todo|Team(Create|Delete)|ProposeGoal|WaitForMcp|McpTask|(Enter|Exit)Worktree|end_conversation|no_reply_needed|(un)?react$|rename_|close_decision|mark_|set_(thread|session|effort)_|switch_model|suggest_|Suggest|recommend_|show_helpline|update_progress|connect_device|request_access|SetStatus$)/

/** By the tool's own name, where upstream's rules (made for Claude Code on a computer) would show something else. The first that fits counts. */
const HERE: readonly (readonly [RegExp, Act])[] = [
  [/image_search|extended_search|^search_web$|^fetch_url$|weather_forecast/, 'web'],
  [/^delegate_task$/, 'team'],
  [/^(bash|code_execution|REPL$)|bash_code/, 'command'],
  // Words for someone to read.
  [/(send|draft|compose|post|reply|edit)_?(email|message|mail|widget|comment)|message_compose|^(PushNotification|ReportFindings|SendUserFile|CodeHost|request_decision|add-comments|SubagentHandback)$/, 'reply'],
  [/^(recent_chats|TaskOutput|Projects|guide|read_me|topic|user-info|health)$|(^|[-_])(info|overview|usage|status)$/, 'read'],
  [/^(artifacts?|Artifact|repl|present_files|propose_skills)$|str_replace|text_editor|_display|user_edits/, 'code'],
]
/** Only for a tool that upstream has no idea of, as it takes all of those for commands. */
const CHANGES = /(^|[-_])(add|append|apply|archive|batch|clear|copy|create|delete|edit|insert|manage|move|remove|rename|reorder|reschedule|save|set|trash|update|upload|write|complete)([-_]|$)/
/** These have a terminal of their own, whatever else their names say. */
const COMMANDS = /trigger|session|environment|repo$|_pr_|playback|pipeline/

/** `undefined` is to carry on as he was. */
export const actFor = (tool: string): Act | undefined => {
  if (isLetter(tool)) return 'reply'
  const own = ownName(tool)
  if (ASKS.test(own)) return 'pause'
  if (QUIET.test(own)) return undefined
  const here = HERE.find(([name]) => name.test(own))?.[1]
  if (here !== undefined) return here
  const act = actForTool(tool)

  return act === 'command' && CHANGES.test(own) && !COMMANDS.test(own) ? 'code' : act
}

/** For what the page says is going on, such as `Running a command`. The first that fits counts. */
const WORDS: readonly (readonly [RegExp, Act])[] = [
  [/^(thinking|pondering|planning)\b/i, 'think'],
  [/^\w+ (an?|the|\d+) (sub)?agents?\b/i, 'team'],
  [/\b(web|internet|sites?|websites?|browser|pages?)\b/i, 'web'],
  [/\b(commands?|code|scripts?|terminal|tests?)\b/i, 'command'],
  [/^(writing|editing|creating|updating|building|making|saving)\b/i, 'code'],
  [/^(reading|searching|looking|finding|loading|fetching|checking|viewing|listing)\b/i, 'read'],
  [/^(sending|messaging|replying|responding|drafting)\b/i, 'reply'],
  [/^(running|using|calling)\b/i, 'command'],
  // A lone word such as `Musing…` is one of many for the same thing.
  [/^\w+\W*$/, 'think'],
]
/** What is over, such as `Searched the web, ran a command`, is no act. */
export const actIn = (words: string): Act | undefined => {
  const said = words.replace(/^\W+/, '')
  if (/\bthinking\W*$/i.test(said)) return 'think'

  return /^\w+ing\b/i.test(said) ? WORDS.find(([kind]) => kind.test(said))?.[1] : undefined
}

const PAST: readonly (readonly [RegExp, Act])[] = [
  [/\b(web|internet|sites?|websites?|browser|pages?)\b/i, 'web'],
  [/\b(commands?|code|scripts?|terminal|tests?)\b/i, 'command'],
  [/^(wrote|edited|created|updated|built|made|saved)\b/i, 'code'],
  [/^(read|searched|looked|found|loaded|fetched|checked|viewed|listed)\b/i, 'read'],
]
/** What the page says is over, such as `Searched the web, ran a command`: the acts in it, as they stand there. */
export const overIn = (words: string): Act[] => (actIn(words) !== undefined ? [] : words.split(/,\s*|\s+and\s+/).flatMap(one => PAST.find(([kind]) => kind.test(one.trim()))?.[1] ?? []))
