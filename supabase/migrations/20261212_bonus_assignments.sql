-- ============================================================
-- İlim Kapısı: Günlük Bonus Ödevler & Öğretmen Değerlendirme Tabloları
-- Supabase SQL Editor'da güvenle tek seferde çalıştırılabilir (idempotent).
-- ============================================================

create table if not exists public.bonus_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  assignment_type text not null
    check (assignment_type in ('quiz', 'translation', 'fill_irab', 'reading_qa', 'practice')),
  description text,
  content jsonb not null default '{}'::jsonb,
  target_mode text not null default 'all'
    check (target_mode in ('all', 'selected')),
  target_student_ids uuid[] not null default '{}'::uuid[],
  max_xp integer not null default 50 check (max_xp >= 0 and max_xp <= 500),
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bonus_assignments_active_created_idx
  on public.bonus_assignments (is_active, created_at desc);

create table if not exists public.bonus_assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.bonus_assignments (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  auto_score integer check (auto_score is null or (auto_score >= 0 and auto_score <= 100)),
  status text not null default 'submitted'
    check (status in ('submitted', 'approved')),
  teacher_score integer check (teacher_score is null or (teacher_score >= 0 and teacher_score <= 100)),
  teacher_feedback text,
  teacher_correction text,
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bonus_assignment_submissions_unique unique (assignment_id, student_id)
);

create index if not exists bonus_assignment_submissions_student_idx
  on public.bonus_assignment_submissions (student_id, updated_at desc);

create index if not exists bonus_assignment_submissions_status_idx
  on public.bonus_assignment_submissions (status, updated_at desc);

drop trigger if exists touch_bonus_assignments_updated_at on public.bonus_assignments;
create trigger touch_bonus_assignments_updated_at
  before update on public.bonus_assignments
  for each row execute function public.touch_updated_at();

drop trigger if exists touch_bonus_assignment_submissions_updated_at on public.bonus_assignment_submissions;
create trigger touch_bonus_assignment_submissions_updated_at
  before update on public.bonus_assignment_submissions
  for each row execute function public.touch_updated_at();

alter table public.bonus_assignments enable row level security;
alter table public.bonus_assignment_submissions enable row level security;

drop policy if exists bonus_assignments_select_visible on public.bonus_assignments;
create policy bonus_assignments_select_visible on public.bonus_assignments
  for select using (
    public.is_teacher()
    or (
      is_active = true
      and (target_mode = 'all' or auth.uid() = any(target_student_ids))
      and (expires_at is null or expires_at >= now())
    )
    or exists (
      select 1
      from public.bonus_assignment_submissions s
      where s.assignment_id = bonus_assignments.id
        and s.student_id = auth.uid()
    )
  );

drop policy if exists bonus_assignments_insert_teacher on public.bonus_assignments;
create policy bonus_assignments_insert_teacher on public.bonus_assignments
  for insert with check (public.is_teacher());

drop policy if exists bonus_assignments_update_teacher on public.bonus_assignments;
create policy bonus_assignments_update_teacher on public.bonus_assignments
  for update using (public.is_teacher())
  with check (public.is_teacher());

drop policy if exists bonus_assignments_delete_teacher on public.bonus_assignments;
create policy bonus_assignments_delete_teacher on public.bonus_assignments
  for delete using (public.is_teacher());

drop policy if exists bonus_submissions_select_own_or_teacher on public.bonus_assignment_submissions;
create policy bonus_submissions_select_own_or_teacher on public.bonus_assignment_submissions
  for select using (
    student_id = auth.uid()
    or public.is_teacher()
  );

drop policy if exists bonus_submissions_insert_own on public.bonus_assignment_submissions;
create policy bonus_submissions_insert_own on public.bonus_assignment_submissions
  for insert with check (student_id = auth.uid());

drop policy if exists bonus_submissions_update_own_or_teacher on public.bonus_assignment_submissions;
create policy bonus_submissions_update_own_or_teacher on public.bonus_assignment_submissions
  for update using (
    (student_id = auth.uid() and status = 'submitted')
    or public.is_teacher()
  )
  with check (
    (student_id = auth.uid() and status = 'submitted')
    or public.is_teacher()
  );

drop policy if exists bonus_submissions_delete_teacher on public.bonus_assignment_submissions;
create policy bonus_submissions_delete_teacher on public.bonus_assignment_submissions
  for delete using (public.is_teacher());

-- ============================================================
-- Öğretmenin öğrenci ödevini 0-100 notla onaylayıp orantılı XP vermesi
-- (Notu öğrenciye göstermeden XP defterine ve user_gamification'a güvenli yazar)
-- ============================================================
create or replace function public.approve_bonus_assignment_submission(
  p_submission_id uuid,
  p_score integer,
  p_feedback text default null,
  p_correction text default null
)
returns table (
  submission_id uuid,
  xp_awarded integer,
  new_total_xp integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub public.bonus_assignment_submissions%rowtype;
  v_assignment public.bonus_assignments%rowtype;
  v_safe_score integer;
  v_next_xp integer;
  v_xp_delta integer;
  v_total_xp integer;
  v_level integer;
  v_remaining integer;
  v_needed integer;
  v_dedupe_key text;
begin
  if not public.is_teacher() then
    raise exception 'Yalnızca öğretmen hesapları ödev onaylayabilir.';
  end if;

  select * into v_sub
  from public.bonus_assignment_submissions
  where id = p_submission_id
  for update;

  if not found then
    raise exception 'Ödev gönderimi bulunamadı.';
  end if;

  select * into v_assignment
  from public.bonus_assignments
  where id = v_sub.assignment_id;

  if not found then
    raise exception 'İlgili bonus ödev bulunamadı.';
  end if;

  v_safe_score := greatest(0, least(100, coalesce(p_score, 0)));
  if v_safe_score <= 0 or v_assignment.max_xp <= 0 then
    v_next_xp := 0;
  else
    v_next_xp := greatest(1, round((v_assignment.max_xp::numeric * v_safe_score::numeric) / 100.0)::integer);
  end if;

  v_xp_delta := v_next_xp - coalesce(v_sub.xp_awarded, 0);

  update public.bonus_assignment_submissions
  set status = 'approved',
      teacher_score = v_safe_score,
      teacher_feedback = nullif(btrim(coalesce(p_feedback, '')), ''),
      teacher_correction = nullif(btrim(coalesce(p_correction, '')), ''),
      xp_awarded = v_next_xp,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = v_sub.id;

  v_dedupe_key := 'bonus_assignment:' || v_assignment.id::text || ':' || v_sub.student_id::text;

  if v_next_xp > 0 then
    insert into public.xp_ledger (user_id, source, action, amount, dedupe_key, metadata)
    values (
      v_sub.student_id,
      'bonus_assignment',
      'bonus_assignment_approved',
      v_next_xp,
      v_dedupe_key,
      jsonb_build_object(
        'assignment_id', v_assignment.id,
        'title', v_assignment.title,
        'assignment_type', v_assignment.assignment_type
      )
    )
    on conflict (user_id, dedupe_key) do update
      set amount = excluded.amount,
          metadata = excluded.metadata;
  end if;

  insert into public.user_gamification (user_id, total_xp, level)
  values (v_sub.student_id, greatest(0, v_xp_delta), 1)
  on conflict (user_id) do update
    set total_xp = greatest(0, public.user_gamification.total_xp + v_xp_delta),
        updated_at = now()
  returning total_xp into v_total_xp;

  -- Mevcut seviye eğrisini (100 + 50*k + 10*k^2) hesapla
  v_level := 1;
  v_remaining := greatest(0, coalesce(v_total_xp, 0));
  loop
    v_needed := 100 + (v_level - 1) * 50 + (v_level - 1) * (v_level - 1) * 10;
    exit when v_remaining < v_needed;
    v_remaining := v_remaining - v_needed;
    v_level := v_level + 1;
  end loop;

  update public.user_gamification
  set level = v_level,
      updated_at = now()
  where user_id = v_sub.student_id;

  return query
    select v_sub.id, v_next_xp, coalesce(v_total_xp, 0);
end;
$$;
