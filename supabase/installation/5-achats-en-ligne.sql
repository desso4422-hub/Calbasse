-- Calbasse : achats en ligne. À coller en entier dans Supabase → SQL Editor → New query, puis Run.
-- Résultat attendu : « Success. No rows returned ».
-- FICHIER GÉNÉRÉ depuis supabase/migrations/20261202000000_achats_saspay.sql : ne pas modifier ici (npm run installation).

-- Achat d'un lot de scans payé en ligne (SasPay : Mobile Money et carte).
--
-- Jusqu'ici un lot s'achetait par WhatsApp : le client payait, on lui envoyait un code à la main.
-- Ici le paiement se fait dans l'app, et les scans arrivent tout seuls.
--
-- Règle qui tient tout : les scans ne sont crédités que par « valider_achat », et une seule fois.
-- Le webhook de SasPay peut arriver deux fois, l'app peut redemander le statut en même temps :
-- le second appel ne trouve plus l'achat « en_attente » et ne crédite rien.
--
-- Ce fichier peut être rejoué sans danger.

-- ——— Le registre des achats ———

create table if not exists public.achats (
  -- Notre référence à nous, celle qu'on renvoie à SasPay et qu'on relit dans le webhook.
  id text primary key check (id ~ '^[A-Z0-9]{8,40}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  scans integer not null check (scans between 1 and 5000),
  -- Prix affiché au client, en francs CFA entiers.
  montant integer not null check (montant > 0),
  -- Adresse donnée au moment de payer : sert au reçu, et à proposer la sauvegarde du compte.
  email text,
  fournisseur text not null default 'saspay',
  -- Côté SasPay : la session de paiement, puis la transaction une fois payée.
  session_id text,
  transaction_id text,
  -- Ce qu'on a VRAIMENT reçu, frais déduits. Jamais égal au montant affiché en mode DEDUCTED.
  net integer,
  devise text,
  statut text not null default 'en_attente' check (statut in ('en_attente', 'paye', 'echoue')),
  -- Date du crédit des scans. Non nulle = déjà crédité, on ne recommence pas.
  credite_le timestamptz,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists achats_user on public.achats (user_id, cree_le desc);
create index if not exists achats_session on public.achats (session_id);
alter table public.achats enable row level security;
revoke all on public.achats from anon, authenticated;

-- Les scans crédités par un achat en ligne ont leur propre motif, pour les distinguer
-- d'un code vendu à la main le jour où il faudra répondre à un client.
alter table public.credits_mouvements drop constraint if exists credits_mouvements_motif_check;
alter table public.credits_mouvements add constraint credits_mouvements_motif_check
  check (motif in ('bienvenue', 'code', 'cinetpay', 'saspay', 'scan', 'manuel', 'parrainage'));

-- ——— Le cycle d'un achat ———

create or replace function public.creer_achat(p_user uuid, p_scans integer, p_montant integer, p_email text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare v_id text := 'CAL' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 18));
begin
  insert into public.achats (id, user_id, scans, montant, email)
  values (v_id, p_user, p_scans, p_montant, nullif(btrim(coalesce(p_email, '')), ''));
  return v_id;
end;
$$;

-- La session de paiement n'existe qu'après l'appel à SasPay : on la rattache ensuite.
create or replace function public.lier_session_achat(p_id text, p_session_id text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.achats set session_id = p_session_id, maj_le = now()
   where id = p_id and statut = 'en_attente';
$$;

create or replace function public.lire_achat(p_id text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(a) from public.achats a where a.id = p_id;
$$;

-- Secours : si le webhook arrive sans notre référence, on retrouve l'achat par sa session.
create or replace function public.achat_par_session(p_session_id text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(a) from public.achats a where a.session_id = p_session_id order by a.cree_le desc limit 1;
$$;

-- Paiement confirmé : on crédite les scans. Appelée deux fois, elle ne crédite qu'une fois —
-- le « where statut = 'en_attente' » ferme la porte derrière le premier appel.
create or replace function public.valider_achat(p_id text, p_transaction_id text default null, p_net integer default null, p_devise text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_a public.achats;
begin
  update public.achats
     set statut = 'paye',
         transaction_id = coalesce(p_transaction_id, transaction_id),
         net = coalesce(p_net, net),
         devise = coalesce(p_devise, devise),
         credite_le = now(),
         maj_le = now()
   where id = p_id and statut = 'en_attente'
  returning * into v_a;
  if found then
    perform public.ajouter_credits(v_a.user_id, v_a.scans, 'saspay');
  end if;
  return (select to_jsonb(a) from public.achats a where a.id = p_id);
end;
$$;

-- Paiement refusé, annulé ou expiré. Un achat déjà payé n'est jamais défait ici.
create or replace function public.refuser_achat(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.achats set statut = 'echoue', maj_le = now()
   where id = p_id and statut = 'en_attente';
  return (select to_jsonb(a) from public.achats a where a.id = p_id);
end;
$$;

-- Pour toi, dans l'éditeur SQL : les achats du jour, et ce qu'ils ont vraiment rapporté.
create or replace function public.achats_du_jour()
returns table (id text, scans integer, montant integer, net integer, statut text, cree_le timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.scans, a.montant, a.net, a.statut, a.cree_le
    from public.achats a
   where a.cree_le >= date_trunc('day', now() at time zone 'Africa/Lagos')
   order by a.cree_le desc;
$$;
