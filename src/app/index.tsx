import { Redirect } from 'expo-router';
import { Platform } from 'react-native';
import { useEffect, useState } from 'react';
import { serveurConfigure } from '../services/api';
import { lireMeta } from '../services/sauvegarde';
import { supabaseConfigure } from '../services/supabase';
import { useStore } from '../state/store';

/**
 * Aiguillage au lancement. Un compte avec e-mail est obligatoire : il n'y a plus d'inscription anonyme,
 * et c'est lui qui porte les scans. Les téléphones installés avant la bascule passent par le même écran,
 * qui rattache leur e-mail au compte existant : ils ne perdent ni leurs repas ni leurs scans achetés.
 */
export default function Accueil() {
  const { etat } = useStore();
  const avecServeur = serveurConfigure && supabaseConfigure;
  const [compteOuvert, setCompteOuvert] = useState<boolean | null>(avecServeur ? null : true);

  useEffect(() => {
    if (avecServeur) lireMeta().then((m) => setCompteOuvert(!!m));
  }, [avecServeur]);

  if (compteOuvert === null) return null;              // le temps de relire le compte gardé sur le téléphone
  if (!compteOuvert) {
    // Sur le web, le lien peut venir de n'importe où : on explique avant de demander une adresse e-mail.
    return <Redirect href={Platform.OS === 'web' ? '/bienvenue' : '/compte?obligatoire=1'} />;
  }
  if (etat.profil) return <Redirect href="/(onglets)" />;
  return <Redirect href={Platform.OS === 'web' ? '/bienvenue' : '/onboarding'} />;
}
