# features/quizzes/

Student-facing: `useModuleQuiz` fetches a module's quiz without its answer key (`get_module_quiz` RPC); `QuizPlayer` renders it. Attempts are graded in the database by `submit_module_quiz` (called from `useModuleProgress.submitAnswers`), which also records progress and unlocks the next module.

Teacher-facing (RLS owner/admin-only): `useQuiz` (full row, including answers), `useQuizMutations` (upserts the one quiz per module) and `QuizEditor` (add/remove questions and options, mark the correct answer).
