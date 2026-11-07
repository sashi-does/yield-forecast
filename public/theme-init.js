// Apply the saved theme before first paint to avoid a flash.
// Kept as an external file: the production server's CSP (script-src 'self') blocks inline scripts.
try {
  var t = localStorage.getItem('agripulse.theme') || 'light'
  if (t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches))
    document.documentElement.classList.add('dark')
} catch (e) {}
