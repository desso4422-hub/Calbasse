import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse } from 'react-native-svg';
import { couleurs, polices } from '../theme';

/**
 * L'ouverture de l'application : une page beige, puis la calebasse qui se déploie
 * du centre vers l'extérieur, anneau après anneau, et le nom qui monte dessous.
 *
 * Elle couvre l'application le temps de l'animation, puis s'efface et appelle
 * `onFini`. L'écran natif de démarrage a le même fond beige : le passage de l'un
 * à l'autre ne se voit pas.
 */

const TAILLE = 164;          // diamètre de la calebasse à l'écran
const NATIF = Platform.OS !== 'web';   // react-native-web ne sait pas animer hors du fil JS

// Le logo, en proportions : un cercle de 100 de côté (voir assets/splash-icon.png).
const ANNEAUX = [
  { r: 50, couleur: '#A1481C' },
  { r: 42.1, couleur: '#DBA55D' },
  { r: 34.4, couleur: '#F6DBA6' },
];

/** Une valeur d'animation qui survit aux rendus, sans passer par une référence. */
function useValeurAnimee(depart: number) {
  const [v] = useState(() => new Animated.Value(depart));
  return v;
}

function Anneau({ indice, valeur }: { indice: number; valeur: Animated.Value }) {
  const { r, couleur } = ANNEAUX[indice];
  const cote = TAILLE * (r / 50);
  return (
    <Animated.View
      style={[
        styles.centre,
        { width: cote, height: cote, marginLeft: -cote / 2, marginTop: -cote / 2, transform: [{ scale: valeur }] },
      ]}
    >
      <Svg width={cote} height={cote} viewBox="0 0 100 100">
        <Circle cx={50} cy={50} r={50} fill={couleur} />
      </Svg>
    </Animated.View>
  );
}

export default function Ouverture({ onFini }: { onFini: () => void }) {
  const [sobre, setSobre] = useState<boolean | null>(null);
  const voile = useValeurAnimee(1);
  const anneaux = [useValeurAnimee(0), useValeurAnimee(0), useValeurAnimee(0)];
  const reflet = useValeurAnimee(0);
  const nom = useValeurAnimee(0);

  // Certaines personnes demandent moins d'animation dans les réglages du téléphone.
  useEffect(() => {
    let vivant = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => vivant && setSobre(v))
      .catch(() => vivant && setSobre(false));
    return () => {
      vivant = false;
    };
  }, []);

  useEffect(() => {
    if (sobre === null) return;

    const fin = () => Animated.timing(voile, { toValue: 0, duration: 300, easing: Easing.in(Easing.quad), useNativeDriver: NATIF });

    if (sobre) {
      // Pas de déploiement : tout arrive ensemble, en fondu.
      Animated.sequence([
        Animated.parallel(
          [...anneaux, reflet, nom].map((v) =>
            Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: NATIF }),
          ),
        ),
        Animated.delay(420),
        fin(),
      ]).start(onFini);
      return;
    }

    const deplier = (v: Animated.Value, retard: number) =>
      Animated.sequence([
        Animated.delay(retard),
        Animated.spring(v, { toValue: 1, friction: 6, tension: 90, useNativeDriver: NATIF }),
      ]);

    Animated.sequence([
      Animated.parallel([
        deplier(anneaux[0], 60),
        deplier(anneaux[1], 170),
        deplier(anneaux[2], 280),
        Animated.sequence([
          Animated.delay(430),
          Animated.timing(reflet, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: NATIF }),
        ]),
        Animated.sequence([
          Animated.delay(520),
          Animated.timing(nom, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: NATIF }),
        ]),
      ]),
      Animated.delay(260),
      fin(),
    ]).start(onFini);
  }, [sobre]); // eslint-disable-line react-hooks/exhaustive-deps

  if (sobre === null) return <View style={styles.page} />;

  const cote = TAILLE;
  return (
    <Animated.View style={[styles.page, { opacity: voile }]} pointerEvents="none" accessibilityElementsHidden>
      <View style={{ width: cote, height: cote }}>
        <Anneau indice={0} valeur={anneaux[0]} />
        <Anneau indice={1} valeur={anneaux[1]} />
        <Anneau indice={2} valeur={anneaux[2]} />
        <Animated.View
          style={[
            styles.centre,
            {
              width: cote,
              height: cote,
              marginLeft: -cote / 2,
              marginTop: -cote / 2,
              opacity: reflet,
              transform: [{ scale: reflet.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
            },
          ]}
        >
          <Svg width={cote} height={cote} viewBox="0 0 100 100">
            <Ellipse cx={37.5} cy={36.5} rx={10.2} ry={7.6} fill="#FFF0D7" transform="rotate(-32 37.5 36.5)" />
          </Svg>
        </Animated.View>
      </View>
      <Animated.Text
        style={[
          styles.nom,
          { opacity: nom, transform: [{ translateY: nom.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] },
        ]}
      >
        Calbasse
      </Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: couleurs.fond,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centre: { position: 'absolute', left: '50%', top: '50%' },
  nom: {
    marginTop: 26,
    fontFamily: polices[800],
    fontSize: 30,
    letterSpacing: 0.4,
    color: couleurs.terreFoncee,
  },
});
