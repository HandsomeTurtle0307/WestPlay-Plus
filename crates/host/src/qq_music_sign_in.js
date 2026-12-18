// WestPlay, in QQ Music's sign-in window (signin.rs): its home page, where signing in is a dialog that its
// own "登录" link opens (QQ's login frame, the QR code in it). That link is pressed until the dialog first
// shows (the page's scripts bind its click after the element is in the page); signed in or not is read from
// the page's own `uin` cookie, as `qq_music.js` does ('0' or none is signed out); nothing of the account is
// read beyond that.
;(() => {
  if (location.hostname !== 'y.qq.com' || window.top !== window) return
  const post = (message) => window.chrome?.webview?.postMessage(message)
  const cookie = (name) => {
    const found = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`))
    return found ? decodeURIComponent(found[1]) : ''
  }
  const signedIn = () => (cookie('uin').replace(/^o/, '') || '0') !== '0'
  const loginDialog = () =>
    document.getElementById('ptlogin_iframe') ||
    document.querySelector('iframe[src*="ptlogin"], iframe[src*="xlogin"], .mod_login')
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
        const link =
          document.querySelector('a.top_login__link') ||
          Array.from(document.querySelectorAll('a, button, span, div')).find(
            (element) => element.children.length === 0 && (element.textContent || '').trim() === '登录',
          )
        link?.click()
      }
    }
    setTimeout(look, 700)
  }
  look()
})()
