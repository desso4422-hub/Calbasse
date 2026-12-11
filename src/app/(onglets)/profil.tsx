import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, View } from 'react-native';
import { Logo } from '../../components/Graphiques';
import { Icone, type NomIcone } from '../../components/Icone';
import { T } from '../../components/T';
import { Ecran, Etiquette, TitreSection } from '../../components/ui';
import { lienWhatsApp } from '../../lib/contact.ts';
import { CONTACT, CONTACT_EMAIL, SANS_CONTACT } from '../../lib/mentions.ts';
import { formater } from '../../lib/nutrition.ts';
import { fonctions } from '../../config';
import { serveurConfigure, supprimerCompteServeur } from '../../services/api';
import { supabaseConfigure } from '../../services/supabase';
import { ecouterMeta, lireMeta, oublierMeta, type MetaCompte } from '../../services/sauvegarde';
import { supprimerPhoto } from '../../services/photosEnAttente';
import { modeReconnaissance } from '../../services/reconnaissance';
import { scansRestants, soldeScans, useStore } from '../../state/store';
import { couleurs } from '../../theme';

const nomsObjectifs = { masse: 'Prendre du muscle', perte: 'Perdre du poids', forme: 'Garder la forme' };

/**
 * Le bouton « Nous écrire » : WhatsApp si le contact est un numéro, sinon l'e-mail. Les deux
 * viennent de la construction de l'app (EXPO_PUBLIC_CONTACT) : une version de test sans contact
 * public n'affiche rien du tout, plutôt qu'un bouton qui ne mène nulle part.
 */
const MESSAGE_AIDE = 'Bonjour, j’utilise Calbasse et j’ai une question :';

function aideContact(): { lien: string; whatsapp: boolean; secours: string } | null {
  if (SANS_CONTACT) return null;
  const wa = lienWhatsApp(CONTACT, MESSAGE_AIDE);
  if (wa) return { lien: wa, whatsapp: true, secours: `Écris-nous au ${CONTACT} sur WhatsApp.` };
  if (CONTACT_EMAIL) return { lien: `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Calbasse')}`, whatsapp: false, secours: `Écris-nous à ${CONTACT_EMAIL}.` };
  return null;
}

function confirmer(titre: string, message: string, bouton: string, action: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${titre}\n\n${message}`)) action();
    return;
  }
  Alert.alert(titre, message, [
    { text: 'Annuler', style: 'cancel' },
    { text: bouton, style: 'destructive', onPress: action },
  ]);
}

function informer(titre: string, message: string) {
  if (Platform.OS === 'web') globalThis.alert?.(`${titre}\n\n${message}`);
  else Alert.alert(titre, message);
}

export default function Profil() {
  const { etat, dispatch } = useStore();
  const [meta, setMeta] = useState<MetaCompte | null>(null);
  useEffect(() => {
    lireMeta().then(setMeta);
    return ecouterMeta(setMeta);
  }, []);
  const p = etat.profil;
  if (!p) return null;
  const aCorriger = etat.clients.filter((c) => c.repas?.statut === 'aCorriger').length;
  const aide = aideContact();

  return (
    <Ecran espaceBas={28}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Logo taille={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <T g={800} taille={26} espacement={-0.02} accessibilityRole="header">
            {p.prenom || 'Mon profil'}
          </T>
          <T taille={13} couleur={couleurs.encre2}>
            {nomsObjectifs[p.mesures.objectif]} · {p.mesures.poidsKg} kg · {p.mesures.tailleCm} cm
          </T>
        </View>
      </View>

      <View style={{ backgroundColor: couleurs.blanc, borderWidth: 1, borderColor: couleurs.traits, borderRadius: 22, padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <TitreSection>Mes repères du jour</TitreSection>
          <Pressable onPress={() => router.push('/onboarding')} accessibilityRole="button" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icone nom="crayon" taille={14} couleur={couleurs.terreCuite} />
            <T g={700} taille={13} couleur={couleurs.terreCuite}>
              Modifier
            </T>
          </Pressable>
        </View>
        <View style={{ gap: 8 }}>
          <Repere titre="Calories" valeur={`${formater(p.cibles.kcal)} kcal`} fort />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Repere titre="Protéines" valeur={`${p.cibles.prot} g`} />
            <Repere titre="Glucides" valeur={`${p.cibles.gluc} g`} />
            <Repere titre="Lipides" valeur={`${p.cibles.lip} g`} />
          </View>
        </View>
      </View>

      <View style={{ gap: 8 }}>
        {fonctions.premium ? (
          <Ligne
            icone="appareil"
            titre={soldeScans(etat) > 0 ? `${soldeScans(etat)} scans en réserve` : 'Acheter des scans'}
            texte={
              etat.serveur?.illimite
                ? 'Compte sans limite'
                : soldeScans(etat) > 0
                  ? `${scansRestants(etat)} utilisables maintenant, sans date limite`
                  : 'Tu n’as plus de scans. Prends un lot pour continuer.'
            }
            onPress={() => router.push('/premium')}
          />
        ) : null}
        {modeReconnaissance === 'direct' ? (
          <Ligne
            icone="appareil"
            titre="Clé de reconnaissance"
            texte="Nécessaire pour analyser tes photos, à coller une seule fois"
            onPress={() => router.push('/cle')}
          />
        ) : null}
        {serveurConfigure && supabaseConfigure ? (
          <Ligne
            icone="coche"
            titre={meta ? (meta.statut === 'reconnexion' ? 'Reconnecte-toi' : 'Compte sauvegardé') : 'Sauvegarder mon compte'}
            texte={meta ? meta.email : 'Avec ton e-mail, retrouve tes données si tu perds ton téléphone'}
            onPress={() => router.push('/compte')}
          />
        ) : null}
        {serveurConfigure && fonctions.telephone ? (
          <Ligne
            icone="telephone"
            titre={etat.serveur?.telephone ? 'Mon numéro' : 'Protéger mon compte'}
            texte={etat.serveur?.telephone ? `${etat.serveur.telephone} · pour retrouver ton compte` : 'Ajoute ton numéro pour garder Premium si tu changes de téléphone'}
            onPress={() => router.push('/telephone')}
          />
        ) : null}
        {fonctions.coach ? (
          <Ligne
            icone="groupe"
            titre="Mode coach"
            texte={aCorriger > 0 ? `${aCorriger} repas de tes clients à corriger` : 'Suis et corrige les repas de tes clients'}
            onPress={() => router.push('/coach')}
          />
        ) : null}
        {aide ? (
          <Ligne
            icone="envoyer"
            titre={aide.whatsapp ? 'Nous écrire sur WhatsApp' : 'Nous écrire'}
            texte="Une question, un plat qui manque, un chiffre qui te semble faux : dis-le-nous."
            onPress={() => Linking.openURL(aide.lien).catch(() => informer('Impossible d’ouvrir', aide.secours))}
          />
        ) : null}
        <Ligne icone="info" titre="Confidentialité et conditions" texte="Ce que Calbasse fait de tes données" onPress={() => router.push('/confidentialite')} />
        {fonctions.demo ? (
          <Ligne
            icone="barres"
            titre="Charger des repas d'exemple"
            texte="Remplit les deux dernières semaines pour essayer le Bilan"
            onPress={() => dispatch({ type: 'chargerDemo' })}
          />
        ) : null}
      </View>

      <View style={{ backgroundColor: couleurs.sable, borderRadius: 18, padding: 14, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icone nom="info" taille={18} couleur={couleurs.terreFoncee} />
          <T g={800} taille={14}>
            À propos des chiffres
          </T>
        </View>
        <T taille={13} interligne={1.45}>
          Les valeurs nutritionnelles de cette version sont des exemples. Elles seront remplacées par une base sourcée (FAO/INFOODS) validée par un nutritionniste. Calbasse ne
          remplace pas un avis médical.
        </T>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {fonctions.demo || modeReconnaissance === 'demo' ? (
            <Etiquette texte={modeReconnaissance === 'demo' ? 'Reconnaissance : démo' : modeReconnaissance === 'direct' ? 'Reconnaissance : intégrée' : 'Reconnaissance : serveur'} ton="encre" petite />
          ) : null}
          {etat.signalements.length > 0 ? <Etiquette texte={`${etat.signalements.length} signalement(s) envoyés`} ton="feuille" petite /> : null}
        </View>
      </View>

      <Pressable
        onPress={() =>
          confirmer(
            'Tout effacer ?',
            serveurConfigure ? 'Ton profil et tes repas seront supprimés de ce téléphone, et ton compte en ligne sera supprimé.' : 'Ton profil et tes repas seront supprimés de ce téléphone.',
            'Effacer',
            async () => {
              try {
                await supprimerCompteServeur();
              } catch {
                informer('Suppression impossible', 'Ton compte en ligne n’a pas pu être supprimé. Vérifie ta connexion et réessaie : tes données n’ont pas été effacées.');
                return;
              }
              await oublierMeta();
              (etat.scansEnAttente ?? []).forEach((x) => supprimerPhoto(x.photoUri));
              dispatch({ type: 'reinitialiser' });
              router.replace('/onboarding');
            },
          )
        }
        accessibilityRole="button"
        style={{ paddingVertical: 10 }}
      >
        <T g={700} taille={14} couleur={couleurs.encre2} centre>
          Effacer mes données
        </T>
      </Pressable>
    </Ecran>
  );
}

function Repere({ titre, valeur, fort }: { titre: string; valeur: string; fort?: boolean }) {
  return (
    <View style={{ flex: 1, backgroundColor: fort ? couleurs.terreDouce : couleurs.fond, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 8, gap: 2 }}>
      <T g={600} taille={11} couleur={fort ? couleurs.terreFoncee : couleurs.encre2}>
        {titre}
      </T>
      <T g={800} taille={16}>
        {valeur}
      </T>
    </View>
  );
}

function Ligne({ icone, titre, texte, onPress }: { icone: NomIcone; titre: string; texte: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: couleurs.blanc,
        borderWidth: 1,
        borderColor: couleurs.traits,
        borderRadius: 18,
        padding: 12,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: couleurs.encre, alignItems: 'center', justifyContent: 'center' }}>
        <Icone nom={icone} taille={22} couleur={couleurs.sable} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T g={700} taille={15}>
          {titre}
        </T>
        <T taille={12} couleur={couleurs.encre2}>
          {texte}
        </T>
      </View>
      <Icone nom="droite" taille={18} couleur={couleurs.encre2} />
    </Pressable>
  );
}
