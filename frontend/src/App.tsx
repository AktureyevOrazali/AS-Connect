import { useEffect, useLayoutEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { authApi } from './api/auth'
import { useAuthStore } from './store/auth'
import { useThemeStore } from './store/theme'
import { router } from './router'

let sessionInitialization: Promise<void> | undefined

function initializeSession() {
  if (!sessionInitialization) {
    sessionInitialization = (async () => {
      const { setUser, setLoading } = useAuthStore.getState()
      const token = localStorage.getItem('token')
      try {
        if (token) {
          const user = await authApi.me()
          if (localStorage.getItem('token') === token) setUser(user)
        }
      } catch {
        if (localStorage.getItem('token') === token) useAuthStore.getState().logout()
      } finally {
        setLoading(false)
      }
    })()
  }
  return sessionInitialization
}

function App() {
  const { theme } = useThemeStore()

  useEffect(() => { void initializeSession() }, [])

  useEffect(() => {
    const synchronizeSession = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === 'token' || event.key === null)) {
        // Other tabs share the token: discard the previous user's UI and caches too.
        useAuthStore.getState().setLoading(true)
        window.location.reload()
      }
    }
    window.addEventListener('storage', synchronizeSession)
    return () => window.removeEventListener('storage', synchronizeSession)
  }, [])

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#191a1c' : '#f7f6f3')
    localStorage.setItem('azia-theme', theme)
  }, [theme])

  return <RouterProvider router={router} />
}

export default App
