/** What is different for each browser engine. The versions are the first that run a content script in the page itself. */
/**
 * The other sites, each only asked for when someone turns it on in the settings. An Open WebUI may be at any address, so any
 * may be asked for. Never put these among the sites of the manifest's own content scripts: Firefox holds an update back until
 * people have agreed to a new site.
 */
const optional_host_permissions = ['https://chatgpt.com/*', 'https://gemini.google.com/*', 'https://grok.com/*', 'https://*/*', 'http://*/*']
export const TARGETS = {
  chromium: {
    background: { service_worker: 'background.js' },
    optional_host_permissions,
    minimum_chrome_version: '111',
    // Without this, Chromium doesn't tell the settings which tabs are claude.ai, so they can't ask for a reload.
    host_permissions: ['https://claude.ai/*'],
  },
  firefox: {
    background: { scripts: ['background.js'] },
    optional_host_permissions,
    browser_specific_settings: {
      // This is who the add-on is to Mozilla. Never change it after the first submission.
      gecko: { id: 'busy-critters@extension', strict_min_version: '140.0', data_collection_permissions: { required: ['none'] } },
      gecko_android: { strict_min_version: '142.0' },
    },
  },
  safari: { background: { service_worker: 'background.js' }, optional_host_permissions, browser_specific_settings: { safari: { strict_min_version: '18.0' } } },
}
