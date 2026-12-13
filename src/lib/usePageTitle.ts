import { useEffect } from 'react'
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} — Epsilon VII` : 'Epsilon VII — The 7th Conquest'
  }, [title])
}
