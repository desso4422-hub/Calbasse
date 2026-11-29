-- Calbasse : scans achetes. À coller en entier dans Supabase → SQL Editor → New query, puis Run.
-- Résultat attendu : « Success. No rows returned ».
-- FICHIER GÉNÉRÉ depuis supabase/migrations/20261129000000_scans_achetes.sql : ne pas modifier ici (npm run installation).

-- Les scans s'achètent par lots, sans date limite : 30, 100 ou 300 scans.
-- Chaque jour, un scan reste gratuit ; au-delà, on puise dans le solde acheté ou offert.
-- Un compte avec e-mail reçoit une fois un lot de bienvenue.
-- Ce fichier peut être rejoué sans danger.

-- ——— Le solde ———

create table if not exists public.credits (
  user_id uuid primary key references auth.users (id) on delete cascade,
  solde integer not null default 0 check (solde >= 0),
  offert_le timestamptz,                      -- date du lot de bienvenue, null s'il n'a pas été donné
  maj_le timestamptz not null default now()
);
alter table public.credits enable row level security;
revoke all on public.credits from anon, authenticated;

-- D'où viennent les scans, et où ils partent : de quoi répondre à un client qui conteste.
create table if not exists public.credits_mouvements (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null,
  motif text not null check (motif in ('bienvenue', 'code', 'cinetpay', 'scan', 'manuel', 'parrainage')),
  cree_le timestamptz not null default now()
);
create index if not exists credits_mouvements_user on public.credits_mouvements (user_id, cree_le desc);
alter table public.credits_mouvements enable row level security;
revoke all on public.credits_mouvements from anon, authenticated;

-- Qui a déjà reçu le lot de bienvenue. On ne garde PAS l'adresse, seulement son empreinte :
-- assez pour empêcher un deuxième lot, pas assez pour savoir de qui il s'agit.
create table if not exists public.bienvenues (
  empreinte text primary key,
  cree_le timestamptz not null default now()
);
alter table public.bienvenues enable row level security;
revoke all on public.bienvenues from anon, authenticated;

-- Un scan sait s'il a pris sur le solde : on ne débite qu'une fois le scan réussi.
alter table public.scans add column if not exists sur_credit boolean not null default false;

-- Un code d'activation peut porter des scans au lieu d'une durée.
alter table public.codes_activation add column if not exists scans integer check (scans is null or scans between 1 and 5000);
alter table public.codes_activation alter column jours drop not null;
alter table public.codes_activation alter column plan drop not null;

-- ——— Ajouter et retirer des scans ———

create or replace function public.ajouter_credits(p_user uuid, p_scans integer, p_motif text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_solde integer;
begin
  insert into public.credits (user_id, solde) values (p_user, greatest(0, p_scans))
  on conflict (user_id) do update set solde = greatest(0, public.credits.solde + p_scans), maj_le = now()
  returning solde into v_solde;
  insert into public.credits_mouvements (user_id, delta, motif) values (p_user, p_scans, p_motif);
  return v_solde;
end;
$$;

-- Le lot de bienvenue : une seule fois, et seulement pour un compte qui a un e-mail.
create or replace function public.offrir_bienvenue(p_user uuid, p_scans integer default 20)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_email text;
begin
  select email into v_email from auth.users where id = p_user;
  if v_email is null or btrim(v_email) = '' then
    return 0;                                  -- compte anonyme : rien
  end if;
  -- Un seul verrou : l'empreinte de l'adresse. Une adresse, un lot, même après suppression du compte.
  begin
    insert into public.bienvenues (empreinte) values (md5(lower(btrim(v_email))));
  exception when unique_violation then
    return 0;
  end;
  insert into public.credits (user_id, solde, offert_le) values (p_user, 0, now())
  on conflict (user_id) do update set offert_le = now();
  return public.ajouter_credits(p_user, p_scans, 'bienvenue');
end;
$$;

create or replace function public.solde_de(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select solde from public.credits where user_id = p_user), 0);
$$;

-- ——— Les codes vendus par WhatsApp portent désormais des scans ———

--   select * from creer_codes_scans(100, 10, 'lot du 29/11');
create or replace function public.creer_codes_scans(p_scans integer, p_nombre integer, p_note text default null)
returns setof text
language plpgsql
security definer
set search_path = public
as $$
declare v_code text; v_u text; i integer := 0;
begin
  while i < p_nombre loop
    v_u := upper(replace(gen_random_uuid()::text, '-', ''));
    v_code := 'CAL-' || substr(v_u, 1, 4) || '-' || substr(v_u, 5, 4) || '-' || substr(v_u, 9, 4);
    begin
      insert into public.codes_activation (code, scans, note) values (v_code, p_scans, p_note);
      i := i + 1;
      return next v_code;
    exception when unique_violation then null;
    end;
  end loop;
end;
$$;

create or replace function public.utiliser_code(p_user uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(btrim(p_code));
  v_ligne public.codes_activation;
begin
  perform pg_advisory_xact_lock(hashtextextended('code:' || p_user::text, 0));
  if (select count(*) from public.essais_codes where user_id = p_user and cree_le > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('statut', 'trop_essais');
  end if;

  select * into v_ligne from public.codes_activation where code = v_code for update;
  if not found then
    insert into public.essais_codes (user_id) values (p_user);
    return jsonb_build_object('statut', 'invalide');
  end if;
  if v_ligne.utilise_par is not null then
    insert into public.essais_codes (user_id) values (p_user);
    return jsonb_build_object('statut', 'deja_utilise');
  end if;

  update public.codes_activation set utilise_par = p_user, utilise_le = now() where code = v_code;
  if v_ligne.scans is not null then
    return jsonb_build_object('statut', 'ok', 'scans', v_ligne.scans,
                              'solde', public.ajouter_credits(p_user, v_ligne.scans, 'code'));
  end if;
  -- ancien code à durée : on le garde valable
  return jsonb_build_object('statut', 'ok', 'premium', public.activer_abonnement(p_user, v_ligne.plan, v_ligne.jours, 'code'));
end;
$$;

-- ——— Compter les scans : un gratuit par jour, puis le solde ———

create or replace function public.etat_compte(p_user uuid, p_gratuit integer, p_premium integer)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with j as (select (now() at time zone 'Africa/Lagos')::date as jour),
       f as (select public.forfait_de(p_user) as forfait,
                    exists (select 1 from public.abonnements where user_id = p_user and jusqu_au > now() and illimite) as illimite),
       u as (select (select count(*)::integer from public.scans, j
                      where user_id = p_user and scans.jour = j.jour
                        and (statut = 'ok' or (statut = 'en_cours' and cree_le > now() - interval '3 minutes'))) as faits),
       s as (select public.solde_de(p_user) as solde)
  select jsonb_build_object(
    'premium', f.forfait,
    'illimite', f.illimite,
    'solde', s.solde,
    'gratuitsRestants', greatest(0, p_gratuit - u.faits),
    'limite', case when f.illimite then 1000000 else p_gratuit + s.solde end,
    'restants', case when f.illimite then 1000000 else greatest(0, p_gratuit - u.faits) + s.solde end
  )
  from f, u, s;
$$;

create or replace function public.reserver_scan(p_user uuid, p_cle text, p_gratuit integer, p_premium integer, p_budget integer, p_par_minute integer default 6)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jour date := (now() at time zone 'Africa/Lagos')::date;
  v_illimite boolean := exists (select 1 from public.abonnements where user_id = p_user and jusqu_au > now() and illimite);
  v_forfait jsonb := public.forfait_de(p_user);
  v_solde integer := public.solde_de(p_user);
  v_scan public.scans;
  v_existe boolean;
  v_faits integer;
  v_gratuits integer;
  v_restants integer;
  v_sur_credit boolean;
  v_total integer;
  v_minute integer;
  v_etat jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  select * into v_scan from public.scans where user_id = p_user and cle = p_cle;
  v_existe := found;

  select count(*) into v_faits from public.scans
   where user_id = p_user and jour = v_jour and cle <> p_cle
     and (statut = 'ok' or (statut = 'en_cours' and cree_le > now() - interval '3 minutes'));

  v_gratuits := greatest(0, p_gratuit - v_faits);
  v_restants := case when v_illimite then 1000000 else v_gratuits + v_solde end;
  v_etat := jsonb_build_object('premium', v_forfait, 'illimite', v_illimite, 'solde', v_solde,
                               'gratuitsRestants', v_gratuits, 'limite', case when v_illimite then 1000000 else p_gratuit + v_solde end);

  if v_existe and v_scan.statut in ('ok', 'hors_sujet') then
    -- ce scan-là a déjà consommé sa place : gratuite (on la retire) ou payée (le solde est déjà débité)
    if v_scan.statut = 'ok' and v_scan.jour = v_jour and not v_scan.sur_credit then
      v_gratuits := greatest(0, v_gratuits - 1);
      v_restants := case when v_illimite then 1000000 else v_gratuits + v_solde end;
      v_etat := v_etat || jsonb_build_object('gratuitsRestants', v_gratuits);
    end if;
    return v_etat || jsonb_build_object('statut', 'deja', 'scan_id', v_scan.id, 'resultat', v_scan.resultat, 'restants', greatest(0, v_restants));
  end if;
  if v_existe and v_scan.statut = 'en_cours' and v_scan.cree_le > now() - interval '3 minutes' then
    return v_etat || jsonb_build_object('statut', 'en_cours', 'scan_id', v_scan.id, 'restants', greatest(0, v_restants - 1));
  end if;

  if v_restants <= 0 then
    return v_etat || jsonb_build_object('statut', 'quota', 'restants', 0);
  end if;

  select count(*) into v_minute from public.scans
   where user_id = p_user and cree_le > now() - interval '1 minute' and cle <> p_cle;
  if v_minute >= p_par_minute then
    return v_etat || jsonb_build_object('statut', 'trop_vite', 'restants', v_restants);
  end if;

  select count(*) into v_total from public.scans
   where jour = v_jour and (statut = 'ok' or (statut = 'en_cours' and cree_le > now() - interval '3 minutes'));
  if v_total >= p_budget then
    return v_etat || jsonb_build_object('statut', 'budget', 'restants', v_restants);
  end if;

  v_sur_credit := (v_gratuits <= 0) and not v_illimite;

  if v_existe then
    update public.scans set statut = 'en_cours', jour = v_jour, cree_le = now(), erreur = null, termine_le = null, sur_credit = v_sur_credit
     where id = v_scan.id returning * into v_scan;
  else
    insert into public.scans (user_id, cle, jour, sur_credit) values (p_user, p_cle, v_jour, v_sur_credit) returning * into v_scan;
  end if;
  return v_etat || jsonb_build_object('statut', 'nouveau', 'scan_id', v_scan.id, 'restants', greatest(0, v_restants - 1));
end;
$$;

-- Le solde n'est débité qu'une fois le scan réussi et compté.
create or replace function public.terminer_scan(p_scan uuid, p_resultat jsonb, p_modele text, p_duree integer, p_usage jsonb, p_compte boolean default true)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_scan public.scans;
begin
  update public.scans
     set statut = case when p_compte then 'ok' else 'hors_sujet' end,
         resultat = p_resultat, modele = p_modele, duree_ms = p_duree, usage = p_usage, termine_le = now()
   where id = p_scan returning * into v_scan;
  if found and p_compte and v_scan.sur_credit then
    perform public.ajouter_credits(v_scan.user_id, -1, 'scan');
  end if;
end;
$$;

-- Pour tes essais : rend le lot de bienvenue à nouveau disponible pour une adresse.
create or replace function public.reinitialiser_bienvenue(p_email text)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.bienvenues where empreinte = md5(lower(btrim(p_email)));
  update public.credits set offert_le = null
   where user_id in (select id from auth.users where lower(email) = lower(btrim(p_email)));
  return 'Le lot de bienvenue est de nouveau disponible pour ' || p_email;
end;
$$;

revoke all on function public.reinitialiser_bienvenue(text) from public, anon, authenticated, service_role;

-- Pour toi, dans l'éditeur SQL : offrir des scans à quelqu'un.
create or replace function public.offrir_scans(p_email text, p_scans integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(btrim(p_email));
  if v_id is null then return 'Aucun compte avec cet e-mail : ' || p_email; end if;
  return p_scans || ' scans ajoutés, nouveau solde : ' || public.ajouter_credits(v_id, p_scans, 'manuel');
end;
$$;

revoke all on function public.ajouter_credits(uuid, integer, text) from public, anon, authenticated;
revoke all on function public.offrir_bienvenue(uuid, integer) from public, anon, authenticated;
revoke all on function public.solde_de(uuid) from public, anon, authenticated;
revoke all on function public.creer_codes_scans(integer, integer, text) from public, anon, authenticated, service_role;
revoke all on function public.offrir_scans(text, integer) from public, anon, authenticated, service_role;
grant execute on function public.ajouter_credits(uuid, integer, text) to service_role;
grant execute on function public.offrir_bienvenue(uuid, integer) to service_role;
grant execute on function public.solde_de(uuid) to service_role;
