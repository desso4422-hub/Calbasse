import { Redirect } from 'expo-router';
import { Platform } from 'react-native';
import { useStore } from '../state/store';

export default function Accueil() {
  const { etat } = useStore();
  if (etat.profil) return <Redirect href="/(onglets)" />;
  // Sur le web, le lien peut venir de n'importe où : on explique avant de demander quoi que ce
  // soit. Sur téléphone, celui qui a installé l'application sait déjà ce qu'elle fait.
  return <Redirect href={Platform.OS === 'web' ? '/bienvenue' : '/onboarding'} />;
}
