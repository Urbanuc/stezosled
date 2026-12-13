// Stran Skupnost: objave, všečki, komentarji, filter po vrhu, prijave in brisanje.
import {
  db, auth, $, esc, avatar, kdaj, pripraviSliko, onUporabnik, odpriPrijavo, potrebujeProfil, jePreverjen,
  prevediNapako, opisNapake, potrdi, prijaviVsebino, izbrisiObjavo, sklanjaj, imeZa, onImena, IKONE,
} from "./skupno.js";
import * as skupno from "./skupno.js";
import {
  collection, addDoc, deleteDoc, updateDoc, doc, query, orderBy, onSnapshot,
  serverTimestamp, arrayUnion, arrayRemove,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";
import { sendEmailVerification } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { vrhovi } from "./podatki.js";

const trenutni = () => skupno.uporabnik;
const mojProfil = () => skupno.profil;
let objave = [];
let nalozeno = false;
let filterVrh = "";
const odprtiKomentarji = new Set();
const odjavaKomentarjev = new Map();

// Objave, ki so že bile prikazane: animiramo samo nove, ne ob vsakem všečku.
const prikazane = new Set();

function sporocilo(txt, napaka = false) {
  const el = $("sporocilo");
  el.textContent = txt;
  el.className = napaka ? "napaka" : "";
}

// ---------- Pisalnik ----------
vrhovi.forEach((v) => {
  const o = document.createElement("option");
  o.value = v.ime;
  $("seznam-vrhov-izbira").appendChild(o);
});
$("poziv-gumb").addEventListener("click", odpriPrijavo);

const besedilo = $("objava-besedilo");
const posodobiStevec = () => { $("objava-stevec").textContent = `${besedilo.value.length} / 2000`; };
besedilo.addEventListener("input", () => {
  besedilo.style.height = "auto";
  besedilo.style.height = Math.min(besedilo.scrollHeight, 220) + "px";
  posodobiStevec();
});
posodobiStevec();

$("objava-slika").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (f) {
    $("predogled-slike").src = URL.createObjectURL(f);
    $("predogled-okvir").hidden = false;
  }
});
$("odstrani-sliko").addEventListener("click", () => {
  $("objava-slika").value = "";
  $("predogled-okvir").hidden = true;
});

// ---------- Potrditev e-pošte ----------
function posodobiPisalnik() {
  const u = trenutni();
  const preverjen = jePreverjen(u);
  $("poziv-prijava").hidden = !!u;
  $("potrditev-pasica").hidden = !u || preverjen;
  $("nova-objava").hidden = !u || !preverjen;
  if (u) $("pisalnik-avatar").innerHTML = avatar(mojProfil()?.vzdevek, u.uid, "velik");
}

$("potrditev-znova").addEventListener("click", async () => {
  const u = trenutni();
  if (!u) return;
  const gumb = $("potrditev-znova");
  gumb.disabled = true;
  try {
    await sendEmailVerification(u);
    $("potrditev-sporocilo").textContent = "Povezavo smo poslali znova. Preveri tudi mapo z neželeno pošto.";
  } catch (err) {
    $("potrditev-sporocilo").textContent = prevediNapako(err.code);
  }
  setTimeout(() => { gumb.disabled = false; }, 60000);
});
$("potrditev-preveri").addEventListener("click", async () => {
  const u = auth.currentUser;
  if (!u) return;
  try {
    await u.reload();
    await u.getIdToken(true); // nujno: sicer pravila baze še vedno vidijo staro stanje
  } catch (err) {
    $("potrditev-sporocilo").textContent = prevediNapako(err.code);
    return;
  }
  if (jePreverjen(auth.currentUser)) {
    $("potrditev-sporocilo").textContent = "";
    posodobiPisalnik();
    izrisiTok();
  } else {
    $("potrditev-sporocilo").textContent = "E-pošta še ni potrjena. Klikni povezavo v sporočilu in poskusi znova.";
  }
});

onUporabnik(() => {
  posodobiPisalnik();
  izrisiTok();
});

$("obrazec-objava").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!potrebujeProfil()) return;
  const u = trenutni();
  if (!jePreverjen(u)) return sporocilo("Za objavljanje najprej potrdi e-pošto.", true);
  const datoteka = $("objava-slika").files[0];
  const tekst = besedilo.value.trim();
  const vrh = $("objava-vrh").value.trim().slice(0, 60);
  if (!datoteka && !tekst) return sporocilo("Dodaj sliko ali besedilo.", true);
  if (tekst.length > 2000) return sporocilo("Besedilo je predolgo (največ 2000 znakov).", true);
  const gumb = e.target.querySelector(".gumb-objavi");
  gumb.disabled = true;
  gumb.textContent = "Objavljam …";
  sporocilo("");
  try {
    const slikaUrl = datoteka ? await pripraviSliko(datoteka) : null;
    await addDoc(collection(db, "objave"), {
      avtorId: u.uid,
      vzdevek: mojProfil().vzdevek,
      besedilo: tekst,
      vrh,
      slikaUrl,
      vsecki: [],
      cas: serverTimestamp(),
    });
    e.target.reset();
    besedilo.style.height = "auto";
    posodobiStevec();
    $("predogled-okvir").hidden = true;
  } catch (err) {
    sporocilo("Objava ni uspela. " + opisNapake(err), true);
  } finally {
    gumb.disabled = false;
    gumb.textContent = "Objavi";
  }
});

// ---------- Podatki ----------
onSnapshot(
  query(collection(db, "objave"), orderBy("cas", "desc")),
  (snap) => {
    objave = snap.docs.map((d) => {
      const o = d.data();
      return { id: d.id, ...o, vsecki: o.vsecki || [], cas: o.cas?.toDate ? o.cas.toDate() : null };
    });
    nalozeno = true;
    izrisiTok();
  },
  (err) => { nalozeno = true; sporocilo("Objav ni mogoče naložiti. " + prevediNapako(err.code), true); izrisiTok(); },
);

// ---------- Stranski stolpec ----------
function izrisiStransko() {
  const n = objave.length;
  const a = new Set(objave.map((o) => o.avtorId)).size;
  $("stat-objave").textContent = n;
  $("stat-objave-oznaka").textContent = sklanjaj(n, ["objava", "objavi", "objave", "objav"]);
  $("stat-avtorji").textContent = a;
  $("stat-avtorji-oznaka").textContent = sklanjaj(a, ["planinec", "planinca", "planinci", "planincev"]);

  const stevec = new Map();
  objave.forEach((o) => { if (o.vrh) stevec.set(o.vrh, (stevec.get(o.vrh) || 0) + 1); });
  const top = [...stevec.entries()].sort((x, y) => y[1] - x[1]).slice(0, 6);
  $("vroci-vrhovi").innerHTML = top.length
    ? top.map(([v, k]) => `<button class="cip ${v === filterVrh ? "aktiven" : ""}" data-vrh="${esc(v)}">${IKONE.goraMala} ${esc(v)} <span>${k}</span></button>`).join("")
    : '<span class="majhno">Še ni označenih vrhov.</span>';
}

function nastaviFilter(vrh) {
  filterVrh = vrh;
  izrisiTok();
  if (vrh) window.scrollTo({ top: 0, behavior: "smooth" });
}
$("vroci-vrhovi").addEventListener("click", (e) => {
  const c = e.target.closest("[data-vrh]");
  if (c) nastaviFilter(c.dataset.vrh === filterVrh ? "" : c.dataset.vrh);
});
$("filter-ponastavi").addEventListener("click", () => nastaviFilter(""));

// ---------- Tok ----------
const imeAvtorja = (o) => imeZa(o.avtorId, o.vzdevek);
onImena(() => izrisiTok());

function izrisiTok() {
  odjavaKomentarjev.forEach((f) => f());
  odjavaKomentarjev.clear();
  izrisiStransko();
  if (!nalozeno) return;

  $("filter-vrstica").hidden = !filterVrh;
  $("filter-ime").textContent = filterVrh;

  const seznam = $("seznam-objav");
  seznam.innerHTML = "";
  const prikaz = filterVrh ? objave.filter((o) => o.vrh === filterVrh) : objave;
  if (!prikaz.length) {
    seznam.innerHTML = `<div class="prazno"><div>${IKONE.gora}</div><h3>${filterVrh ? "Za ta vrh še ni objav" : "Še ni objav"}</h3><p class="majhno">Bodi prvi, ki bo delil svoj vzpon.</p></div>`;
    return;
  }
  const u = trenutni();
  prikaz.forEach((o) => {
    const vsecek = u && o.vsecki.includes(u.uid);
    const moja = u && o.avtorId === u.uid;
    const lahkoBrise = moja || skupno.jeSkrbnik;
    const el = document.createElement("article");
    el.className = prikazane.has(o.id) ? "objava" : "objava nova";
    prikazane.add(o.id);
    el.dataset.id = o.id;
    el.innerHTML = `
      <header class="objava-glava">
        ${avatar(imeAvtorja(o), o.avtorId, "velik")}
        <div class="kdo">
          <strong>${esc(imeAvtorja(o))}</strong>
          <span class="majhno">${kdaj(o.cas)}</span>
        </div>
        ${o.vrh ? `<button class="vrh-oznaka" data-filter="${esc(o.vrh)}" title="Pokaži objave za ta vrh">${IKONE.goraMala} ${esc(o.vrh)}</button>` : ""}
        ${!moja ? `<button class="ikona-gumb prijavi" data-akcija="prijavi" title="Prijavi" aria-label="Prijavi objavo">${IKONE.zastavica}</button>` : ""}
        ${lahkoBrise ? `<button class="ikona-gumb brisi" data-akcija="brisi" title="Izbriši" aria-label="Izbriši objavo">${IKONE.smeti}</button>` : ""}
      </header>
      ${o.besedilo ? `<p class="objava-besedilo">${esc(o.besedilo)}</p>` : ""}
      ${o.slikaUrl ? `<div class="slika-okvir"><img class="slika" src="${esc(o.slikaUrl)}" alt="" loading="lazy"><span class="srce-pop">${IKONE.srce}</span></div>` : ""}
      <div class="objava-akcije">
        <button class="akcija vsecek ${vsecek ? "aktiven" : ""}" data-akcija="vsecek" aria-label="Všeček">${IKONE.srce}<span>${o.vsecki.length || ""}</span></button>
        <button class="akcija" data-akcija="komentarji">${IKONE.komentar}<span>Komentarji</span></button>
      </div>
      <div class="komentarji" hidden></div>`;
    seznam.appendChild(el);
    if (odprtiKomentarji.has(o.id)) odpriKomentarje(el, o.id);
  });
}

function preklopiVsecek(id, el) {
  if (!potrebujeProfil()) return;
  const u = trenutni();
  const o = objave.find((x) => x.id === id);
  if (!o) return;
  const ze = o.vsecki.includes(u.uid);
  if (!ze) {
    el?.querySelector(".srce-pop")?.classList.add("zaigraj");
    setTimeout(() => el?.querySelector(".srce-pop")?.classList.remove("zaigraj"), 800);
  }
  updateDoc(doc(db, "objave", id), { vsecki: ze ? arrayRemove(u.uid) : arrayUnion(u.uid) })
    .catch((err) => sporocilo(prevediNapako(err.code), true));
}

$("seznam-objav").addEventListener("click", async (e) => {
  const filter = e.target.closest("[data-filter]");
  if (filter) return nastaviFilter(filter.dataset.filter);

  const gumb = e.target.closest("button[data-akcija]");
  if (!gumb) return;
  const el = gumb.closest(".objava");
  const id = el.dataset.id;
  const akcija = gumb.dataset.akcija;

  if (akcija === "vsecek") preklopiVsecek(id, el);
  else if (akcija === "komentarji") {
    const polje = el.querySelector(".komentarji");
    if (polje.hidden) {
      odprtiKomentarji.add(id);
      odpriKomentarje(el, id);
    } else {
      odprtiKomentarji.delete(id);
      odjavaKomentarjev.get(id)?.();
      odjavaKomentarjev.delete(id);
      polje.hidden = true;
    }
  } else if (akcija === "prijavi") {
    prijaviVsebino(id);
  } else if (akcija === "brisi") {
    if (!(await potrdi("Objava in vsi njeni komentarji bodo izbrisani.", { naslov: "Izbrišem objavo?" }))) return;
    try {
      await izbrisiObjavo(id);
    } catch (err) {
      sporocilo("Brisanje ni uspelo. " + prevediNapako(err.code), true);
    }
  }
});

// Dvojni klik na sliko = všeček
$("seznam-objav").addEventListener("dblclick", (e) => {
  const slika = e.target.closest(".slika-okvir");
  if (!slika) return;
  const el = slika.closest(".objava");
  const u = trenutni();
  const o = objave.find((x) => x.id === el.dataset.id);
  if (!u || !skupno.profil) return potrebujeProfil();
  if (o && !o.vsecki.includes(u.uid)) preklopiVsecek(el.dataset.id, el);
});

// ---------- Komentarji ----------
function odpriKomentarje(el, id) {
  const u = trenutni();
  const objava = objave.find((x) => x.id === id);
  const polje = el.querySelector(".komentarji");
  polje.hidden = false;
  let obrazec = '<p class="majhno">Za komentiranje se prijavi.</p>';
  if (u && !jePreverjen(u)) obrazec = '<p class="majhno">Za komentiranje najprej potrdi e-pošto.</p>';
  else if (u) {
    obrazec = `<form class="komentar-obrazec">${avatar(mojProfil()?.vzdevek, u.uid)}<input type="text" placeholder="Napiši komentar …" maxlength="500" required aria-label="Komentar"><button class="gumb">Pošlji</button></form>`;
  }
  polje.innerHTML = `<div class="seznam-komentarjev"></div>${obrazec}`;
  const seznam = polje.querySelector(".seznam-komentarjev");

  odjavaKomentarjev.get(id)?.();
  odjavaKomentarjev.set(id, onSnapshot(
    query(collection(db, "objave", id, "komentarji"), orderBy("cas", "asc")),
    (snap) => {
      seznam.innerHTML = snap.empty ? '<p class="majhno">Še ni komentarjev.</p>' : "";
      const jaz = trenutni();
      snap.forEach((d) => {
        const k = d.data();
        const moj = jaz && k.avtorId === jaz.uid;
        const lahkoBrise = jaz && (moj || objava?.avtorId === jaz.uid || skupno.jeSkrbnik);
        const kel = document.createElement("div");
        kel.className = "komentar";
        kel.dataset.komentar = d.id;
        kel.innerHTML = `${avatar(imeZa(k.avtorId, k.vzdevek), k.avtorId)}<div class="komentar-telo">
          <div class="komentar-vrstica"><strong>${esc(imeZa(k.avtorId, k.vzdevek))}</strong>
            <span class="majhno"> · ${kdaj(k.cas?.toDate ? k.cas.toDate() : null)}</span>
            <span class="komentar-gumbi">
              ${!moj ? `<button class="ikona-gumb mala prijavi" data-kakcija="prijavi" title="Prijavi" aria-label="Prijavi komentar">${IKONE.zastavicaMala}</button>` : ""}
              ${lahkoBrise ? `<button class="ikona-gumb mala brisi" data-kakcija="brisi" title="Izbriši" aria-label="Izbriši komentar">${IKONE.smetiMala}</button>` : ""}
            </span>
          </div>
          <p>${esc(k.besedilo)}</p></div>`;
        seznam.appendChild(kel);
      });
    },
    (err) => { seznam.innerHTML = `<p class="majhno">${esc(prevediNapako(err.code))}</p>`; },
  ));

  seznam.addEventListener("click", async (e) => {
    const g = e.target.closest("button[data-kakcija]");
    if (!g) return;
    const kid = g.closest("[data-komentar]").dataset.komentar;
    if (g.dataset.kakcija === "prijavi") return prijaviVsebino(id, kid);
    if (!(await potrdi("Komentar bo izbrisan.", { naslov: "Izbrišem komentar?" }))) return;
    try {
      await deleteDoc(doc(db, "objave", id, "komentarji", kid));
    } catch (err) {
      sporocilo("Brisanje ni uspelo. " + prevediNapako(err.code), true);
    }
  });

  const forma = polje.querySelector("form");
  if (forma) {
    forma.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!potrebujeProfil()) return;
      const jaz = trenutni();
      const input = forma.querySelector("input");
      const tekst = input.value.trim().slice(0, 500);
      if (!tekst) return;
      try {
        await addDoc(collection(db, "objave", id, "komentarji"), {
          avtorId: jaz.uid, vzdevek: mojProfil().vzdevek, besedilo: tekst, cas: serverTimestamp(),
        });
        input.value = "";
      } catch (err) {
        sporocilo("Komentar ni uspel. " + prevediNapako(err.code), true);
      }
    });
  }
}
