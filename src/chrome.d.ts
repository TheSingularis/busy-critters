/** The few extension APIs in use. Firefox and Safari offer them under this name as well. */
declare const chrome: {
  /** Without an id, or not there at all, once the extension is gone. */
  runtime?: { id?: string; getManifest(): { version: string } }
  storage: {
    local: { get(keys: readonly string[] | Record<string, unknown>): Promise<Record<string, unknown>>; set(items: Record<string, unknown>): Promise<void> }
    onChanged: { addListener(heard: (changes: Record<string, { newValue?: unknown }>) => void): void }
  }
}
