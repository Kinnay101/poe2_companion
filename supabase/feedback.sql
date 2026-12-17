-- PoE2 Companion – Feedback (Ideen und Fehler aus der App)
-- Einmal im Supabase-Dashboard ausführen: SQL Editor → New query → alles einfügen → Run. Kann mehrmals ausgeführt werden.
-- Danach EINMAL sich selbst als Empfänger eintragen (eigene Konto-E-Mail einsetzen; nicht ins Repo schreiben):
--   insert into public.companion_admins select id from auth.users where email = 'DEINE@MAIL' on conflict do nothing;

-- 1) Wer alle Meldungen sieht. Nur hier im SQL Editor änderbar (RLS an, keine Policy, keine Rechte für die App).
create table if not exists public.companion_admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.companion_admins enable row level security;
revoke all on public.companion_admins from anon, authenticated;

create or replace function public.companion_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select exists (select 1 from public.companion_admins a where a.user_id = auth.uid()) $$;
revoke all on function public.companion_is_admin() from public, anon;
grant execute on function public.companion_is_admin() to authenticated;

-- 2) Meldungen. user_id ist leer, wenn jemand ohne Konto schreibt.
create table if not exists public.companion_feedback (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users on delete set null,
  kind       text not null check (kind in ('idea', 'bug')),
  body       text not null check (char_length(body) between 3 and 4000),
  name       text not null default '' check (char_length(name) <= 60),
  info       jsonb not null default '{}'::jsonb,
  done       boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.companion_feedback enable row level security;

-- Lesen: eigene Meldungen, Admin alle. Erledigt setzen und löschen: nur Admin. Schreiben nur über companion_feedback_send.
drop policy if exists "companion: Feedback lesen" on public.companion_feedback;
create policy "companion: Feedback lesen" on public.companion_feedback
  for select to authenticated using (user_id = (select auth.uid()) or (select public.companion_is_admin()));
drop policy if exists "companion: Feedback erledigt" on public.companion_feedback;
create policy "companion: Feedback erledigt" on public.companion_feedback
  for update to authenticated using ((select public.companion_is_admin())) with check ((select public.companion_is_admin()));
drop policy if exists "companion: Feedback löschen" on public.companion_feedback;
create policy "companion: Feedback löschen" on public.companion_feedback
  for delete to authenticated using ((select public.companion_is_admin()));
revoke all on public.companion_feedback from anon, authenticated;
grant select, delete on public.companion_feedback to authenticated;
grant update (done) on public.companion_feedback to authenticated;

-- 3) Senden – auch ohne Konto. Grenzen gegen Missbrauch: 20 am Tag pro Konto, 40 am Tag für alle ohne Konto zusammen.
create or replace function public.companion_feedback_send(p_kind text, p_body text, p_name text default '', p_info jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  n integer;
begin
  if p_kind is null or p_kind not in ('idea', 'bug') or char_length(btrim(coalesce(p_body, ''))) not between 3 and 4000 then
    raise exception 'invalid feedback' using errcode = '22023';
  end if;
  if pg_column_size(p_info) > 2000 then
    raise exception 'info too large' using errcode = '22023';
  end if;
  select count(*) into n from public.companion_feedback f
    where f.created_at > now() - interval '1 day' and f.user_id is not distinct from uid;
  if n >= (case when uid is null then 40 else 20 end) then
    raise exception 'feedback limit reached' using errcode = 'P0001', hint = 'feedback_limit';
  end if;
  insert into public.companion_feedback (user_id, kind, body, name, info)
  values (uid, p_kind, btrim(p_body), left(btrim(coalesce(p_name, '')), 60), coalesce(p_info, '{}'::jsonb));
end;
$$;
revoke all on function public.companion_feedback_send(text, text, text, jsonb) from public;
grant execute on function public.companion_feedback_send(text, text, text, jsonb) to anon, authenticated;
