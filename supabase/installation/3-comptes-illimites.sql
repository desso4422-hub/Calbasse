-- Calbasse : comptes illimites. À coller en entier dans Supabase → SQL Editor → New query, puis Run.
-- Résultat attendu : « Success. No rows returned ».
-- FICHIER GÉNÉRÉ depuis supabase/migrations/20261128000000_illimite.sql : ne pas modifier ici (npm run installation).

-- Comptes sans limite de scans : pour toi, pour une démonstration, pour un partenaire.
-- La limite par personne ne s'applique plus ; le plafond global du jour (BUDGET_JOUR), si.
-- Ce fichier peut être rejoué sans danger.

alter table public.abonnements add column if not exists illimite boolean not null default false;

-- Rend un compte illimité, en lui donnant au passage un forfait de longue durée.
--   select rendre_illimite('desso4422@gmail.com');
create or replace function public.rendre_illimite(p_email text, p_jours integer default 3650)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(btrim(p_email));
  if v_id is null then
    return 'Aucun compte avec cet e-mail : ' || p_email;
  end if;
  insert into public.abonnements (user_id, plan, jusqu_au, source, illimite)
  values (v_id, 'annuel', now() + make_interval(days => p_jours), 'manuel', true)
  on conflict (user_id) do update
    set plan = 'annuel', jusqu_au = greatest(now(), public.abonnements.jusqu_au) + make_interval(days => p_jours),
        source = 'manuel', illimite = true, maj_le = now();
  return 'Compte illimité : ' || p_email;
end;
$$;

-- Remet un compte dans le rang (il garde son forfait, mais retrouve la limite du jour).
create or replace function public.retirer_illimite(p_email text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(btrim(p_email));
  if v_id is null then return 'Aucun compte avec cet e-mail : ' || p_email; end if;
  update public.abonnements set illimite = false, maj_le = now() where user_id = v_id;
  return 'Limite rétablie : ' || p_email;
end;
$$;

-- Les deux fonctions qui comptent les scans tiennent compte du drapeau.
create or replace function public.limite_de(p_user uuid, p_gratuit integer, p_premium integer)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (select 1 from public.abonnements where user_id = p_user and jusqu_au > now() and illimite) then 1000000
    when public.forfait_de(p_user) is null then p_gratuit
    else p_premium
  end;
$$;

revoke all on function public.rendre_illimite(text, integer) from public, anon, authenticated, service_role;
revoke all on function public.retirer_illimite(text) from public, anon, authenticated, service_role;
revoke all on function public.limite_de(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.limite_de(uuid, integer, integer) to service_role;

create or replace function public.reserver_scan(p_user uuid, p_cle text, p_gratuit integer, p_premium integer, p_budget integer, p_par_minute integer default 6)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jour date := (now() at time zone 'Africa/Lagos')::date;
  v_forfait jsonb := public.forfait_de(p_user);
  p_limite integer := public.limite_de(p_user, p_gratuit, p_premium);
  v_scan public.scans;
  v_existe boolean;
  v_autres integer;
  v_total integer;
  v_minute integer;
begin
  -- Une seule réservation à la fois par utilisateur : pas de course entre deux envois simultanés
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  select * into v_scan from public.scans where user_id = p_user and cle = p_cle;
  v_existe := found;       -- à lire tout de suite : la requête suivante réécrit « found »

  select count(*) into v_autres from public.scans
   where user_id = p_user and jour = v_jour and cle <> p_cle
     and (statut = 'ok' or (statut = 'en_cours' and cree_le > now() - interval '3 minutes'));

  if v_existe and v_scan.statut in ('ok', 'hors_sujet') then
    return jsonb_build_object('statut', 'deja', 'scan_id', v_scan.id, 'resultat', v_scan.resultat, 'premium', v_forfait,
                              'limite', p_limite,
                              'restants', greatest(0, p_limite - v_autres - case when v_scan.statut = 'ok' and v_scan.jour = v_jour then 1 else 0 end));
  end if;
  if v_existe and v_scan.statut = 'en_cours' and v_scan.cree_le > now() - interval '3 minutes' then
    return jsonb_build_object('statut', 'en_cours', 'scan_id', v_scan.id, 'premium', v_forfait, 'limite', p_limite, 'restants', greatest(0, p_limite - v_autres - 1));
  end if;

  if v_autres >= p_limite then
    return jsonb_build_object('statut', 'quota', 'premium', v_forfait, 'limite', p_limite, 'restants', 0);
  end if;

  select count(*) into v_minute from public.scans
   where user_id = p_user and cree_le > now() - interval '1 minute' and cle <> p_cle;
  if v_minute >= p_par_minute then
    return jsonb_build_object('statut', 'trop_vite', 'premium', v_forfait, 'limite', p_limite, 'restants', greatest(0, p_limite - v_autres));
  end if;

  select count(*) into v_total from public.scans
   where jour = v_jour and (statut = 'ok' or (statut = 'en_cours' and cree_le > now() - interval '3 minutes'));
  if v_total >= p_budget then
    return jsonb_build_object('statut', 'budget', 'premium', v_forfait, 'limite', p_limite, 'restants', greatest(0, p_limite - v_autres));
  end if;

  if v_existe then    -- une photo qui avait échoué (ou une réservation périmée) : on réessaie la même ligne
    update public.scans set statut = 'en_cours', jour = v_jour, cree_le = now(), erreur = null, termine_le = null
     where id = v_scan.id returning * into v_scan;
  else
    insert into public.scans (user_id, cle, jour) values (p_user, p_cle, v_jour) returning * into v_scan;
  end if;
  return jsonb_build_object('statut', 'nouveau', 'scan_id', v_scan.id, 'premium', v_forfait, 'limite', p_limite, 'restants', greatest(0, p_limite - v_autres - 1));
end;
$$;
create or replace function public.etat_compte(p_user uuid, p_gratuit integer, p_premium integer)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with f as (select public.forfait_de(p_user) as forfait),
       l as (select forfait, public.limite_de(p_user, p_gratuit, p_premium) as limite from f)
  select jsonb_build_object(
    'premium', l.forfait,
    'limite', l.limite,
    'restants', greatest(0, l.limite - (
      select count(*)::integer from public.scans
       where user_id = p_user
         and jour = (now() at time zone 'Africa/Lagos')::date
         and (statut = 'ok' or (statut = 'en_cours' and cree_le > now() - interval '3 minutes'))
    ))
  )
  from l;
$$;
