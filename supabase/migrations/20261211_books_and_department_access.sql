-- ============================================================
-- İlim Kapısı: Bölüm Erişim İzinleri + Kütüphane Kitapları & Okuma Tabloları
-- Supabase SQL Editor'da güvenle tek seferde çalıştırılabilir (idempotent).
-- ============================================================

-- 1. Öğretmen bölüm erişim izinleri (Usûl-i Fıkıh / Usûl-i Dîn)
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

drop trigger if exists touch_teacher_department_access_updated_at
  on public.teacher_department_access;
create trigger touch_teacher_department_access_updated_at
  before update on public.teacher_department_access
  for each row execute function public.touch_updated_at();

alter table public.teacher_department_access enable row level security;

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

-- 2. Kütüphane kitapları, okuma ilerlemesi, vurgular/notlar ve Bana Özel kelimeler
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
