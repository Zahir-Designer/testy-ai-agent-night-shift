// Loaded in the head, before the page is drawn, so the page never flashes the wrong theme.
// It follows the computer until the person chooses; the choice is then remembered in this browser.
// A plain script, not a module, because it must run at once. It offers window.testyTheme to the theme button.
{
  const KEY = 'testy-theme'
  const media = window.matchMedia('(prefers-color-scheme: dark)')

  const remembered = () => {
    try {
      const value = localStorage.getItem(KEY)
      return value === 'dark' || value === 'light' ? value : null
    } catch {
      return null
    }
  }

  let chosen = remembered()
  const isDark = () => (chosen ?? (media.matches ? 'dark' : 'light')) === 'dark'

  const apply = () => {
    document.documentElement.classList.toggle('dark', isDark())
    window.dispatchEvent(new Event('testy-theme'))
  }

  const choose = name => {
    chosen = name
    try {
      localStorage.setItem(KEY, name)
    } catch {
      // The browser keeps no storage (private window): the choice lasts until the page closes.
    }
    apply()
  }

  media.addEventListener('change', () => {
    if (chosen === null) apply()
  })
  window.testyTheme = { isDark, choose }
  apply()
}
