/* Réception : règles communes à l'appli (reception.js) et à la page téléphone (phone/phone.js, qui embarque ce fichier).
   Aucun accès aux données ni à l'écran ici : la fiche d'un jeu est donnée par « getFiche(id) » → { name, estCost }. */
(function (root) {
  "use strict";
  const r2 = (n) => Math.round((n || 0) * 100) / 100;
  const num = (v) => { const n = parseFloat(String(v == null ? "" : v).replace(",", ".")); return isNaN(n) ? NaN : n; };
  const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const eur = (n) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n || 0);
  const MODELS = ["Switch OLED", "Switch 2", "Switch originale", "Switch Lite"];
  // check-list d'inspection : rien coché = rien noté ; cases cochées = OK, les autres sont notées « non vérifié/KO »
  const CHECKS = {
    console: [["test", "Testée en console, elle démarre"], ["ecran", "Écran sans rayure ni pixel mort"], ["boutons", "Boutons OK"], ["joycon", "Joy-Con sans dérive"], ["batterie", "Batterie tient la charge"]],
    jeu: [["origine", "Cartouche d'origine (pas une fausse)"], ["test", "Testé en console"]],
    autre: [["test", "Testé, il fonctionne"]],
    accessoire: []
  };
  // accessoires (docks, chargeurs, adaptateurs…) : PAS en stock, leur part du prix va dans les charges générales
  const ACCS = ["Dock Switch", "Dock Switch OLED", "Chargeur Switch", "Adaptateur secteur Switch", "Câble HDMI", "Support Joy-Con (grip)"];
  // « autre article » : revendu seul, donc EN stock (manette Pro, Joy-Con, Amiibo, jeu d'une autre console…)
  const OTHERS = ["Manette Pro Switch", "Paire de Joy-Con", "Joy-Con gauche", "Joy-Con droit", "Amiibo", "Manette PS4", "Manette PS5"];
  // ---------- console d'un jeu (2.49.0) ----------
  // Elle se lit dans le nom : un jeu non Switch finit par sa console (« FIFA 20 PS4 »), un jeu Switch n'a rien.
  // Le nom suffit donc partout (stock, ventes, annonces, téléphone), et « Crash Bandicoot » Switch et PS4 restent deux fiches.
  const SYS = ["Switch", "PS4", "PS5", "PS3", "3DS"];
  const SYS_RE = [["PS4", "(?:ps|play ?station|play) ?4"], ["PS5", "(?:ps|play ?station|play) ?5"], ["PS3", "(?:ps|play ?station|play) ?3"], ["3DS", "(?:new )?[23]ds(?: xl)?"]].map(([k, r]) => [k, new RegExp("\\b" + r + "\\b", "g")]);
  // consoles citées dans un texte (annonce, nom de fiche) ; [] = aucune
  const sysIn = (s) => { const n = norm(s), l = SYS_RE.filter(([, r]) => n.search(r) >= 0).map(([k]) => k); return /\bswitch\b/.test(n) ? ["Switch"].concat(l) : l; };
  const sysOf = (s) => sysIn(s).find((k) => k !== "Switch") || "Switch";
  // texte normalisé sans le nom de la console (Switch gardé : il ne gêne pas)
  const noSys = (s) => SYS_RE.reduce((t, [, r]) => t.replace(r, " "), norm(s)).replace(/\s+/g, " ").trim();
  // nom de fiche pour une console donnée : « FIFA 20 » + PS4 → « FIFA 20 PS4 »
  function withSys(name, sys) {
    let s = String(name || "").trim();
    if (sysOf(s) === (sys || "Switch")) return s;
    s = s.replace(/[\s(\[–-]*\b(?:(?:ps|play ?station) ?[345]|(?:nintendo )?(?:new )?[23]ds(?: xl)?)\b[)\]]*/gi, " ").replace(/\s+/g, " ").trim();
    return sys && sys !== "Switch" ? s.slice(0, 76).trim() + " " + sys : s;
  }
  // choix du type d'une ligne : « jeu » = Switch, « jeu:PS4 »… = autre console
  const KINDS = [["console", "🎮 Console"]].concat(SYS.map((s) => [s === "Switch" ? "jeu" : "jeu:" + s, "💿 Jeu " + s]), [["autre", "📦 Autre article"], ["accessoire", "🔌 Accessoire"]]);
  const lineSys = (l) => l.sys || "Switch";
  const kindOf = (l) => l.type === "jeu" && lineSys(l) !== "Switch" ? "jeu:" + l.sys : l.type;
  // nom de la fiche à créer : la console choisie est ajoutée au nom tapé
  const newNameOf = (l) => { const n = String(l.newName || "").trim(); return n && sysOf(n) === "Switch" ? withSys(n, lineSys(l)) : n; };
  const TYPES = ["console", "jeu", "autre", "accessoire"];
  const ICON = { console: "🎮 Console", jeu: "💿 Jeu", autre: "📦 Autre article", accessoire: "🔌 Accessoire" };
  const newLine = (kind) => { const [type, sys] = String(kind).split(":"); return { type: CHECKS[type] ? type : "jeu", sys: SYS.includes(sys) ? sys : "", model: "", serial4: "", ficheId: "", guess: "", name: "", box: false, checks: {}, note: "", newName: "", newCost: "", est: "", cost: "", ai: false, check: false }; };
  // jeu sans fiche : ficheId = "new:" → on tape le nom (newName) et le coût estimé (newCost) de la fiche à créer
  const isNew = (l) => l.type === "jeu" && String(l.ficheId || "").startsWith("new:");

  // ---------- lecture des photos par Gemini (Mac ou téléphone) ----------
  const SYSTEM = "Tu identifies des consoles et des jeux vidéo (Nintendo Switch surtout, parfois PlayStation ou 3DS) sur des photos. Tu réponds en JSON strict.";
  // annonce ({ title }) : photos de l'annonce d'un achat pas encore reçu (contenu prévu, previ.js)
  function prompt(n, fiches, annonce) {
    const names = (fiches || []).slice(0, 400).join(" | ");
    return (annonce ? "Photo" + (n > 1 ? "s" : "") + " de l'annonce Vinted d'un achat pas encore" : n > 1 ? "Photos (" + n + ") d'un même colis" : "Photo d'un colis") + " reçu par un revendeur de consoles et jeux vidéo. Liste chaque objet vendable que tu vois : consoles (modèle parmi : " + MODELS.join(", ") + " ; une Switch « V1 » ou « V2 » est une Switch originale ; si tu ne peux pas savoir le modèle, mets \"inconnu\"), jeux (titre exact de la jaquette ou de la cartouche, sans la console, et la console du jeu dans \"console\" : \"Switch\", \"PS4\", \"PS5\", \"PS3\" ou \"3DS\", lue sur le bandeau de la boîte ou la forme de la cartouche), " +
      "autres articles revendus seuls (type \"autre\" : manette Pro, Joy-Con seuls, Amiibo, jeu d'une console qui n'est pas dans cette liste) et accessoires (type \"accessoire\" : dock, chargeur, adaptateur secteur, câble, grip). " +
      "Une ligne par exemplaire (2 fois le même jeu = 2 lignes). " + (n > 1 ? "Un objet visible sur plusieurs photos ne compte qu'une fois. " : "") + "Si une console est sur la photo, ne liste aucun accessoire (dock, chargeur, câble, housse, pochette, grip, dragonne) ni ses Joy-Con : ils vont avec elle. Ignore l'emballage. " +
      (names ? "Si un jeu correspond à un nom de cette liste, reprends ce nom exactement (les fiches des jeux qui ne sont pas sur Switch finissent par leur console, ex. « FIFA 20 PS4 » : ne prends jamais la fiche d'une autre console) : " + names + ". " : "") +
      (annonce ? "Titre de l'annonce (écrit par le vendeur, simple indication, dans n'importe quelle langue) : « " + String(annonce.title || "").replace(/[«»]/g, "").slice(0, 160) + " ». Liste seulement ce que l'acheteur va recevoir : un jeu affiché à l'écran de la console, ou un objet du décor, n'est pas vendu. N'invente aucun jeu que tu ne vois pas : si le titre annonce plus de jeux ou d'articles que ce que tu peux identifier (sans compter les accessoires vendus avec une console), mets la différence dans \"missing\" (nombre, sinon 0), à côté de \"items\". " : "") +
      'Réponds UNIQUEMENT avec du JSON : {"items":[{"type":"console","model":"Switch OLED"},{"type":"jeu","name":"Mario Kart 8 Deluxe","console":"Switch","box":true},{"type":"autre","name":"Manette Pro Switch","box":false},{"type":"accessoire","name":"Dock Switch","box":false}]}';
  }
  // réponse de Gemini → objets vus : [{type, model|name, box}], avec .miss = annoncés mais illisibles (annonce seulement)
  function parseItems(out) {
    const m = String(out).match(/\{[\s\S]*\}/);
    let items, miss = 0; try { const j = JSON.parse(m ? m[0] : out); items = Array.isArray(j.items) ? j.items : []; miss = Math.max(0, Math.round(+j.missing || 0)); } catch (_) { throw new Error("réponse illisible (" + String(out).slice(0, 80) + ")"); }
    const res = items.filter((it) => it && typeof it === "object").slice(0, 30).map((it) => {
      if (it.type === "console") return { type: "console", model: String(it.model || "") };
      let type = TYPES.includes(it.type) ? it.type : "jeu", name = String(it.name || "").slice(0, 80);
      const c = String(it.console || "").trim();
      if (type === "jeu" && c) { // console du jeu → à la fin de son nom ; console pas gérée (Xbox, Wii…) → autre article
        if (sysOf(c) !== "Switch") name = withSys(name, sysOf(c));
        else if (!/switch/i.test(c)) { type = "autre"; name = ("Jeu " + name + " " + c).slice(0, 80); }
      }
      return { type, name, box: !!it.box };
    });
    res.miss = miss;
    return res;
  }
  const normF = (s) => norm(s).replace(/\b(nintendo|switch|edition|jeu|the|de|la|le|les|du)\b/g, " ").replace(/\s+/g, " ").trim();
  // fiche la plus proche : { id, exact } (exact = même nom ; sinon le jeu est marqué « à vérifier »)
  // seulement parmi les fiches de la même console, et jamais un autre numéro (FIFA 20 ≠ FIFA 21)
  function ficheMatch(name, all) {
    const n = normF(name), sys = sysOf(name), nums = (s) => (noSys(s).match(/\b\d+\b/g) || []).join(" "), nn = nums(name);
    let fiches = all.filter((x) => sysOf(x.name) === sys);
    if (!n) return { id: "", exact: false };
    let f = fiches.find((x) => normF(x.name) === n); if (f) return { id: f.id, exact: true };
    if (nn) fiches = fiches.filter((x) => { const m = nums(x.name); return !m || m === nn; });
    if (!noSys(n)) return { id: "", exact: false };
    f = fiches.find((x) => { const m = normF(x.name); return m && (m.includes(n) || n.includes(m)); }); if (f) return { id: f.id, exact: false };
    const words = noSys(n).split(" ").filter((w) => w.length > 2); if (!words.length) return { id: "", exact: false };
    let best = null, score = 0;
    fiches.forEach((x) => { const m = " " + normF(x.name) + " "; const s = words.filter((w) => m.includes(" " + w + " ")).length / words.length; if (s > score) { score = s; best = x; } });
    return best && score >= 0.6 ? { id: best.id, exact: false } : { id: "", exact: false };
  }
  // modèle de console lu par Gemini : jamais deviné (« Switch » tout court = à choisir ; V1/V2 = originale)
  function modelOf(s) {
    const n = norm(s);
    if (!n) return "";
    if (/oled/.test(n)) return "Switch OLED";
    if (/lite/.test(n)) return "Switch Lite";
    if (/\bv ?[12]\b|origin|standard|classique|normale?\b/.test(n)) return "Switch originale";
    if (/switch 2\b|^2$/.test(n)) return "Switch 2";
    return "";
  }
  // Une console compte pour une seule ligne, tous ses accessoires compris (demande de Hugo, 30/12/2026) : dock, chargeur, housse…
  // vus avec elle ne font pas de ligne. Sans console, un accessoire garde sa ligne (charges). Manette Pro et Joy-Con en plus : à part.
  const ACC_RE = /\b(dock|station|chargeur|charger|adaptateur|cables?|hdmi|housse|pochette|sacoche|etui|coque|grip|dragonnes?|verre trempe|carte (micro ?)?sd|micro ?sd)\b/;
  const isAcc = (l) => l.type === "accessoire" || (l.type === "autre" && ACC_RE.test(norm(l.name)) && !/\bmanette|\bamiibo|\bjeu\b/.test(norm(l.name)));
  const bundle = (lines, all) => (all || lines).some((l) => l.type === "console") ? lines.filter((l) => !isAcc(l)) : lines;
  // lignes proposées par Gemini : marquées « ai » (remplacées si on relance l'analyse, tant qu'on ne les a pas touchées)
  function toLines(items, fiches) {
    return bundle((items || []).map((it) => {
      const l = newLine(it.type); l.ai = true;
      if (l.type === "accessoire" || l.type === "autre") { l.name = String(it.name || "").slice(0, 80); l.box = !!it.box; }
      else if (l.type === "console") l.model = modelOf(it.model);
      else {
        l.guess = String(it.name || "").slice(0, 80); l.sys = sysOf(l.guess); l.box = !!it.box;
        const g = ficheMatch(l.guess, fiches || []); l.ficheId = g.id; l.check = !!g.id && !g.exact;
        if (!l.ficheId && l.guess) { l.ficheId = "new:"; l.newName = l.guess; }
      }
      return l;
    }));
  }

  function make(getFiche) {
    // fiche existante sans coût estimé (fiche créée d'avance, sans prix) : le coût est à taper à la réception
    const noCost = (l) => { if (l.type !== "jeu" || isNew(l) || !l.ficheId) return false; const f = getFiche(l.ficheId); return !!f && !(+f.estCost > 0); };
    // ligne reconnue (rien à compléter) ? Les reconnues passent en haut, celles à compléter en bas.
    const done = (l) => l.locked || (l.type === "jeu" ? !!l.ficheId && !isNew(l) && !l.check && !(noCost(l) && !(num(l.newCost) > 0)) : l.type === "console" ? !!l.model : !!String(l.name || "").trim());
    const sortLines = (ls) => ls.filter(done).concat(ls.filter((l) => !done(l)));
    // même objet ? (pour ne pas rajouter ce qui est déjà dans les lignes gardées)
    function same(a, b) {
      if (a.type !== b.type) return false;
      if (a.type === "console") return !a.model || !b.model || a.model === b.model;
      if (a.type === "jeu") return isNew(a) || isNew(b) ? norm(newNameOf(a) || a.guess) === norm(newNameOf(b) || b.guess) : a.ficheId === b.ficheId;
      return norm(a.name) === norm(b.name);
    }
    // nouvelle analyse : les lignes de Gemini sont remplacées ; celles touchées à la main sont gardées (et pas doublées)
    function merge(lines, fresh) {
      const kept = lines.filter((l) => !l.ai), left = bundle(fresh, kept.concat(fresh)).slice(); // console déjà saisie à la main : ses accessoires vont avec
      kept.forEach((k) => { const j = left.findIndex((x) => same(k, x)); if (j >= 0) left.splice(j, 1); });
      return sortLines(kept.concat(left));
    }
    // jeu dont le coût estimé se tape dans la ligne (nouvelle fiche ou fiche sans prix) : ce coût estimé sert au prorata,
    // le champ « coût € » du haut n'est pas un coût fixé (avant 2.32.1, un montant tapé là prenait tout et les autres jeux se partageaient le reste)
    const needEst = (l) => l.type === "jeu" && !l.locked && (isNew(l) || noCost(l));
    function fixedOf(l) {
      if (l.locked) return r2(+l.lockedCost || 0);
      if (needEst(l)) return null;
      const s = String(l.cost == null ? "" : l.cost).trim(); if (s === "") return null;
      const v = num(s); return isNaN(v) || v < 0 ? null : r2(v);
    }
    function est(l) {
      if (l.type === "jeu") { if (isNew(l) || noCost(l)) return Math.max(0, num(l.newCost) || 0); const f = l.ficheId ? getFiche(l.ficheId) : null; return +(f && f.estCost) || 0; }
      if (l.type === "autre") return Math.max(0, num(l.est) || 0);
      return 0;
    }
    // ---------- répartition du prix payé ----------
    // 1) les coûts tapés à la main (et les articles déjà vendus) sont gardés ;
    // 2) le reste : jeux au coût estimé de leur fiche, « autres » à leur coût estimé, le solde sur la console
    //    (ou, sans console, sur les accessoires) ; sans console ni accessoire : au prorata des coûts estimés.
    // Si les coûts estimés dépassent le prix payé : au prorata, la console à 0 € (jamais plus que le prix payé au total).
    function split(p, lines) {
      const total = +p.total || 0, out = lines.map(() => 0), info = { over: false, squeezed: false };
      let rest = total; const free = [];
      lines.forEach((l, i) => { const f = fixedOf(l); if (f == null) free.push(i); else { out[i] = f; rest = r2(rest - f); } });
      if (rest < -0.005) info.over = true;
      rest = Math.max(0, r2(rest));
      if (free.length) {
        const absorb = free.some((i) => lines[i].type === "console") ? "console" : free.some((i) => lines[i].type === "accessoire") ? "accessoire" : "";
        const abs = free.filter((i) => lines[i].type === absorb), oth = free.filter((i) => lines[i].type !== absorb);
        const sumE = oth.reduce((s, i) => s + est(lines[i]), 0);
        if (abs.length && sumE <= rest + 0.005) {
          oth.forEach((i) => { out[i] = r2(est(lines[i])); });
          const left = r2(rest - sumE), each = r2(left / abs.length);
          abs.forEach((i, k) => { out[i] = k === abs.length - 1 ? r2(left - each * (abs.length - 1)) : each; });
        } else {
          if (abs.length) info.squeezed = true;
          const base = abs.length ? oth : free, sum = base.reduce((s, i) => s + est(lines[i]), 0);
          base.forEach((i) => { out[i] = r2(sum > 0 ? est(lines[i]) / sum * rest : rest / base.length); });
          const last = base[base.length - 1];
          out[last] = r2(out[last] + r2(rest - base.reduce((s, i) => s + out[i], 0)));
        }
      }
      out.info = info;
      return out;
    }
    // premier point qui empêche de valider : { i, msg } ou null (i = ligne concernée, -1 = l'ensemble)
    function problem(p, lines) {
      const multi = lines.length > 1;
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i], no = (msg) => ({ i, msg });
        if (l.locked) continue;
        if (l.type === "console" && !l.model) return no("Choisis le modèle de chaque console");
        if (l.type === "jeu" && !l.ficheId) return no("Choisis le jeu de chaque ligne (ou retire la ligne)");
        if (isNew(l) && !String(l.newName || "").trim()) return no("Donne un nom à la nouvelle fiche");
        if (isNew(l) && multi && !(num(l.newCost) > 0) && fixedOf(l) == null) return no("Indique le coût estimé de la nouvelle fiche « " + l.newName.trim() + " » (sinon elle resterait à 0 €)");
        if (noCost(l) && !(num(l.newCost) > 0) && fixedOf(l) == null) { const f = getFiche(l.ficheId); return no("Indique le coût estimé de « " + (f ? f.name : "ce jeu") + " » : sa fiche n'a pas encore de prix"); }
        if (l.type === "jeu" && l.check) return no("Vérifie les jeux marqués « à vérifier » (choisis le bon jeu ou clique « C'est bien ce jeu »)");
        if (l.type === "accessoire" && !l.name.trim()) return no("Indique le nom de chaque accessoire (ex. Dock Switch)");
        if (l.type === "autre" && !l.name.trim()) return no("Indique le nom de chaque autre article (ex. Manette Pro)");
        if (l.type === "console" && !/^\d{4}$/.test(l.serial4 || "")) return no("Tape les 4 derniers chiffres du n° de série de chaque console (obligatoire)");
        if (!needEst(l) && String(l.cost || "").trim() !== "" && fixedOf(l) == null) return no("Coût d'une ligne illisible");
      }
      return split(p, lines).info.over ? { i: -1, msg: "Les coûts tapés dépassent le prix payé (" + eur(p.total) + ")" } : null;
    }
    return { noCost, done, sortLines, same, merge, needEst, fixedOf, est, split, problem };
  }
  // bloc « Colis à retirer » des pages téléphone (Hugo et partenaire) ; données : SuiviMod.parcels. Les dates sont recalculées
  // sur le téléphone : si Vintcompt est fermé, un colis dont la date est passée disparaît quand même.
  function parcelsHtml(list, now) {
    const e = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const noon = (s) => new Date(s + "T12:00:00"), t = now || new Date(), t0 = new Date(t.getFullYear(), t.getMonth(), t.getDate(), 12);
    const gap = (s) => Math.round((noon(s) - t0) / 864e5), fr = (s) => noon(s).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    const l = (list || []).filter((x) => x.until ? gap(x.until) >= 0 : x.since && gap(x.since) >= -15); if (!l.length) return "";
    return '<h2>📦 Colis à retirer · ' + l.length + '</h2><div class="card">' + l.map((x) => {
      const n = x.until ? gap(x.until) : null, hot = n != null ? n <= 1 : gap(x.since) <= -4;
      const txt = n == null ? "là depuis le " + fr(x.since) : n === 0 ? "dernier jour aujourd'hui" : n === 1 ? "dernier jour demain" : "avant le " + fr(x.until);
      return '<div class="li"><div><b>' + e(x.title || x.carrier || "Colis") + '</b><small>' + e([x.place, x.carrier + (x.num ? " n° " + x.num : ""), x.account].filter(Boolean).join(" · ")) + '</small></div><div class="am">' + (x.code ? '<b>' + e(x.code) + '</b><small>code</small>' : "") + '<span class="tag ' + (hot ? "re" : "") + '">' + txt + '</span></div></div>'; }).join("") + '</div>';
  }
  root.RcCalc = { parcelsHtml, make, SYS, KINDS, sysIn, sysOf, noSys, withSys, kindOf, lineSys, newNameOf, MODELS, CHECKS, ACCS, OTHERS, TYPES, ICON, newLine, isNew, num, r2, norm, SYSTEM, prompt, parseItems, ficheMatch, modelOf, toLines };
})(window);
