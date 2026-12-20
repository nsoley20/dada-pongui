-- Statistiques de lecture : un compteur par article et par jour (jour UTC), sans cookie ni pistage.
-- Chaque instruction se termine par un point-virgule en fin de ligne.

create table lectures (
  article_id uuid not null references articles on delete cascade,
  jour date not null,
  vues int not null default 0,
  primary key (article_id, jour)
);
