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
    meta.content = dark ? '#192326' : '#f2f2ec'
    document.querySelectorAll('.appearance select').forEach(el => {
      el.value = choice
      el.previousElementSibling.textContent = dark ? '深色' : '淺色'
    })
    document.querySelectorAll('.themeOptions button').forEach(el => {
      el.setAttribute('aria-pressed', String(el.dataset.mode === choice))
    })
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

  function choose(value) {
    choice = valid(value)
    apply()
    try { localStorage.setItem(key, choice) } catch {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    const header = document.querySelector('main header')
    if (header && document.querySelector('.deck .appearance')) {
      const group = document.createElement('div')
      group.className = 'themeOptions'
      group.setAttribute('role', 'group')
      group.setAttribute('aria-label', '外觀模式')
      for (const [mode, label, icon] of [
        ['light', '淺色模式', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'],
        ['dark', '深色模式', '<path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>'],
        ['auto', '跟隨系統', '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v3m-4 0h8"/>']
      ]) {
        const button = document.createElement('button')
        button.type = 'button'
        button.dataset.mode = mode
        button.title = label
        button.setAttribute('aria-label', label)
        button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icon + '</svg>'
        button.onclick = () => choose(mode)
        group.append(button)
      }
      header.append(group)
    }
    for (const slot of document.querySelectorAll('.appearance')) {
      slot.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
        <g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g>
        <path class="moon" d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>
      </svg><span>外觀</span>
      <select aria-label="外觀模式"><option value="auto">跟隨系統</option><option value="light">淺色模式</option><option value="dark">深色模式</option></select>`
      const select = slot.querySelector('select')
      select.addEventListener('change', () => choose(select.value))
    }
    apply()
  })
})()
