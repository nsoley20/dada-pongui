// Page de connexion : identifiant, mot de passe, « Afficher » pour le vérifier.
import { api } from './api.js';

const formulaire = document.querySelector('.entree-form');
const identifiant = document.getElementById('identifiant');
const champ = document.getElementById('mdp');
const afficher = document.querySelector('.afficher');
const erreur = document.getElementById('erreur');
const envoyer = formulaire.querySelector('button[type="submit"]');

afficher.addEventListener('click', () => {
  const voir = champ.type === 'password';
  champ.type = voir ? 'text' : 'password';
  afficher.textContent = voir ? 'Masquer' : 'Afficher';
  afficher.setAttribute('aria-pressed', String(voir));
});

formulaire.addEventListener('submit', async (e) => {
  e.preventDefault();
  erreur.hidden = true;
  envoyer.disabled = true;
  try {
    await api('/api/admin/connexion', {
      methode: 'POST',
      corps: { identifiant: identifiant.value.trim(), mot_de_passe: champ.value },
      sansRedirection: true,
    });
    location.assign('/admin/');
  } catch (err) {
    erreur.textContent = err.horsLigne ? 'Pas de réseau pour le moment. Réessayez dans un instant.' : err.message;
    erreur.hidden = false;
    envoyer.disabled = false;
  }
});
