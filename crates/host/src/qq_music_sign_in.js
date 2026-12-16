// WestPlay, in QQ Music's sign-in window (signin.rs): its own login page, where the QR code is, and the page it
// goes to once signed in. Signed in or not is read from the page's own `uin` cookie, as `qq_music.js` does
// ('0' or none is signed out); nothing of the account is read beyond that.
;(() => {
  if (location.hostname !== 'y.qq.com' || window.top !== window) return
  const post = (message) => window.chrome?.webview?.postMessage(message)
  const cookie = (name) => {
    const found = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`))
    return found ? decodeURIComponent(found[1]) : ''
  }
  const look = () => {
    const uin = cookie('uin').replace(/^o/, '') || '0'
    if (uin !== '0') {
      post({ signedIn: true })
      return
    }
    setTimeout(look, 500)
  }
  look()
})()
