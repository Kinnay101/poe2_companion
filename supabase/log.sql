-- PoE2 Companion – Spielprotokoll im Konto (Charaktere vom Spiele-PC auf Laptop und Handy ansehen)
-- Einmal im Supabase-Dashboard ausführen: SQL Editor → New query → alles einfügen → Run. Mehrmals ausführen schadet nicht.
-- Gespeichert wird pro Konto und Rechner nur die Zusammenfassung der eigenen Charaktere (Name, Klasse, Level-Zeiten, Akte,
-- Spielzeit, Tode) – kein Chat, keine Namen anderer Spieler. Eigene Tabelle statt companion_data, weil sich die Werte beim
-- Spielen dauernd ändern und sonst auf anderen Geräten Konflikte beim Abgleich entstünden.

create table if not exists public.companion_logs (
  user_id    uuid not null references auth.users on delete cascade,
  host       text not null,
  chars      jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, host)
);
alter table public.companion_logs enable row level security;
drop policy if exists "companion: eigenes Spielprotokoll lesen" on public.companion_logs;
create policy "companion: eigenes Spielprotokoll lesen" on public.companion_logs
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.companion_logs from anon, authenticated;
grant select on public.companion_logs to authenticated;

-- Schreiben nur hierüber (Größe und Anzahl der Rechner begrenzt)
create or replace function public.companion_log_save(p_host text, p_chars jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  h text := btrim(coalesce(p_host, ''));
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if h = '' or length(h) > 80 or p_chars is null or jsonb_typeof(p_chars) <> 'array' then
    raise exception 'invalid log' using errcode = '22023';
  end if;
  if pg_column_size(p_chars) > 1024 * 1024 then
    raise exception 'log too large' using errcode = '22023';
  end if;
  insert into public.companion_logs as l (user_id, host, chars)
  values (uid, h, p_chars)
  on conflict (user_id, host) do update set chars = excluded.chars, updated_at = now();
  -- höchstens 10 Rechner pro Konto, die ältesten fallen weg
  delete from public.companion_logs l
    where l.user_id = uid and l.host in (
      select o.host from public.companion_logs o where o.user_id = uid order by o.updated_at desc, o.host offset 10);
end;
$$;
revoke all on function public.companion_log_save(text, jsonb) from public, anon;
grant execute on function public.companion_log_save(text, jsonb) to authenticated;
