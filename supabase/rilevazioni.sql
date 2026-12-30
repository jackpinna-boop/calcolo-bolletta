-- Rilevazioni dei contatori (luce e acqua): Appartamento 1 e contatore generale.
-- Da eseguire in Supabase: SQL Editor > New query > Run.
-- Si può rieseguire senza perdere dati e non modifica le bollette salvate.

create table if not exists public.rilevazioni (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  utility text not null check (utility in ('luce', 'acqua')),
  reading_date date not null,
  reading numeric(18,3) check (reading >= 0),                 -- contatore di App. 1
  general_reading numeric(18,3) check (general_reading >= 0), -- contatore generale
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now()
);

-- Aggiorna la tabella se era stata creata con la prima versione di questo script.
alter table public.rilevazioni add column if not exists general_reading numeric(18,3) check (general_reading >= 0);
alter table public.rilevazioni alter column reading drop not null;
alter table public.rilevazioni drop constraint if exists rilevazioni_almeno_una_lettura;
alter table public.rilevazioni add constraint rilevazioni_almeno_una_lettura
  check (reading is not null or general_reading is not null);

create index if not exists rilevazioni_user_date_idx on public.rilevazioni (user_id, reading_date desc);

-- Ogni utente vede e modifica soltanto le proprie rilevazioni.
alter table public.rilevazioni enable row level security;

drop policy if exists "Gestire le proprie rilevazioni" on public.rilevazioni;
create policy "Gestire le proprie rilevazioni" on public.rilevazioni
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on table public.rilevazioni from anon, authenticated;
grant select, insert, update, delete on table public.rilevazioni to authenticated;

-- Rende subito visibile la tabella all'app.
notify pgrst, 'reload schema';
