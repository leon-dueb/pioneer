// Sets the theme before the first paint so a light-theme user never sees a dark flash.
// Mirrors resolveThemeMode/resolveTheme in src/composables/themeState.ts.
;(function () {
  var mode = 'dark'
  try {
    var stored = localStorage.getItem('pioneer-theme')
    if (stored === 'light' || stored === 'system') mode = stored
  } catch {
    // Storage unavailable: keep the dark default.
  }
  if (mode === 'system') {
    mode = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  document.documentElement.setAttribute('data-theme', mode)
})()
