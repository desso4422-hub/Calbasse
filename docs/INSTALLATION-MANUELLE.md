# Mettre Calbasse en ligne sur Supabase (sans rien partager de secret)

Tu fais quelques étapes dans ton projet Supabase, en copiant-collant des fichiers.
Tu ne donnes à personne ta clé RodiumAI : c'est toi qui la colles dans Supabase.

Les fichiers sont dans le dossier `supabase/installation/`, à utiliser **dans l'ordre des numéros** :

| Fichier | Où le coller | Rôle |
|---|---|---|
| `1-base-de-donnees.sql` | SQL Editor | tables et règles (comptage des scans, quotas…) |
| `2-sauvegarde-des-donnees.sql` | SQL Editor | sauvegarde en ligne du profil et des repas (compte avec e-mail) |
| `3-comptes-illimites.sql` | SQL Editor | comptes sans limite de scans (le tien, une démonstration) |
| `4-scans-achetes.sql` | SQL Editor | les scans s'achètent par lots, sans date limite |
| `5-achats-en-ligne.sql` | SQL Editor | paiements en ligne (SasPay) |
| `6-numeros-de-telephone.sql` | SQL Editor | numéro de téléphone du compte |
| `7-scan-gratuit-sans-forfait.sql` | SQL Editor | plus de scan gratuit quotidien quand on a payé |
| `8-fonction-api.ts` | Edge Functions → `api` | le « serveur » de Calbasse (reconnaissance des plats) |

Le fichier `.ts` porte toujours le DERNIER numéro du dossier : s'il y a une nouvelle migration un jour, il s'appellera `9-fonction-api.ts`. Regarde le dossier, c'est le seul fichier `.ts`.

Si tu as déjà fait les étapes 1 à 3 d'une version précédente, ne refais que ce qui est nouveau (voir « Mise à jour »).

## Étape 1 : la base de données

1. **SQL Editor** → **New query**.
2. Copie tout le contenu de `1-base-de-donnees.sql`, colle, clique **Run**. Résultat attendu : « Success. No rows returned ».
3. Recommence avec les autres fichiers `.sql`, dans l'ordre des numéros (nouvelle requête, coller, Run à chaque fois).

## Étape 2 : l'inscription par e-mail

Il n'y a **pas d'inscription anonyme** : on ouvre un compte avec son e-mail, confirmé par un code.

**Authentication → Sign In / Providers** :

- **Email** : activé.
- **Allow anonymous sign-ins** : **désactivé**.

> Si tu mets à jour une installation qui existait avant : désactive les comptes anonymes seulement **après** avoir déployé la nouvelle fonction et publié la nouvelle version de l'app. Les comptes anonymes déjà créés continuent de fonctionner (leur session se renouvelle) et l'app leur demande d'ajouter leur e-mail : ils gardent leurs repas et leurs scans achetés.

## Étape 3 : le serveur (fonction `api`)

1. **Edge Functions** → la fonction `api` (ou **Deploy a new function → Via Editor** si elle n'existe pas ; nom exact : `api`).
2. Efface tout le code, colle le contenu de `8-fonction-api.ts` (le seul fichier `.ts` du dossier), clique **Deploy**.
3. « Verify JWT » : laisse-le désactivé si Supabase te le permet (le contrôle de ton projet te dira si ça bloque).

## Étape 4 : ta clé RodiumAI

**Edge Functions → Secrets** : ajoute `RODIUMAI_API_KEY` (valeur : ta clé `rd_sk_…`).
Autres secrets facultatifs : `SCANS_BIENVENUE`, `SCANS_GRATUITS`, `BUDGET_JOUR`, `PRIX_MENSUEL`, `PRIX_ANNUEL`. Sans eux : **10 scans offerts à l'ouverture du compte**, **0 scan gratuit par jour**, 1 500 FCFA/mois, 12 000 FCFA/an.

## Étape 5 : les e-mails de connexion (indispensable pour le compte avec e-mail)

L'utilisateur reçoit un **code à 6 chiffres** par e-mail. Il faut deux réglages.

### 5a. Mettre le code dans les modèles d'e-mail

Par défaut, Supabase envoie un lien, pas un code. **Authentication → Email Templates** (ou *Emails → Templates*) :

1. Ouvre **Magic Link**. Remplace le contenu par :
   ```html
   <h2>Ton code Calbasse</h2>
   <p>Entre ce code dans l'application :</p>
   <p style="font-size:28px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
   <p>Si tu n'as rien demandé, ignore ce message.</p>
   ```
   et mets comme objet : `Ton code Calbasse`.
2. Ouvre **Confirm signup** et colle exactement le même contenu et le même objet. C'est celui que reçoit quelqu'un qui ouvre son compte pour la première fois : sans lui, personne ne peut s'inscrire.
3. Ouvre **Change Email Address** et colle encore le même contenu et le même objet. C'est celui que reçoivent les anciens comptes anonymes qui ajoutent leur e-mail.

L'important est `{{ .Token }}` : c'est le code. Les trois modèles doivent le contenir.

### 5b. Brancher un vrai service d'envoi d'e-mails

L'envoi intégré de Supabase ne livre qu'aux membres de ton équipe et très peu par heure : il ne convient pas à de vrais utilisateurs. Le plus simple et gratuit (300 e-mails par jour) : **Brevo**.

1. Crée un compte sur brevo.com, puis dans **Senders** valide une adresse d'expéditeur (Brevo t'envoie un e-mail de confirmation). Prends une adresse que tu relis, par exemple ton e-mail de contact.
2. Dans Brevo : **SMTP & API → SMTP** : note le *login* et crée une *clé SMTP* (mot de passe).
3. Dans Supabase : **Authentication → Emails → SMTP Settings** (ou Project Settings → Authentication) : active « Enable custom SMTP » et remplis :
   - Sender email : l'adresse validée chez Brevo, sender name : `Calbasse`
   - Host : `smtp-relay.brevo.com`, Port : `587`
   - Username : ton login Brevo, Password : la clé SMTP
4. **Authentication → Rate Limits** : « emails sent per hour » : mets 30 ou plus.

## Étape 6 : m'envoyer deux informations publiques

- l'adresse du projet : `https://xxxxxxxx.supabase.co`
- la clé **publishable** : `sb_publishable_…` (faite pour être dans l'app)

Ne m'envoie jamais la clé « secret » ni `service_role`. Je lance alors `npm run verifier:projet -- <adresse> <clé> [photo.jpg]`.

## Mise à jour (tu as déjà installé une version précédente)

Colle seulement les fichiers nouveaux dans l'ordre des numéros, puis remplace le code de la fonction `api` par le fichier `.ts` du dossier (le dernier numéro) et clique Deploy.

## Si ça ne marche pas

Écris-moi le message d'erreur exact (ou une capture). Les journaux : Edge Functions → `api` → **Logs**.

## Générer des codes pour vendre des scans

Dans **SQL Editor** :

```sql
select * from creer_codes_scans(30, 5);    -- 5 codes de 30 scans
select * from creer_codes_scans(100, 10);  -- 10 codes de 100 scans
select * from creer_codes_scans(300, 3);   -- 3 codes de 300 scans
```

Envoie le code au client par WhatsApp après son paiement Mobile Money. Il le saisit dans l'app, et ses
scans arrivent tout de suite. Un code ne sert qu'une fois.

Pour offrir des scans à quelqu'un, sans code :

```sql
select offrir_scans('son@email.com', 50);
```

Les prix et les lots se règlent avec le secret `LOTS_SCANS` :
`[{"scans":30,"prix":600},{"scans":100,"prix":1500},{"scans":300,"prix":3500}]`.
Le lot offert à l'inscription se règle avec `SCANS_BIENVENUE` (20 par défaut).

## Se donner un compte sans limite (pour tester)

Il faut d'abord avoir sauvegardé son compte dans l'app avec son e-mail.

```sql
select rendre_illimite('ton@email.com');
```

Le compte reçoit un forfait de dix ans et ne compte plus ses scans. Le plafond global du
projet (300 scans par jour, réglable avec le secret `BUDGET_JOUR`) reste actif : c'est lui qui
protège ton crédit RodiumAI.

Pour remettre ce compte dans le rang :

```sql
select retirer_illimite('ton@email.com');
```
