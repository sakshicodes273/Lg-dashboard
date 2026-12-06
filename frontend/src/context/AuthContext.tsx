import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { apiRequest } from '../services/api'
import type { User } from '../types/auth'

interface AuthContextValue {
  user: User | null
  permissions: string[] | undefined
  updatePermissions: (permissions: string[]) => void
  organizationName: string
  loading: boolean
  signIn: (email: string, password: string) => Promise<User>
  signUp: (name: string, email: string, password: string, organizationName: string) => Promise<void>
  updateOrganizationName: (name: string) => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [permissions, setPermissions] = useState<string[] | undefined>()
  const [organizationName, setOrganizationName] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiRequest<{ user: User; organization: { name: string } | null; permissions: string[] }>('/auth/me')
      .then(({ user: currentUser, organization, permissions: currentPermissions }) => {
        setUser(currentUser)
        setPermissions(currentPermissions)
        setOrganizationName(organization?.name ?? '')
      })
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }, [])

  async function signIn(email: string, password: string) {
    const result = await apiRequest<{ user: User; organization: { name: string } | null; permissions: string[] }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    setUser(result.user)
    setPermissions(result.permissions)
    setOrganizationName(result.organization?.name ?? '')
    return result.user
  }

  async function signUp(name: string, email: string, password: string, orgName: string) {
    const result = await apiRequest<{ user: User; permissions: string[] }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, organizationName: orgName }),
    })
    setUser(result.user)
    setPermissions(result.permissions)
    setOrganizationName(orgName)
  }

  async function signOut() {
    await apiRequest<void>('/auth/logout', { method: 'POST' })
    setUser(null)
    setPermissions(undefined)
    setOrganizationName('')
  }

  function updateOrganizationName(name: string) {
    setOrganizationName(name)
  }

  function updatePermissions(nextPermissions: string[]) {
    setPermissions(nextPermissions)
  }

  return (
    <AuthContext.Provider value={{ user, permissions, updatePermissions, organizationName, loading, signIn, signUp, updateOrganizationName, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}