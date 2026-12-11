import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { Logo } from '../components/Graphiques';
import { Icone, type NomIcone } from '../components/Icone';
import { T } from '../components/T';
import { Bouton, Ecran } from '../components/ui';
import { formater } from '../lib/nutrition.ts';
import { chargerOffre, lotsParDefaut } from '../services/paiement';
import { SCANS_BIENVENUE } from '../state/store';
import { couleurs } from '../theme';

/**
 * La première chose que voit quelqu'un qui arrive d'un lien : une phrase, une preuve, un bouton.
 *
 * Sans elle, un visiteur venu de TikTok tombait directement sur « Quel est ton objectif ? » — on
 * lui demandait de s'engager avant de lui dire où il était. Cet écran ne sert qu'au web : sur
 * téléphone, celui qui a installé l'application sait déjà ce qu'il a installé (voir index.tsx).
 */

const preuves = (offerts: number, scans: number, prix: number): { icone: NomIcone; titre: string; texte: string }[] => [
  {
    icone: 'appareil',
    titre: 'Une photo suffit',
    texte: 'Calories, protéines, glucides, lipides. En quelques secondes, sans rien peser.',
  },
  {
    icone: 'grille',
    titre: 'Les plats d’ici',
    texte: 'Attiéké, garba, pâte rouge, riz au gras, thiéboudiène, eru, waakye. Avec l’huile et les sauces.',
  },
  {
    icone: 'eclair',
    titre: `${offerts} scans offerts pour essayer`,
    texte: 'Ton e-mail, un code, et tu scannes. Pas de carte bancaire, pas d’abonnement.',
  },
  {
    icone: 'telephone',
    titre: `Ensuite ${scans} scans pour ${formater(prix)} F`,
    texte: `Tu paies en Mobile Money ou par carte, une seule fois. ${Math.round(prix / scans)} F le scan, sans date limite : tes scans ne périment jamais.`,
  },
];

export default function Bienvenue() {
  // Les chiffres annoncés ici sont ceux du serveur : une promesse affichée que le compte ne
  // recevrait pas serait une publicité mensongère. Les valeurs par défaut servent de secours.
  const [offerts, setOfferts] = useState(SCANS_BIENVENUE);
  const [lot, setLot] = useState(lotsParDefaut[0]);
  useEffect(() => {
    chargerOffre().then((o) => {
      if (!o) return;
      setOfferts(o.scansOfferts);
      if (o.lots[0]) setLot(o.lots[0]);
    });
  }, []);

  return (
    <Ecran
      padding={24}
      bas={
        <>
          <Bouton titre="Scanner mon premier plat" icone="appareil" onPress={() => router.replace('/compte?obligatoire=1')} hauteur={56} />
          <T taille={12} couleur={couleurs.encre2} centre interligne={1.4}>
            {offerts} scans offerts. Rien à payer pour essayer, pas de carte bancaire.
          </T>
        </>
      }
    >
      <Logo />

      <View style={{ gap: 10, marginTop: 6 }}>
        <T g={800} taille={34} interligne={1.06} espacement={-0.03} accessibilityRole="header">
          Prends ton plat en photo.{'\n'}Sache ce qu’il y a dedans.
        </T>
        <T taille={16} interligne={1.5} couleur={couleurs.encre2}>
          Les applis de nutrition connaissent la pizza et le quinoa. Calbasse connaît l’attiéké, la pâte et la
          sauce graine — et te dit ce qu’elles valent vraiment.
        </T>
      </View>

      {/* Une vraie assiette, pas un dessin : c'est la promesse du produit en une image. Le chiffre
          est celui que Calbasse a réellement rendu sur cette photo. */}
      <View style={{ borderRadius: 22, overflow: 'hidden', backgroundColor: couleurs.sable }}>
        <Image
          source={require('../../assets/images/plat-accueil.jpg')}
          style={{ width: '100%', height: 196 }}
          resizeMode="cover"
          accessibilityLabel="Une assiette d’attiéké au poisson braisé et alloco"
        />
        <View style={{ position: 'absolute', left: 12, bottom: 12, backgroundColor: couleurs.encre, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12 }}>
          <T g={800} taille={18} couleur={couleurs.peche}>
            1 386 kcal
            <T g={600} taille={13} couleur={couleurs.sableClair}>
              {'  '}62 g de protéines
            </T>
          </T>
        </View>
      </View>

      <View style={{ gap: 12 }}>
        {preuves(offerts, lot.scans, lot.prix).map((p) => (
          <View key={p.titre} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: couleurs.terreDouce, alignItems: 'center', justifyContent: 'center' }}>
              <Icone nom={p.icone} taille={19} couleur={couleurs.terreFoncee} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T g={800} taille={16}>
                {p.titre}
              </T>
              <T taille={13} interligne={1.45} couleur={couleurs.encre2}>
                {p.texte}
              </T>
            </View>
          </View>
        ))}
      </View>
    </Ecran>
  );
}
