/* Demande de commande des fêtes (page /fetes/).
   Ajoute sous chaque fiche produit un sélecteur (quantité, tranche/entier/poids, précision),
   une barre « Ma demande » et un volet de finalisation qui envoie la demande par e-mail via Web3Forms
   (même service et même clé que le formulaire de contact de l'accueil).
   La commande n'est ferme qu'après l'appel de confirmation de la boucherie. */
(function () {
  'use strict';

  // ------------------------------------------------------------------ réglages
  var WEB3FORMS_CLE = 'ed19ebf5-0304-4a5e-83bd-e6aa9369621e';
  var TEL_AFFICHE = '01 43 63 65 29', TEL_LIEN = 'tel:+33143636529';
  var ANNEE = 2026, MOIS = 11;            // décembre (0 = janvier)
  var JOURS_FERMES = [25];                // jours de décembre fermés
  var JOURS_CONSEILLES = [24, 31];
  // Dates limites de commande : [dernier jour de commande, retraits concernés jusqu'au]
  //   Noël : commande au plus tard le 17 pour un retrait jusqu'au 24 ;
  //   Nouvel An : au plus tard le 28 pour un retrait jusqu'au 31.
  var LIMITES = [[17, 24], [28, 31]];
  var CLE_MEMOIRE = 'acdl-demande-fetes-2026';

  // Façon de vendre de chaque produit (clé = nom de la photo).
  //   u : 'pc' pièce, 'kg' poids, 'tr' tranche ou entier, 'mix' tranche, entier ou poids
  //   acompte : acompte de 50 % toujours demandé ; aide : texte du champ « précision »
  //   variantes : qualité à choisir en premier [code, libellé, prix, acompte ?] ; kg : poids proposé
  var PRODUITS = {
    'chapon-landes': { u: 'pc' }, 'mini-chapon': { u: 'pc' }, 'poularde-landes': { u: 'pc' },
    'dinde': { u: 'pc', acompte: true },
    'pintade': { u: 'pc' }, 'chapon-pintade': { u: 'pc' }, 'canette': { u: 'pc' },
    'chapon-bresse': { u: 'pc', acompte: true }, 'poularde-bresse': { u: 'pc', acompte: true }, 'poulet-bresse': { u: 'pc', acompte: true },
    'cailles': { u: 'pc' }, 'pigeonneau': { u: 'pc' },
    'rotis-farcis': { u: 'pc', aide: 'Volaille et farce souhaitées' },
    'filet-boeuf': { u: 'kg', kg: 1 }, 'cote-boeuf': { u: 'kg', kg: 1 },
    'gigot-agneau': { u: 'kg', kg: 2, variantes: [['ps', 'Prés salés', '59,90 €/kg', true], ['std', 'Standard', '42,90 €/kg', false]] },
    'epaule-agneau': { u: 'kg', kg: 1.5, variantes: [['ps', 'Prés salés', '55,90 €/kg', true], ['std', 'Standard', '39,90 €/kg', false]] },
    'foie-gras-mi-cuit': { u: 'pc', acompte: true }, 'foie-gras-mi-cuit-entier': { u: 'mix', entier: '1 kg' },
    'foie-gras-cru': { u: 'pc' }, 'foie-gras-bocal': { u: 'pc' }, 'foie-gras-lingot': { u: 'pc' },
    'saumon-fume': { u: 'mix', entier: '1,3 kg', tranche: ['Tranches fines déjà découpées', 'pré-tranché'] },
    'caviar': { u: 'pc', acompte: true },
    'terrine-st-jacques': { u: 'mix' }, 'croustade-st-jacques': { u: 'pc' }, 'st-jacques-normande': { u: 'pc' }, 'mini-st-jacques': { u: 'pc' },
    'pate-croute-oie': { u: 'tr' }, 'pate-croute-bresse': { u: 'tr' }, 'pate-croute-pyramide': { u: 'tr' },
    'ballotine-dinde': { u: 'tr' }, 'ballotine-canard': { u: 'tr' },
    'boudin-truffe': { u: 'pc' }, 'boudin-champagne': { u: 'pc' },
    'mini-bouchees': { u: 'pc' }, 'mini-burgers': { u: 'pc' }, 'verrine-saumon': { u: 'pc' },
    'saucisses-cocktail': { u: 'pc', unite: ['barquette', 'barquettes'], parfums: [['noire', 'Noires', 'noire', 'noires'], ['blanche', 'Blanches', 'blanche', 'blanches'], ['nature', 'Nature', 'nature', 'nature']] },
    'escargots': { u: 'pc', unite: ['douzaine', 'douzaines'] },
    'coquille-saumon': { u: 'pc' }, 'bouchee-reine': { u: 'pc' }, 'feuillete-ris-de-veau': { u: 'pc' },
    'tourte-champignons': { u: 'pc' }, 'tourte-volaille-homard': { u: 'pc' },
    'gratin-truffe': { u: 'kg', kg: 0.5 }, 'puree-truffe': { u: 'kg', kg: 0.5 }
  };
  var LIB_MODE = { tr: 'À la tranche', ent: 'Entier', kg: 'Au poids' };

  // ------------------------------------------------------------------ état
  var sel = {};
  try { sel = JSON.parse(localStorage.getItem(CLE_MEMOIRE) || '{}') || {}; } catch (e) { sel = {}; }
  function sauver() { try { localStorage.setItem(CLE_MEMOIRE, JSON.stringify(sel)); } catch (e) {} }

  var FICHES = {};   // clé → { el, nom, prix, img, conf }

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function modes(k) { var u = PRODUITS[k].u; return u === 'mix' ? ['tr', 'ent', 'kg'] : u === 'tr' ? ['tr', 'ent'] : [u]; }
  function mode(k) { var ms = modes(k); return ms.length === 1 ? ms[0] : (sel[k] && ms.indexOf(sel[k].m) >= 0 ? sel[k].m : null); }
  function variante(k) {
    var v = PRODUITS[k].variantes; if (!v || !sel[k]) return null;
    for (var i = 0; i < v.length; i++) if (v[i][0] === sel[k].v) return v[i];
    return null;
  }
  function complet(k) { return !!sel[k] && !!FICHES[k] && !!mode(k) && sel[k].q > 0 && (!PRODUITS[k].parfums || !!sel[k].p) && (!PRODUITS[k].variantes || !!variante(k)); }
  function choisis() { return Object.keys(sel).filter(complet); }
  function acompteDu(k) { return !!PRODUITS[k].acompte || mode(k) === 'ent' || !!(variante(k) && variante(k)[3]); }
  function nomC(k) { var v = variante(k); return FICHES[k].nom + (v ? ' – ' + v[1].toLowerCase() : ''); }
  function enG(k) { return !!sel[k] && sel[k].uw === 'g'; }
  function pas(k, m) { return m === 'kg' ? (enG(k) ? 0.05 : 0.25) : 1; }
  function defQ(k, m) { return m === 'kg' ? (PRODUITS[k].kg || 0.5) : m === 'tr' ? 2 : 1; }
  function nombre(q, un, plusieurs) { return q + ' ' + (q > 1 ? plusieurs : un); }
  function detailParfums(k) {
    var p = sel[k].p || {};
    return PRODUITS[k].parfums.filter(function (x) { return p[x[0]] > 0; }).map(function (x) { return p[x[0]] + ' ' + (p[x[0]] > 1 ? x[3] : x[2]); }).join(' + ');
  }
  function qte(k, court) {
    var m = mode(k), q = sel[k].q;
    if (PRODUITS[k].parfums && !court) return detailParfums(k);
    if (m === 'kg') return enG(k) ? Math.round(q * 1000) + ' g' : String(+q.toFixed(3)).replace('.', ',') + ' kg';
    if (m === 'tr') return nombre(q, 'tranche', 'tranches');
    if (m === 'ent') return nombre(q, 'entier', 'entiers') + (PRODUITS[k].entier && !court ? ' (≈ ' + PRODUITS[k].entier + (q > 1 ? ' chacun' : '') + ')' : '');
    var u = PRODUITS[k].unite || ['pièce', 'pièces'];
    return nombre(q, u[0], u[1]);
  }
  function poidsTotal(k) { return String(+(parseFloat(PRODUITS[k].entier.replace(',', '.')) * sel[k].q).toFixed(2)).replace('.', ',') + ' kg'; }
  function noteTr(k) { return (PRODUITS[k].tranche || ["Tranches d'environ 1 cm d'épaisseur"])[0]; }
  function suffTr(k) { return ' (' + (PRODUITS[k].tranche ? PRODUITS[k].tranche[1] : '≈ 1 cm') + ')'; }

  // ------------------------------------------------------------------ fiches
  function seg(cls, label, items, actif, attr) {
    return '<div class="cmd-seg ' + cls + '" role="group" aria-label="' + label + '" style="grid-template-columns:repeat(' + items.length + ',1fr)">' +
      items.map(function (x) { return '<button type="button" data-' + attr + '="' + x[0] + '" aria-pressed="' + (actif === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>';
  }

  function etiquettes(k) {
    var f = FICHES[k], dyn = !PRODUITS[k].acompte && complet(k) && acompteDu(k);
    f.tagDyn.hidden = !dyn;
    if (f.tagOpt) f.tagOpt.hidden = dyn;
    // gigot / épaule : le prix de la qualité choisie est mis en avant
    var v = variante(k);
    f.el.classList.toggle('cmd-px-choisi', !!v);
    Array.prototype.forEach.call(f.el.querySelectorAll('.cmd-px'), function (p) { p.classList.toggle('cmd-px-on', !!v && p.getAttribute('data-v') === v[0]); });
    var b = f.el.querySelector('.cmd-badge'); if (b) b.remove();
    if (complet(k)) f.el.insertAdjacentHTML('afterbegin', '<span class="cmd-badge">✓ ' + esc(qte(k)) + '</span>');
  }

  function retirer(k) { delete sel[k]; sauver(); dessiner(k); maj(); }

  function dessiner(k) {
    var f = FICHES[k], conf = PRODUITS[k], c = f.choix, s = sel[k];
    f.el.classList.toggle('cmd-choisi', !!s);
    etiquettes(k);
    if (!s) {
      c.innerHTML = '<button type="button" class="cmd-ajouter">+ Ajouter à ma demande</button>';
      c.firstChild.onclick = function () {
        var m = modes(k).length > 1 ? null : conf.u;
        sel[k] = { q: m && !conf.variantes ? defQ(k, m) : 0, n: '', m: m };
        sauver(); dessiner(k); maj();
        var cible = c.querySelector('.cmd-seg button, .cmd-saisie input, .cmd-pas button:last-child'); if (cible) cible.focus();
      };
      return;
    }
    // 0. plusieurs parfums (saucisses cocktail) : un compteur par parfum
    if (conf.parfums) {
      if (!s.p) { s.p = {}; s.q = 0; }
      c.innerHTML = '<p class="cmd-question">Combien de barquettes de chaque ?</p><div class="cmd-parfums">' +
        conf.parfums.map(function (x) {
          var n = s.p[x[0]] || 0;
          return '<div class="cmd-parfum' + (n > 0 ? ' cmd-parfum-on' : '') + '" data-p="' + x[0] + '"><span>' + esc(x[1]) + '</span>' +
            '<div class="cmd-pas"><button type="button" aria-label="Moins de ' + esc(x[1].toLowerCase()) + '">−</button><output>' + n + '</output><button type="button" aria-label="Plus de ' + esc(x[1].toLowerCase()) + '">+</button></div></div>';
        }).join('') + '</div>' +
        (s.q > 0 ? '<p class="cmd-note">Total : ' + nombre(s.q, 'barquette', 'barquettes') + ' de 250 g</p>' : '') +
        '<input type="text" class="cmd-prec" maxlength="140" placeholder="Précision (facultatif)" value="' + esc(s.n || '') + '" aria-label="Précision pour ' + esc(f.nom) + '">' +
        '<button type="button" class="cmd-retirer">Retirer</button>';
      Array.prototype.forEach.call(c.querySelectorAll('.cmd-parfum'), function (row) {
        var code = row.getAttribute('data-p'), b = row.querySelectorAll('button');
        function changer(d) {
          s.p[code] = Math.max(0, (s.p[code] || 0) + d);
          s.q = Object.keys(s.p).reduce(function (t, x) { return t + s.p[x]; }, 0);
          sauver(); dessiner(k); maj();
          var r = c.querySelector('.cmd-parfum[data-p="' + code + '"] button:' + (d > 0 ? 'last-child' : 'first-child')); if (r) r.focus();
        }
        b[0].onclick = function () { changer(-1); };
        b[1].onclick = function () { changer(1); };
      });
      var pr = c.querySelector('.cmd-prec'); pr.oninput = function () { s.n = pr.value; sauver(); maj(); };
      c.querySelector('.cmd-retirer').onclick = function () { retirer(k); };
      return;
    }
    // 1. qualité (gigot, épaule)
    var V = conf.variantes;
    var vseg = V ? seg('cmd-vseg', 'Qualité', V.map(function (x) { return [x[0], x[1]]; }), s.v, 'v') : '';
    if (V && !variante(k)) {
      c.innerHTML = '<p class="cmd-question">Quelle qualité ?</p>' + vseg + '<button type="button" class="cmd-retirer">Retirer</button>';
      lier(c, '.cmd-vseg button', function (b) { s.v = b.getAttribute('data-v'); if (!(s.q > 0)) s.q = defQ(k, 'kg'); sauver(); dessiner(k); maj(); focusQte(c); });
      c.querySelector('.cmd-retirer').onclick = function () { retirer(k); };
      return;
    }
    // 2. tranche / entier / poids
    var ms = modes(k), m = mode(k);
    var mseg = ms.length > 1 ? seg('cmd-mseg', 'Comment le souhaitez-vous ?', ms.map(function (x) { return [x, LIB_MODE[x] + (x === 'ent' && conf.entier ? ' (≈ ' + conf.entier + ')' : '')]; }), m, 'm') : '';
    if (!m) {
      c.innerHTML = '<p class="cmd-question">Comment le souhaitez-vous ?</p>' + mseg + '<button type="button" class="cmd-retirer">Retirer</button>';
      lier(c, '.cmd-mseg button', function (b) { s.m = b.getAttribute('data-m'); s.q = defQ(k, s.m); sauver(); dessiner(k); maj(); focusQte(c); });
      c.querySelector('.cmd-retirer').onclick = function () { retirer(k); };
      return;
    }
    // 3. quantité
    var unites = m === 'kg' ? '<div class="cmd-unites" role="group" aria-label="Unité de poids"><span>Poids en :</span>' +
      '<button type="button" data-u="kg" aria-pressed="' + !enG(k) + '">kilos (kg)</button><button type="button" data-u="g" aria-pressed="' + enG(k) + '">grammes (g)</button></div>' : '';
    var milieu = m === 'kg'
      ? '<span class="cmd-saisie"><input type="text" inputmode="decimal" autocomplete="off" value="' + (enG(k) ? Math.round(s.q * 1000) : String(+s.q.toFixed(3)).replace('.', ',')) + '" aria-label="Poids pour ' + esc(f.nom) + '"><span>' + (enG(k) ? 'g' : 'kg') + '</span></span>'
      : '<output>' + esc(qte(k)) + '</output>';
    var notes = (m === 'tr' ? '<p class="cmd-note">' + esc(noteTr(k)) + '</p>' : '') +
      (m === 'ent' && conf.entier ? '<p class="cmd-poids">⚖ Un entier pèse environ <b>' + esc(conf.entier) + '</b>' + (s.q > 1 ? ' — soit environ <b>' + poidsTotal(k) + '</b> au total' : '') + '</p>' : '') +
      (variante(k) ? '<p class="cmd-note">' + esc(variante(k)[2]) + '</p>' : '');
    c.innerHTML = vseg + mseg + unites +
      '<div class="cmd-pas"><button type="button" aria-label="Moins">−</button>' + milieu + '<button type="button" aria-label="Plus">+</button></div>' + notes +
      '<input type="text" class="cmd-prec" maxlength="140" placeholder="' + esc(conf.aide || 'Précision (facultatif) : découpe, cuisson…') + '" value="' + esc(s.n || '') + '" aria-label="Précision pour ' + esc(f.nom) + '">';
    lier(c, '.cmd-vseg button', function (b) { s.v = b.getAttribute('data-v'); sauver(); dessiner(k); maj(); });
    lier(c, '.cmd-mseg button', function (b) { var nm = b.getAttribute('data-m'); if (s.m !== nm) { s.m = nm; s.q = defQ(k, nm); } sauver(); dessiner(k); maj(); });
    lier(c, '.cmd-unites button', function (b) { s.uw = b.getAttribute('data-u'); sauver(); dessiner(k); maj(); focusQte(c); });
    var bt = c.querySelectorAll('.cmd-pas button');
    bt[0].onclick = function () { var v = +(s.q - pas(k, m)).toFixed(3); if (v <= 0) { retirer(k); return; } s.q = v; sauver(); dessiner(k); maj(); };
    bt[1].onclick = function () { s.q = +(s.q + pas(k, m)).toFixed(3); sauver(); dessiner(k); maj(); };
    var saisie = c.querySelector('.cmd-saisie input');
    if (saisie) {
      saisie.oninput = function () { var v = parseFloat(saisie.value.replace(',', '.')); s.q = isNaN(v) || v < 0 ? 0 : (enG(k) ? v / 1000 : v); sauver(); etiquettes(k); maj(); };
      saisie.onblur = function () { if (!(s.q > 0)) retirer(k); };
    }
    var prec = c.querySelector('.cmd-prec');
    prec.oninput = function () { s.n = prec.value; sauver(); maj(); };
  }
  function lier(c, selecteur, fn) { Array.prototype.forEach.call(c.querySelectorAll(selecteur), function (b) { b.onclick = function () { fn(b); }; }); }
  function focusQte(c) { var e = c.querySelector('.cmd-saisie input, .cmd-pas button:last-child'); if (e) e.focus(); }

  // ------------------------------------------------------------------ barre et volet
  var barre, voile, el = {};
  var jourChoisi = null;
  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

  function aujourdhui() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  // Raison pour laquelle un jour ne peut pas être choisi ('' si le jour est disponible)
  function blocage(d) {
    var auj = aujourdhui();
    if (JOURS_FERMES.indexOf(d) >= 0) return 'fermé';
    if (new Date(ANNEE, MOIS, d) <= auj) return 'passé';
    for (var i = 0; i < LIMITES.length; i++) {
      if (auj > new Date(ANNEE, MOIS, LIMITES[i][0]) && d <= LIMITES[i][1]) return 'commandes closes';
    }
    return '';
  }
  function jourOuvert(d) { return !blocage(d); }
  function joursOuverts() { var n = 0; for (var d = 1; d <= 31; d++) if (jourOuvert(d)) n++; return n; }
  function jourTxt() { if (!jourChoisi) return ''; var d = new Date(ANNEE, MOIS, jourChoisi); return JOURS[d.getDay()] + ' ' + jourChoisi + ' décembre'; }

  function creerInterface() {
    barre = document.createElement('div');
    barre.className = 'cmd-barre';
    barre.setAttribute('aria-live', 'polite');
    barre.innerHTML = '<div class="cmd-barre-in"><p></p><button type="button">Finaliser ma demande →</button></div>';
    document.body.appendChild(barre);
    barre.querySelector('button').onclick = ouvrir;

    voile = document.createElement('div');
    voile.className = 'cmd-voile'; voile.hidden = true;
    voile.innerHTML =
      '<div class="cmd-volet" role="dialog" aria-modal="true" aria-labelledby="cmd-titre">' +
      '<form class="cmd-form" novalidate>' +
      '<div class="cmd-tete"><h2 id="cmd-titre">Ma demande de commande</h2><button type="button" class="cmd-fermer">← Catalogue</button></div>' +
      '<ul class="cmd-recap"></ul>' +
      '<fieldset class="cmd-bloc"><legend>Jour de retrait <abbr title="obligatoire">*</abbr></legend><div class="cmd-cal"></div><p class="cmd-petit cmd-cal-choix"></p><p class="cmd-err" data-err="jour" hidden>Choisissez un jour de retrait dans le calendrier.</p>' +
      '<div class="cmd-boutons"><input type="radio" name="creneau" id="cmd-c1" value="matin" checked><label for="cmd-c1"></label>' +
      '<input type="radio" name="creneau" id="cmd-c2" value="apres-midi"><label for="cmd-c2">Après-midi · 16h – 19h30</label></div></fieldset>' +
      '<fieldset class="cmd-bloc"><legend>Vos coordonnées</legend><div class="cmd-deux">' +
      '<div class="cmd-champ"><label for="cmd-nom">Nom <abbr title="obligatoire">*</abbr></label><input id="cmd-nom" name="nom" autocomplete="name" required maxlength="80"><p class="cmd-err" data-err="nom" hidden>Indiquez votre nom.</p></div>' +
      '<div class="cmd-champ"><label for="cmd-tel">Téléphone <abbr title="obligatoire">*</abbr></label><input id="cmd-tel" name="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="06 12 34 56 78" required maxlength="20"><p class="cmd-err" data-err="tel" hidden>Indiquez un numéro à 10 chiffres, par exemple 06 12 34 56 78.</p></div></div>' +
      '<div class="cmd-champ"><label for="cmd-email">E-mail (facultatif)</label><input id="cmd-email" name="email" type="email" autocomplete="email" maxlength="120"><p class="cmd-err" data-err="email" hidden>Cette adresse e-mail ne semble pas valide.</p></div>' +
      '<div class="cmd-champ"><label for="cmd-rq">Une remarque ? (allergies, nombre de convives…)</label><textarea id="cmd-rq" name="remarque" rows="2" maxlength="600"></textarea></div>' +
      '<p class="cmd-petit">* Champs obligatoires : nous vous appelons pour confirmer la commande.</p></fieldset>' +
      '<div class="cmd-acompte" hidden></div>' +
      '<label class="cmd-engage"><input type="checkbox" id="cmd-engage"> <span>J\'ai compris que ma demande devient une commande après confirmation par téléphone. Les poids sont approximatifs : le prix final est calculé au poids réel au retrait.</span></label>' +
      '<p class="cmd-err" data-err="engage" hidden>Cochez la case pour envoyer votre demande.</p>' +
      '<input type="checkbox" name="botcheck" class="cmd-piege" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<button type="submit" class="cmd-envoyer">Envoyer ma demande</button>' +
      '<p class="cmd-petit cmd-attente" role="status" hidden></p>' +
      '<p class="cmd-err cmd-err-envoi" hidden></p>' +
      '<p class="cmd-petit">Vos coordonnées servent uniquement à traiter cette commande (<a href="/mentions-legales.html">en savoir plus</a>). Les allergènes vous sont indiqués lors de l\'appel de confirmation.</p>' +
      '</form>' +
      '<div class="cmd-merci" hidden tabindex="-1"><div class="cmd-rond">✓</div><h2>Demande envoyée</h2><p class="cmd-merci-txt"></p><p class="cmd-petit cmd-merci-acompte"></p>' +
      '<p class="cmd-petit">Une question ? Appelez-nous au <a href="' + TEL_LIEN + '">' + TEL_AFFICHE + '</a>.</p><button type="button" class="cmd-fermer">Revenir au catalogue</button></div>' +
      '</div>';
    document.body.appendChild(voile);
    ['form', 'recap', 'cal', 'acompte', 'merci'].forEach(function (n) { el[n] = voile.querySelector('.cmd-' + n); });
    Array.prototype.forEach.call(voile.querySelectorAll('.cmd-fermer'), function (b) { b.onclick = fermer; });
    voile.addEventListener('click', function (e) { if (e.target === voile) fermer(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !voile.hidden) fermer(); });
    el.form.addEventListener('submit', envoyer);
    ['cmd-nom', 'cmd-tel', 'cmd-email'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', function () { if (this.getAttribute('aria-invalid') === 'true') verifier(false); });
    });
  }

  function maj() {
    var n = choisis().length;
    barre.classList.toggle('cmd-vue', n > 0);
    barre.querySelector('p').innerHTML = 'Ma demande · ' + n + ' produit' + (n > 1 ? 's' : '') + '<span>' + esc(choisis().map(nomC).join(', ')) + '</span>';
  }

  function dessinerCal() {
    var debut = new Date(ANNEE, MOIS, 1), decal = (debut.getDay() + 6) % 7;
    var h = '<div class="cmd-cal-tete">Décembre ' + ANNEE + '</div><div class="cmd-cal-grille">' +
      ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(function (j) { return '<span class="cmd-js" aria-hidden="true">' + j + '</span>'; }).join('') +
      new Array(decal + 1).join('<span></span>');
    for (var d = 1; d <= 31; d++) {
      var dt = new Date(ANNEE, MOIS, d), raison = blocage(d);
      h += '<button type="button" data-d="' + d + '" class="' + (JOURS_CONSEILLES.indexOf(d) >= 0 ? 'cmd-fete' : '') + '" aria-pressed="' + (d === jourChoisi) + '"' + (raison ? ' disabled title="' + raison + '"' : '') +
        ' aria-label="' + JOURS[dt.getDay()] + ' ' + d + ' décembre' + (raison ? ', ' + raison : '') + '">' + d + '</button>';
    }
    h += '</div><div class="cmd-cal-legende"><span><i></i>Jours de retrait conseillés (24 et 31)</span><span>Le 25 : fermé</span>' +
      '<span>Commande au plus tard le 17 pour un retrait jusqu\'au 24, et le 28 pour un retrait du 29 au 31.</span></div>';
    el.cal.innerHTML = h;
    lier(el.cal, 'button[data-d]', function (b) { jourChoisi = +b.getAttribute('data-d'); dessinerCal(); voile.querySelector('[data-err="jour"]').hidden = true; });
    var c1 = document.getElementById('cmd-c1'), c2 = document.getElementById('cmd-c2');
    var jour = jourChoisi ? new Date(ANNEE, MOIS, jourChoisi).getDay() : -1;
    voile.querySelector('label[for="cmd-c1"]').textContent = 'Matin · ' + (jour === 1 ? '10h' : '9h') + ' – 13h';
    c2.disabled = jour === 0;
    if (jour === 0) c1.checked = true;
    var info = voile.querySelector('.cmd-cal-choix');
    if (!joursOuverts()) {
      info.innerHTML = '<strong>Les commandes en ligne des fêtes sont closes.</strong> Appelez-nous au <a href="' + TEL_LIEN + '">' + TEL_AFFICHE + '</a> : nous verrons ce qu\'il est encore possible de préparer.';
    } else {
      info.textContent = jourChoisi ? 'Retrait choisi : ' + jourTxt() + (jour === 0 ? ' (le dimanche, le matin uniquement)' : '') : 'Touchez un jour pour le choisir.';
    }
  }

  function majAcompte() {
    var a = choisis().filter(acompteDu);
    el.acompte.hidden = !a.length;
    el.acompte.innerHTML = a.length ? '<b>Acompte de 50 % à régler en boutique</b>Pour ces produits, la commande est validée une fois l\'acompte de 50 % réglé en boutique. Nous vous indiquons le montant lors de notre appel :<ul>' +
      a.map(function (k) { return '<li>' + esc(nomC(k)) + (mode(k) === 'ent' ? ' (entier)' : '') + '</li>'; }).join('') + '</ul>' : '';
  }

  // Sous le nom dans le récapitulatif : pour un produit vendu à la pièce mais facturé au kilo
  // (chapon, dinde…), le poids approximatif de la fiche (« Environ 3 kg ») plutôt que le prix au kilo.
  function sousTitre(k) {
    var f = FICHES[k];
    if (mode(k) === 'pc' && /\/\s*kg/.test(f.prix)) {
      var poids = f.info.split('·')[0].trim();
      if (/\d\s*k?g\b/i.test(poids)) return poids + ' la pièce';
    }
    return f.prix;
  }

  function ouvrir() {
    el.recap.innerHTML = choisis().map(function (k) {
      var f = FICHES[k], s = sel[k], v = variante(k);
      var sous = PRODUITS[k].parfums ? detailParfums(k) + (s.n ? ' · ' + s.n : '') : mode(k) === 'ent' && PRODUITS[k].entier ? 'Entier d’environ ' + PRODUITS[k].entier + ' · ' + f.prix : s.n ? s.n : mode(k) === 'tr' ? noteTr(k) : v ? v[2] : sousTitre(k);
      return '<li><img src="' + esc(f.img) + '" alt=""><div><b>' + esc(nomC(k)) + '</b><span>' + esc(sous) + '</span>' + (acompteDu(k) ? '<em>Acompte 50 %</em>' : '') + '</div><span class="cmd-q">' + esc(qte(k, true)) + (mode(k) === 'ent' && PRODUITS[k].entier && s.q > 1 ? '<small>≈ ' + esc(poidsTotal(k)) + '</small>' : '') + '</span></li>';
    }).join('');
    if (jourChoisi && !jourOuvert(jourChoisi)) jourChoisi = null;
    dessinerCal(); majAcompte();
    el.form.hidden = false; el.merci.hidden = true;
    voile.hidden = false;
    document.documentElement.classList.add('cmd-bloque');
    voile.querySelector('.cmd-fermer').focus();
  }
  function fermer() {
    voile.hidden = true;
    document.documentElement.classList.remove('cmd-bloque');
    barre.querySelector('button').focus();
  }

  function telNormal(t) { return t.replace(/[\s.\-()]/g, '').replace(/^(\+33|0033)/, '0'); }
  function verifier(focaliser) {
    var nom = document.getElementById('cmd-nom'), tel = document.getElementById('cmd-tel'), mail = document.getElementById('cmd-email'), eng = document.getElementById('cmd-engage');
    var ok = {
      jour: !!jourChoisi,
      nom: nom.value.trim().length >= 2,
      tel: /^0[1-9]\d{8}$/.test(telNormal(tel.value)),
      email: !mail.value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.value.trim()),
      engage: eng.checked
    };
    [['nom', nom], ['tel', tel], ['email', mail]].forEach(function (p) { p[1].setAttribute('aria-invalid', String(!ok[p[0]])); });
    Object.keys(ok).forEach(function (cle) { voile.querySelector('[data-err="' + cle + '"]').hidden = ok[cle]; });
    var premier = !ok.jour ? el.cal.querySelector('button:not([disabled])') : !ok.nom ? nom : !ok.tel ? tel : !ok.email ? mail : !ok.engage ? eng : null;
    if (premier && focaliser) premier.focus();
    return !premier;
  }

  function texteDemande() {
    var v = function (id) { return document.getElementById(id).value.trim(); };
    var creneau = document.getElementById('cmd-c2').checked ? 'après-midi (16h – 19h30)' : 'matin (' + voile.querySelector('label[for="cmd-c1"]').textContent.replace('Matin · ', '') + ')';
    var lignes = choisis().map(function (k) {
      return '• ' + nomC(k) + ' : ' + qte(k) + (mode(k) === 'tr' ? suffTr(k) : '') + (sel[k].n ? ' (' + sel[k].n.trim() + ')' : '') + (acompteDu(k) ? ' [acompte 50 %]' : '');
    });
    var acomptes = choisis().filter(acompteDu).map(nomC);
    return {
      creneau: creneau,
      texte: 'DEMANDE DE COMMANDE DES FÊTES (site internet)\n\n' +
        'Nom : ' + v('cmd-nom') + '\nTéléphone : ' + v('cmd-tel') + '\nE-mail : ' + (v('cmd-email') || 'non renseigné') + '\n' +
        'Retrait : ' + jourTxt() + ', ' + creneau + '\n\nProduits :\n' + lignes.join('\n') + '\n\n' +
        'Remarque : ' + (v('cmd-rq') || '—') + '\n' +
        (acomptes.length ? '\nACOMPTE 50 % à régler en boutique pour : ' + acomptes.join(', ') + '\n' : '') +
        '\n→ À rappeler pour confirmer la commande.'
    };
  }

  function envoyer(e) {
    e.preventDefault();
    var errEnvoi = voile.querySelector('.cmd-err-envoi'); errEnvoi.hidden = true;
    if (!choisis().length) { fermer(); return; }
    if (!verifier(true)) return;
    if (voile.querySelector('.cmd-piege').checked) return; // robot
    var bouton = voile.querySelector('.cmd-envoyer');
    bouton.disabled = true; bouton.innerHTML = '<span class="cmd-roue" aria-hidden="true"></span> Envoi en cours…';
    var attente = voile.querySelector('.cmd-attente');
    attente.textContent = 'Merci de patienter quelques secondes, ne fermez pas la page.'; attente.hidden = false;
    // Au-delà de 25 secondes sans réponse, on arrête et on propose le téléphone
    var controle = window.AbortController ? new AbortController() : null;
    var minuteur = setTimeout(function () { if (controle) controle.abort(); }, 25000);
    var d = texteDemande(), nom = document.getElementById('cmd-nom').value.trim(), mail = document.getElementById('cmd-email').value.trim();
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        access_key: WEB3FORMS_CLE,
        subject: 'Commande fêtes · ' + nom + ' · retrait ' + jourTxt(),
        from_name: 'Site Au Comptoir Des Lilas',
        replyto: mail || undefined,
        message: d.texte,
        botcheck: false
      }),
      signal: controle ? controle.signal : undefined
    }).then(function (r) { return r.json(); }).then(function (rep) {
      if (!rep || !rep.success) throw new Error('refus');
      var acompte = choisis().some(acompteDu);
      voile.querySelector('.cmd-merci-txt').innerHTML = 'Merci ' + esc(nom) + ' ! Nous vous rappelons au <strong>' + esc(document.getElementById('cmd-tel').value.trim()) + '</strong> pour confirmer votre commande. Retrait prévu : ' + esc(jourTxt()) + ', ' + esc(d.creneau) + '.';
      voile.querySelector('.cmd-merci-acompte').textContent = acompte ? 'Certains produits demandent un acompte de 50 %, à régler en boutique pour valider la commande.' : '';
      sel = {}; sauver();
      Object.keys(FICHES).forEach(dessiner); maj();
      el.form.reset(); jourChoisi = null;
      el.form.hidden = true; el.merci.hidden = false; el.merci.focus();
    }).catch(function (erreur) {
      var tel = '<a href="' + TEL_LIEN + '">' + TEL_AFFICHE + '</a>';
      errEnvoi.innerHTML = erreur && erreur.name === 'AbortError'
        // Délai dépassé : la demande est peut-être quand même arrivée, on évite les doublons
        ? 'L\'envoi prend plus de temps que prévu. Votre demande est peut-être bien arrivée : avant de la renvoyer, appelez-nous au ' + tel + ' pour vérifier.'
        : 'La demande n\'a pas pu être envoyée. Vérifiez votre connexion et réessayez, ou appelez-nous au ' + tel + '.';
      errEnvoi.hidden = false;
    }).then(function () {
      clearTimeout(minuteur);
      attente.hidden = true;
      bouton.disabled = false; bouton.textContent = 'Envoyer ma demande';
    });
  }

  // ------------------------------------------------------------------ démarrage
  function demarrer() {
    Array.prototype.forEach.call(document.querySelectorAll('article.prod'), function (art) {
      var img = art.querySelector('img'); if (!img) return;
      var k = (img.getAttribute('src').match(/([^\/]+)\.jpg$/) || [])[1];
      if (!k || !PRODUITS[k]) return;
      var corps = art.querySelector('div'), prix = corps.querySelector('.prix');
      var conf = PRODUITS[k];
      if (conf.acompte) prix.insertAdjacentHTML('afterend', '<span class="cmd-tag">Acompte de 50 %</span>');
      if (conf.variantes) prix.insertAdjacentHTML('afterend', '<span class="cmd-tag cmd-tag-option">Prés salés : acompte de 50 %</span>');
      prix.insertAdjacentHTML('afterend', '<span class="cmd-tag cmd-tag-dyn" hidden>Acompte de 50 %</span>');
      var choix = document.createElement('div'); choix.className = 'cmd-choix';
      corps.appendChild(choix);
      FICHES[k] = {
        el: art, choix: choix, img: img.getAttribute('src'),
        nom: corps.querySelector('h4').textContent.trim(),
        prix: prix.textContent.replace(/\s+/g, ' ').trim(),
        info: corps.querySelector('.info') ? corps.querySelector('.info').textContent.replace(/\s+/g, ' ').trim() : '',
        tagDyn: corps.querySelector('.cmd-tag-dyn'), tagOpt: corps.querySelector('.cmd-tag-option')
      };
      if (conf.variantes) prix.innerHTML = conf.variantes.map(function (x, i) {
        return '<span class="cmd-px" data-v="' + x[0] + '">' + esc(i ? x[1].toLowerCase() : x[1]) + ' ' + esc(x[2]) + '</span>';
      }).join('<span class="cmd-px-sep"> · </span>');
    });
    Object.keys(sel).forEach(function (k) { if (!FICHES[k]) delete sel[k]; });
    creerInterface();
    Object.keys(FICHES).forEach(dessiner);
    maj();
    document.documentElement.classList.add('cmd-actif');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
