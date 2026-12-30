import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import { QUIZ_PASS_THRESHOLD } from '@/lib/constants'
import type { PublicQuiz, QuizResult } from '@/types/database'

/** Renders a module's quiz questions and shows the result. Grading happens in the database; this component never sees the answer key. */
export function QuizPlayer({
  quiz,
  onSubmit,
  submitting,
}: {
  quiz: PublicQuiz
  onSubmit: (answers: number[]) => Promise<{ result: QuizResult | null; error: string | null }>
  submitting: boolean
}) {
  const { t } = useTranslation()
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [result, setResult] = useState<QuizResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const allAnswered = quiz.questions.every((_, i) => answers[i] !== undefined)

  async function handleSubmit() {
    setError(null)
    const { result, error } = await onSubmit(quiz.questions.map((_, i) => answers[i]))
    setResult(result)
    setError(error)
  }

  return (
    <div className="flex flex-col gap-6">
      {quiz.questions.map((question, qIndex) => (
        <fieldset key={qIndex} className="flex flex-col gap-2">
          <legend className="font-medium text-brand-ink">{question.question}</legend>
          {question.options.map((option, oIndex) => (
            <label
              key={oIndex}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm transition-colors duration-150 hover:border-brand-green/50',
                answers[qIndex] === oIndex && 'border-brand-green bg-brand-green/5',
              )}
            >
              <input
                type="radio"
                name={`question-${qIndex}`}
                checked={answers[qIndex] === oIndex}
                onChange={() => setAnswers((prev) => ({ ...prev, [qIndex]: oIndex }))}
              />
              {option}
            </label>
          ))}
        </fieldset>
      ))}

      {result ? (
        <p
          className={cn(
            'flex items-center gap-2 font-medium',
            result.passed ? 'text-brand-green' : 'text-danger',
          )}
        >
          {result.passed ? (
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          ) : (
            <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          {result.passed
            ? t('quiz.passed', { score: result.score })
            : t('quiz.failed', { score: result.score, threshold: QUIZ_PASS_THRESHOLD })}
        </p>
      ) : (
        <Button onClick={handleSubmit} disabled={!allAnswered || submitting}>
          {submitting ? t('quiz.submitting') : t('quiz.submitQuiz')}
        </Button>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      {result && !result.passed && (
        <Button
          variant="ghost"
          onClick={() => {
            setAnswers({})
            setResult(null)
          }}
        >
          {t('quiz.retakeQuiz')}
        </Button>
      )}
    </div>
  )
}
