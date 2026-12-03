import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'

/**
 * "Add Jazzbook to your Home Screen" guide for first visits on phones and tablets.
 * Browsers draw their own toolbars outside the page, so the arrow sits at the edge of
 * the page nearest the real Share / menu button for the detected browser and layout.
 */

const KEY = 'jazzbook.installHint'
// Showing the guide snoozes it for this long (so it never repeats in a visit, and comes back
// if the user closed it without acting); "Got it" and installing are final.
const SNOOZE_MS = 3 * 24 * 3600 * 1000
let open = false
let shownThisVisit = false // in case storage refuses writes

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// Chrome on Android fires this once it considers the site installable; keep it for our own button.
let deferred: BeforeInstallPromptEvent | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // hide Chrome's own install banner while our guide is up or still to come
    if (open || shouldAutoShow()) e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    try {
      localStorage.setItem(KEY, 'installed')
    } catch {
      /* private mode */
    }
    emit()
  })
}
function useDeferredPrompt() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => deferred,
  )
}

type Platform =
  | { os: 'ios'; browser: 'safari'; tablet: boolean; safari26: boolean }
  | { os: 'ios'; browser: 'chrome' | 'firefox' | 'edge' | 'inapp'; tablet: boolean }
  | { os: 'android'; browser: 'chrome' | 'samsung' | 'firefox' | 'inapp' | 'other'; tablet: boolean }
  | { os: 'desktop' }

const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|Snapchat|TikTok|musical_ly|Bytedance|LinkedInApp|Pinterest|WhatsApp/

function detectPlatform(ua = navigator.userAgent, touch = navigator.maxTouchPoints, w: Window = window): Platform {
  // iPadOS asks for desktop sites, so an iPad reports itself as a Mac with a touch screen
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)
  const ios = ipad || /iPhone|iPod/.test(ua)
  if (ios) {
    const tablet = ipad
    // Chrome and Edge on iOS inject __gCrWeb; on iPad they can send Safari's desktop user agent
    const gcr = '__gCrWeb' in w
    if (IN_APP.test(ua) || /GSA\/|DuckDuckGo|OPT\//.test(ua)) return { os: 'ios', browser: 'inapp', tablet }
    if (/EdgiOS/.test(ua)) return { os: 'ios', browser: 'edge', tablet }
    if (/CriOS/.test(ua) || gcr) return { os: 'ios', browser: 'chrome', tablet }
    if (/FxiOS/.test(ua) || '__firefox__' in w) return { os: 'ios', browser: 'firefox', tablet }
    if (!/Safari\//.test(ua))
      return { os: 'ios', browser: 'inapp', tablet }
    const v = /Version\/(\d+)/.exec(ua)
    return { os: 'ios', browser: 'safari', tablet, safari26: !!v && Number(v[1]) >= 26 }
  }
  // big Android tablets ask for desktop sites by default and then report a Linux desktop
  // (a touchscreen Linux laptop sends the same user agent, but its main pointer is a mouse or trackpad)
  const androidDesktop =
    /X11; Linux x86_64/.test(ua) && touch > 1 && /Chrome\//.test(ua) && (uaPlatform() === 'Android' || w.matchMedia('(pointer: coarse)').matches)
  if (/Android/.test(ua) || androidDesktop) {
    const tablet = androidDesktop || !/Mobile/.test(ua)
    if (IN_APP.test(ua) || /; wv\)/.test(ua)) return { os: 'android', browser: 'inapp', tablet }
    if (/SamsungBrowser/.test(ua)) return { os: 'android', browser: 'samsung', tablet }
    if (/Firefox/.test(ua)) return { os: 'android', browser: 'firefox', tablet }
    // Brave sends Chrome's user agent but keeps its menu in a bottom bar
    if (/EdgA|OPR|YaBrowser|UCBrowser|MiuiBrowser|HuaweiBrowser/.test(ua) || 'brave' in navigator) return { os: 'android', browser: 'other', tablet }
    if (/Chrome\//.test(ua)) return { os: 'android', browser: 'chrome', tablet }
    return { os: 'android', browser: 'other', tablet }
  }
  return { os: 'desktop' }
}

function uaPlatform(): string | undefined {
  return (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform
}

export function isStandalone() {
  return (
    matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** Whether there is a guide (or a native prompt) for this device at all. */
export function canInstall() {
  if (isStandalone()) return false
  return detectPlatform().os !== 'desktop' || !!deferred
}

/** First visit on a phone or tablet that is not already running the installed app. */
export function shouldAutoShow() {
  if (shownThisVisit) return false
  try {
    const v = localStorage.getItem(KEY)
    const later = /^later:(\d+)$/.exec(v ?? '')
    if (v && !(later && Date.now() - Number(later[1]) > SNOOZE_MS)) return false
  } catch {
    return false
  }
  return !isStandalone() && detectPlatform().os !== 'desktop'
}

/** Settings button text: phones and tablets have a Home Screen, desktops just install. */
export function installLabel() {
  return detectPlatform().os === 'desktop' ? 'Install Jazzbook as an app' : 'Add Jazzbook to your Home Screen'
}

function remember(v: string) {
  try {
    localStorage.setItem(KEY, v)
  } catch {
    /* private mode */
  }
}

/** Where the browser's button is: which screen edge, and how far across (CSS length). */
interface Spot {
  edge: 'top' | 'bottom'
  x: string
}
const right = (px: number) => `calc(100% - env(safe-area-inset-right) - ${px}px)`
const left = (px: number) => `calc(env(safe-area-inset-left) + ${px}px)`
interface Guide {
  spot: Spot | null
  steps: { icon: ReactNode; text: ReactNode }[]
  note?: ReactNode
}

function guideFor(p: Platform, landscape: boolean): Guide {
  if (p.os === 'ios') {
    if (p.browser === 'safari') {
      const add = { icon: <Icon.Add />, text: <>Scroll down and tap <b>Add to Home Screen</b></> }
      if (p.tablet)
        return {
          // iPad toolbar, right side: Share, New Tab, Tabs
          spot: { edge: 'top', x: right(112) },
          steps: [{ icon: <Icon.Share />, text: <>Tap <b>Share</b> at the top right, next to the address bar</> }, add, { icon: <Icon.Check />, text: <>Tap <b>Add</b> at the top right</> }],
          note: <>Compact tabs? Tap <Icon.PageMenu inline /> in the address bar, then <b>Share</b>.</>,
        }
      if (p.safari26)
        return {
          // Safari 26 defaults to the Compact layout: a bottom bar with Back, the address
          // (page menu icon at its left end, reload at its right) and Tabs. Measured on an
          // iPhone (402pt wide): the page menu icon is 114pt from the left edge.
          // Landscape moves the bar to the top and its layout is unverified, so no arrow there.
          spot: landscape ? null : { edge: 'bottom', x: left(114) },
          steps: [
            { icon: <Icon.PageMenu />, text: <>Tap <Icon.PageMenu inline /> on the left of the address bar</> },
            { icon: <Icon.Share />, text: <>Tap <b>Share</b></> },
            { icon: <Icon.Add />, text: <>Scroll down and tap <b>Add to Home Screen</b></> },
            { icon: <Icon.Check />, text: <>Keep <b>Open as Web App</b> on and tap <b>Add</b></> },
          ],
          note: <>See a <Icon.Share inline /> Share button in the toolbar? Tap that instead.</>,
        }
      return {
        // iOS 18 and older: Share is the middle of five toolbar buttons; in landscape it moves top right
        spot: landscape ? { edge: 'top', x: right(112) } : { edge: 'bottom', x: '50%' },
        steps: [
          { icon: <Icon.Share />, text: <>Tap <b>Share</b> {landscape ? 'at the top right' : 'in the middle of the bottom toolbar'}</> },
          add,
          { icon: <Icon.Check />, text: <>Tap <b>Add</b> at the top right</> },
        ],
        note: !landscape ? <>Don't see the toolbar? Scroll up a little or tap the bottom edge.</> : undefined,
      }
    }
    if (p.browser === 'chrome')
      return {
        // Share sits at the right end of the address bar (iPhone) or the toolbar (iPad)
        spot: landscape ? null : { edge: 'top', x: right(p.tablet ? 140 : 36) },
        steps: [
          { icon: <Icon.Share />, text: <>Tap <b>Share</b> on the right of the address bar</> },
          { icon: <Icon.Add />, text: <>Scroll down and tap <b>Add to Home Screen</b></> },
          { icon: <Icon.Check />, text: <>Tap <b>Add</b></> },
        ],
        note: p.tablet || landscape ? undefined : <>Address bar at the bottom? The Share button is in it, down there.</>,
      }
    if (p.browser === 'inapp')
      return {
        spot: null,
        steps: [
          { icon: <Icon.More />, text: <>Open this page in <b>Safari</b> (the app's ••• or compass button)</> },
          { icon: <Icon.Share />, text: <>In Safari, tap <b>Share</b></> },
          { icon: <Icon.Add />, text: <>Tap <b>Add to Home Screen</b></> },
        ],
      }
    return {
      spot: null,
      steps: [
        { icon: <Icon.More />, text: <>Open the browser menu and tap <b>Share</b></> },
        { icon: <Icon.Add />, text: <>Tap <b>Add to Home Screen</b></> },
      ],
      note: <>Easiest in Safari or Chrome.</>,
    }
  }
  if (p.os === 'android') {
    if (p.browser === 'inapp')
      return {
        spot: null,
        steps: [
          { icon: <Icon.Dots />, text: <>Tap the app's <b>⋮</b> menu and choose <b>Open in Chrome</b> (or <b>Open in browser</b>)</> },
          { icon: <Icon.Dots />, text: <>In Chrome, tap <b>⋮</b> at the top right</> },
          { icon: <Icon.Add />, text: <>Tap <b>Add to home screen</b> or <b>Install app</b></> },
        ],
      }
    if (p.browser === 'samsung')
      return {
        // phones have a bottom toolbar; tablets keep everything in the top bar
        spot: p.tablet ? { edge: 'top', x: right(22) } : landscape ? null : { edge: 'bottom', x: right(30) },
        steps: [
          { icon: <Icon.Menu />, text: landscape && !p.tablet ? <>Tap the <b>☰ menu</b></> : <>Tap the <b>☰ menu</b> at the {p.tablet ? 'top' : 'bottom'} right</> },
          { icon: <Icon.Add />, text: <>Tap <b>Add page to</b>, then <b>Home screen</b></> },
        ],
      }
    return {
      spot: p.browser === 'chrome' ? { edge: 'top', x: right(22) } : null,
      steps: [
        { icon: <Icon.Dots />, text: p.browser === 'chrome' ? <>Tap <b>⋮</b> at the top right</> : <>Open the browser menu <b>⋮</b></> },
        { icon: <Icon.Add />, text: <>Tap <b>Add to home screen</b> or <b>Install app</b></> },
        { icon: <Icon.Check />, text: <>Tap <b>Install</b></> },
      ],
      note: p.browser === 'chrome' && !p.tablet && !landscape ? <>Address bar at the bottom? The <b>⋮</b> button is down there.</> : undefined,
    }
  }
  return { spot: null, steps: [{ icon: <Icon.Add />, text: <>Click the <b>install</b> icon at the right of the address bar</> }] }
}

export function InstallHint({ onClose }: { onClose: () => void }) {
  const [detected] = useState(() => detectPlatform())
  const size = () => ({ landscape: matchMedia('(orientation: landscape)').matches, narrow: innerWidth < 600 })
  const [{ landscape, narrow }, setSize] = useState(size)
  const bip = useDeferredPrompt()
  useEffect(() => {
    const h = () => setSize(size())
    window.addEventListener('resize', h)
    return () => window.removeEventListener('resize', h)
  }, [])
  // an iPad in Slide Over or a narrow Split View gets the iPhone-style bottom bar
  const p = detected.os === 'ios' && detected.tablet && narrow ? { ...detected, tablet: false } : detected
  const card = useRef<HTMLDivElement>(null)
  // no value: Not now, tap outside, Escape; the snooze saved on open stands
  const close = (v?: string) => {
    if (v) remember(v)
    onClose()
  }
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    open = shownThisVisit = true
    try {
      if (!/^(done|installed)$/.test(localStorage.getItem(KEY) ?? '')) remember(`later:${Date.now()}`)
    } catch {
      /* private mode */
    }
    // move focus (and screen readers) into the guide; desktop focuses its main button instead
    if (detectPlatform().os !== 'desktop') card.current?.focus({ preventScroll: true })
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return closeRef.current()
      if (e.key !== 'Tab' || !card.current) return
      // keep Tab inside the guide
      const els = [...card.current.querySelectorAll<HTMLElement>('button')]
      if (!els.length) return
      const i = els.indexOf(document.activeElement as HTMLElement)
      const next = e.shiftKey ? (i <= 0 ? els.length - 1 : i - 1) : i === -1 || i === els.length - 1 ? 0 : i + 1
      e.preventDefault()
      els[next].focus()
    }
    window.addEventListener('keydown', k)
    return () => {
      open = false
      window.removeEventListener('keydown', k)
    }
  }, [])

  // phones in landscape move their toolbars to the top; tablets keep the toolbar at the top
  const g = guideFor(p, landscape && p.os !== 'desktop' && !p.tablet)
  const title = p.os === 'desktop' ? 'Install Jazzbook' : 'Add Jazzbook to your Home Screen'
  const spot = g.spot
  return (
    <div className={`install-backdrop${spot ? ' edge-' + spot.edge : ''}`} onClick={() => close()}>
      <div className="install-card" ref={card} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="install-head">
          <img src="/icon-180.png" alt="" width={44} height={44} />
          <div>
            <h3>{title}</h3>
            <p>Opens full screen like an app and plays offline.</p>
          </div>
        </div>
        <ol className="install-steps">
          {g.steps.map((s, i) => (
            <li key={i}>
              <span className="n">{i + 1}</span>
              <span className="ic">{s.icon}</span>
              <span className="tx">{s.text}</span>
            </li>
          ))}
        </ol>
        {g.note && <p className="install-note">{g.note}</p>}
        <div className="install-actions">
          <button className="btn" onClick={() => close()}>
            Not now
          </button>
          {bip ? (
            // Chrome can install directly; the steps above stay as the fallback
            <button
              className="btn primary"
              autoFocus={p.os === 'desktop'}
              onClick={async () => {
                try {
                  await bip.prompt()
                  const { outcome } = await bip.userChoice
                  // declining Chrome's own prompt is a clear no
                  close(outcome === 'accepted' ? 'installed' : 'done')
                } catch {
                  // the prompt can only be used once; the steps still work
                } finally {
                  deferred = null
                  emit()
                }
              }}
            >
              Install app
            </button>
          ) : (
            <button className="btn primary" autoFocus={p.os === 'desktop'} onClick={() => close('done')}>
              Got it
            </button>
          )}
        </div>
      </div>
      {spot && (
        <div className={`install-arrow ${spot.edge}`} style={{ ['--x' as string]: spot.x }} aria-hidden>
          <svg viewBox="0 0 40 56">
            <path d="M20 2v46M6 34l14 16 14-16" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}
    </div>
  )
}

const svg = (children: ReactNode, inline?: boolean) => (
  <svg className={inline ? 'inline-ic' : undefined} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
)
const Icon = {
  // iOS share: box with an arrow out of the top
  Share: ({ inline }: { inline?: boolean }) =>
    svg(
      <>
        <path d="M12 3v12M8 7l4-4 4 4" />
        <path d="M8.5 10H6v11h12V10h-2.5" />
      </>,
      inline,
    ),
  // Safari 26 page menu: three lines, shortest at the bottom
  PageMenu: ({ inline }: { inline?: boolean }) => svg(<path d="M5 7h14M5 12h14M5 17h9" />, inline),
  More: () =>
    svg(
      <>
        <circle cx="12" cy="12" r="9.5" />
        <circle cx="7.8" cy="12" r="0.9" fill="currentColor" />
        <circle cx="12" cy="12" r="0.9" fill="currentColor" />
        <circle cx="16.2" cy="12" r="0.9" fill="currentColor" />
      </>,
    ),
  Add: () =>
    svg(
      <>
        <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
        <path d="M12 8v8M8 12h8" />
      </>,
    ),
  Check: () => svg(<path d="M5 12.5l4.5 4.5L19 7.5" />),
  Dots: () =>
    svg(
      <>
        <circle cx="12" cy="5.5" r="1.3" fill="currentColor" />
        <circle cx="12" cy="12" r="1.3" fill="currentColor" />
        <circle cx="12" cy="18.5" r="1.3" fill="currentColor" />
      </>,
    ),
  Menu: () => svg(<path d="M4 7h16M4 12h16M4 17h16" />),
}
