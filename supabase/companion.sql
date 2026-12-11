-- PoE2 Companion – Konten und Sync (Supabase)
-- Einmal im Supabase-Dashboard ausführen: SQL Editor → New query → alles einfügen → Run.
-- Kann gefahrlos mehrmals ausgeführt werden. Andere Tabellen im Projekt (z. B. digital_wardrobe) bleiben unberührt.

-- 1) Daten: eine Zeile pro Konto mit dem ganzen Datenstand (Einträge, Builds, Atlas, Aufgaben …)
create table if not exists public.companion_data (
  user_id    uuid primary key default auth.uid() references auth.users on delete cascade,
  data       jsonb not null,
  version    bigint not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.companion_data enable row level security;

drop policy if exists "companion: eigene Daten lesen" on public.companion_data;
create policy "companion: eigene Daten lesen" on public.companion_data
  for select to authenticated using (user_id = (select auth.uid()));
-- Neuere Projekte geben neue Tabellen nicht mehr automatisch frei → ausdrücklich: angemeldete Nutzer dürfen lesen
-- (welche Zeilen, regelt die Policy oben). Schreiben nur über companion_save (prüft die Version → keine Änderung geht unbemerkt verloren)
revoke all on public.companion_data from anon;
grant select on public.companion_data to authenticated;

-- 2) Speichern mit Versionsprüfung: gibt die neue Version zurück, -1 = auf dem Server ist inzwischen ein neuerer Stand
create or replace function public.companion_save(p_data jsonb, p_base bigint, p_force boolean default false)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v bigint;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if pg_column_size(p_data) > 5 * 1024 * 1024 then
    raise exception 'data too large';
  end if;
  insert into public.companion_data as c (user_id, data, version)
  values (uid, p_data, 1)
  on conflict (user_id) do update
    set data = excluded.data, version = c.version + 1, updated_at = now()
    where p_force or c.version = p_base
  returning c.version into v;
  return coalesce(v, -1);
end;
$$;
revoke all on function public.companion_save(jsonb, bigint, boolean) from public, anon;
grant execute on function public.companion_save(jsonb, bigint, boolean) to authenticated;

-- 3) Lebenszeichen: kostenlose Projekte schlafen nach 7 Tagen ohne Anfragen ein.
--    Eine GitHub-Action (.github/workflows/keepalive.yml) ruft das alle 3 Tage auf.
create or replace function public.companion_ping()
returns integer
language sql
stable
as $$ select 1 $$;
grant execute on function public.companion_ping() to anon, authenticated;

-- 4) Bilder der Einträge: Ordner pro Konto (<user-id>/<datei>), lesen über den öffentlichen Link
--    (Dateinamen sind zufällig), schreiben/löschen nur im eigenen Ordner.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('companion', 'companion', true, 26214400, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists "companion: eigene Bilder ansehen" on storage.objects;
create policy "companion: eigene Bilder ansehen" on storage.objects
  for select to authenticated
  using (bucket_id = 'companion' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "companion: eigene Bilder hochladen" on storage.objects;
create policy "companion: eigene Bilder hochladen" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'companion' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "companion: eigene Bilder ersetzen" on storage.objects;
create policy "companion: eigene Bilder ersetzen" on storage.objects
  for update to authenticated
  using (bucket_id = 'companion' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "companion: eigene Bilder löschen" on storage.objects;
create policy "companion: eigene Bilder löschen" on storage.objects
  for delete to authenticated
  using (bucket_id = 'companion' and (storage.foldername(name))[1] = (select auth.uid())::text);
