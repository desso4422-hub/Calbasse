-- Tests de la base : psql -v ON_ERROR_STOP=1 -f tests/quota.sql (voir scripts/tester-base.sh)
\set ON_ERROR_STOP on
set client_min_messages = warning;

create or replace function pg_temp.nouveau_user() returns uuid language sql as $$
  insert into auth.users default values returning id;
$$;

do $$
declare
  u uuid := pg_temp.nouveau_user();
  r jsonb; scan1 uuid;
begin
  -- 1. Premier scan : réservé, il reste limite - 1
  r := public.reserver_scan(u, 'photo-0001', 3, 3, 1000);
  assert r->>'statut' = 'nouveau', 'premier scan: ' || r::text;
  assert (r->>'restants')::int = 2, 'restants après le 1er: ' || r::text;
  scan1 := (r->>'scan_id')::uuid;
  assert scan1 is not null, 'le scan réservé a un identifiant';

  -- 2. Même photo pendant qu'elle est en cours : pas de double analyse, pas de double décompte
  r := public.reserver_scan(u, 'photo-0001', 3, 3, 1000);
  assert r->>'statut' = 'en_cours', 'renvoi en cours: ' || r::text;
  assert (r->>'restants')::int = 2, 'le renvoi ne coûte rien: ' || r::text;

  -- 3. Une fois terminée, le renvoi rend le même résultat, sans nouveau décompte
  perform public.terminer_scan(scan1, '{"nom":"Garba"}', 'google/gemini', 2500, '{"tokens":10400}');
  r := public.reserver_scan(u, 'photo-0001', 3, 3, 1000);
  assert r->>'statut' = 'deja' and r->'resultat'->>'nom' = 'Garba', 'renvoi terminé: ' || r::text;
  assert (r->>'restants')::int = 2, 'restants après renvoi: ' || r::text;

  -- 4. Le quota : 3 scans par jour, le 4e est refusé
  r := public.reserver_scan(u, 'photo-0002', 3, 3, 1000); assert r->>'statut' = 'nouveau';
  perform public.terminer_scan((r->>'scan_id')::uuid, '{}', 'm', 1, '{}');
  r := public.reserver_scan(u, 'photo-0003', 3, 3, 1000); assert r->>'statut' = 'nouveau' and (r->>'restants')::int = 0, r::text;
  perform public.terminer_scan((r->>'scan_id')::uuid, '{}', 'm', 1, '{}');
  r := public.reserver_scan(u, 'photo-0004', 3, 3, 1000);
  assert r->>'statut' = 'quota' and (r->>'restants')::int = 0, 'quota atteint: ' || r::text;
  -- et une photo déjà analysée reste consultable même à quota atteint
  r := public.reserver_scan(u, 'photo-0001', 3, 3, 1000);
  assert r->>'statut' = 'deja', 'photo déjà faite, quota atteint: ' || r::text;

  -- 5. Le lendemain : les compteurs repartent
  update public.scans set jour = jour - 1 where user_id = u;
  r := public.reserver_scan(u, 'photo-0004', 3, 3, 1000);
  assert r->>'statut' = 'nouveau' and (r->>'restants')::int = 2, 'nouveau jour: ' || r::text;
end $$;

do $$
declare
  u uuid := pg_temp.nouveau_user();
  r jsonb; s uuid;
begin
  -- 6. Un scan en échec ne coûte rien, et se réessaie avec la même ligne
  r := public.reserver_scan(u, 'echec-0001', 2, 2, 1000); s := (r->>'scan_id')::uuid;
  perform public.echouer_scan(s, 'RodiumAI 503');
  assert (public.etat_compte(u, 2, 2)->>'restants')::int = 2, 'un échec ne compte pas';
  r := public.reserver_scan(u, 'echec-0001', 2, 2, 1000);
  assert r->>'statut' = 'nouveau' and (r->>'scan_id')::uuid = s, 'réessai sur la même ligne: ' || r::text;
  assert (select count(*) from public.scans where user_id = u) = 1, 'une seule ligne';

  -- 7. Une réservation restée en cours plus de 3 minutes (fonction interrompue) ne bloque plus personne
  update public.scans set cree_le = now() - interval '4 minutes' where id = s;
  assert (public.etat_compte(u, 2, 2)->>'restants')::int = 2, 'réservation périmée non comptée';
  r := public.reserver_scan(u, 'echec-0001', 2, 2, 1000);
  assert r->>'statut' = 'nouveau', 'reprise après réservation périmée: ' || r::text;
end $$;

do $$
declare
  a uuid := pg_temp.nouveau_user(); b uuid := pg_temp.nouveau_user(); c uuid := pg_temp.nouveau_user();
  r jsonb;
begin
  -- 8. Budget global : la limite de dépense de la journée protège ton crédit
  delete from public.scans;
  r := public.reserver_scan(a, 'budget-a-001', 10, 10, 2); assert r->>'statut' = 'nouveau';
  r := public.reserver_scan(b, 'budget-b-001', 10, 10, 2); assert r->>'statut' = 'nouveau';
  r := public.reserver_scan(c, 'budget-c-001', 10, 10, 2);
  assert r->>'statut' = 'budget', 'budget global atteint: ' || r::text;

  -- 9. Anti-rafale : pas plus de 2 scans par minute pour un même utilisateur (ici)
  delete from public.scans;
  r := public.reserver_scan(a, 'vite-0001', 50, 50, 1000, 2); assert r->>'statut' = 'nouveau';
  r := public.reserver_scan(a, 'vite-0002', 50, 50, 1000, 2); assert r->>'statut' = 'nouveau';
  r := public.reserver_scan(a, 'vite-0003', 50, 50, 1000, 2);
  assert r->>'statut' = 'trop_vite', 'rafale: ' || r::text;
end $$;

do $$
declare
  u uuid := pg_temp.nouveau_user(); r jsonb; s uuid;
begin
  -- 10. Corrections et signalements suivent l'utilisateur ; le supprimer efface tout
  r := public.reserver_scan(u, 'cascade-001', 5, 5, 1000); s := (r->>'scan_id')::uuid;
  insert into public.corrections (user_id, scan_id, proposees, finales) values (u, s, '[]', '[{"alimentId":"piron"}]');
  insert into public.signalements (user_id, jour, aliment_id, repas_nom) values (u, current_date, 'piron', 'Piron, sauce');
  delete from auth.users where id = u;
  assert (select count(*) from public.scans where user_id = u) = 0, 'scans effacés';
  assert (select count(*) from public.corrections where user_id = u) = 0, 'corrections effacées';
  assert (select count(*) from public.signalements where user_id = u) = 0, 'signalements effacés';

  -- 11. Une correction par scan : la dernière remplace la précédente (contrainte unique)
  u := pg_temp.nouveau_user();
  r := public.reserver_scan(u, 'unique-001', 5, 5, 1000); s := (r->>'scan_id')::uuid;
  insert into public.corrections (user_id, scan_id, proposees, finales) values (u, s, '[]', '[]');
  begin
    insert into public.corrections (user_id, scan_id, proposees, finales) values (u, s, '[]', '[]');
    raise exception 'la 2e correction aurait dû être refusée';
  exception when unique_violation then null; end;
end $$;

-- 11 bis. Une photo sans nourriture ne coûte pas de scan, et son renvoi rend le même résultat
do $$
declare u uuid := pg_temp.nouveau_user(); r jsonb;
begin
  r := public.reserver_scan(u, 'horssujet-1', 3, 3, 1000);
  perform public.terminer_scan((r->>'scan_id')::uuid, '{"estUnRepas":false}', 'm', 1, '{}', false);
  assert (public.etat_compte(u, 3, 3)->>'restants')::int = 3, 'hors sujet non décompté';
  r := public.reserver_scan(u, 'horssujet-1', 3, 3, 1000);
  assert r->>'statut' = 'deja' and (r->>'restants')::int = 3, 'renvoi hors sujet: ' || r::text;
end $$;


-- ——— Scans achetés : 1 gratuit par jour, puis le solde ———

do $$
declare
  u uuid := pg_temp.nouveau_user();
  r jsonb; e jsonb; i integer;
begin
  -- 13. Gratuit : 1 scan par jour, le 2e est refusé quand le solde est vide
  r := public.reserver_scan(u, 'gratuit-001', 1, 10, 1000);
  assert r->>'statut' = 'nouveau' and (r->>'limite')::int = 1 and (r->>'solde')::int = 0, 'gratuit: ' || r::text;
  perform public.terminer_scan((r->>'scan_id')::uuid, '{}', 'm', 1, '{}');
  r := public.reserver_scan(u, 'gratuit-002', 1, 10, 1000);
  assert r->>'statut' = 'quota', 'quota gratuit: ' || r::text;
  e := public.etat_compte(u, 1, 10);
  assert (e->>'restants')::int = 0 and (e->>'limite')::int = 1 and (e->>'solde')::int = 0, 'état: ' || e::text;

  -- 14. Un lot de scans débloque tout de suite, sans date limite
  assert public.ajouter_credits(u, 5, 'manuel') = 5, 'solde après achat';
  e := public.etat_compte(u, 1, 10);
  assert (e->>'solde')::int = 5 and (e->>'restants')::int = 5 and (e->>'gratuitsRestants')::int = 0, 'état avec solde: ' || e::text;

  -- 15. Les scans suivants puisent dans le solde, un par un, et seulement s'ils réussissent
  r := public.reserver_scan(u, 'achete-001', 1, 10, 1000, 100);
  assert r->>'statut' = 'nouveau' and (r->>'restants')::int = 4, 'scan sur solde: ' || r::text;
  perform public.terminer_scan((r->>'scan_id')::uuid, '{}', 'm', 1, '{}');
  assert public.solde_de(u) = 4, 'un scan réussi débite une unité : ' || public.solde_de(u);

  r := public.reserver_scan(u, 'achete-002', 1, 10, 1000, 100);
  perform public.echouer_scan((r->>'scan_id')::uuid, 'panne du modèle');
  assert public.solde_de(u) = 4, 'un scan en échec ne coûte rien : ' || public.solde_de(u);

  r := public.reserver_scan(u, 'achete-003', 1, 10, 1000, 100);
  perform public.terminer_scan((r->>'scan_id')::uuid, '{}', 'm', 1, '{}', false);
  assert public.solde_de(u) = 4, 'une photo sans nourriture ne coûte rien : ' || public.solde_de(u);

  -- 16. Le solde s'épuise, et là seulement on est bloqué
  for i in 4..7 loop
    r := public.reserver_scan(u, 'achete-' || lpad(i::text, 3, '0'), 1, 10, 1000, 100);
    assert r->>'statut' = 'nouveau', 'scan ' || i || ': ' || r::text;
    perform public.terminer_scan((r->>'scan_id')::uuid, '{}', 'm', 1, '{}');
  end loop;
  assert public.solde_de(u) = 0, 'solde épuisé : ' || public.solde_de(u);
  r := public.reserver_scan(u, 'achete-008', 1, 10, 1000, 100);
  assert r->>'statut' = 'quota' and (r->>'restants')::int = 0, 'bloqué une fois le solde vide: ' || r::text;

  -- 17. Le journal garde la trace de chaque mouvement
  assert (select count(*) from public.credits_mouvements where user_id = u and motif = 'scan') = 5, 'journal des débits';
  assert (select sum(delta) from public.credits_mouvements where user_id = u) = 0, 'somme des mouvements';
end $$;

-- ——— Lot de bienvenue : une fois par adresse e-mail ———

do $$
declare u uuid := gen_random_uuid(); v uuid := gen_random_uuid(); a uuid := pg_temp.nouveau_user();
begin
  -- 18. Un compte anonyme ne reçoit rien
  assert public.offrir_bienvenue(a, 20) = 0, 'compte anonyme : pas de lot';
  assert public.solde_de(a) = 0, 'solde anonyme';

  -- 19. Un compte avec e-mail reçoit le lot, une seule fois
  insert into auth.users (id, email) values (u, 'bienvenue@test.local');
  assert public.offrir_bienvenue(u, 20) = 20, 'premier lot';
  assert public.offrir_bienvenue(u, 20) = 0, 'pas deux fois';
  assert public.solde_de(u) = 20, 'solde après lot : ' || public.solde_de(u);

  -- 20. Supprimer son compte et recommencer avec la même adresse ne redonne rien
  delete from auth.users where id = u;
  insert into auth.users (id, email) values (v, 'BIENVENUE@test.local');
  assert public.offrir_bienvenue(v, 20) = 0, 'même adresse, pas de nouveau lot';
  assert public.solde_de(v) = 0, 'solde du compte recréé';

  -- 20 bis. Une commande remet le lot à disposition, pour les essais
  assert public.reinitialiser_bienvenue('bienvenue@test.local') like 'Le lot%', 'remise à zéro';
  assert public.offrir_bienvenue(v, 20) = 20, 'le lot repart après remise à zéro';
  delete from auth.users where id = v;
end $$;

-- ——— Codes qui portent des scans ———

do $$
declare u uuid := pg_temp.nouveau_user(); w uuid := pg_temp.nouveau_user(); codes text[]; r jsonb;
begin
  -- 21. Les codes vendus par WhatsApp donnent des scans
  select array_agg(c) into codes from public.creer_codes_scans(100, 2, 'lot test') c;
  assert array_length(codes, 1) = 2 and codes[1] ~ '^CAL-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$', 'format: ' || codes::text;
  r := public.utiliser_code(u, lower(codes[1]));
  assert r->>'statut' = 'ok' and (r->>'scans')::int = 100 and (r->>'solde')::int = 100, 'code scans: ' || r::text;
  assert public.solde_de(u) = 100, 'solde après code';
  -- 22. Un code ne sert qu'une fois
  assert public.utiliser_code(w, codes[1])->>'statut' = 'deja_utilise', 'code réutilisé';
  -- 23. Deux lots s'additionnent
  r := public.utiliser_code(u, codes[2]);
  assert (r->>'solde')::int = 200, 'deux lots: ' || r::text;
end $$;

-- ——— Abonnement à durée : les anciens codes restent valables ———

do $$
declare u uuid := pg_temp.nouveau_user(); premium jsonb;
begin
  -- 24. activer_abonnement fonctionne toujours, et les durées se cumulent
  premium := public.activer_abonnement(u, 'mensuel', 30, 'manuel');
  assert premium->>'plan' = 'mensuel', 'forfait activé: ' || premium::text;
  perform public.activer_abonnement(u, 'mensuel', 30, 'code');
  assert (select jusqu_au from public.abonnements where user_id = u) > now() + interval '59 days'
     and (select jusqu_au from public.abonnements where user_id = u) < now() + interval '61 days', 'deux mois cumulés';
end $$;

-- ——— Codes d'activation ———

do $$
declare
  a uuid := pg_temp.nouveau_user(); b uuid := pg_temp.nouveau_user();
  codes text[]; r jsonb;
begin
  -- 17. Création de codes (par toi, dans l'éditeur SQL) : 3 codes distincts au bon format
  select array_agg(c) into codes from public.creer_codes('mensuel', 30, 3, 'lot test') c;
  assert array_length(codes, 1) = 3 and codes[1] ~ '^CAL-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$' and codes[1] <> codes[2], 'format: ' || codes::text;

  -- 18. Un code active le forfait, y compris saisi en minuscules avec des espaces
  r := public.utiliser_code(a, '  ' || lower(codes[1]) || ' ');
  assert r->>'statut' = 'ok' and r->'premium'->>'plan' = 'mensuel', 'code accepté: ' || r::text;
  assert public.forfait_de(a) is not null, 'forfait actif après le code';

  -- 19. Usage unique : le même code ne sert pas à un autre
  r := public.utiliser_code(b, codes[1]);
  assert r->>'statut' = 'deja_utilise', 'code déjà utilisé: ' || r::text;
  assert public.forfait_de(b) is null, 'b reste gratuit';

  -- 20. Un code inventé est refusé, et après 5 essais ratés en une heure, plus rien n'est accepté (même un bon code)
  for i in 1..4 loop
    r := public.utiliser_code(b, 'CAL-0000-0000-000' || i);
    assert r->>'statut' = 'invalide', 'code faux: ' || r::text;
  end loop;
  r := public.utiliser_code(b, codes[2]);                      -- 5e essai : le code est bon et l'essai précédent (« deja_utilise ») comptait déjà
  assert r->>'statut' = 'trop_essais', 'blocage après 5 essais: ' || r::text;
  assert public.forfait_de(b) is null;
end $$;

-- ——— Paiement en ligne ———

do $$
declare
  u uuid := pg_temp.nouveau_user();
  id text; p jsonb;
begin
  id := public.creer_paiement(u, 'annuel', 12000);
  assert id ~ '^CAL[A-F0-9]{18}$', 'identifiant de transaction: ' || id;
  assert public.lire_paiement(id)->>'statut' = 'en_attente';
  p := public.valider_paiement(id, 365);
  assert p->>'statut' = 'accepte' and public.forfait_de(u)->>'plan' = 'annuel', 'paiement validé';
  -- Appelée une 2e fois (CinetPay renvoie la notification, l'app vérifie aussi) : pas de double abonnement
  perform public.valider_paiement(id, 365);
  assert (select jusqu_au from public.abonnements where user_id = u) < now() + interval '366 days', 'une seule prolongation';
  -- Un paiement refusé ne donne rien, et un paiement accepté ne peut plus être refusé
  id := public.creer_paiement(u, 'mensuel', 1500);
  perform public.refuser_paiement(id);
  assert public.lire_paiement(id)->>'statut' = 'refuse';
  perform public.valider_paiement(id, 30);
  assert public.lire_paiement(id)->>'statut' = 'refuse', 'un paiement refusé ne se valide pas';
end $$;

-- Supprimer l'utilisateur efface aussi son forfait et ses paiements
do $$
declare u uuid := pg_temp.nouveau_user();
begin
  perform public.activer_abonnement(u, 'mensuel', 30, 'manuel');
  perform public.creer_paiement(u, 'mensuel', 1500);
  delete from auth.users where id = u;
  assert not exists (select from public.abonnements where user_id = u) and not exists (select from public.paiements where user_id = u), 'cascade forfait et paiements';
end $$;

-- 12. Verrouillage : avec la clé publique de l'app (rôles anon / authenticated), rien n'est lisible ni appelable
do $$ begin perform public.reserver_scan(pg_temp.nouveau_user(), 'secret-0001', 5, 5, 1000); end $$;

set role anon;
do $$ begin
  begin perform count(*) from public.scans; raise exception 'anon a pu lire scans'; exception when insufficient_privilege then null; end;
  begin perform public.reserver_scan(gen_random_uuid(), 'x-0000001', 5, 5, 1000); raise exception 'anon a pu réserver'; exception when insufficient_privilege then null; end;
  begin perform * from public.stats_jour; raise exception 'anon a pu lire les stats'; exception when insufficient_privilege then null; end;
  begin perform count(*) from public.abonnements; raise exception 'anon a pu lire les abonnements'; exception when insufficient_privilege then null; end;
  begin perform count(*) from public.codes_activation; raise exception 'anon a pu lire les codes'; exception when insufficient_privilege then null; end;
  begin perform public.creer_codes('mensuel', 30, 1); raise exception 'anon a pu créer des codes'; exception when insufficient_privilege then null; end;
  begin perform public.activer_abonnement(gen_random_uuid(), 'annuel', 365, 'manuel'); raise exception 'anon a pu activer un forfait'; exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
do $$ begin
  begin perform count(*) from public.scans; raise exception 'authenticated a pu lire scans'; exception when insufficient_privilege then null; end;
  begin insert into public.corrections (user_id, scan_id, proposees, finales) values (gen_random_uuid(), gen_random_uuid(), '[]', '[]'); raise exception 'authenticated a pu écrire'; exception when insufficient_privilege then null; end;
  begin perform public.etat_compte(gen_random_uuid(), 5, 5); raise exception 'authenticated a pu appeler etat_compte'; exception when insufficient_privilege then null; end;
  begin perform public.utiliser_code(gen_random_uuid(), 'CAL-0000-0000-0000'); raise exception 'authenticated a pu essayer un code'; exception when insufficient_privilege then null; end;
  begin perform public.creer_codes('mensuel', 365, 100); raise exception 'authenticated a pu créer des codes'; exception when insufficient_privilege then null; end;
  begin perform public.activer_abonnement(gen_random_uuid(), 'annuel', 365, 'manuel'); raise exception 'authenticated a pu se donner un forfait'; exception when insufficient_privilege then null; end;
end $$;
reset role;

set role service_role;
do $$ begin
  perform public.etat_compte(gen_random_uuid(), 5, 5);       -- la fonction api, elle, y a accès
  perform count(*) from public.scans;
  begin perform public.creer_codes('mensuel', 30, 1); raise exception 'service_role a pu créer des codes'; exception when insufficient_privilege then null; end;   -- réservé à toi, dans l'éditeur SQL
end $$;
reset role;

-- ——— Sauvegarde en ligne ———
do $$
declare u uuid := gen_random_uuid(); r jsonb;
begin
  insert into auth.users (id) values (u);
  r := public.lire_sauvegarde(u);
  if (r->>'revision')::int <> 0 or r->'donnees' <> 'null'::jsonb then raise exception 'sauvegarde vide attendue: %', r; end if;
  r := public.ecrire_sauvegarde(u, '{"a":1}', 0);
  if r->>'statut' <> 'ok' or (r->>'revision')::int <> 1 then raise exception 'première écriture: %', r; end if;
  r := public.ecrire_sauvegarde(u, '{"a":2}', 0);
  if r->>'statut' <> 'conflit' or (r->>'revision')::int <> 1 then raise exception 'conflit attendu: %', r; end if;
  r := public.ecrire_sauvegarde(u, '{"a":2}', 1);
  if r->>'statut' <> 'ok' or (r->>'revision')::int <> 2 then raise exception 'seconde écriture: %', r; end if;
  if (public.lire_sauvegarde(u)->'donnees'->>'a') <> '2' then raise exception 'relecture'; end if;
  begin perform public.ecrire_sauvegarde(u, to_jsonb(repeat('x', 3100000)), 2); raise exception 'sauvegarde trop grosse acceptée'; exception when check_violation then null; end;
  delete from auth.users where id = u;
  if (select count(*) from public.sauvegardes where user_id = u) <> 0 then raise exception 'la sauvegarde doit partir avec le compte'; end if;
end $$;

set role anon;
do $$ begin
  begin perform count(*) from public.sauvegardes; raise exception 'anon a pu lire les sauvegardes'; exception when insufficient_privilege then null; end;
  begin perform public.lire_sauvegarde(gen_random_uuid()); raise exception 'anon a pu lire une sauvegarde'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
do $$ begin
  begin perform public.ecrire_sauvegarde(gen_random_uuid(), '{}', 0); raise exception 'authenticated a pu écrire une sauvegarde'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ——— Comptes illimités ———
do $$
declare u uuid := gen_random_uuid(); r jsonb; i integer;
begin
  insert into auth.users (id, email) values (u, 'illimite@test.local');
  if public.limite_de(u, 1, 10) <> 1 then raise exception 'sans forfait : limite 1 attendue'; end if;
  if public.rendre_illimite('illimite@test.local') not like 'Compte illimité%' then raise exception 'rendre_illimite'; end if;
  if public.limite_de(u, 1, 10) < 1000 then raise exception 'illimité : grande limite attendue, %', public.limite_de(u, 1, 10); end if;
  if (public.etat_compte(u, 1, 10)->>'limite')::int < 1000 then raise exception 'etat_compte ignore le drapeau'; end if;
  -- 30 scans d'affilée, bien au-delà des 10 du forfait payant
  for i in 1..30 loop
    r := public.reserver_scan(u, 'illimite-' || lpad(i::text, 4, '0'), 1, 10, 100000, 100000);
    if r->>'statut' <> 'nouveau' then raise exception 'scan % refusé : %', i, r; end if;
    perform public.terminer_scan((r->>'scan_id')::uuid, '{}', 'test', 1, '{}');
  end loop;
  -- le plafond global reste actif
  r := public.reserver_scan(u, 'illimite-budget', 1, 10, 5, 100000);
  if r->>'statut' <> 'budget' then raise exception 'le plafond global doit rester actif : %', r; end if;
  if public.retirer_illimite('illimite@test.local') not like 'Limite rétablie%' then raise exception 'retirer_illimite'; end if;
  if public.limite_de(u, 1, 10) <> 10 then raise exception 'après retrait : limite du forfait attendue'; end if;
  if public.rendre_illimite('inconnu@test.local') not like 'Aucun compte%' then raise exception 'e-mail inconnu'; end if;
  delete from auth.users where id = u;
end $$;

set role service_role;
do $$ begin
  begin perform public.rendre_illimite('x@y.z'); raise exception 'service_role a pu rendre un compte illimité'; exception when insufficient_privilege then null; end;
  perform public.limite_de(gen_random_uuid(), 1, 10);
end $$;
reset role;

-- ——— Achats en ligne (SasPay) ———
do $$
declare u uuid := gen_random_uuid(); a text; r jsonb; solde integer;
begin
  insert into auth.users (id, email) values (u, 'achat@test.local');

  a := public.creer_achat(u, 30, 600, 'achat@test.local');
  if a !~ '^[A-Z0-9]{8,40}$' then raise exception 'référence d''achat mal formée : %', a; end if;
  if (public.lire_achat(a)->>'statut') <> 'en_attente' then raise exception 'un achat naît en attente'; end if;
  if public.solde_de(u) <> 0 then raise exception 'créer un achat ne doit rien créditer'; end if;

  perform public.lier_session_achat(a, 'sess-1');
  if (public.achat_par_session('sess-1')->>'id') <> a then raise exception 'achat introuvable par sa session'; end if;

  -- Premier paiement confirmé : les scans arrivent.
  r := public.valider_achat(a, 'tx-1', 585, 'XOF');
  if r->>'statut' <> 'paye' then raise exception 'achat non validé : %', r; end if;
  if (r->>'net')::int <> 585 then raise exception 'le montant net doit être gardé'; end if;
  if public.solde_de(u) <> 30 then raise exception '30 scans attendus, % trouvés', public.solde_de(u); end if;

  -- Le webhook arrive deux fois : le solde ne bouge plus.
  perform public.valider_achat(a, 'tx-1', 585, 'XOF');
  perform public.valider_achat(a, 'tx-1', 585, 'XOF');
  if public.solde_de(u) <> 30 then raise exception 'achat crédité deux fois : % scans', public.solde_de(u); end if;
  if (select count(*) from public.credits_mouvements where user_id = u and motif = 'saspay') <> 1
    then raise exception 'un seul mouvement « saspay » attendu'; end if;

  -- Un achat déjà payé ne se refuse pas.
  perform public.refuser_achat(a);
  if (public.lire_achat(a)->>'statut') <> 'paye' then raise exception 'un achat payé a été refusé après coup'; end if;

  -- Un achat refusé ne crédite rien, et ne peut plus être validé ensuite.
  a := public.creer_achat(u, 100, 1500, null);
  perform public.refuser_achat(a);
  if (public.lire_achat(a)->>'statut') <> 'echoue' then raise exception 'achat non refusé'; end if;
  solde := public.solde_de(u);
  perform public.valider_achat(a, 'tx-2', 1450, 'XOF');
  if public.solde_de(u) <> solde then raise exception 'un achat refusé a crédité des scans'; end if;

  delete from auth.users where id = u;
end $$;

-- ——— Qui a payé n'a plus le scan gratuit du jour ———
do $$
declare u uuid := gen_random_uuid(); v uuid := gen_random_uuid(); a text; r jsonb; i integer;
begin
  insert into auth.users (id, email) values (u, 'paye@test.local'), (v, 'offert@test.local');

  -- 1. Compte neuf : il a son scan gratuit du jour.
  if public.a_paye(u) then raise exception 'un compte neuf n''a rien payé'; end if;
  if public.limite_de(u, 1, 10) <> 1 then raise exception 'sans rien : 1 gratuit attendu, % trouvé', public.limite_de(u, 1, 10); end if;

  -- 2. Les scans OFFERTS ne coupent pas le gratuit : 5 offerts + 1 gratuit = 6 utilisables.
  perform public.ajouter_credits(v, 5, 'bienvenue');
  if public.a_paye(v) then raise exception 'un lot de bienvenue n''est pas un paiement'; end if;
  if (public.etat_compte(v, 1, 10)->>'restants')::int <> 6 then raise exception 'offert : 6 restants attendus, %', public.etat_compte(v, 1, 10); end if;
  if (public.etat_compte(v, 1, 10)->>'gratuitsRestants')::int <> 1 then raise exception 'offert : le gratuit du jour reste'; end if;

  -- 3. Un lot PAYÉ en ligne : plus de gratuit, on puise dans la réserve.
  a := public.creer_achat(u, 30, 600, 'paye@test.local');
  perform public.valider_achat(a, 'tx-gratuit', 585, 'XOF');
  if not public.a_paye(u) then raise exception 'un achat payé doit compter comme un paiement'; end if;
  if public.limite_de(u, 1, 10) <> 0 then raise exception 'payé : 0 gratuit attendu, %', public.limite_de(u, 1, 10); end if;
  r := public.etat_compte(u, 1, 10);
  if (r->>'restants')::int <> 30 then raise exception 'payé : 30 restants attendus (pas 31), %', r; end if;
  if (r->>'gratuitsRestants')::int <> 0 then raise exception 'payé : plus de gratuit du jour, %', r; end if;

  -- 4. Chaque scan prend sur la réserve, aucun n'est gratuit.
  r := public.reserver_scan(u, 'paye-0001', 1, 10, 100000, 100000);
  if r->>'statut' <> 'nouveau' then raise exception 'scan payé refusé : %', r; end if;
  if (r->>'restants')::int <> 29 then raise exception 'après 1 scan : 29 restants attendus, %', r; end if;
  perform public.terminer_scan((r->>'scan_id')::uuid, '{}', 'test', 1, '{}');
  if not (select sur_credit from public.scans where id = (r->>'scan_id')::uuid)
    then raise exception 'le scan d''un client payant doit être pris sur sa réserve'; end if;
  if public.solde_de(u) <> 29 then raise exception 'réserve non débitée : %', public.solde_de(u); end if;

  -- 5. Réserve vidée : le scan gratuit du jour revient.
  for i in 2..30 loop
    r := public.reserver_scan(u, 'paye-' || lpad(i::text, 4, '0'), 1, 10, 100000, 100000);
    if r->>'statut' <> 'nouveau' then raise exception 'scan % refusé : %', i, r; end if;
    perform public.terminer_scan((r->>'scan_id')::uuid, '{}', 'test', 1, '{}');
  end loop;
  if public.solde_de(u) <> 0 then raise exception 'réserve non vidée : %', public.solde_de(u); end if;
  if public.limite_de(u, 1, 10) <> 1 then raise exception 'réserve vide : le gratuit du jour revient'; end if;
  -- il a déjà fait 30 scans aujourd'hui : le gratuit du jour est déjà consommé
  if (public.etat_compte(u, 1, 10)->>'restants')::int <> 0 then raise exception 'rien ne doit rester aujourd''hui : %', public.etat_compte(u, 1, 10); end if;

  -- 6. Un forfait à durée (ancien code vendu) remplace le gratuit par sa limite à lui.
  perform public.activer_abonnement(v, 'mensuel', 30, 'code');
  if public.limite_de(v, 1, 10) <> 10 then raise exception 'forfait : 10 par jour attendus, %', public.limite_de(v, 1, 10); end if;

  delete from auth.users where id in (u, v);
end $$;

select 'TOUS LES TESTS DE LA BASE PASSENT' as resultat;
