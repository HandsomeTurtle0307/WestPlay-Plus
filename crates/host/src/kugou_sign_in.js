// WestPlay, in KuGou Music's sign-in window (signin.rs): its home page, where signing in is a dialog that its
// own "登录" button opens. That button is pressed until the dialog first shows (the header's scripts bind its
// click after the element is in the page, so an early click is lost: `cmhead.min.js`); signed in or not is
// read from KuGou's account cookie (`kugouid`), as `kugou_music.js` does.
;(() => {
  if (location.hostname !== 'www.kugou.com' || window.top !== window) return
  const post = (message) => window.chrome?.webview?.postMessage(message)
  const signedIn = () =>
    /(?:^|;\s*)kugouid=(\d+)/.test(document.cookie) && !/(?:^|;\s*)kugouid=0(?:;|$)/.test(document.cookie)
  const loginDialog = () => document.getElementById('KgPopupLoginBox') || document.getElementById('loginIframe')
  // The dialog has shown: no more pressing (the player closes it, and it stays closed).
  let opened = false
  const look = () => {
    if (signedIn()) {
      post({ signedIn: true })
      return
    }
    if (!opened) {
      if (loginDialog()) {
        opened = true
      } else {
        const button = Array.from(document.querySelectorAll('a, button, span, div')).find(
          (element) => element.children.length === 0 && (element.textContent || '').trim() === '登录',
        )
        button?.click()
      }
    }
    setTimeout(look, 700)
  }
  look()
})()
