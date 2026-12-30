// Resolve before the first paint. Changing the theme never rebuilds the recorder.
(() => {
  const key = 'echo.appearance.v1'
  const system = window.matchMedia('(prefers-color-scheme: dark)')
  const meta = document.querySelector('meta[name="theme-color"]')
  const root = document.documentElement
  const valid = mode => mode === 'light' || mode === 'dark' ? mode : 'auto'
  let choice = 'auto'
  try { choice = valid(localStorage.getItem(key)) } catch {}

  function apply() {
    const dark = choice === 'auto' ? system.matches : choice === 'dark'
    root.dataset.theme = dark ? 'dark' : 'light'
    meta.content = dark ? '#171f26' : '#f2f2ed'
    document.querySelectorAll('.appearance select').forEach(el => { el.value = choice })
  }
  apply()
  if (system.addEventListener) system.addEventListener('change', apply)
  else system.addListener(apply)
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      choice = valid(event.newValue)
      apply()
    }
  })

  document.addEventListener('DOMContentLoaded', () => {
    for (const slot of document.querySelectorAll('.appearance')) {
      slot.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
        <g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g>
        <path class="moon" d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>
      </svg><span>外觀</span>
      <select aria-label="外觀模式"><option value="auto">跟隨系統</option><option value="light">淺色模式</option><option value="dark">深色模式</option></select>`
      const select = slot.querySelector('select')
      select.value = choice
      select.addEventListener('change', () => {
        choice = valid(select.value)
        apply()
        try { localStorage.setItem(key, choice) } catch {}
      })
    }
  })
})()
