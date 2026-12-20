-- Publications programmées : la tâche quotidienne et la lecture du contenu publié cherchent les articles
-- en ligne et adressés par date de publication.
create index articles_publies on articles (publie_le) where en_ligne is not null and adresse is not null;
