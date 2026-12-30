import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useEnrollment } from '@/features/enrollment/hooks/useEnrollment'
import type { ModuleRow, CourseRow } from '@/types/database'

/** Enroll CTA on the course detail page — prompts sign-in first if needed, otherwise creates the enrollment row. Free courses only until payments exist. `modules` lets "Continue learning" resolve unlocked_module_index (a position) to the actual module id the route needs. */
export function EnrollButton({ course, modules }: { course: CourseRow; modules: ModuleRow[] }) {
  const { session } = useAuth()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const { enrollment, loading, enrolling, error, enroll } = useEnrollment(course.id)

  if (loading) return null

  if (enrollment) {
    const currentModule =
      modules.find((m) => m.order_index === enrollment.unlocked_module_index) ?? modules[0]
    return (
      <Button
        variant="secondary"
        disabled={!currentModule}
        onClick={() => currentModule && navigate(`/courses/${course.id}/modules/${currentModule.id}`)}
      >
        {t('enroll.continueLearning')}
      </Button>
    )
  }

  // Payments (Phase 6) don't exist yet, so priced courses can't be joined. The real block is
  // the enrollments_insert_own_free RLS policy; this just explains it to the visitor.
  if (course.price > 0) {
    return <Button disabled>{t('enroll.paidComingSoon')}</Button>
  }

  if (!session) {
    return (
      <Button onClick={() => navigate('/login', { state: { from: `/courses/${course.id}` } })}>
        {t('enroll.signInToEnroll')}
      </Button>
    )
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button onClick={enroll} disabled={enrolling}>
        {enrolling ? t('enroll.enrolling') : t('enroll.enrollFree')}
      </Button>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  )
}
