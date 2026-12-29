-- Mekanisme serah-terima mengikuti file referensi:
-- petugas penyerah, general_notes, diserahkan_at, accepted_by (array), accepted_at.
-- Idempoten — aman dijalankan setelah 010/011/012 maupun langsung.
alter table public.shift_handovers drop constraint if exists shift_handovers_status_check;
update public.shift_handovers set status = 'diterima' where status = 'selesai';

alter table public.shift_handovers
  add column if not exists petugas jsonb not null default '[]',
  add column if not exists items jsonb not null default '[]',
  add column if not exists general_notes text not null default '',
  add column if not exists diserahkan_at timestamptz,
  add column if not exists accepted_by jsonb not null default '[]',
  add column if not exists accepted_at timestamptz;

alter table public.shift_handovers drop column if exists diterima_by;
alter table public.shift_handovers drop column if exists diterima_at;

alter table public.shift_handovers
  add constraint shift_handovers_status_check check (status in ('open', 'diserahkan', 'diterima'));

alter table public.shift_handovers disable row level security;
