-- Storico bollette (luce e acqua). Da eseguire in Supabase: SQL Editor > New query > Run.
-- Si può rieseguire senza perdere dati e non modifica altre tabelle del progetto.

create table if not exists public.bollette (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  utility text not null check (utility in ('luce', 'acqua')),
  period_label text not null check (length(trim(period_label)) between 1 and 80),
  bill_date date not null,
  previous_reading numeric(18,3) not null check (previous_reading >= 0),
  current_reading numeric(18,3) not null,
  total_consumption numeric(18,3) not null check (total_consumption > 0),
  total_amount numeric(12,2) not null check (total_amount > 0),
  fixed_fee numeric(12,2) not null default 0 check (fixed_fee >= 0),
  power_fee numeric(12,2) not null default 0 check (power_fee >= 0),

  -- Quote calcolate dal database: l'Appartamento 2 riceve la differenza, così la somma è sempre il totale.
  method1_one numeric(12,2) generated always as (
    round(total_amount * (current_reading - previous_reading) / total_consumption, 2)
  ) stored,
  method1_two numeric(12,2) generated always as (
    total_amount - round(total_amount * (current_reading - previous_reading) / total_consumption, 2)
  ) stored,
  method2_one numeric(12,2) generated always as (
    round((fixed_fee + power_fee) / 2 + (total_amount - fixed_fee - power_fee) * (current_reading - previous_reading) / total_consumption, 2)
  ) stored,
  method2_two numeric(12,2) generated always as (
    total_amount - round((fixed_fee + power_fee) / 2 + (total_amount - fixed_fee - power_fee) * (current_reading - previous_reading) / total_consumption, 2)
  ) stored,

  created_at timestamptz not null default now(),

  constraint bollette_letture_valide check (
    current_reading >= previous_reading and current_reading - previous_reading <= total_consumption
  ),
  constraint bollette_quote_fisse_valide check (fixed_fee + power_fee <= total_amount),
  constraint bollette_potenza_solo_luce check (utility = 'luce' or power_fee = 0)
);

create index if not exists bollette_user_date_idx on public.bollette (user_id, bill_date desc);

-- Ogni utente vede e modifica soltanto le proprie bollette; chi non ha fatto l'accesso non vede nulla.
alter table public.bollette enable row level security;

drop policy if exists "Leggere le proprie bollette" on public.bollette;
create policy "Leggere le proprie bollette" on public.bollette
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Aggiungere le proprie bollette" on public.bollette;
create policy "Aggiungere le proprie bollette" on public.bollette
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Modificare le proprie bollette" on public.bollette;
create policy "Modificare le proprie bollette" on public.bollette
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Eliminare le proprie bollette" on public.bollette;
create policy "Eliminare le proprie bollette" on public.bollette
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on table public.bollette from anon, authenticated;
grant select, insert, update, delete on table public.bollette to authenticated;

-- Rende subito visibile la tabella all'app.
notify pgrst, 'reload schema';
