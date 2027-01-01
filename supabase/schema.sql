-- İlim Kapısı - Profil ve Aktivite Takibi şeması
-- Supabase panelinde: SQL Editor > New query > bu dosyanın tamamını yapıştır > Run.
-- Tekrar çalıştırılabilir (idempotent) olacak şekilde yazılmıştır.

-- ============================================================
-- 1. Roller ve profiles tablosu
-- ============================================================

do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_role') then
    create type user_role as enum ('student', 'teacher');
  end if;
end$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role user_role not null default 'student',
  teacher_code text,
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists teacher_code text;

create unique index if not exists profiles_teacher_code_key
  on public.profiles (teacher_code)
  where teacher_code is not null;

update public.profiles
set teacher_code = upper(substr(replace(id::text, '-', ''), 1, 8))
where role = 'teacher' and teacher_code is null;

update public.profiles p
set role = 'teacher',
    teacher_code = coalesce(
      p.teacher_code,
      upper(substr(replace(p.id::text, '-', ''), 1, 8))
    )
from auth.users u
where p.id = u.id
  and u.raw_user_meta_data ->> 'role' = 'teacher'
  and (p.role <> 'teacher' or p.teacher_code is null);

update public.profiles p
set role = 'teacher',
    teacher_code = coalesce(
      p.teacher_code,
      upper(substr(replace(p.id::text, '-', ''), 1, 8))
    )
from auth.users u
where p.id = u.id
  and lower(u.email) in ('adminportalconnect@gmail.com')
  and (p.role <> 'teacher' or p.teacher_code is null);

-- ============================================================
-- 2. Aktivite olayları
-- ============================================================

do $$
begin
  if not exists (select 1 from pg_type where typname = 'activity_type') then
    create type activity_type as enum ('vocab', 'mindmap', 'visit');
  end if;
end$$;

create table if not exists public.activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type activity_type not null,
  course_slug text,
  unit_id text,
  score integer,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index if not exists activity_events_user_idx
  on public.activity_events (user_id, created_at desc);

create index if not exists activity_events_rearapca_user_idx
  on public.activity_events (user_id, created_at desc)
  where type = 'vocab' and metadata ->> 'source' = 'rearapca';

-- ============================================================
-- 2b. Rearapça kelime ilerlemesi (kullanıcı + kelime başına 1 satır, upsert)
-- ============================================================

create table if not exists public.rearapca_word_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  word_id text not null,
  course_slug text not null,
  status text not null check (status in ('learning', 'mastered')),
  review_stage integer not null default 0,
  next_review_at timestamptz,
  first_learned_at timestamptz,
  last_reviewed_at timestamptz,
  correct_count integer not null default 0,
  incorrect_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, word_id)
);

create index if not exists rearapca_word_progress_user_course_idx
  on public.rearapca_word_progress (user_id, course_slug);

create index if not exists rearapca_word_progress_user_due_idx
  on public.rearapca_word_progress (user_id, status, next_review_at);

-- Mevcut activity_events geçmişinden henüz aktarılmamış (user_id, word_id)
-- kayıtlarını kronolojik olarak rearapca_word_progress tablosuna doldurur.
-- Tekrar çalıştırıldığında mevcut satırları etkilemez (idempotent).
do $$
declare
  ev record;
  existing_row public.rearapca_word_progress%rowtype;
  has_existing boolean;
  ev_action text;
  ev_word_id text;
  ev_status text;
  ev_stage integer;
  ev_next_review timestamptz;
  ev_first_learned timestamptz;
  ev_last_reviewed timestamptz;
  ev_correct_delta integer;
  ev_incorrect_delta integer;
begin
  for ev in
    select
      ae.user_id,
      ae.course_slug,
      ae.metadata,
      ae.created_at
    from public.activity_events ae
    where ae.type = 'vocab'
      and ae.metadata ->> 'source' = 'rearapca'
      and ae.metadata ->> 'wordId' is not null
      and not exists (
        select 1
        from public.rearapca_word_progress wp
        where wp.user_id = ae.user_id
          and wp.word_id = ae.metadata ->> 'wordId'
      )
    order by ae.created_at asc, ae.id asc
  loop
    ev_word_id := ev.metadata ->> 'wordId';
    ev_action := ev.metadata ->> 'action';

    select *
    into existing_row
    from public.rearapca_word_progress
    where user_id = ev.user_id
      and word_id = ev_word_id;
    has_existing := found;

    if not has_existing and ev_action = 'incorrect' then
      continue;
    end if;

    ev_status := case
      when ev.metadata ->> 'status' in ('learning', 'mastered')
        then ev.metadata ->> 'status'
      when has_existing then existing_row.status
      else 'learning'
    end;

    ev_stage := coalesce(
      nullif(ev.metadata ->> 'reviewStage', '')::integer,
      case when has_existing then existing_row.review_stage else 0 end
    );

    if ev.metadata ? 'nextReviewAt' then
      ev_next_review := nullif(ev.metadata ->> 'nextReviewAt', '')::timestamptz;
    else
      ev_next_review := case when has_existing then existing_row.next_review_at else null end;
    end if;

    ev_first_learned := coalesce(
      nullif(ev.metadata ->> 'firstLearnedAt', '')::timestamptz,
      case when has_existing then existing_row.first_learned_at else null end
    );

    ev_last_reviewed := coalesce(
      nullif(ev.metadata ->> 'lastReviewedAt', '')::timestamptz,
      ev.created_at,
      case when has_existing then existing_row.last_reviewed_at else null end
    );

    ev_correct_delta := coalesce(nullif(ev.metadata ->> 'correctDelta', '')::integer, 0);
    ev_incorrect_delta := coalesce(nullif(ev.metadata ->> 'incorrectDelta', '')::integer, 0);

    insert into public.rearapca_word_progress (
      user_id,
      word_id,
      course_slug,
      status,
      review_stage,
      next_review_at,
      first_learned_at,
      last_reviewed_at,
      correct_count,
      incorrect_count,
      updated_at
    )
    values (
      ev.user_id,
      ev_word_id,
      coalesce(nullif(ev.course_slug, ''), nullif(split_part(ev_word_id, ':', 1), ''), 'rearapca'),
      ev_status,
      ev_stage,
      ev_next_review,
      ev_first_learned,
      ev_last_reviewed,
      ev_correct_delta,
      ev_incorrect_delta,
      ev.created_at
    )
    on conflict (user_id, word_id) do update
      set course_slug = excluded.course_slug,
          status = excluded.status,
          review_stage = excluded.review_stage,
          next_review_at = excluded.next_review_at,
          first_learned_at = excluded.first_learned_at,
          last_reviewed_at = excluded.last_reviewed_at,
          correct_count = public.rearapca_word_progress.correct_count + ev_correct_delta,
          incorrect_count = public.rearapca_word_progress.incorrect_count + ev_incorrect_delta,
          updated_at = excluded.updated_at;
  end loop;
end$$;

-- ============================================================
-- 2c. Oyunlaştırma: XP, seviye, haftalık freeze'li seri ve rozetler
-- ============================================================

create table if not exists public.user_gamification (
  user_id uuid primary key references auth.users (id) on delete cascade,
  total_xp integer not null default 0 check (total_xp >= 0),
  level integer not null default 1 check (level >= 1),
  current_streak integer not null default 0 check (current_streak >= 0),
  longest_streak integer not null default 0 check (longest_streak >= 0),
  last_active_date date,
  freeze_used_week text,
  last_freeze_date date,
  backfilled_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.xp_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null,
  action text not null,
  amount integer not null check (amount > 0),
  dedupe_key text not null,
  metadata jsonb,
  created_at timestamptz not null default now(),
  constraint xp_ledger_user_dedupe_key unique (user_id, dedupe_key)
);

create index if not exists xp_ledger_user_created_idx
  on public.xp_ledger (user_id, created_at desc);

create table if not exists public.user_badges (
  user_id uuid not null references auth.users (id) on delete cascade,
  badge_id text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

create index if not exists user_badges_user_unlocked_idx
  on public.user_badges (user_id, unlocked_at desc);

create or replace function public.get_my_total_xp()
returns integer
language sql
stable
set search_path = public
as $$
  select coalesce(sum(amount), 0)::integer
  from public.xp_ledger
  where user_id = auth.uid();
$$;

-- ============================================================
-- 3. Ders ilerlemesi (upsert edilir)
-- ============================================================

create table if not exists public.study_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  course_slug text not null,
  module text not null,
  last_week integer,
  percent integer,
  updated_at timestamptz not null default now(),
  primary key (user_id, course_slug, module)
);

-- ============================================================
-- 4. Öğretmen izinleri, kariyer özetleri ve geri bildirimler
-- ============================================================

create table if not exists public.teacher_permissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null constraint teacher_permissions_student_id_fkey
    references public.profiles (id) on delete cascade,
  teacher_id uuid not null constraint teacher_permissions_teacher_id_fkey
    references public.profiles (id) on delete cascade,
  allow_rearapca boolean not null default false,
  allow_career boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teacher_permissions_student_teacher_key unique (student_id, teacher_id),
  constraint teacher_permissions_not_self check (student_id <> teacher_id)
);

create index if not exists teacher_permissions_teacher_idx
  on public.teacher_permissions (teacher_id);

-- Öğretmen tarafından yönetilen bölüm erişim izinleri (Usûl-i Fıkıh & Usûl-i Dîn).
-- Öğrenci kendi kendine açamaz; yalnızca öğrencisi bağlı olan öğretmen izin verebilir.
create table if not exists public.teacher_department_access (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null constraint teacher_department_access_teacher_id_fkey
    references public.profiles (id) on delete cascade,
  student_id uuid not null constraint teacher_department_access_student_id_fkey
    references public.profiles (id) on delete cascade,
  allow_usul_fiqh boolean not null default false,
  allow_usul_din boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teacher_department_access_pair_key unique (teacher_id, student_id),
  constraint teacher_department_access_not_self check (teacher_id <> student_id)
);

create index if not exists teacher_department_access_student_idx
  on public.teacher_department_access (student_id);

create index if not exists teacher_department_access_teacher_idx
  on public.teacher_department_access (teacher_id);

create or replace function public.cleanup_department_access_on_unlink()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.teacher_department_access
  where teacher_id = old.teacher_id
    and student_id = old.student_id;
  return old;
end;
$$;

drop trigger if exists cleanup_department_access_after_permission_delete
  on public.teacher_permissions;
create trigger cleanup_department_access_after_permission_delete
  after delete on public.teacher_permissions
  for each row execute function public.cleanup_department_access_on_unlink();

create table if not exists public.career_snapshots (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  summary jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.career_records (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{"universities":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.habit_records (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{"habits":[],"entries":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.teacher_feedback (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null constraint teacher_feedback_teacher_id_fkey
    references public.profiles (id) on delete cascade,
  student_id uuid not null constraint teacher_feedback_student_id_fkey
    references public.profiles (id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists teacher_feedback_student_idx
  on public.teacher_feedback (student_id, created_at desc);

create index if not exists teacher_feedback_teacher_idx
  on public.teacher_feedback (teacher_id, created_at desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_teacher_permissions_updated_at
  on public.teacher_permissions;
create trigger touch_teacher_permissions_updated_at
  before update on public.teacher_permissions
  for each row execute function public.touch_updated_at();

drop trigger if exists touch_teacher_department_access_updated_at
  on public.teacher_department_access;
create trigger touch_teacher_department_access_updated_at
  before update on public.teacher_department_access
  for each row execute function public.touch_updated_at();

drop trigger if exists touch_rearapca_word_progress_updated_at
  on public.rearapca_word_progress;
create trigger touch_rearapca_word_progress_updated_at
  before update on public.rearapca_word_progress
  for each row execute function public.touch_updated_at();

drop trigger if exists touch_user_gamification_updated_at
  on public.user_gamification;
create trigger touch_user_gamification_updated_at
  before update on public.user_gamification
  for each row execute function public.touch_updated_at();

-- ============================================================
-- 5. Yardımcılar: öğretmen kontrolü ve izinli erişim
--    SECURITY DEFINER ile RLS'i atlar)
-- ============================================================

create or replace function public.is_teacher()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'teacher'
  );
$$;

create or replace function public.can_teacher_access_student(
  target_student_id uuid,
  requested_scope text default null
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.teacher_permissions tp
    join public.profiles teacher on teacher.id = tp.teacher_id
    where tp.teacher_id = auth.uid()
      and tp.student_id = target_student_id
      and teacher.role = 'teacher'
      and (
        requested_scope is null
        or (requested_scope = 'rearapca' and tp.allow_rearapca)
        or (requested_scope = 'career' and tp.allow_career)
      )
  );
$$;

create or replace function public.get_teacher_by_code(lookup_code text)
returns table (id uuid, full_name text, teacher_code text)
language sql
security definer
set search_path = public
stable
as $$
  select p.id, p.full_name, p.teacher_code
  from public.profiles p
  where auth.uid() is not null
    and p.role = 'teacher'
    and p.teacher_code = upper(trim(lookup_code))
  limit 1;
$$;

create or replace function public.sync_current_user_profile()
returns table (
  id uuid,
  full_name text,
  role public.user_role,
  teacher_code text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  auth_user auth.users%rowtype;
  next_role public.user_role;
  next_teacher_code text;
begin
  select *
  into auth_user
  from auth.users
  where auth.users.id = auth.uid();

  if not found then
    return;
  end if;

  next_role := case
    when auth_user.raw_user_meta_data ->> 'role' = 'teacher'
      or lower(auth_user.email) in ('adminportalconnect@gmail.com')
      then 'teacher'::public.user_role
    else 'student'::public.user_role
  end;

  next_teacher_code := case
    when next_role = 'teacher'
      then upper(substr(replace(auth_user.id::text, '-', ''), 1, 8))
    else null
  end;

  insert into public.profiles (id, full_name, role, teacher_code)
  values (
    auth_user.id,
    coalesce(auth_user.raw_user_meta_data ->> 'full_name', ''),
    next_role,
    next_teacher_code
  )
  on conflict (id) do update
    set full_name = coalesce(
          nullif(excluded.full_name, ''),
          public.profiles.full_name
        ),
        role = case
          when excluded.role = 'teacher' then 'teacher'::public.user_role
          else public.profiles.role
        end,
        teacher_code = case
          when excluded.role = 'teacher'
            then coalesce(public.profiles.teacher_code, excluded.teacher_code)
          else public.profiles.teacher_code
        end;

  return query
    select p.id, p.full_name, p.role, p.teacher_code, p.created_at
    from public.profiles p
    where p.id = auth_user.id;
end;
$$;

-- ============================================================
-- 6. Yeni kullanıcı kaydında otomatik profil oluşturma trigger'ı
-- ============================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  next_role public.user_role;
  next_teacher_code text;
begin
  next_role := case
    when new.raw_user_meta_data ->> 'role' = 'teacher'
      or lower(new.email) in ('adminportalconnect@gmail.com')
      then 'teacher'::public.user_role
    else 'student'::public.user_role
  end;

  next_teacher_code := case
    when next_role = 'teacher'
      then upper(substr(replace(new.id::text, '-', ''), 1, 8))
    else null
  end;

  insert into public.profiles (id, full_name, role, teacher_code)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    next_role,
    next_teacher_code
  )
  on conflict (id) do update
    set full_name = coalesce(
          nullif(excluded.full_name, ''),
          public.profiles.full_name
        ),
        role = case
          when excluded.role = 'teacher' then 'teacher'::public.user_role
          else public.profiles.role
        end,
        teacher_code = case
          when excluded.role = 'teacher'
            then coalesce(public.profiles.teacher_code, excluded.teacher_code)
          else public.profiles.teacher_code
        end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- 7. Row Level Security
-- ============================================================

alter table public.profiles enable row level security;
alter table public.activity_events enable row level security;
alter table public.rearapca_word_progress enable row level security;
alter table public.user_gamification enable row level security;
alter table public.xp_ledger enable row level security;
alter table public.user_badges enable row level security;
alter table public.study_progress enable row level security;
alter table public.teacher_permissions enable row level security;
alter table public.teacher_department_access enable row level security;
alter table public.career_snapshots enable row level security;
alter table public.career_records enable row level security;
alter table public.habit_records enable row level security;
alter table public.teacher_feedback enable row level security;

-- profiles: kişi kendi profilini görür; öğrenciler öğretmen kodu için öğretmenleri,
-- öğretmenler de yalnız izinli öğrencileri görebilir.
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select using (
    id = auth.uid()
    or (auth.uid() is not null and role = 'teacher')
    or public.can_teacher_access_student(id)
  );

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (id = auth.uid())
  with check (id = auth.uid() and role = 'student');
-- Not: with check role = 'student' -> kullanıcı kendini teacher yapamaz.
-- Öğretmen atamasını panelden/SQL ile siz yaparsınız (aşağıya bkz).

-- activity_events: öğrenci kendi olaylarını ekler/görür; öğretmen yalnız
-- Rearapça izni olan öğrencilerin olaylarını görür.
drop policy if exists activity_insert_own on public.activity_events;
create policy activity_insert_own on public.activity_events
  for insert with check (user_id = auth.uid());

drop policy if exists activity_select_own_or_teacher on public.activity_events;
create policy activity_select_own_or_teacher on public.activity_events
  for select using (
    user_id = auth.uid()
    or public.can_teacher_access_student(user_id, 'rearapca')
  );

drop policy if exists activity_delete_own on public.activity_events;
create policy activity_delete_own on public.activity_events
  for delete using (user_id = auth.uid());

-- rearapca_word_progress: öğrenci kendi kelime ilerlemesini okur/yazar/siler;
-- öğretmen yalnız Rearapça izni olan öğrencilerin ilerlemesini okuyabilir.
drop policy if exists rearapca_word_progress_select_own_or_teacher on public.rearapca_word_progress;
create policy rearapca_word_progress_select_own_or_teacher on public.rearapca_word_progress
  for select using (
    user_id = auth.uid()
    or public.can_teacher_access_student(user_id, 'rearapca')
  );

drop policy if exists rearapca_word_progress_insert_own on public.rearapca_word_progress;
create policy rearapca_word_progress_insert_own on public.rearapca_word_progress
  for insert with check (user_id = auth.uid());

drop policy if exists rearapca_word_progress_update_own on public.rearapca_word_progress;
create policy rearapca_word_progress_update_own on public.rearapca_word_progress
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists rearapca_word_progress_delete_own on public.rearapca_word_progress;
create policy rearapca_word_progress_delete_own on public.rearapca_word_progress
  for delete using (user_id = auth.uid());

-- user_gamification: öğrenci kendi XP/seri özetini okur/yazar;
-- öğretmen yalnız Rearapça izni olan öğrencilerin özetini okuyabilir.
drop policy if exists user_gamification_select_own_or_teacher on public.user_gamification;
create policy user_gamification_select_own_or_teacher on public.user_gamification
  for select using (
    user_id = auth.uid()
    or public.can_teacher_access_student(user_id, 'rearapca')
  );

drop policy if exists user_gamification_insert_own on public.user_gamification;
create policy user_gamification_insert_own on public.user_gamification
  for insert with check (user_id = auth.uid());

drop policy if exists user_gamification_update_own on public.user_gamification;
create policy user_gamification_update_own on public.user_gamification
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- xp_ledger: öğrenci kendi XP defterini okur/ekler; izinli öğretmen okuyabilir.
drop policy if exists xp_ledger_select_own_or_teacher on public.xp_ledger;
create policy xp_ledger_select_own_or_teacher on public.xp_ledger
  for select using (
    user_id = auth.uid()
    or public.can_teacher_access_student(user_id, 'rearapca')
  );

drop policy if exists xp_ledger_insert_own on public.xp_ledger;
create policy xp_ledger_insert_own on public.xp_ledger
  for insert with check (user_id = auth.uid());

-- user_badges: öğrenci kendi rozetlerini okur/ekler; izinli öğretmen okuyabilir.
drop policy if exists user_badges_select_own_or_teacher on public.user_badges;
create policy user_badges_select_own_or_teacher on public.user_badges
  for select using (
    user_id = auth.uid()
    or public.can_teacher_access_student(user_id, 'rearapca')
  );

drop policy if exists user_badges_insert_own on public.user_badges;
create policy user_badges_insert_own on public.user_badges
  for insert with check (user_id = auth.uid());

-- study_progress: öğrenci kendi ilerlemesini yazar/görür; öğretmen yalnız
-- Rearapça izni olan öğrencilerin ilerlemesini görür.
drop policy if exists progress_insert_own on public.study_progress;
create policy progress_insert_own on public.study_progress
  for insert with check (user_id = auth.uid());

drop policy if exists progress_update_own on public.study_progress;
create policy progress_update_own on public.study_progress
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists progress_select_own_or_teacher on public.study_progress;
create policy progress_select_own_or_teacher on public.study_progress
  for select using (
    user_id = auth.uid()
    or public.can_teacher_access_student(user_id, 'rearapca')
  );

-- teacher_permissions: öğrenci kendi izinlerini yönetir; öğretmen kendisine
-- verilmiş izinleri okuyabilir.
drop policy if exists teacher_permissions_select_related on public.teacher_permissions;
create policy teacher_permissions_select_related on public.teacher_permissions
  for select using (student_id = auth.uid() or teacher_id = auth.uid());

drop policy if exists teacher_permissions_insert_own on public.teacher_permissions;
create policy teacher_permissions_insert_own on public.teacher_permissions
  for insert with check (student_id = auth.uid());

drop policy if exists teacher_permissions_update_own on public.teacher_permissions;
create policy teacher_permissions_update_own on public.teacher_permissions
  for update using (student_id = auth.uid())
  with check (student_id = auth.uid());

drop policy if exists teacher_permissions_delete_own on public.teacher_permissions;
create policy teacher_permissions_delete_own on public.teacher_permissions
  for delete using (student_id = auth.uid());

-- teacher_department_access: öğrenci kendine verilen bölüm izinlerini okur;
-- yalnızca bağlı öğretmen bölüm erişimini açıp kapatabilir.
drop policy if exists teacher_department_access_select_related on public.teacher_department_access;
create policy teacher_department_access_select_related on public.teacher_department_access
  for select using (student_id = auth.uid() or teacher_id = auth.uid());

drop policy if exists teacher_department_access_insert_teacher on public.teacher_department_access;
create policy teacher_department_access_insert_teacher on public.teacher_department_access
  for insert with check (
    teacher_id = auth.uid()
    and public.can_teacher_access_student(student_id)
  );

drop policy if exists teacher_department_access_update_teacher on public.teacher_department_access;
create policy teacher_department_access_update_teacher on public.teacher_department_access
  for update using (
    teacher_id = auth.uid()
    and public.can_teacher_access_student(student_id)
  )
  with check (
    teacher_id = auth.uid()
    and public.can_teacher_access_student(student_id)
  );

drop policy if exists teacher_department_access_delete_teacher on public.teacher_department_access;
create policy teacher_department_access_delete_teacher on public.teacher_department_access
  for delete using (teacher_id = auth.uid());

-- career_snapshots: öğrenci kendi kariyer özetini yazar; öğretmen yalnız
-- Kariyer izni verilen öğrencilerin özetlerini görür.
drop policy if exists career_snapshots_select_own_or_teacher on public.career_snapshots;
create policy career_snapshots_select_own_or_teacher on public.career_snapshots
  for select using (
    user_id = auth.uid()
    or public.can_teacher_access_student(user_id, 'career')
  );

drop policy if exists career_snapshots_insert_own on public.career_snapshots;
create policy career_snapshots_insert_own on public.career_snapshots
  for insert with check (user_id = auth.uid());

drop policy if exists career_snapshots_update_own on public.career_snapshots;
create policy career_snapshots_update_own on public.career_snapshots
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- career_records: öğrenci kendi kariyer verisini yazar; öğretmen yalnız
-- Kariyer izni verilen öğrencilerin kaydını görür.
drop policy if exists career_records_select_own_or_teacher on public.career_records;
create policy career_records_select_own_or_teacher on public.career_records
  for select using (
    user_id = auth.uid()
    or public.can_teacher_access_student(user_id, 'career')
  );

drop policy if exists career_records_insert_own on public.career_records;
create policy career_records_insert_own on public.career_records
  for insert with check (user_id = auth.uid());

drop policy if exists career_records_update_own on public.career_records;
create policy career_records_update_own on public.career_records
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- habit_records: yalnızca kullanıcının kendi rutin verisi.
drop policy if exists habit_records_select_own on public.habit_records;
create policy habit_records_select_own on public.habit_records
  for select using (user_id = auth.uid());

drop policy if exists habit_records_insert_own on public.habit_records;
create policy habit_records_insert_own on public.habit_records
  for insert with check (user_id = auth.uid());

drop policy if exists habit_records_update_own on public.habit_records;
create policy habit_records_update_own on public.habit_records
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- teacher_feedback: öğretmen izinli öğrencisine geri bildirim yazar;
-- öğrenci kendisine gelenleri görür.
drop policy if exists teacher_feedback_select_related on public.teacher_feedback;
create policy teacher_feedback_select_related on public.teacher_feedback
  for select using (student_id = auth.uid() or teacher_id = auth.uid());

drop policy if exists teacher_feedback_insert_permitted_teacher on public.teacher_feedback;
create policy teacher_feedback_insert_permitted_teacher on public.teacher_feedback
  for insert with check (
    teacher_id = auth.uid()
    and public.can_teacher_access_student(student_id)
  );

-- ============================================================
-- 7b. Kütüphane kitapları, okuma ilerlemesi, notlar ve Bana Özel kelimeler
-- ============================================================

create table if not exists public.library_books (
  id uuid primary key default gen_random_uuid(),
  madrasa_slug text not null,
  slug text not null,
  title_ar text not null,
  title_tr text not null,
  author text,
  summary_tr text,
  summary_ar text,
  cover_color text not null default '#1D4E89',
  estimated_minutes integer not null default 10 check (estimated_minutes >= 1),
  published boolean not null default true,
  content jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint library_books_madrasa_slug_key unique (madrasa_slug, slug)
);

create index if not exists library_books_madrasa_idx
  on public.library_books (madrasa_slug, published, created_at asc);

create table if not exists public.book_reading_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  madrasa_slug text not null,
  book_slug text not null,
  last_chapter_index integer not null default 0 check (last_chapter_index >= 0),
  last_page_index integer not null default 0 check (last_page_index >= 0),
  completed_chapter_ids text[] not null default '{}'::text[],
  progress_percent integer not null default 0 check (progress_percent >= 0 and progress_percent <= 100),
  total_reading_seconds integer not null default 0 check (total_reading_seconds >= 0),
  completed_at timestamptz,
  best_quiz_score integer,
  updated_at timestamptz not null default now(),
  primary key (user_id, madrasa_slug, book_slug)
);

create index if not exists book_reading_progress_user_idx
  on public.book_reading_progress (user_id, updated_at desc);

create table if not exists public.book_annotations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  madrasa_slug text not null,
  book_slug text not null,
  chapter_id text not null,
  paragraph_id text not null,
  kind text not null check (kind in ('bookmark', 'highlight', 'note')),
  color text,
  selected_text text,
  note_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists book_annotations_user_book_idx
  on public.book_annotations (user_id, madrasa_slug, book_slug, created_at desc);

create table if not exists public.user_personal_words (
  user_id uuid not null references auth.users (id) on delete cascade,
  word_key text not null,
  arabic text not null,
  turkish text not null,
  root text,
  pos text,
  source_book_slug text,
  source_madrasa_slug text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, word_key)
);

create index if not exists user_personal_words_user_created_idx
  on public.user_personal_words (user_id, created_at desc);

drop trigger if exists touch_library_books_updated_at on public.library_books;
create trigger touch_library_books_updated_at
  before update on public.library_books
  for each row execute function public.touch_updated_at();

drop trigger if exists touch_book_reading_progress_updated_at on public.book_reading_progress;
create trigger touch_book_reading_progress_updated_at
  before update on public.book_reading_progress
  for each row execute function public.touch_updated_at();

drop trigger if exists touch_book_annotations_updated_at on public.book_annotations;
create trigger touch_book_annotations_updated_at
  before update on public.book_annotations
  for each row execute function public.touch_updated_at();

drop trigger if exists touch_user_personal_words_updated_at on public.user_personal_words;
create trigger touch_user_personal_words_updated_at
  before update on public.user_personal_words
  for each row execute function public.touch_updated_at();

alter table public.library_books enable row level security;
alter table public.book_reading_progress enable row level security;
alter table public.book_annotations enable row level security;
alter table public.user_personal_words enable row level security;

drop policy if exists library_books_select_public on public.library_books;
create policy library_books_select_public on public.library_books
  for select using (published = true or public.is_teacher());

drop policy if exists library_books_insert_teacher on public.library_books;
create policy library_books_insert_teacher on public.library_books
  for insert with check (public.is_teacher());

drop policy if exists library_books_update_teacher on public.library_books;
create policy library_books_update_teacher on public.library_books
  for update using (public.is_teacher())
  with check (public.is_teacher());

drop policy if exists library_books_delete_teacher on public.library_books;
create policy library_books_delete_teacher on public.library_books
  for delete using (public.is_teacher());

drop policy if exists book_reading_progress_select_own_or_teacher on public.book_reading_progress;
create policy book_reading_progress_select_own_or_teacher on public.book_reading_progress
  for select using (
    user_id = auth.uid()
    or public.can_teacher_access_student(user_id, 'rearapca')
  );

drop policy if exists book_reading_progress_insert_own on public.book_reading_progress;
create policy book_reading_progress_insert_own on public.book_reading_progress
  for insert with check (user_id = auth.uid());

drop policy if exists book_reading_progress_update_own on public.book_reading_progress;
create policy book_reading_progress_update_own on public.book_reading_progress
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists book_annotations_select_own on public.book_annotations;
create policy book_annotations_select_own on public.book_annotations
  for select using (user_id = auth.uid());

drop policy if exists book_annotations_insert_own on public.book_annotations;
create policy book_annotations_insert_own on public.book_annotations
  for insert with check (user_id = auth.uid());

drop policy if exists book_annotations_update_own on public.book_annotations;
create policy book_annotations_update_own on public.book_annotations
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists book_annotations_delete_own on public.book_annotations;
create policy book_annotations_delete_own on public.book_annotations
  for delete using (user_id = auth.uid());

drop policy if exists user_personal_words_select_own_or_teacher on public.user_personal_words;
create policy user_personal_words_select_own_or_teacher on public.user_personal_words
  for select using (
    user_id = auth.uid()
    or public.can_teacher_access_student(user_id, 'rearapca')
  );

drop policy if exists user_personal_words_insert_own on public.user_personal_words;
create policy user_personal_words_insert_own on public.user_personal_words
  for insert with check (user_id = auth.uid());

drop policy if exists user_personal_words_update_own on public.user_personal_words;
create policy user_personal_words_update_own on public.user_personal_words
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists user_personal_words_delete_own on public.user_personal_words;
create policy user_personal_words_delete_own on public.user_personal_words
  for delete using (user_id = auth.uid());

-- ============================================================
-- 7c. Garibü'l Kur'an ve'l Hadis Kartları & SRS İlerleme
-- ============================================================

create table if not exists public.garib_cards (
  id text primary key,
  source_id text not null check (source_id in ('kelimatul-kuran', 'mufredat', 'nihaye')),
  letter text not null default 'أ',
  word text not null,
  root text,
  meaning_ar text not null,
  meaning_tr text not null,
  example_ar text,
  reference text,
  note_tr text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists garib_cards_source_letter_idx
  on public.garib_cards (source_id, letter, created_at asc);

create table if not exists public.garib_word_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id text not null,
  status text not null default 'learning'
    check (status in ('learning', 'reviewing', 'mastered', 'already_known')),
  review_stage integer not null default 0 check (review_stage >= 0),
  next_review_at timestamptz,
  first_learned_at timestamptz,
  last_reviewed_at timestamptz,
  correct_count integer not null default 0 check (correct_count >= 0),
  incorrect_count integer not null default 0 check (incorrect_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, card_id)
);

create index if not exists garib_word_progress_user_due_idx
  on public.garib_word_progress (user_id, next_review_at);

drop trigger if exists touch_garib_cards_updated_at on public.garib_cards;
create trigger touch_garib_cards_updated_at
  before update on public.garib_cards
  for each row execute function public.touch_updated_at();

drop trigger if exists touch_garib_word_progress_updated_at on public.garib_word_progress;
create trigger touch_garib_word_progress_updated_at
  before update on public.garib_word_progress
  for each row execute function public.touch_updated_at();

alter table public.garib_cards enable row level security;
alter table public.garib_word_progress enable row level security;

drop policy if exists garib_cards_select_public on public.garib_cards;
create policy garib_cards_select_public on public.garib_cards
  for select using (true);

drop policy if exists garib_cards_insert_teacher on public.garib_cards;
create policy garib_cards_insert_teacher on public.garib_cards
  for insert with check (public.is_teacher());

drop policy if exists garib_cards_update_teacher on public.garib_cards;
create policy garib_cards_update_teacher on public.garib_cards
  for update using (public.is_teacher())
  with check (public.is_teacher());

drop policy if exists garib_cards_delete_teacher on public.garib_cards;
create policy garib_cards_delete_teacher on public.garib_cards
  for delete using (public.is_teacher());

drop policy if exists garib_word_progress_select_own on public.garib_word_progress;
create policy garib_word_progress_select_own on public.garib_word_progress
  for select using (user_id = auth.uid());

drop policy if exists garib_word_progress_insert_own on public.garib_word_progress;
create policy garib_word_progress_insert_own on public.garib_word_progress
  for insert with check (user_id = auth.uid());

drop policy if exists garib_word_progress_update_own on public.garib_word_progress;
create policy garib_word_progress_update_own on public.garib_word_progress
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists garib_word_progress_delete_own on public.garib_word_progress;
create policy garib_word_progress_delete_own on public.garib_word_progress
  for delete using (user_id = auth.uid());

-- ============================================================
-- 7d. Günlük Bonus Ödevler & Öğretmen Değerlendirme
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

-- ============================================================
-- 7b. Ezber Takip (İlmî Metin Tekrarları & 606 Sayfa Kur'ân Ezberi)
-- ============================================================
create table if not exists public.ezber_records (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.ezber_records enable row level security;

drop policy if exists "ezber_records_own_select" on public.ezber_records;
create policy "ezber_records_own_select"
  on public.ezber_records for select
  using (auth.uid() = user_id);

drop policy if exists "ezber_records_own_insert" on public.ezber_records;
create policy "ezber_records_own_insert"
  on public.ezber_records for insert
  with check (auth.uid() = user_id);

drop policy if exists "ezber_records_own_update" on public.ezber_records;
create policy "ezber_records_own_update"
  on public.ezber_records for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================
-- 7c. İman Kalesi Haritası (Farz, Vacip, Sünnet, Edep Surları & Kuleler)
-- ============================================================
create table if not exists public.fortress_records (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.fortress_records enable row level security;

drop policy if exists "fortress_records_own_select" on public.fortress_records;
create policy "fortress_records_own_select"
  on public.fortress_records for select
  using (auth.uid() = user_id);

drop policy if exists "fortress_records_own_insert" on public.fortress_records;
create policy "fortress_records_own_insert"
  on public.fortress_records for insert
  with check (auth.uid() = user_id);

drop policy if exists "fortress_records_own_update" on public.fortress_records;
create policy "fortress_records_own_update"
  on public.fortress_records for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================
-- 8. Öğretmen atama (elle) - ihtiyaç oldukça çalıştırın
-- ============================================================
-- Bir kullanıcıyı öğretmen yapmak için (e-postasını yazın):
--
--   update public.profiles
--   set role = 'teacher',
--       teacher_code = coalesce(teacher_code, upper(substr(replace(id::text, '-', ''), 1, 8)))
--   where id = (select id from auth.users where email = 'ogretmen@example.com');
--
-- Yeni /ogretmen/kayit ekranı öğretmen hesabını doğrudan 'teacher' olarak açar.
-- Öğrenci verisi yine yalnız öğrencinin verdiği izin kapsamıyla görünür.
