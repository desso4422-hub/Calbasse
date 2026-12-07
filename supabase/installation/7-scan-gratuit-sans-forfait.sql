-- Calbasse : scan gratuit sans forfait. À coller en entier dans Supabase → SQL Editor → New query, puis Run.
-- Résultat attendu : « Success. No rows returned ».
-- FICHIER GÉNÉRÉ depuis supabase/migrations/20261207000000_gratuit_sans_forfait.sql : ne pas modifier ici (npm run installation).

-- Le scan gratuit du jour est réservé à ceux qui n'ont PAS payé.
--
-- Avant : tout le monde avait 1 scan gratuit par jour, même un client qui venait d'acheter
-- un lot de 100 scans. Son lot durait donc presque indéfiniment, et il ne rachetait jamais.
--
-- Maintenant, chaque jour :
--   • compte sans limite (illimite)        → illimité, comme avant
--   • ancien forfait à durée encore actif  → p_premium scans par jour (le forfait remplace le gratuit)
--   • a déjà payé ET a des scans en réserve → 0 gratuit : il puise dans sa réserve
--   • tous les autres                      → p_gratuit scans gratuits par jour
--
-- Les scans OFFERTS (bienvenue, parrainage, geste commercial) ne coupent rien : un nouveau
-- compte garde ses scans de bienvenue ET son scan gratuit chaque jour. Et le jour où la réserve
-- payée retombe à 0, le scan gratuit revient tout seul.
--
-- Ce fichier peut être rejoué sans danger.

-- A-t-il déjà mis de l'argent (lot en ligne, code acheté par WhatsApp, ancien CinetPay) ?
create or replace function public.a_paye(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.credits_mouvements
     where user_id = p_user and delta > 0 and motif in ('code', 'cinetpay', 'saspay')
  ) or exists (
    select 1 from public.achats where user_id = p_user and statut = 'paye'
  );
$$;

-- Combien de scans ce compte reçoit-il aujourd'hui, avant de toucher à sa réserve ?
-- (Même fonction qu'avant, avec en plus la règle « qui a payé n'a plus le gratuit du jour ».)
create or replace function public.limite_de(p_user uuid, p_gratuit integer, p_premium integer)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (select 1 from public.abonnements where user_id = p_user and jusqu_au > now() and illimite) then 1000000
    when public.forfait_de(p_user) is not null then p_premium
    when public.a_paye(p_user) and public.solde_de(p_user) > 0 then 0
    else p_gratuit
  end;
$$;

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
       s as (select public.solde_de(p_user) as solde),
       q as (select public.limite_de(p_user, p_gratuit, p_premium) as quota)
  select jsonb_build_object(
    'premium', f.forfait,
    'illimite', f.illimite,
    'solde', s.solde,
    'gratuitsRestants', greatest(0, q.quota - u.faits),
    'limite', case when f.illimite then 1000000 else q.quota + s.solde end,
    'restants', case when f.illimite then 1000000 else greatest(0, q.quota - u.faits) + s.solde end
  )
  from f, u, s, q;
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
  v_quota integer := public.limite_de(p_user, p_gratuit, p_premium);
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

  v_gratuits := greatest(0, v_quota - v_faits);
  v_restants := case when v_illimite then 1000000 else v_gratuits + v_solde end;
  v_etat := jsonb_build_object('premium', v_forfait, 'illimite', v_illimite, 'solde', v_solde,
                               'gratuitsRestants', v_gratuits, 'limite', case when v_illimite then 1000000 else v_quota + v_solde end);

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

-- Comme toutes les fonctions de quota : seule la fonction « api » (service_role) peut les appeler.
revoke all on function public.a_paye(uuid) from public, anon, authenticated;
grant execute on function public.a_paye(uuid) to service_role;
