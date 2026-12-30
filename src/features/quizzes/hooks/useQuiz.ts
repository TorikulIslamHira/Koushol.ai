import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { QuizRow } from '@/types/database'

/** Fetches a module's full quiz row, including the answer key, for the teacher editor. RLS returns it to the owning teacher/admin only; students use useModuleQuiz. */
export function useQuiz(moduleId: string | undefined) {
  const [quiz, setQuiz] = useState<QuizRow | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!moduleId) {
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    supabase
      .from('quizzes')
      .select('*')
      .eq('module_id', moduleId)
      .maybeSingle()
      .then(
        ({ data }) => {
          if (cancelled) return
          setQuiz((data as QuizRow) ?? null)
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
