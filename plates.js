// Plaques d'immatriculation des pays des destinations (dessinées en CSS, voir style.css « Plaques du monde »).
// Le joueur choisit la sienne dans les Réglages ; elle est envoyée à l'adversaire en duel.
const PLATE_STORAGE = 'superspot.plate';
// left / right / top / bottom : décor autour du pseudo ; cls : style (couleurs, police)
const PLATES = {
  FR: { cls: 'pl-eu pl-rband', left: 'F' },
  DE: { cls: 'pl-eu', left: 'D' },
  IT: { cls: 'pl-eu pl-rband', left: 'I' },
  ES: { cls: 'pl-eu', left: 'E' },
  BE: { cls: 'pl-eu pl-be', left: 'B' },
  GB: { cls: 'pl-gb', left: 'UK' },
  MC: { cls: 'pl-mc', left: '<b class="pl-ico mc-badge"></b>', bottom: 'PRINCIPAUTE DE MONACO' },
  CH: { label: 'Suisse (Zurich)', cls: 'pl-ch', left: '<b class="pl-ico ch-flag"></b>', right: '<b class="pl-ico ch-shield"></b>' },
  AZ: { cls: 'pl-az', left: '<b class="pl-ico az-flag"></b>AZ' },
  AE: { label: 'Émirats arabes unis (Dubaï)', cls: 'pl-ae', left: '<small>DUBAI</small>A' },
  QA: { cls: 'pl-qa', left: 'QATAR' },
  SA: { cls: 'pl-sa', right: '<small>السعودية</small>KSA<span class="sa-dot"></span>' },
  KW: { cls: 'pl-kw', left: 'KUWAIT', right: 'الكويت' },
  US: { label: 'États-Unis (Californie)', cls: 'pl-us', top: 'California', bottom: 'dmv.ca.gov' },
  CA: { label: 'Canada (Ontario)', cls: 'pl-ca', top: 'ONTARIO', bottom: 'YOURS TO DISCOVER' },
  JP: { label: 'Japon (Tokyo)', cls: 'pl-jp', top: '品川 300', left: 'さ' },
  KR: { cls: 'pl-kr', left: '<b class="pl-ico kr-taeguk"></b>KOR' },
  HK: { cls: 'pl-hk' },
  MO: { cls: 'pl-mo' },
  SG: { cls: 'pl-sg' },
  MY: { cls: 'pl-my' },
  AU: { label: 'Australie (Nouvelle-Galles du Sud)', cls: 'pl-au', bottom: 'NEW SOUTH WALES' },
  ZA: { label: 'Afrique du Sud (Cap-Occidental)', cls: 'pl-za' },
};
const plateCode = (cc) => (PLATES[cc] ? cc : null);
function myPlate() {
  try { return plateCode(localStorage.getItem(PLATE_STORAGE)) || 'FR'; } catch (e) { return 'FR'; }
}
// décor HTML d'une plaque (sans le texte du milieu)
function plateDeco(cc) {
  const p = PLATES[plateCode(cc) || 'FR'];
  return {
    cls: `plate pl-${plateCode(cc) || 'FR'} ${p.cls}`,
    left: p.left != null ? `<i class="plate-eu">${p.left}</i>` : '',
    right: p.right != null ? `<i class="plate-r">${p.right}</i>` : '',
    extra: (p.top ? `<em class="plate-top">${p.top}</em>` : '') + (p.bottom ? `<em class="plate-bot">${p.bottom}</em>` : ''),
  };
}
// applique un style de plaque à un élément .plate existant (garde son champ de saisie / son texte)
function applyPlate(plateEl, cc) {
  if (!plateEl) return;
  const d = plateDeco(cc);
  const middle = plateEl.querySelector('input, b:not(.pl-ico)');
  plateEl.className = d.cls + (plateEl.classList.contains('plate-name') ? ' plate-name' : '');
  plateEl.innerHTML = d.left;
  if (middle) plateEl.appendChild(middle);
  plateEl.insertAdjacentHTML('beforeend', d.right + d.extra);
}
