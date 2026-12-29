-- Shift handovers — satu dokumen operan per (tanggal, shift), bentuk mengikuti
-- buku operan manual: petugas, pasien belum entry, pasien belum sampel,
-- follow-up (F.U) berkelompok, dan catatan.
-- RLS sengaja tidak diaktifkan (ikuti preseden 006/007/009): aplikasi memakai
-- custom session auth, request frontend masuk sebagai role anon.
create table if not exists public.shift_handovers (
  id uuid primary key default gen_random_uuid(),
  tanggal date not null,
  shift text not null check (shift in ('PAGI', 'SIANG', 'MALAM')),
  petugas jsonb not null default '[]',
  belum_entry jsonb not null default '[]',
  belum_sampel jsonb not null default '[]',
  follow_up jsonb not null default '[]',
  catatan jsonb not null default '[]',
  status text not null default 'open' check (status in ('open', 'selesai')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tanggal, shift)
);

alter table public.shift_handovers disable row level security;
