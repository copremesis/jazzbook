// Settings sections: optional account (sign in to sync) and backup/restore file.
import { useEffect, useState } from 'react'
import { getState, mergePrefs, setPrefs, setUser } from '../state/store'
import { openProfile, requestPersistentStorage, signIn, signOut, syncNow, useAccount } from '../sync/account'
import type { Backup } from '../sync/backup'
import './AccountSettings.css'

function ago(t: number, now: number) {
  const s = Math.max(0, Math.round((now - t) / 1000))
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Date(t).toLocaleDateString()
}

function Account() {
  const acc = useAccount()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(iv)
  }, [])

  if (acc.status !== 'on')
    return (
      <>
        <p className="muted">Optional. Sign in to keep your favorites, playlists, songs and edits in sync on all your devices. Everything works without an account.</p>
        <button className="btn wide" disabled={acc.status === 'loading'} onClick={() => void signIn()}>
          {acc.status === 'loading' ? 'Loading…' : 'Sign in to sync'}
        </button>
        {acc.error && <p className="account-error">{acc.error}</p>}
      </>
    )

  const status = acc.syncing ? 'Syncing…' : acc.error ? `Not synced: ${acc.error}` : acc.lastSync ? `Synced ${ago(acc.lastSync, now)}` : 'Waiting to sync'
  return (
    <>
      <div className="account-card">
        {acc.image ? <img src={acc.image} alt="" width={36} height={36} /> : <span className="account-avatar">{(acc.name || acc.email || '?')[0].toUpperCase()}</span>}
        <div>
          <b>{acc.name || acc.email}</b>
          {acc.name && acc.email && <small>{acc.email}</small>}
        </div>
        <button className="btn small" onClick={() => void openProfile()}>
          Manage
        </button>
      </div>
      <p className={`account-status${acc.error ? ' bad' : ''}`}>
        <span>{status}</span>
        <button className="link" disabled={acc.syncing} onClick={() => void syncNow()}>
          Sync now
        </button>
      </p>
      <button className="btn wide" onClick={() => void signOut()}>
        Sign out
      </button>
      <p className="muted small">Signing out keeps your data on this device.</p>
    </>
  )
}

const backup = () => import('../sync/backup')

function BackupSection({ onToast }: { onToast: (s: string) => void }) {
  const [picked, setPicked] = useState<{ b: Backup; songs: number; playlists: number; favorites: number } | null>(null)
  const restore = async (mode: 'merge' | 'replace') => {
    const { mergeBackup, replaceWithBackup } = await backup()
    const b = picked!.b
    setUser((u) => (mode === 'merge' ? mergeBackup(u, b.user) : replaceWithBackup(u, b.user)))
    if (mode === 'replace') setPrefs((p) => mergePrefs({ ...p, ...b.prefs }))
    requestPersistentStorage()
    setPicked(null)
    onToast(mode === 'merge' ? 'Backup merged in' : 'Backup restored')
  }
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
  return (
    <>
      <p className="muted">Save all your songs, edits, playlists, favorites and settings to a file, and restore them on any device. Works without an account.</p>
      <div className="two">
        <button
          className="btn"
          onClick={async () => {
            const { backupFileName, makeBackup } = await backup()
            const s = getState()
            const a = document.createElement('a')
            a.href = URL.createObjectURL(new Blob([makeBackup(s.user, s.prefs)], { type: 'application/json' }))
            a.download = backupFileName()
            a.click()
            setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
          }}
        >
          Back up my data
        </button>
        <label className="btn file">
          Restore from file…
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const { backupSummary, parseBackup } = await backup()
                const b = parseBackup(await f.text())
                setPicked({ b, ...backupSummary(b) })
              } catch (err) {
                onToast((err as Error).message)
              }
            }}
          />
        </label>
      </div>
      {picked && (
        <div className="restore-box" role="group" aria-label="Restore backup" ref={(el) => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}>
          <p>
            Backup{picked.b.exportedAt ? ` from ${new Date(picked.b.exportedAt).toLocaleDateString()}` : ''}: {plural(picked.songs, 'song')}, {plural(picked.playlists, 'playlist')}, {plural(picked.favorites, 'favorite')}.
          </p>
          <p className="muted small">Merge adds what's in the file and keeps everything already here. Replace makes this device match the file (and your account, if you're signed in).</p>
          <div className="restore-actions">
            <button className="btn primary" onClick={() => void restore('merge')}>
              Merge
            </button>
            <button className="btn danger" onClick={() => void restore('replace')}>
              Replace
            </button>
            <button className="btn" onClick={() => setPicked(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  )
}

export function AccountSettings({ onToast }: { onToast: (s: string) => void }) {
  return (
    <>
      <h4>Account and sync</h4>
      <Account />
      <hr />
      <h4>Backup</h4>
      <BackupSection onToast={onToast} />
    </>
  )
}
