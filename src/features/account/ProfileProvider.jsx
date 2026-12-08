import { createContext, useContext, useEffect, useState } from 'react'
import { fetchProfile, profileErrorMessage, updateProfile } from './profileService'

const ProfileContext = createContext(null)

export function ProfileProvider({ userId, children }) {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [request, setRequest] = useState(0)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    fetchProfile(userId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setProfile(data) })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setError(profileErrorMessage(cause, '無法讀取個人資料，請檢查網路後重試。'))
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })

    return () => controller.abort()
  }, [userId, request])

  function retry() {
    setError('')
    setLoading(true)
    setRequest((previous) => previous + 1)
  }

  async function save(fields) {
    setSaving(true)
    try {
      setProfile(await updateProfile(userId, fields))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ProfileContext.Provider value={{ profile, loading, error, saving, retry, save }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile() {
  return useContext(ProfileContext)
}
