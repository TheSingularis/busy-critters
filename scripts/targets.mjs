/** What is different for each browser engine. The versions are the first that run a content script in the page itself. */
export const TARGETS = {
  chromium: { minimum_chrome_version: '111' },
  firefox: {
    browser_specific_settings: {
      // This is who the add-on is to Mozilla. Never change it after the first submission.
      gecko: { id: 'busy-critters@extension', strict_min_version: '140.0', data_collection_permissions: { required: ['none'] } },
      gecko_android: { strict_min_version: '142.0' },
    },
  },
  safari: { browser_specific_settings: { safari: { strict_min_version: '18.0' } } },
}
