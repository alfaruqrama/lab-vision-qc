-- Shift handovers versi buku operan terstruktur (item per kategori).
-- Mengganti skema 010 (kolom list teks) — data uji 010 dibuang.
-- RLS sengaja tidak diaktifkan (preseden 006/007/009): custom session auth,
-- request frontend masuk sebagai role anon.
drop table if exists public.shift_handovers;

create table public.shift_handovers (
  id uuid primary key default gen_random_uuid(),
  tanggal date not null,
  shift text not null check (shift in ('PAGI', 'SIANG', 'MALAM')),
  petugas jsonb not null default '[]',
  items jsonb not null default '[]',
  status text not null default 'open' check (status in ('open', 'selesai')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tanggal, shift)
);

alter table public.shift_handovers disable row level security;
