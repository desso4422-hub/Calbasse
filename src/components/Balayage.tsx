import { useNavigation, useSegments } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { PanResponder, Platform, View, type GestureResponderEvent } from 'react-native';

/**
 * Passe d'une section à l'autre en glissant le doigt horizontalement.
 *
 * Posé autour de chaque écran d'onglet (voir `(onglets)/_layout.tsx`), il écoute les gestes sans
 * rien intercepter d'autre : un défilement vertical, un appui, ou la bande horizontale des
 * catégories dans « Plats » gardent la main, parce qu'on ne prend le geste qu'une fois qu'il est
 * franchement horizontal, et seulement s'il a commencé ailleurs.
 *
 * On s'en tient à PanResponder, du React Native de base : pas de module natif en plus, donc la
 * correction part en mise à jour à distance, sans reconstruire l'APK.
 */

/** L'ordre des sections sous le doigt, tel qu'il apparaît dans la barre du bas. */
export const SECTIONS = ['index', 'bilan', 'plats', 'profil'] as const;

/** Distance franchie avant qu'on prenne le geste pour nous, et pente maximale tolérée. */
const DEPART = 24;
const PENTE = 1.8;
/** Au relâcher : soit on est allé assez loin, soit on va assez vite. */
const DISTANCE = 70;
const VITESSE = 0.35;

/**
 * Le doigt est-il parti sur quelque chose qui défile déjà horizontalement — la bande des
 * catégories de « Plats », par exemple ?
 *
 * Sur téléphone la question ne se pose pas : un défilement répond avant nous et garde le geste.
 * Sur le web, le navigateur fait défiler de son côté sans passer par là, et les deux se
 * déclencheraient ensemble. On regarde donc d'où part le doigt.
 */
function surUnDefilementHorizontal(e: GestureResponderEvent): boolean {
  if (Platform.OS !== 'web') return false;
  let n = e.nativeEvent.target as unknown as HTMLElement | null;
  for (let profondeur = 0; n && profondeur < 12; profondeur++) {
    if (n.scrollWidth > n.clientWidth + 4) {
      const debord = globalThis.getComputedStyle?.(n).overflowX;
      if (debord === 'auto' || debord === 'scroll') return true;
    }
    n = n.parentElement;
  }
  return false;
}

export function Balayage({ children }: { children: ReactNode }) {
  const navigation = useNavigation();
  const segments = useSegments();
  // ['(onglets)'] pour l'accueil, ['(onglets)', 'bilan'] pour les autres.
  const actuel = segments[segments.length - 1];
  const index = Math.max(0, SECTIONS.indexOf((actuel === '(onglets)' ? 'index' : actuel) as (typeof SECTIONS)[number]));

  // Le détecteur est refait quand on change de section : il doit savoir d'où l'on part. Un geste
  // en cours n'en souffre pas, puisque la section ne change qu'une fois le geste terminé.
  const pan = useMemo(
    () =>
      PanResponder.create({
        // Jamais au premier contact : sinon un simple appui serait avalé.
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (e, g) =>
          Math.abs(g.dx) > DEPART && Math.abs(g.dx) > Math.abs(g.dy) * PENTE && !surUnDefilementHorizontal(e),
        onPanResponderRelease: (_e, g) => {
          const franc = Math.abs(g.dx) > DISTANCE || Math.abs(g.vx) > VITESSE;
          if (!franc || Math.abs(g.dx) < Math.abs(g.dy)) return;
          // Glisser vers la gauche fait venir la section de droite, comme on tourne une page.
          const vise = index + (g.dx < 0 ? 1 : -1);
          const cible = SECTIONS[vise];
          if (cible) navigation.navigate(cible as never);
        },
      }),
    [navigation, index],
  );

  return (
    <View style={{ flex: 1 }} {...pan.panHandlers}>
      {children}
    </View>
  );
}
