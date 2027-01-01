-- ============================================================
-- İlim Kapısı: garib_cards source_id kısıtına 'kelimatul-kuran' kaynağını ekler
-- (idempotent olarak Supabase SQL Editor'da çalıştırılabilir)
-- ============================================================

alter table if exists public.garib_cards
  drop constraint if exists garib_cards_source_id_check;

alter table if exists public.garib_cards
  add constraint garib_cards_source_id_check
  check (source_id in ('kelimatul-kuran', 'mufredat', 'nihaye'));
