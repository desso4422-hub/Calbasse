import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';
import { Logo } from '../components/Graphiques';
import { Icone } from '../components/Icone';
import { T } from '../components/T';
import { Bouton, BoutonRond, Carte, Ecran, Etiquette } from '../components/ui';
import { codeComplet, formaterCode } from '../lib/code.ts';
import { emailValide } from '../lib/sauvegarde.ts';
import { lienWhatsApp } from '../lib/contact.ts';
import { CONTACT, ECRIRE } from '../lib/mentions.ts';
import { formater } from '../lib/nutrition.ts';
import { serveurConfigure, type EtatCompteServeur } from '../services/api';
import { acheterLot, chargerOffre, ErreurPaiement, lotsParDefaut, suivreAchat, utiliserCode, type Lot, type Offre } from '../services/paiement';
import { ecouterMeta, lireMeta, type MetaCompte } from '../services/sauvegarde';
import { SCANS_BIENVENUE, SCANS_GRATUITS, soldeScans, useStore } from '../state/store';
import { couleurs, polices } from '../theme';

/**
 * Les scans s'achètent par lots, sans date limite.
 *
 * Deux chemins, selon ce que le serveur annonce : le paiement dans l'app (Mobile Money ou carte,
 * page SasPay, scans crédités tout seuls), ou l'ancien — payer par WhatsApp et saisir un code.
 * Le second reste là tant que le premier n'est pas branché, et comme filet s'il tombe.
 */

/** Saisie d'un code : le client paie en Mobile Money, tu lui envoies un code. */
function SaisieCode({ onActive }: { onActive: (compte: EtatCompteServeur, scans: number) => void }) {
  const [code, setCode] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const activer = async () => {
    setEnCours(true);
    setMessage(null);
    try {
      const { scansAjoutes, ...compte } = await utiliserCode(code);
      setCode('');
      onActive(compte, scansAjoutes);
    } catch (e) {
      setMessage(e instanceof ErreurPaiement ? e.message : 'Le code n’a pas pu être vérifié.');
    } finally {
      setEnCours(false);
    }
  };

  return (
    <View style={{ gap: 8 }}>
      <T g={800} taille={15}>
        J’ai un code
      </T>
      <View style={{ height: 56, borderRadius: 16, borderWidth: 1.5, borderColor: couleurs.traits, backgroundColor: couleurs.blanc, paddingHorizontal: 14, justifyContent: 'center' }}>
        <TextInput
          value={code}
          onChangeText={(t) => setCode(formaterCode(t))}
          placeholder="CAL-XXXX-XXXX-XXXX"
          placeholderTextColor="#B8A27F"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={19}
          accessibilityLabel="Code d’activation"
          style={{ height: '100%', fontFamily: polices[700], fontSize: 17, color: couleurs.encre }}
        />
      </View>
      {message ? (
        <T taille={13} interligne={1.4} couleur={couleurs.terreCuite}>
          {message}
        </T>
      ) : null}
      <Bouton titre="Ajouter mes scans" variante="contour" hauteur={50} onPress={activer} chargement={enCours} desactive={!codeComplet(code)} />
    </View>
  );
}

function CarteLot({ lot, choisi, onPress, populaire }: { lot: Lot; choisi: boolean; onPress: () => void; populaire?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: choisi }}
      accessibilityLabel={`${lot.scans} scans pour ${lot.prix} francs`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: choisi ? couleurs.terreDouce : couleurs.blanc,
        borderWidth: choisi ? 2 : 1,
        borderColor: choisi ? couleurs.terreCuite : couleurs.traits,
        borderRadius: 18,
        padding: 14,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T g={800} taille={19}>
            {lot.scans} scans
          </T>
          {populaire ? <Etiquette texte="le plus pris" ton="feuille" petite /> : null}
        </View>
        <T taille={12} couleur={couleurs.encre2}>
          {Math.round(lot.prix / lot.scans)} F le scan · sans date limite
        </T>
      </View>
      <T g={800} taille={19} couleur={couleurs.terreFoncee}>
        {formater(lot.prix)} F
      </T>
    </Pressable>
  );
}

export default function Premium() {
  const { etat, dispatch } = useStore();
  const [offre, setOffre] = useState<Offre | null>(null);
  const [choisi, setChoisi] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const [meta, setMeta] = useState<MetaCompte | null>(null);
  const [email, setEmail] = useState('');
  const [paiementEnCours, setPaiementEnCours] = useState(false);

  useEffect(() => {
    chargerOffre().then(setOffre);
    lireMeta().then(setMeta);
    return ecouterMeta(setMeta);
  }, []);

  const lots = offre?.lots ?? lotsParDefaut;
  const lot = lots[Math.min(choisi, lots.length - 1)];
  const solde = soldeScans(etat);
  const gratuits = offre?.scansGratuits ?? SCANS_GRATUITS;
  const offerts = offre?.scansOfferts ?? SCANS_BIENVENUE;
  const illimite = etat.serveur?.illimite;
  const lien = lienWhatsApp(CONTACT, `Bonjour, je veux ${lot.scans} scans Calbasse (${formater(lot.prix)} FCFA).`);

  // SasPay exige une adresse ; celle du compte sert d'office, sinon on la demande ici.
  const achatEnLigne = !!offre?.achatEnLigne;
  const adresse = (meta?.email ?? email).trim();
  const adressePrete = emailValide(adresse);

  /**
   * Le client revient de la page de paiement. On ne le croit pas : on redemande au serveur, qui
   * redemande à SasPay. Et on insiste un moment, parce que la confirmation de l'opérateur peut
   * mettre quelques secondes — voire arriver après que le client a fermé la page.
   */
  const attendreLeVerdict = async (achatId: string) => {
    for (let essai = 0; essai < 20; essai++) {
      const r = await suivreAchat(achatId).catch(() => null);
      if (r?.statut === 'paye') {
        if (r.compte) dispatch({ type: 'majCompteServeur', compte: r.compte });
        setMessage(`Paiement reçu. ${r.scans} scans ajoutés.`);
        return;
      }
      if (r?.statut === 'echoue') {
        setMessage('Le paiement n’est pas allé au bout. Rien ne t’a été débité : tu peux réessayer.');
        return;
      }
      await new Promise((ok) => setTimeout(ok, 3000));
    }
    // On ne sait pas trancher : SasPay laisse sa page ouverte après un échec, pour qu'on puisse
    // réessayer. Le message doit donc couvrir les deux cas sans en affirmer un.
    setMessage('Pas encore de confirmation. Si le paiement n’est pas passé, rien ne t’a été débité : réessaie. S’il est passé, tes scans arriveront tout seuls — rouvre cet écran dans une minute.');
  };

  const payer = async () => {
    if (!adressePrete) {
      setMessage('Mets ton e-mail : SasPay en a besoin pour le reçu.');
      return;
    }
    setPaiementEnCours(true);
    setMessage(null);
    try {
      const achat = await acheterLot(lot.scans, adresse, etat.profil?.prenom);
      await attendreLeVerdict(achat.achatId);
    } catch (e) {
      setMessage(e instanceof ErreurPaiement ? e.message : 'Le paiement n’a pas pu démarrer. Réessaie.');
    } finally {
      setPaiementEnCours(false);
    }
  };

  const apresCode = (compte: EtatCompteServeur, scans: number) => {
    dispatch({ type: 'majCompteServeur', compte });
    setMessage(scans > 0 ? `${scans} scans ajoutés. Il t’en reste ${compte.solde ?? scans}.` : null);
  };

  if (!serveurConfigure) {
    return (
      <Ecran padding={24} bas={<Bouton titre="Fermer" onPress={() => router.back()} />}>
        <BoutonRond icone="croix" label="Fermer" onPress={() => router.back()} />
        <T g={800} taille={26}>
          Bientôt disponible
        </T>
        <T taille={15} interligne={1.5} couleur={couleurs.encre2}>
          L’achat de scans nécessite le serveur Calbasse.
        </T>
      </Ecran>
    );
  }

  return (
    <Ecran
      padding={24}
      bas={
        <>
          {message ? (
            <T taille={13} couleur={couleurs.feuille} centre interligne={1.4} accessibilityLiveRegion="polite">
              {message}
            </T>
          ) : null}
          {achatEnLigne ? (
            <Bouton
              titre={paiementEnCours ? 'Paiement en cours…' : `Payer ${formater(lot.prix)} F · ${lot.scans} scans`}
              icone="eclair"
              chargement={paiementEnCours}
              desactive={!adressePrete}
              onPress={payer}
            />
          ) : lien ? (
            <Bouton titre={`Acheter ${lot.scans} scans · ${formater(lot.prix)} F`} icone="telephone" onPress={() => Linking.openURL(lien).catch(() => {})} />
          ) : (
            <T g={600} taille={13} centre interligne={1.4}>
              Pour acheter des scans, {ECRIRE}.
            </T>
          )}
          <Bouton variante="lien" titre="Plus tard" onPress={() => router.back()} />
        </>
      }
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <BoutonRond icone="croix" label="Fermer" onPress={() => router.back()} />
        <Logo />
      </View>

      <View style={{ gap: 8 }}>
        <T g={800} taille={32} interligne={1.1} espacement={-0.03} accessibilityRole="header">
          {illimite ? 'Compte sans limite' : solde > 0 ? `${solde} scans en réserve` : 'Prends des scans'}
        </T>
        <T taille={15} interligne={1.5} couleur={couleurs.encre2}>
          {illimite
            ? 'Tu scannes autant que tu veux.'
            : solde > 0
              ? 'Tes scans n’expirent pas. Tu les utilises quand tu veux, au rythme que tu veux.'
              : `Tu as ${gratuits} scan gratuit par jour. Avec un lot, tu scannes tous tes repas, sans date limite.`}
        </T>
      </View>

      {!illimite && !meta ? (
        <Pressable
          onPress={() => router.push('/compte')}
          accessibilityRole="button"
          accessibilityLabel={`Sauvegarder mon compte et recevoir ${offerts} scans offerts`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            backgroundColor: couleurs.feuilleDouce,
            borderWidth: 2,
            borderColor: couleurs.feuille,
            borderRadius: 18,
            padding: 14,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <T g={800} taille={17}>
              {offerts} scans offerts
            </T>
            <T taille={13} interligne={1.4} couleur={couleurs.encre2}>
              Sauvegarde ton compte avec ton e-mail. C’est gratuit, et tu retrouves tes données si tu changes de téléphone.
            </T>
          </View>
          <Icone nom="droite" taille={18} couleur={couleurs.feuille} />
        </Pressable>
      ) : null}

      {illimite ? null : (
        <View style={{ gap: 10 }}>
          {lots.map((l, i) => (
            <CarteLot key={l.scans} lot={l} choisi={i === Math.min(choisi, lots.length - 1)} populaire={i === 1} onPress={() => setChoisi(i)} />
          ))}
        </View>
      )}

      {achatEnLigne && !meta ? (
        <View style={{ gap: 8 }}>
          <T g={700} taille={13}>
            Ton e-mail{' '}
            <T g={500} taille={13} couleur={couleurs.encre2}>
              (pour le reçu)
            </T>
          </T>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="toi@exemple.com"
            placeholderTextColor="#B8A27F"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            accessibilityLabel="Ton adresse e-mail, pour le reçu"
            style={{ height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: couleurs.traits, backgroundColor: couleurs.blanc, paddingHorizontal: 14, fontFamily: polices[600], fontSize: 16, color: couleurs.encre }}
          />
        </View>
      ) : null}

      <Carte style={{ backgroundColor: couleurs.sable, borderWidth: 0, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icone nom="info" taille={18} couleur={couleurs.terreFoncee} />
          <T g={800} taille={14}>
            Comment ça marche
          </T>
        </View>
        <T taille={13} interligne={1.45}>
          {achatEnLigne
            ? 'Tu choisis ton lot, tu paies en Mobile Money ou par carte, et tes scans arrivent tout de suite. Un scan raté ou une photo sans nourriture ne te coûte rien.'
            : 'Tu paies en Mobile Money par WhatsApp, on t’envoie un code, tu le saisis ici et tes scans arrivent tout de suite. Un scan raté ou une photo sans nourriture ne te coûte rien.'}
        </T>
      </Carte>

      <SaisieCode onActive={apresCode} />
    </Ecran>
  );
}
