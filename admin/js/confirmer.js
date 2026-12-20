// Une question avant une action qu’on ne peut pas défaire : tiroir en bas d’écran, « oui » en premier.
// confirmer({ titre, texte, oui, non }) → Promise<boolean>. Le tiroir est créé une fois, à la demande.
export function confirmer({ titre, texte = '', oui, non = 'Non, la garder' }) {
  let d = document.getElementById('confirmer');
  if (!d) {
    d = document.createElement('dialog');
    d.className = 'tiroir papier';
    d.id = 'confirmer';
    d.setAttribute('aria-labelledby', 'conf-titre');
    d.setAttribute('closedby', 'any');
    d.innerHTML = `<h2 id="conf-titre" tabindex="-1" autofocus></h2>
      <p class="message" id="conf-texte"></p>
      <div class="boutons">
        <button class="btn large" type="button" id="conf-oui"></button>
        <button class="lien" type="button" id="conf-non"></button>
      </div>`;
    document.body.append(d);
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  }
  d.querySelector('#conf-titre').textContent = titre;
  d.querySelector('#conf-texte').textContent = texte;
  d.querySelector('#conf-oui').textContent = oui;
  d.querySelector('#conf-non').textContent = non;
  return new Promise((resolve) => {
    let reponse = false;
    const fin = () => { d.removeEventListener('close', fin); resolve(reponse); };
    d.querySelector('#conf-oui').onclick = () => { reponse = true; d.close(); };
    d.querySelector('#conf-non').onclick = () => d.close();
    d.addEventListener('close', fin);
    d.showModal();
  });
}
