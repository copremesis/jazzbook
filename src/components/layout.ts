// Which panes are docked at the current window width.
//   xl  >= 1400px  sidebar, song list, chart and player side by side
//   lg  >= 1180px  song list, chart and player; the sidebar opens over them
//   md  >=  900px  song list and chart; the sidebar and the player open over them
//   sm  <   900px  phones and iPad portrait: the list or the chart, one at a time
// Docked panes the user hides or shows are remembered per size on this device; panes that
// open over the others close when the window changes size.
import { useCallback, useEffect, useState } from 'react'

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
