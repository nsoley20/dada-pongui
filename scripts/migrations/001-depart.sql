-- Schéma de départ du blog : articles, photos, commentaires, accès et état du site.
-- Chaque instruction se termine par un point-virgule en fin de ligne.

create table articles (
  id uuid primary key default gen_random_uuid(),
  adresse text unique,              -- fixée à la première publication, ne change plus
  brouillon jsonb not null,         -- { titre, resume, couverture, blocs }
  en_ligne jsonb,                   -- copie figée à la publication, null si jamais publié ou retiré
  version int not null default 1,   -- +1 à chaque enregistrement (écritures concurrentes)
  publie_le timestamptz,            -- première publication (date affichée)
  mis_a_jour_le timestamptz,        -- dernière publication ou mise à jour
  modifie_le timestamptz not null default now(),
  cree_le timestamptz not null default now()
);
create table photos (
  id uuid primary key default gen_random_uuid(),
  url_grande text not null, url_petite text not null,   -- 1600 et 800 px, dans Blob
  largeur int not null, hauteur int not null, octets int not null,
  cree_le timestamptz not null default now()
);
create table commentaires (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references articles on delete cascade,
  prenom text not null, texte text not null,
  statut text not null default 'attente' check (statut in ('attente', 'approuve', 'supprime')),
  cree_le timestamptz not null default now(), decide_le timestamptz
);
create table compte (id int primary key default 1 check (id = 1), mot_de_passe text not null, modifie_le timestamptz not null);
create table invitations (jeton_hache text primary key, expire_le timestamptz not null, utilise_le timestamptz);
create table sessions (id_hache text primary key, cree_le timestamptz not null, expire_le timestamptz not null, vu_le timestamptz not null);
-- limites d'essais
create table essais (genre text not null, cle text not null, moment timestamptz not null default now());
create table abonnements (endpoint text primary key, cles jsonb not null, cree_le timestamptz not null default now());
create table site (
  id int primary key default 1 check (id = 1),
  contenu_modifie_le timestamptz,       -- dernier changement à mettre en ligne
  construit_jusqu_a timestamptz,        -- ce que la dernière fabrication réussie contenait
  construction_demandee_le timestamptz,
  jour date, constructions_du_jour int not null default 0,   -- jour en temps universel
  notifie_le timestamptz                -- dernière notification envoyée
);
create index articles_en_ligne on articles (publie_le desc) where en_ligne is not null;
create index commentaires_article on commentaires (article_id, statut, cree_le);
create index essais_recherche on essais (genre, cle, moment);
insert into site (id) values (1);
