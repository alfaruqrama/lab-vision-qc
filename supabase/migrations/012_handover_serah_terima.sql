-- Alur serah-terima operan shift:
-- open (diisi) -> diserahkan (dikunci, menunggu shift berikutnya) -> diterima.
alter table public.shift_handovers drop constraint if exists shift_handovers_status_check;
update public.shift_handovers set status = 'diterima' where status = 'selesai';
alter table public.shift_handovers
  add column if not exists diserahkan_at timestamptz,
  add column if not exists diterima_by text,
  add column if not exists diterima_at timestamptz;
alter table public.shift_handovers
  add constraint shift_handovers_status_check check (status in ('open', 'diserahkan', 'diterima'));
alter table public.shift_handovers disable row level security;
