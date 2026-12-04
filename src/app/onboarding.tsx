import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { TextInput, View, Pressable, type ViewStyle } from 'react-native';
import { Logo } from '../components/Graphiques';
import { Icone, type NomIcone } from '../components/Icone';
import { Macros } from '../components/Macros';
import { T } from '../components/T';
import { Bouton, BoutonRond, Carte, Choix, Ecran, Segment } from '../components/ui';
import { calculerCibles, formater, type Activite, type Mesures, type Objectif, type Sexe } from '../lib/nutrition.ts';
import { serveurConfigure } from '../services/api';
import { supabaseConfigure } from '../services/supabase';
import { useStore } from '../state/store';
import { couleurs, polices } from '../theme';

const objectifs: { id: Objectif; titre: string; texte: string; icone: NomIcone }[] = [
  { id: 'masse', titre: 'Prendre du muscle', texte: 'Voir ce que pèse vraiment ton assiette, même avec le riz sauce de la dame.', icone: 'hausse' },
  { id: 'perte', titre: 'Perdre du poids', texte: 'Manger le plat de la famille, avec la bonne portion.', icone: 'baisse' },
  { id: 'forme', titre: 'Garder la forme', texte: 'Savoir si ton assiette est bonne pour toi, sans culpabiliser.', icone: 'coeur' },
];

const activites: { id: Activite; titre: string; texte: string }[] = [
  { id: 'sedentaire', titre: 'Plutôt assis', texte: 'Bureau, peu de marche' },
  { id: 'leger', titre: 'Un peu actif', texte: 'Marche, sport 1 à 2 fois par semaine' },
  { id: 'actif', titre: 'Actif', texte: 'Sport 3 à 5 fois, ou métier physique' },
  { id: 'tresActif', titre: 'Très actif', texte: 'Sport presque tous les jours' },
];

/** « 1,75 » et « 1.75 » comptent pareil ; une saisie vide donne NaN, pas 0. */
function nombre(v: string) {
  const t = v.replace(',', '.').trim();
  return t === '' ? NaN : Number(t);
}

/** Une taille écrite en mètres (1,75) : la valeur en centimètres, sinon null. */
function enCentimetres(taille: string) {
  const t = nombre(taille);
  if (!(t >= 1 && t <= 2.5)) return null;
  return Math.round(t * 100);
}

/**
 * Le numéro tel qu'il part au serveur : un « + » facultatif, puis 8 à 15 chiffres. Même règle que
 * `numeroNormalise` de la fonction serveur — si l'un accepte, l'autre accepte.
 */
export function numeroNormalise(brut: string): string | null {
  let t = brut.replace(/[^\d+]/g, '');
  if (t.startsWith('00')) t = `+${t.slice(2)}`;
  const avecPlus = t.startsWith('+');
  const chiffres = t.replace(/\+/g, '');
  if (!/^\d{8,15}$/.test(chiffres)) return null;
  return avecPlus ? `+${chiffres}` : chiffres;
}

/** Ce qui cloche dans chaque champ, dit simplement, avec la façon de corriger. */
function controler(age: string, poids: string, taille: string, telephone: string) {
  const a = nombre(age);
  const p = nombre(poids);
  const t = nombre(taille);
  const e: { age?: string; poids?: string; taille?: string; telephone?: string } = {};

  if (telephone.trim() === '') e.telephone = 'Mets ton numéro : c’est par là qu’on t’aide si ça coince.';
  else if (!numeroNormalise(telephone)) e.telephone = 'Écris ton numéro en chiffres, avec l’indicatif : par exemple +229 01 57 48 44 58.';

  if (age.trim() === '') e.age = 'Mets ton âge, en années.';
  else if (!Number.isFinite(a)) e.age = 'Écris ton âge en chiffres, par exemple 25.';
  else if (a < 13) e.age = 'Calbasse est fait pour 13 ans et plus.';
  else if (a > 100) e.age = 'Vérifie ton âge : on attend un nombre entre 13 et 100.';

  if (poids.trim() === '') e.poids = 'Mets ton poids, en kilos.';
  else if (!Number.isFinite(p)) e.poids = 'Écris ton poids en chiffres, par exemple 70.';
  else if (p < 30) e.poids = 'Le poids se met en kilos, pas en grammes : 70 pour 70 kg.';
  else if (p > 250) e.poids = 'Vérifie ton poids : on attend un nombre entre 30 et 250 kg.';

  if (taille.trim() === '') e.taille = 'Mets ta taille, en centimètres.';
  else if (!Number.isFinite(t)) e.taille = 'Écris ta taille en chiffres, par exemple 175.';
  else if (enCentimetres(taille)) e.taille = `La taille se met en centimètres, pas en mètres : écris ${enCentimetres(taille)} au lieu de ${taille.trim()}.`;
  else if (t < 120) e.taille = 'La taille se met en centimètres : 175 pour 1 m 75.';
  else if (t > 230) e.taille = 'Vérifie ta taille : on attend un nombre entre 120 et 230 cm.';

  return e;
}

export default function Onboarding() {
  const { etat, dispatch } = useStore();
  const existant = etat.profil;
  const [etape, setEtape] = useState(1);
  const [objectif, setObjectif] = useState<Objectif>(existant?.mesures.objectif ?? 'masse');
  const [prenom, setPrenom] = useState(existant?.prenom ?? '');
  const [telephone, setTelephone] = useState(existant?.telephone ?? '');
  const [sexe, setSexe] = useState<Sexe>(existant?.mesures.sexe ?? 'homme');
  const [age, setAge] = useState(existant ? String(existant.mesures.age) : '');
  const [poids, setPoids] = useState(existant ? String(existant.mesures.poidsKg) : '');
  const [taille, setTaille] = useState(existant ? String(existant.mesures.tailleCm) : '');
  const [activite, setActivite] = useState<Activite>(existant?.mesures.activite ?? 'leger');
  // Un champ n'affiche son erreur qu'une fois quitté, ou dès qu'on a essayé de continuer :
  // on ne souligne pas en rouge un champ que la personne est en train de remplir.
  const [quittes, setQuittes] = useState<Record<string, boolean>>({});
  const [verifier, setVerifier] = useState(false);

  const erreurs = useMemo(() => controler(age, poids, taille, telephone), [age, poids, taille, telephone]);
  const premiereErreur = (['telephone', 'age', 'poids', 'taille'] as const).find((c) => erreurs[c]);

  const mesures: Mesures | null = useMemo(() => {
    if (erreurs.age || erreurs.poids || erreurs.taille || erreurs.telephone) return null;
    return {
      sexe,
      age: nombre(age),
      poidsKg: nombre(poids),
      tailleCm: nombre(taille),
      activite,
      objectif,
    };
  }, [age, poids, taille, sexe, activite, objectif, erreurs]);

  /** Étape 2 : on avance si tout est bon, sinon on montre ce qui cloche. */
  const continuerEtape2 = () => {
    if (mesures) {
      setVerifier(false);
      setEtape(3);
    } else {
      setVerifier(true);
    }
  };

  const cibles = mesures ? calculerCibles(mesures) : null;

  const terminer = () => {
    if (!mesures) return;
    dispatch({ type: 'definirProfil', prenom: prenom.trim(), telephone: numeroNormalise(telephone) ?? undefined, mesures });
    if (router.canGoBack() && existant) router.back();
    else router.replace('/(onglets)');
  };

  const bas =
    etape === 1 ? (
      <>
        <T taille={13} couleur={couleurs.encre2} centre interligne={1.4}>
          Attiéké, pâte, riz au gras, sauces, huile : Calbasse connaît tes plats.
        </T>
        <Bouton titre="Continuer" onPress={() => setEtape(2)} />
        {serveurConfigure && supabaseConfigure && !existant ? (
          <Bouton variante="lien" titre="J’ai déjà un compte : récupérer mes données" onPress={() => router.push({ pathname: '/compte', params: { mode: 'connexion' } })} />
        ) : null}
      </>
    ) : etape === 2 ? (
      <>
        {verifier && premiereErreur ? (
          <View
            accessibilityLiveRegion="polite"
            style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: couleurs.alerteDouce, borderRadius: 14, padding: 12 }}
          >
            <Icone nom="info" taille={18} couleur={couleurs.alerte} />
            <T g={600} taille={13} couleur={couleurs.alerte} interligne={1.4} style={{ flex: 1 }}>
              {erreurs[premiereErreur]}
            </T>
          </View>
        ) : null}
        <Bouton titre="Voir mes objectifs" onPress={continuerEtape2} />
      </>
    ) : (
      <>
        {existant ? null : (
          <Pressable onPress={() => router.push('/confidentialite')} accessibilityRole="link" hitSlop={8}>
            <T taille={12} couleur={couleurs.encre2} centre interligne={1.4}>
              En continuant, tu acceptes nos <T g={700} taille={12} couleur={couleurs.terreFoncee}>conditions et notre politique de confidentialité</T>.
            </T>
          </Pressable>
        )}
        <Bouton titre={existant ? 'Enregistrer' : 'Commencer'} onPress={terminer} />
      </>
    );

  return (
    <Ecran bas={bas} padding={24}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {etape > 1 || existant ? (
          <BoutonRond icone="gauche" label="Retour" taille={40} onPress={() => (etape > 1 ? setEtape(etape - 1) : router.back())} />
        ) : null}
        <Logo taille={44} />
        <T g={800} taille={22} espacement={-0.02}>
          Calbasse
        </T>
      </View>

      <View style={{ gap: 8, marginTop: 6 }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[1, 2, 3].map((i) => (
            <View key={i} style={{ flex: 1, height: 5, borderRadius: 5, backgroundColor: i <= etape ? couleurs.terreCuite : couleurs.traits }} />
          ))}
        </View>
        <T g={600} taille={12} couleur={couleurs.encre2}>
          Étape {etape} sur 3
        </T>
      </View>

      {etape === 1 ? (
        <>
          <View style={{ gap: 10, marginTop: 6 }}>
            <T g={800} taille={32} interligne={1.1} espacement={-0.03} accessibilityRole="header">
              Quel est ton objectif ?
            </T>
            <T taille={15} couleur={couleurs.encre2} interligne={1.5}>
              On adapte tes calories et tes nutriments à ton objectif. Tu pourras le changer quand tu veux.
            </T>
          </View>
          <View style={{ gap: 12 }}>
            {objectifs.map((o) => (
              <Choix
                key={o.id}
                actif={objectif === o.id}
                onPress={() => setObjectif(o.id)}
                gauche={
                  <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: couleurs.encre, alignItems: 'center', justifyContent: 'center' }}>
                    <Icone nom={o.icone} couleur={couleurs.sable} />
                  </View>
                }
              >
                <T g={800} taille={17}>
                  {o.titre}
                </T>
                <T taille={13} couleur={couleurs.encre2} interligne={1.4}>
                  {o.texte}
                </T>
              </Choix>
            ))}
          </View>
        </>
      ) : null}

      {etape === 2 ? (
        <>
          <View style={{ gap: 10, marginTop: 6 }}>
            <T g={800} taille={32} interligne={1.1} espacement={-0.03} accessibilityRole="header">
              Parle-nous de toi
            </T>
            <T taille={15} couleur={couleurs.encre2} interligne={1.5}>
              Pour calculer tes besoins du jour. Ces chiffres restent sur ton téléphone.
            </T>
          </View>
          <Champ label="Ton prénom" valeur={prenom} onChange={setPrenom} placeholder="ex. Arnaud" />
          <Champ
            label="Ton numéro de téléphone"
            valeur={telephone}
            onChange={setTelephone}
            placeholder="+229 01 57 48 44 58"
            telephone
            aide="Pour t’écrire sur WhatsApp si tu as un souci, ou si ton compte doit être récupéré. On ne le donne à personne."
            erreur={(verifier || quittes.telephone) && erreurs.telephone ? erreurs.telephone : undefined}
            onBlur={() => setQuittes((q) => ({ ...q, telephone: true }))}
          />
          <View style={{ gap: 8 }}>
            <T g={700} taille={13}>
              Tu es
            </T>
            <Segment
              options={[
                { valeur: 'homme', titre: 'Un homme' },
                { valeur: 'femme', titre: 'Une femme' },
              ]}
              valeur={sexe}
              onChange={setSexe}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Champ
              style={{ flex: 1 }}
              label="Âge"
              valeur={age}
              onChange={setAge}
              placeholder="25"
              unite="ans"
              nombre
              erreur={(verifier || quittes.age) && erreurs.age ? erreurs.age : undefined}
              onBlur={() => setQuittes((q) => ({ ...q, age: true }))}
            />
            <Champ
              style={{ flex: 1 }}
              label="Poids"
              valeur={poids}
              onChange={setPoids}
              placeholder="70"
              unite="kg"
              nombre
              erreur={(verifier || quittes.poids) && erreurs.poids ? erreurs.poids : undefined}
              onBlur={() => setQuittes((q) => ({ ...q, poids: true }))}
            />
            <Champ
              style={{ flex: 1 }}
              label="Taille"
              valeur={taille}
              onChange={setTaille}
              placeholder="175"
              unite="cm"
              nombre
              erreur={(verifier || quittes.taille) && erreurs.taille ? erreurs.taille : undefined}
              onBlur={() => setQuittes((q) => ({ ...q, taille: true }))}
              correction={enCentimetres(taille)}
              onCorriger={() => {
                const c = enCentimetres(taille);
                if (c) setTaille(String(c));
              }}
            />
          </View>
          <View style={{ gap: 8 }}>
            <T g={700} taille={13}>
              Ton activité
            </T>
            {activites.map((a) => (
              <Choix key={a.id} actif={activite === a.id} onPress={() => setActivite(a.id)}>
                <T g={800} taille={15}>
                  {a.titre}
                </T>
                <T taille={12} couleur={couleurs.encre2}>
                  {a.texte}
                </T>
              </Choix>
            ))}
          </View>
        </>
      ) : null}

      {etape === 3 && cibles ? (
        <>
          <View style={{ gap: 10, marginTop: 6 }}>
            <T g={800} taille={32} interligne={1.1} espacement={-0.03} accessibilityRole="header">
              {prenom.trim() ? `${prenom.trim()}, voici tes repères` : 'Voici tes repères'}
            </T>
            <T taille={15} couleur={couleurs.encre2} interligne={1.5}>
              Chaque jour, vise environ :
            </T>
          </View>
          <View style={{ backgroundColor: couleurs.encre, borderRadius: 22, padding: 18, gap: 14 }}>
            <View style={{ gap: 2 }}>
              <T g={700} taille={12} couleur={couleurs.sableClair}>
                Calories
              </T>
              <T g={800} taille={42} couleur={couleurs.peche}>
                {formater(cibles.kcal)}
                <T g={700} taille={18} couleur={couleurs.peche}>
                  {' '}kcal
                </T>
              </T>
            </View>
            <View style={{ borderTopWidth: 1, borderTopColor: '#4A3322', paddingTop: 12 }}>
              <Macros n={cibles} ton="sombre" />
            </View>
          </View>
          <Carte style={{ backgroundColor: couleurs.sable, borderWidth: 0, flexDirection: 'row', gap: 10 }}>
            <Icone nom="info" taille={20} couleur={couleurs.terreFoncee} />
            <T taille={13} interligne={1.45} style={{ flex: 1 }}>
              Ce sont des repères généraux, pas un avis médical. Si tu es enceinte, malade ou suivi(e) pour ton poids, demande conseil à un professionnel de santé.
            </T>
          </Carte>
        </>
      ) : null}
    </Ecran>
  );
}

function Champ({
  label,
  valeur,
  onChange,
  placeholder,
  unite,
  nombre: estNombre,
  telephone: estTelephone,
  aide,
  erreur,
  onBlur,
  style,
  correction,
  onCorriger,
}: {
  label: string;
  valeur: string;
  onChange: (v: string) => void;
  placeholder?: string;
  unite?: string;
  nombre?: boolean;
  telephone?: boolean;
  /** Une ligne sous le champ qui dit à quoi il sert, quand ce n'est pas évident. */
  aide?: string;
  erreur?: string;
  onBlur?: () => void;
  /** flex: 1 quand le champ partage une rangée avec d'autres ; rien en pleine largeur. */
  style?: ViewStyle;
  /** Valeur corrigée proposée (taille écrite en mètres), s'il y en a une. */
  correction?: number | null;
  onCorriger?: () => void;
}) {
  return (
    <View style={[{ gap: 8 }, style]}>
      <T g={700} taille={13} couleur={erreur ? couleurs.alerte : couleurs.encre}>
        {label}
      </T>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          height: 52,
          borderRadius: 14,
          borderWidth: erreur ? 2 : 1.5,
          borderColor: erreur ? couleurs.alerte : couleurs.traits,
          backgroundColor: erreur ? couleurs.alerteDouce : couleurs.blanc,
          paddingHorizontal: 14,
        }}
      >
        <TextInput
          value={valeur}
          onChangeText={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          placeholderTextColor="#B8A27F"
          keyboardType={estTelephone ? 'phone-pad' : estNombre ? 'decimal-pad' : 'default'}
          autoCapitalize={estNombre || estTelephone ? 'none' : 'words'}
          autoComplete={estTelephone ? 'tel' : undefined}
          textContentType={estTelephone ? 'telephoneNumber' : undefined}
          accessibilityLabel={label}
          accessibilityHint={erreur}
          style={{ flex: 1, minWidth: 0, fontFamily: polices[600], fontSize: 16, color: couleurs.encre, height: '100%' }}
        />
        {unite ? (
          <T g={600} taille={13} couleur={erreur ? couleurs.alerte : couleurs.encre2}>
            {unite}
          </T>
        ) : null}
      </View>
      {aide && !erreur ? (
        <T taille={12} couleur={couleurs.encre2} interligne={1.4}>
          {aide}
        </T>
      ) : null}
      {erreur ? (
        <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
          <T g={600} taille={12} couleur={couleurs.alerte} interligne={1.35}>
            {erreur}
          </T>
          {correction && onCorriger ? (
            <Pressable
              onPress={onCorriger}
              accessibilityRole="button"
              accessibilityLabel={`Corriger en ${correction} centimètres`}
              style={{ alignSelf: 'flex-start', backgroundColor: couleurs.alerte, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 11 }}
            >
              <T g={700} taille={12} couleur={couleurs.blanc}>
                Mettre {correction}
              </T>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
