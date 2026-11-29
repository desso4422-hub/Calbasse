import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';
import { Logo } from '../components/Graphiques';
import { Icone } from '../components/Icone';
import { T } from '../components/T';
import { Bouton, BoutonRond, Carte, Ecran, Etiquette } from '../components/ui';
import { codeComplet, formaterCode } from '../lib/code.ts';
import { lienWhatsApp } from '../lib/contact.ts';
import { CONTACT, ECRIRE } from '../lib/mentions.ts';
import { formater } from '../lib/nutrition.ts';
import { serveurConfigure, type EtatCompteServeur } from '../services/api';
import { chargerOffre, ErreurPaiement, lotsParDefaut, utiliserCode, type Lot, type Offre } from '../services/paiement';
import { ecouterMeta, lireMeta, type MetaCompte } from '../services/sauvegarde';
import { SCANS_BIENVENUE, SCANS_GRATUITS, soldeScans, useStore } from '../state/store';
import { couleurs, polices } from '../theme';

/**
 * Les scans s'achètent par lots, sans date limite. Le client paie en Mobile Money par WhatsApp,
 * reçoit un code, et le saisit ici : ses scans s'ajoutent à son solde.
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
          {lien ? (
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

      <Carte style={{ backgroundColor: couleurs.sable, borderWidth: 0, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icone nom="info" taille={18} couleur={couleurs.terreFoncee} />
          <T g={800} taille={14}>
            Comment ça marche
          </T>
        </View>
        <T taille={13} interligne={1.45}>
          Tu paies en Mobile Money par WhatsApp, on t’envoie un code, tu le saisis ici et tes scans arrivent tout de suite. Un scan raté ou une photo sans nourriture ne te coûte rien.
        </T>

      </Carte>

      <SaisieCode onActive={apresCode} />
    </Ecran>
  );
}
