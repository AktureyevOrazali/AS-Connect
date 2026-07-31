import { useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { authApi } from './api/auth'
import { useAuthStore } from './store/auth'
import { router } from './router'

function App() {
  const { setUser, setLoading } = useAuthStore()

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) {
      setLoading(false)
      return
    }

    authApi
      .me()
      .then((user) => setUser(user))
      .catch(() => {
        localStorage.removeItem('token')
        setUser(null)
      })
      .finally(() => setLoading(false))
  }, [setUser, setLoading])

  return <RouterProvider router={router} />
}

export default App
