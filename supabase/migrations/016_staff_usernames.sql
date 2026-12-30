-- Daftar username petugas aktif untuk dropdown Operan Shift.
-- RLS profiles sengaja tetap ketat (admin / baris sendiri) supaya password_hash tidak bocor;
-- fungsi security definer ini hanya mengembalikan username.
create or replace function public.list_active_usernames()
returns table (username text)
language sql
security definer
set search_path = public
as $$
  select p.username
  from public.profiles p
  where p.is_active = true
  order by p.username;
$$;

grant execute on function public.list_active_usernames() to anon, authenticated;
