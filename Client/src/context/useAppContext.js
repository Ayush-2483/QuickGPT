import { createContext, useContext } from 'react'

export const AppContext = createContext(null)
export const useAppContext = () => useContext(AppContext)

export async function api(path, data, options = {}) {
  const response = await fetch('/api' + path, {
    method: data ? 'POST' : 'GET',
    headers: data ? { 'Content-Type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined,
    ...options,
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    if (response.status === 401 && !path.startsWith('/auth')) window.dispatchEvent(new Event('session-expired'))
    throw Error(result?.error || 'QuickGPT is temporarily unavailable. Try again shortly.')
  }
  return result
}
