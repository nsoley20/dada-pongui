// Appels à l'API du back office : JSON, cookie de session, retour à la connexion si la session a fini.
export const PAGE_CONNEXION = '/admin/connexion.html';
export const MESSAGE_RESEAU = 'Pas de réseau pour le moment. Votre texte est gardé sur ce téléphone.';

export class ErreurApi extends Error {
  constructor(status, message, donnees = null) {
    super(message);
    this.name = 'ErreurApi';
    this.status = status;
    this.donnees = donnees;
  }
  get horsLigne() { return this.status === 0; }
}

// api('/api/admin/tableau') ; api(chemin, { methode: 'PUT', corps: {...} }).
// Renvoie le JSON (null pour une réponse vide). Lève une ErreurApi sinon.
export async function api(chemin, { methode = 'GET', corps, keepalive = false, sansRedirection = false } = {}) {
  const options = { method: methode, credentials: 'same-origin', headers: { Accept: 'application/json' }, keepalive };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') options.signal = AbortSignal.timeout(25000);
  if (corps !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(corps);
  }
  let reponse;
  try {
    reponse = await fetch(chemin, options);
  } catch {
    throw new ErreurApi(0, MESSAGE_RESEAU);
  }
  let donnees = null;
  if (reponse.status !== 204) {
    try { donnees = await reponse.json(); } catch { donnees = null; }
  }
  if (reponse.ok) return donnees;
  if (reponse.status === 401 && !sansRedirection) {
    if (!location.pathname.endsWith('/connexion.html')) location.assign(PAGE_CONNEXION);
  }
  throw new ErreurApi(reponse.status, donnees?.erreur ?? 'Cela n’a pas marché. Votre texte est gardé : réessayez dans un instant.', donnees);
}
