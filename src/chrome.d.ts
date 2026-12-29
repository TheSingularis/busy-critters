/** The few extension APIs in use. Firefox and Safari offer them under this name as well. */
declare const chrome: {
  /** Without an id, or not there at all, once the extension is gone. */
  runtime?: { id?: string; getManifest(): { version: string }; onInstalled: { addListener(heard: () => void): void }; onStartup: { addListener(heard: () => void): void }; onMessage: { addListener(heard: (message: unknown, from: unknown, answer: (said: unknown) => void) => void): void } }
  permissions: {
    contains(what: { origins: string[] }): Promise<boolean>
    request(what: { origins: string[] }): Promise<boolean>
    remove(what: { origins: string[] }): Promise<boolean>
    onAdded: { addListener(heard: () => void): void }
    onRemoved: { addListener(heard: () => void): void }
  }
  scripting: {
    getRegisteredContentScripts(): Promise<{ id: string; matches?: string[] }[]>
    registerContentScripts(scripts: { id: string; matches: string[]; js: string[]; runAt: string; world?: string }[]): Promise<void>
    unregisterContentScripts(which: { ids: string[] }): Promise<void>
  }
  tabs: { query(which: { url: string | string[]; discarded: boolean; status: string }): Promise<{ id?: number; url?: string }[]>; sendMessage(tab: number, message: unknown): Promise<unknown> }
  storage: {
    local: { get(keys: readonly string[] | Record<string, unknown>): Promise<Record<string, unknown>>; set(items: Record<string, unknown>): Promise<void> }
    onChanged: { addListener(heard: (changes: Record<string, { newValue?: unknown }>) => void): void }
  }
}
