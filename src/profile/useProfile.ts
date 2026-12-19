import { useEffect, useRef, useState } from 'react'
import { parseProfile } from './document.js'
import { blank, fromGuide, guideKey, toGuide, type Profile } from './guide'

const key = 'rbcc.current-profile.v2'
const api = '/api/v1/profile'
// The hosted app has no visitor accounts. Never send a cached profile to a shared file.
const browserOnly = import.meta.env.PROD
type Sync = 'loading' | 'saving' | 'saved' | 'offline' | 'memory'

function read(name: string) {
  try { return JSON.parse(localStorage.getItem(name) || 'null') }
  catch { return null }
}

function cache(profile: Profile | null, pending: boolean) {
  try {
    if (profile) localStorage.setItem(guideKey, JSON.stringify(toGuide(profile)))
    else localStorage.removeItem(guideKey)
    localStorage.setItem(key, JSON.stringify({ profile, pending }))
    return true
  } catch { return false }
}

async function request(method: 'GET' | 'PUT' | 'DELETE', profile?: Profile | null) {
  const res = await fetch(api, {
    method, cache: 'no-store', signal: AbortSignal.timeout(3500),
    ...(profile && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile) }),
  })
  if (!res.ok) throw Error('Profile service unavailable')
  const data = await res.json()
  if (data === null && method !== 'PUT') return null
  return parseProfile(data)
}

export function useProfile() {
  const [profile, setProfile] = useState(blank)
  const [sync, setSync] = useState<Sync>('loading')
  const [showGuide, setShowGuide] = useState(false)
  const pending = useRef<Profile | null | undefined>(undefined)
  const sequence = useRef(0)
  const queue = useRef(Promise.resolve())

  function present(data: Profile | null) {
    setProfile(data ?? blank())
    setShowGuide(!data)
  }

  function save(data: Profile | null) {
    present(data)
    if (browserOnly) {
      const saved = cache(data, false)
      pending.current = saved ? undefined : data
      setSync(saved ? 'saved' : 'memory')
      return
    }
    pending.current = data
    const id = ++sequence.current
    const cached = cache(data, true)
    setSync('saving')
    // A slow previous PUT must never overwrite a newer edit or a reset.
    queue.current = queue.current.then(async () => {
      try {
        await request(data ? 'PUT' : 'DELETE', data)
        if (sequence.current !== id) return
        // A reset can already have opened the next guest's draft.
        if (data) cache(data, false)
        else {
          try { localStorage.removeItem(key) } catch { /* the server was cleared */ }
        }
        pending.current = undefined
        setSync('saved')
      } catch {
        if (sequence.current === id) setSync(cached ? 'offline' : 'memory')
      }
    })
  }

  useEffect(() => {
    let active = true
    async function restore() {
      const snapshot = read(key)
      let local: Profile | null = null
      try { if (snapshot?.profile) local = parseProfile(snapshot.profile) }
      catch { /* A corrupted cache is not a request to delete server data. */ }
      const guide = fromGuide(read(guideKey))
      if (!snapshot && guide) {
        if (active) save(guide)
        return
      }
      if (browserOnly) {
        present(local)
        setSync('saved')
        return
      }
      if (snapshot?.pending && (local || snapshot.profile === null)) {
        if (active) save(local)
        return
      }
      try {
        const remote = await request('GET')
        if (!active) return
        if (remote) cache(remote, false)
        else if (local) cache(null, false)
        present(remote)
        setSync('saved')
      } catch {
        if (!active) return
        present(local)
        setSync('offline')
      }
    }
    // React StrictMode mounts twice during development.
    void Promise.resolve().then(() => { if (active) void restore() })
    return () => { active = false }
  }, [])

  function retry() {
    if (pending.current !== undefined) save(pending.current)
    else window.location.reload() // Retry a failed GET without replacing the saved document.
  }

  return { profile, sync, showGuide, save, retry }
}

// Edits to a demo use the same profile document, but never overwrite the personal API record.
export function useDemoProfiles() {
  const [profiles, setProfiles] = useState<Record<string, Profile>>(() => {
    const cached = read('canacross.demo-profiles.v1')
    const profiles: Record<string, Profile> = {}
    for (const [id, value] of Object.entries(cached ?? {})) {
      try { profiles[id] = parseProfile(value) } catch { /* Fall back to this persona's fixture. */ }
    }
    return profiles
  })
  function saveDemo(id: string, profile: Profile) {
    const next = { ...profiles, [id]: profile }
    setProfiles(next)
    try { localStorage.setItem('canacross.demo-profiles.v1', JSON.stringify(next)) } catch { /* Keep in memory. */ }
  }
  return { profiles, saveDemo }
}
