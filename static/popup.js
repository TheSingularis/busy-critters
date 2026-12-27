const [on, size] = [document.getElementById('on'), document.getElementById('size')]
chrome.storage.local.get({ on: true, size: 'medium' }).then(kept => {
  on.checked = kept.on
  size.value = kept.size
})
on.addEventListener('change', () => chrome.storage.local.set({ on: on.checked }))
size.addEventListener('change', () => chrome.storage.local.set({ size: size.value }))
