-- What: Closes two integrity holes that were reachable with a plain API call:
--         1. Enrolling in a priced course without paying (and enrolling with every module
--            already unlocked, since unlocked_module_index was client-supplied).
--         2. Getting a certificate without passing any quiz (students could update their own
--            unlocked_module_index / module_progress, and could read quiz answer keys).
-- Why:  Certificates are publicly verifiable, so completion has to be decided by the
--       database. Until Phase 6 (payments) exists, only free courses can be joined.
-- How:  Students lose direct write access to enrollments.unlocked_module_index and
--       module_progress. submit_module_quiz() grades the attempt and is the only writer.
--       get_module_quiz() returns questions without correct_index; the raw quizzes rows are
--       now readable by the owning teacher / admin only.
-- Depends on: 20260719050000_restructure_modules_topics.sql,
--       20260721000000_certificate_issuance.sql.
-- Rollout: the frontend that calls these functions must ship together with this migration;
--       an older build cannot load or submit quizzes once this is applied.

-- 1. Enrollment: published + free courses only, always starting at the first module.
--    Phase 6 should create paid enrollments server-side after a verified payment, not by
--    loosening this policy.
drop policy "enrollments_insert_own" on public.enrollments;
create policy "enrollments_insert_own_free" on public.enrollments
  for insert to authenticated
  with check (
    student_id = auth.uid()
    and unlocked_module_index = 0
    and exists (
      select 1 from public.courses c
      where c.id = enrollments.course_id and c.status = 'published' and c.price = 0
    )
  );

drop policy "enrollments_update_own" on public.enrollments;

-- 2. Progress is written only by submit_module_quiz().
drop policy "module_progress_insert_own" on public.module_progress;
drop policy "module_progress_update_own" on public.module_progress;

-- 3. Raw quiz rows (which contain the answer key) stay owner/admin-only.
drop policy "quizzes_select_free_preview" on public.quizzes;
drop policy "quizzes_select_enrolled" on public.quizzes;

create function public.get_module_quiz(p_module_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', q.id,
    'module_id', q.module_id,
    'questions', coalesce(
      (select jsonb_agg(item - 'correct_index' order by pos)
       from jsonb_array_elements(q.questions) with ordinality as t(item, pos)),
      '[]'::jsonb
    )
  )
  from public.quizzes q
  join public.modules m on m.id = q.module_id
  join public.courses c on c.id = m.course_id
  where q.module_id = p_module_id
    and (
      (m.order_index = 0 and c.status = 'published')
      or c.teacher_id = auth.uid()
      or public.current_user_role() = 'admin'
      or exists (
        select 1 from public.enrollments e
        where e.course_id = c.id
          and e.student_id = auth.uid()
          and e.unlocked_module_index >= m.order_index
      )
    )
$$;

revoke execute on function public.get_module_quiz(uuid) from public;
grant execute on function public.get_module_quiz(uuid) to anon, authenticated;

-- p_answers holds the chosen option index per question, in question order.
-- The 70% threshold mirrors QUIZ_PASS_THRESHOLD in src/lib/constants.ts (display only).
create function public.submit_module_quiz(p_module_id uuid, p_answers integer[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enrollment public.enrollments%rowtype;
  v_order integer;
  v_questions jsonb;
  v_total integer;
  v_correct integer;
  v_score integer;
  v_passed boolean;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.';
  end if;

  select m.order_index, q.questions into v_order, v_questions
  from public.modules m
  join public.quizzes q on q.module_id = m.id
  where m.id = p_module_id;
  if not found then
    raise exception 'Quiz not found.';
  end if;

  select e.* into v_enrollment
  from public.enrollments e
  join public.modules m on m.course_id = e.course_id
  where m.id = p_module_id and e.student_id = auth.uid()
  for update of e;
  if not found or v_enrollment.unlocked_module_index < v_order then
    raise exception 'This module is not unlocked for you.';
  end if;

  v_total := jsonb_array_length(v_questions);
  if v_total = 0 or coalesce(cardinality(p_answers), 0) <> v_total then
    raise exception 'Answer every question before submitting.';
  end if;

  select count(*) into v_correct
  from jsonb_array_elements(v_questions) with ordinality as t(item, pos)
  where (item ->> 'correct_index')::integer = p_answers[pos::integer];

  v_score := round(100.0 * v_correct / v_total);
  v_passed := v_score >= 70;

  -- A pass is final: a later failed attempt never removes it.
  insert into public.module_progress as mp (student_id, module_id, quiz_score, completed_at)
  values (auth.uid(), p_module_id, v_score, case when v_passed then now() end)
  on conflict (student_id, module_id) do update
    set quiz_score = excluded.quiz_score, completed_at = excluded.completed_at
    where mp.completed_at is null;

  if v_passed and v_enrollment.unlocked_module_index = v_order then
    update public.enrollments
    set unlocked_module_index = v_order + 1
    where id = v_enrollment.id;
  end if;

  return jsonb_build_object('score', v_score, 'passed', v_passed);
end;
$$;

revoke execute on function public.submit_module_quiz(uuid, integer[]) from public, anon;
grant execute on function public.submit_module_quiz(uuid, integer[]) to authenticated;

-- 4. Certificates require a recorded pass for every module, not just an unlock counter.
drop policy "certificates_insert_own" on public.certificates;
create policy "certificates_insert_own" on public.certificates
  for insert to authenticated
  with check (
    student_id = auth.uid()
    and exists (
      select 1 from public.enrollments e
      where e.course_id = certificates.course_id and e.student_id = auth.uid()
    )
    and exists (
      select 1 from public.modules m where m.course_id = certificates.course_id
    )
    and not exists (
      select 1 from public.modules m
      where m.course_id = certificates.course_id
        and not exists (
          select 1 from public.module_progress p
          where p.module_id = m.id
            and p.student_id = auth.uid()
            and p.completed_at is not null
        )
    )
  );
