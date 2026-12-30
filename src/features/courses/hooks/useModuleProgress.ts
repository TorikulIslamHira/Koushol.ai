import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/hooks/useAuth'
import type { ModuleProgressRow, QuizResult } from '@/types/database'

/** Reads a student's progress row for one module (quiz_score/completed_at), and submits quiz attempts. Grading, progress and unlocking all happen in submit_module_quiz() — students have no direct write access. */
export function useModuleProgress(moduleId: string | undefined) {
  const { session } = useAuth()
  const [progress, setProgress] = useState<ModuleProgressRow | null>(null)
  const [loading, setLoading] = useState(true)

  const refetch = useCallback(() => {
    if (!moduleId || !session) {
      setLoading(false)
      return
    }
    setLoading(true)
    supabase
      .from('module_progress')
      .select('*')
      .eq('module_id', moduleId)
      .eq('student_id', session.user.id)
      .maybeSingle()
      .then(
        ({ data }) => {
          setProgress((data as ModuleProgressRow) ?? null)
          setLoading(false)
        },
        () => setLoading(false),
      )
  }, [moduleId, session])

  useEffect(() => {
    refetch()
  }, [refetch])

  const submitAnswers = useCallback(
    async (answers: number[]): Promise<{ result: QuizResult | null; error: string | null }> => {
      if (!moduleId || !session) return { result: null, error: 'Not signed in' }
      try {
        const { data, error } = await supabase.rpc('submit_module_quiz', {
          p_module_id: moduleId,
          p_answers: answers,
        })
        if (error) return { result: null, error: error.message }
        refetch()
        return { result: data as QuizResult, error: null }
      } catch (err) {
        return {
          result: null,
          error: err instanceof Error ? err.message : 'Failed to submit quiz.',
        }
      }
    },
    [moduleId, session, refetch],
  )

  return { progress, loading, submitAnswers, refetch }
}
