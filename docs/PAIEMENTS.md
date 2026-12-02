# Encaisser les lots de scans (SasPay)

Un lot de scans s'achète dans l'app, en Mobile Money ou par carte. SasPay héberge la page de
paiement ; Calbasse ne voit jamais le numéro ni la carte du client.

Tableau de bord : <https://app.saspay.me> — **deux comptes séparés**, Sandbox et Live, avec chacun
ses clés, ses webhooks et ses réglages. Ce qu'on change d'un côté ne traverse pas.

## Ce que le serveur fait, et pourquoi

```
l'app            le serveur Calbasse              SasPay
  │  POST /achats        │                           │
  │─────────────────────▶│  crée une session ───────▶│
  │  url de paiement  ◀──│◀────── checkout_url ──────│
  │                      │                           │
  │  le client paie sur la page SasPay ─────────────▶│
  │                      │◀── webhook signé ─────────│
  │                      │─── « c'est vraiment payé ? » ▶
  │                      │◀── SUCCESS ───────────────│
  │                      │  crédite les scans        │
  │  GET /achats/:id  ──▶│                           │
```

Trois règles tiennent la sécurité, et chacune répond à une façon de perdre de l'argent :

**Le crédit ne passe que par la vérification.** Ni le retour du client depuis la page de paiement,
ni le webhook ne créditent par eux-mêmes : les deux déclenchent la même question posée à SasPay. Un
webhook forgé, même parfaitement imité, n'offre donc rien.

**Un achat ne se crédite qu'une fois.** Le `where statut = 'en_attente'` de `valider_achat` ferme la
porte derrière le premier crédit. Le webhook peut arriver cinq fois, l'app peut demander en même
temps : le solde ne bouge qu'une fois.

**Un achat raté n'est jamais fermé.** SasPay laisse sa page ouverte après un échec, avec un bouton
« Réessayer ». Si on marquait l'achat comme échoué au premier refus, le client qui réessaie et paie
ne recevrait rien. On ne ferme qu'à l'expiration ou à l'annulation de la session.

## Les réglages, des deux côtés

Dans SasPay, **Paramètres → Frais → Encaissements → Mode de frais par défaut** doit être sur
**« Déduits »**. Sinon les frais s'ajoutent au prix affiché : un lot à 1 500 F est débité 1 622 F, et
le client le découvre au dernier écran. Le code envoie bien `DEDUCTED` à chaque paiement, mais
SasPay l'ignore en silence tant que « Override client par transaction » est éteint — aucune erreur,
aucun avertissement. Le réglage du compte est donc le seul qui compte.

Les frais observés en novembre 2026 : **environ 8 %** (27 F de passerelle + 95 F de plateforme sur
1 500 F). En mode « Déduits », un lot à 600 F rapporte ~551 F, un lot à 1 500 F ~1 378 F.

Dans Supabase, **Edge Functions → Secrets** :

| Secret | Bac à sable | Réel |
| --- | --- | --- |
| `SASPAY_API_KEY` | `sk_test_…`, scope **PAYIN** | `sk_live_…`, scope **PAYIN** |
| `SASPAY_WEBHOOK_SECRET` | le secret du webhook sandbox | celui du webhook live |
| `SASPAY_URL_API` | `https://sandbox-api.saspay.me/api/v1` | `https://api.saspay.me/api/v1` |

Sans ces secrets, l'achat en ligne s'éteint tout seul : l'app repasse au bouton WhatsApp et aux
codes d'activation. Rien ne casse.

Le scope **PAYIN** et pas **BOTH** : cette clé ne doit pas pouvoir sortir d'argent du compte.

## Le webhook

À créer dans SasPay, **Webhooks**, sur chacun des deux comptes :

```
https://eswduezpawevggnvbpfy.supabase.co/functions/v1/api/saspay/webhook
```

Abonnements : `transaction.success` et `transaction.failed`.

**Le secret de signature n'est affiché qu'une seule fois**, à la création. Il n'est jamais
réaffichable, même par le tableau de bord. S'il est perdu, il faut en générer un nouveau et le
remplacer dans Supabase.

Dans les réglages de la fonction Supabase, **« Verify JWT » doit rester désactivé** : SasPay appelle
sans jeton Supabase, et la fonction vérifie elle-même la signature.

Le serveur répond **toujours 2xx** sur cette adresse, même à une signature fausse. Ce n'est pas un
relâchement : rien n'est crédité sans signature valable, revérifiée ensuite auprès de SasPay. Mais
SasPay exige une réponse 2xx à sa requête de contrôle pour accepter l'adresse, et cette requête
n'est pas signée avec le secret qu'on possède. Un refus empêchait purement et simplement de créer
le webhook. Une signature refusée laisse `{"ok": false, "erreur": "signature"}` dans la réponse et
une ligne dans les journaux de la fonction.

## Tester en bac à sable

Le dernier chiffre du numéro décide du résultat, quel que soit le réseau :

| Finit par | Résultat |
| --- | --- |
| `0` | payé |
| `1` | échec |
| `2` | solde insuffisant |
| `9` | reste en attente indéfiniment |

Les cinq cas qui comptent, tous vérifiés le 2 décembre 2026 :

- paiement réussi → les scans arrivent ;
- le même webhook rejoué → le solde ne bouge plus ;
- paiement échoué → aucun scan ;
- échec **puis** réussite sur la même page → les scans arrivent ;
- achat abandonné → reste `en_attente`, aucun scan.

Pour regarder ce qui s'est passé, dans l'éditeur SQL :

```sql
select statut, scans, montant, net, devise, credite_le
from public.achats order by cree_le desc limit 10;

select public.achats_du_jour();
```

`net` est ce qui arrive vraiment sur le compte, frais déduits. C'est ce chiffre-là qui compte pour
savoir ce qu'une journée a rapporté — jamais `montant`, qui n'est que le prix affiché.

## Passer en réel

1. Sur le compte **Live**, mettre le mode de frais sur « Déduits ».
2. Créer une clé `sk_live_…`, scope **PAYIN**.
3. Créer le webhook live vers la même adresse, mêmes abonnements, copier le secret.
4. Remplacer les trois secrets dans Supabase, `SASPAY_URL_API` sur l'adresse de production.
5. **Faire un premier vrai paiement de 600 F avec son propre numéro**, et vérifier que les scans
   arrivent et que le montant débité est rond.

Tant que l'étape 5 n'est pas passée, ne pas annoncer le paiement aux utilisateurs.

Fait le 2 décembre 2026 : un lot de 30 scans affiché 600 F, débité 598 F (l'écart vient de
l'arrondi de l'opérateur, pas des frais), scans crédités. Puis le même achat depuis l'app, sur un
compte réel : les scans arrivent et le compteur bouge.

## Si quelque chose cloche

**Le bouton dit encore « Acheter … » et renvoie sur WhatsApp** : le serveur n'a pas les deux
secrets. Vérifier avec `curl …/functions/v1/api/sante` que `achatEnLigne` vaut `true`.

**Le client a payé mais n'a rien reçu** : regarder **Journal des webhooks** dans SasPay. Une
livraison en échec se renvoie à la main depuis le tableau de bord. Sinon, rouvrir l'écran dans
l'app suffit : elle redemande le statut, et le serveur revérifie auprès de SasPay.

**`statut` reste `en_attente` après un échec** : c'est voulu, voir plus haut. La session reste
ouverte pour un nouvel essai.
