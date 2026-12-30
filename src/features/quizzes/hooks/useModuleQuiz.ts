import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { PublicQuiz } from '@/types/database'

/** Fetches a module's quiz for a student, without the answer key. Teachers editing a quiz use useQuiz instead, which reads the full row. */
export function useModuleQuiz(moduleId: string | undefined) {
  const [quiz, setQuiz] = useState<PublicQuiz | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!moduleId) {
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    supabase.rpc('get_module_quiz', { p_module_id: moduleId }).then(
      ({ data, error }) => {
        if (cancelled) return
        if (error) console.error('Failed to load quiz', error)
        setQuiz((data as PublicQuiz) ?? null)
        setLoading(false)
      },
      () => {
        if (!cancelled) setLoading(false)
      },
    )
    return () => {
      cancelled = true
    }
  }, [moduleId])

  return { quiz, loading }
}
