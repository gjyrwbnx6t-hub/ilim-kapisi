-- ============================================================
-- İlim Kapısı: Garibü'l Kur'an ve'l Hadis Kartları & SRS İlerleme Tabloları
-- Supabase SQL Editor'da güvenle tek seferde çalıştırılabilir (idempotent).
-- ============================================================

create table if not exists public.garib_cards (
  id text primary key,
  source_id text not null check (source_id in ('mufredat', 'nihaye')),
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
