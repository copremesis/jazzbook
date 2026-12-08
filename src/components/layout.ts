// Which panes are docked at the current window width.
//   xl  >= 1400px  sidebar, song list, chart and player side by side
//   lg  >= 1180px  song list, chart and player; the sidebar opens over them
//   md  >=  900px  song list and chart; the sidebar and the player open over them
//   sm  <   900px  phones and iPad portrait: the list or the chart, one at a time
// Docked panes the user hides or shows are remembered per size on this device; panes that
// open over the others close when the window changes size.
import { flushSync } from 'react-dom'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'

export type Tier = 'sm' | 'md' | 'lg' | 'xl'
type Pane = 'sidebar' | 'player'
type Saved = Partial<Record<Tier, Partial<Record<Pane, boolean>>>>

export const TIER_QUERIES: [Tier, string][] = [
  ['xl', '(min-width: 1400px)'],
  ['lg', '(min-width: 1180px)'],
  ['md', '(min-width: 900px)'],
]
const KEY = 'jazzbook.layout'

function currentTier(): Tier {
  for (const [t, q] of TIER_QUERIES) if (matchMedia(q).matches) return t
  return 'sm'
}

export function useTier(): Tier {
  const [tier, setTier] = useState(currentTier)
  useEffect(() => {
    const mqs = TIER_QUERIES.map(([, q]) => matchMedia(q))
    const h = () => setTier(currentTier())
    mqs.forEach((m) => m.addEventListener('change', h))
    return () => mqs.forEach((m) => m.removeEventListener('change', h))
  }, [])
  return tier
}

/** can the pane sit beside the chart at this size */
const dockable = (tier: Tier, pane: Pane) => (pane === 'sidebar' ? tier === 'xl' : tier === 'xl' || tier === 'lg')

function readSaved(): Saved {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved
  } catch {
    return {}
  }
}

export function useLayout() {
  const tier = useTier()
  const [saved, setSaved] = useState(readSaved)
  const [overlay, setOverlay] = useState<Pane | null>(null)
  useEffect(() => setOverlay(null), [tier])

  const docked = (pane: Pane) => dockable(tier, pane) && (saved[tier]?.[pane] ?? true)
  const toggle = useCallback(
    (pane: Pane) => {
      if (!dockable(tier, pane)) {
        setOverlay((o) => (o === pane ? null : pane))
        return
      }
      setOverlay(null)
      setSaved((s) => {
        const next = { ...s, [tier]: { ...s[tier], [pane]: !(s[tier]?.[pane] ?? true) } }
        try {
          localStorage.setItem(KEY, JSON.stringify(next))
        } catch {
          /* private mode */
        }
        return next
      })
    },
    [tier],
  )

  return {
    tier,
    wide: tier !== 'sm',
    sidebarDocked: docked('sidebar'),
    playerDocked: docked('player'),
    overlay,
    closeOverlay: useCallback(() => setOverlay(null), []),
    toggleSidebar: useCallback(() => toggle('sidebar'), [toggle]),
    togglePlayer: useCallback(() => toggle('player'), [toggle]),
  }
}

/**
 * A pane the user can widen or narrow by dragging the divider after it (Arrow keys on the focused
 * divider, double-click for the default). The width is remembered on this device; null = default.
 */
export function usePaneWidth(key: string, min: number, max: number, share = 1) {
  const storeKey = `jazzbook.width.${key}`
  const [width, setWidth] = useState<number | null>(() => {
    try {
      const n = Number(localStorage.getItem(storeKey))
      return n ? Math.min(max, Math.max(min, n)) : null
    } catch {
      return null // storage blocked
    }
  })
  const save = useCallback(
    (w: number | null) => {
      setWidth(w)
      try {
        if (w === null) localStorage.removeItem(storeKey)
        else localStorage.setItem(storeKey, String(Math.round(w)))
      } catch {
        /* private mode */
      }
    },
    [storeKey],
  )
  // as wide as the panes after the divider can give up (down to their own min-width), never past `max`
  const limit = (handle: HTMLElement, now: number) => {
    let room = 0
    for (let el = handle.nextElementSibling; el; el = el.nextElementSibling) {
      const cs = getComputedStyle(el)
      // fixed panes, and overlays, toasts and menus that sit outside the row, give nothing
      if ((cs.flexShrink === '0' && cs.flexGrow === '0') || cs.position === 'fixed' || cs.position === 'absolute') continue
      room += Math.max(0, el.getBoundingClientRect().width - (parseFloat(cs.minWidth) || 0))
    }
    // `share` of the row left after the fixed-width panes (the docked sidebar, the player)
    let free = handle.parentElement?.getBoundingClientRect().width ?? Infinity
    for (const el of handle.parentElement?.children ?? []) {
      if (el === handle.previousElementSibling || el.classList.contains('pane-resizer')) continue
      const cs = getComputedStyle(el)
      if (cs.flexShrink === '0' && cs.flexGrow === '0' && cs.position !== 'fixed' && cs.position !== 'absolute') free -= el.getBoundingClientRect().width
    }
    return Math.max(min, Math.min(max, now + room, free * share))
  }
  const clamp = (w: number, hi = max) => Math.min(hi, Math.max(min, w))
  const handle = {
    role: 'separator',
    'aria-orientation': 'vertical' as const,
    tabIndex: 0,
    title: 'Drag to resize, double-click to reset',
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      const pane = e.currentTarget.previousElementSibling as HTMLElement | null
      if (e.button !== 0 || !pane) return
      e.preventDefault()
      const x0 = e.clientX
      const w0 = pane.getBoundingClientRect().width
      const el = e.currentTarget
      const hi = limit(el, w0)
      el.setPointerCapture(e.pointerId)
      el.classList.add('dragging')
      document.body.classList.add('col-resizing')
      let w = w0
      // while dragging, only the pane's own style changes (no app re-render per move); state on release
      const css = pane.style.cssText
      const move = (ev: PointerEvent) => {
        w = clamp(w0 + ev.clientX - x0, hi)
        pane.style.flexGrow = '0'
        pane.style.flexBasis = 'auto'
        pane.style.maxWidth = 'none'
        pane.style.width = `${w}px`
      }
      const up = () => {
        el.removeEventListener('pointermove', move)
        el.removeEventListener('pointerup', up)
        el.removeEventListener('pointercancel', up)
        el.removeEventListener('lostpointercapture', up)
        el.classList.remove('dragging')
        document.body.classList.remove('col-resizing')
        // back to React's own style, then React's style for the new width in the same frame
        pane.style.cssText = css
        if (w !== w0) flushSync(() => save(w))
      }
      el.addEventListener('pointermove', move)
      el.addEventListener('pointerup', up)
      el.addEventListener('pointercancel', up)
      // the divider went away mid-drag (the window got too narrow to dock the pane)
      el.addEventListener('lostpointercapture', up)
    },
    onDoubleClick: () => save(null),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      // the app's own arrow shortcuts (previous and next song) stay out of it
      e.preventDefault()
      e.stopPropagation()
      const pane = e.currentTarget.previousElementSibling as HTMLElement | null
      if (!pane) return
      // step from what shows, not from a saved width the window can't fit
      const now = pane.getBoundingClientRect().width
      save(clamp(now + (e.key === 'ArrowRight' ? 16 : -16), limit(e.currentTarget, now)))
    },
  }
  return { width, handle }
}

// Places a popover at (x, y), then moves it so its measured box stays 12px inside the window.
// `alignRight`: x is where its right edge goes (under a toolbar button's right edge).
export function useOnScreen<T extends HTMLElement>(x: number, y: number, deps: unknown[] = [], alignRight = false) {
  const ref = useRef<T>(null)
  const [pos, setPos] = useState({ left: x, top: y })
  // measure again when the window changes size (a phone turned sideways with a menu open)
  const [size, setSize] = useState(0)
  useEffect(() => {
    const h = () => setSize((n) => n + 1)
    window.addEventListener('resize', h)
    return () => window.removeEventListener('resize', h)
  }, [])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const m = 12
    setPos({
      left: Math.max(m, Math.min(alignRight ? x - r.width : x, innerWidth - r.width - m)),
      top: Math.max(m, Math.min(y, innerHeight - r.height - m)),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, y, size, alignRight, ...deps])
  return [ref, pos] as const
}
