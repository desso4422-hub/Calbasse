-- Le numéro de téléphone donné à l'inscription, pour pouvoir joindre les premiers utilisateurs.
--
-- Une ligne par compte, remplacée quand la personne change son numéro. Le reste du profil (poids,
-- taille, objectif) ne monte pas ici : il reste sur le téléphone. Ce fichier peut être rejoué.

create table if not exists public.contacts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  prenom text check (char_length(prenom) <= 80),
  -- Normalisé par la fonction « api » : un « + » puis les chiffres, rien d'autre
  telephone text not null check (telephone ~ '^\+?[0-9]{8,15}$'),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
-- Pour sortir « les inscrits les plus récents d'abord », qui est la seule lecture utile
create index if not exists contacts_cree on public.contacts (cree_le desc);
alter table public.contacts enable row level security;
revoke all on public.contacts from anon, authenticated;
