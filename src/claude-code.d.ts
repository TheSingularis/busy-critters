/** The one type that the upstream modules in use take from Claude Code. */
export type ClientPointerEvent = { type: 'down' | 'up' | 'move'; button?: 'left' | 'right' | 'middle'; x: number; y: number; fine?: { x: number; y: number } }
export interface PluginState {}
