// Skupno za vse strani: glava, noga, prijava, vzdevek, brisanje računa in Firebase.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  GoogleAuthProvider, signInWithPopup, sendEmailVerification, sendPasswordResetEmail, deleteUser,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, addDoc, deleteDoc, updateDoc, writeBatch, collection, collectionGroup,
  query, where, serverTimestamp, arrayRemove, onSnapshot,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// ---------- Pomožne funkcije ----------
export const $ = (id) => document.getElementById(id);
export const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const barva = (s = "") => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 45% 40%)`;
};
// Avatar: prva črka vzdevka, barva iz uid (e-pošta se nikjer ne uporablja).
export const avatar = (vzdevek, uid, razred = "") =>
  `<span class="avatar ${razred}" style="background:${barva(uid || vzdevek || "")}">${esc((vzdevek || "?")[0].toUpperCase())}</span>`;

// Slovenska dvojina in množina: sklanjaj(5, ["objava", "objavi", "objave", "objav"]) → "objav"
export function sklanjaj(n, [ena, dve, tri, pet]) {
  const m = Math.abs(n) % 100;
  if (m === 1) return ena;
  if (m === 2) return dve;
  if (m === 3 || m === 4) return tri;
  return pet;
}

export function kdaj(d) {
  if (!d) return "pravkar";
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "pravkar";
  if (s < 3600) return `pred ${Math.floor(s / 60)} min`;
  if (s < 86400) return `pred ${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `pred ${Math.floor(s / 86400)} d`;
  return d.toLocaleDateString("sl-SI");
}

// Napaka z našim (slovenskim) sporočilom, ki ga smemo pokazati uporabniku.
export const nasaNapaka = (sporocilo) => Object.assign(new Error(sporocilo), { slovensko: true });

// Pomanjša sliko in jo vrne kot JPEG data URL.
export function pomanjsajSliko(datoteka, najvecji = 800, kakovost = 0.7) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, najvecji / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL("image/jpeg", kakovost));
      };
      img.onerror = () => rej(nasaNapaka("Slike ni mogoče prebrati."));
      img.src = r.result;
    };
    r.onerror = () => rej(nasaNapaka("Slike ni mogoče prebrati."));
    r.readAsDataURL(datoteka);
  });
}

// Slika za objavo: JPEG, manjši od 900 kB (to zahtevajo pravila baze).
export async function pripraviSliko(datoteka) {
  for (const kakovost of [0.7, 0.6, 0.5]) {
    const url = await pomanjsajSliko(datoteka, 800, kakovost);
    if (url.length < 900000) return url;
  }
  throw nasaNapaka("Slika je prevelika.");
}

// Vsa sporočila o napakah gredo skozi to funkcijo: uporabnik nikoli ne vidi angleškega besedila.
export function prevediNapako(koda) {
  return {
    "auth/invalid-email": "Neveljaven e-poštni naslov.",
    "auth/missing-email": "Najprej vpiši e-pošto.",
    "auth/missing-password": "Vpiši geslo.",
    "auth/weak-password": "Geslo mora imeti vsaj 6 znakov.",
    "auth/email-already-in-use": "Ta e-pošta je že registrirana.",
    "auth/invalid-credential": "Napačna e-pošta ali geslo.",
    "auth/user-not-found": "Uporabnik ne obstaja.",
    "auth/wrong-password": "Napačno geslo.",
    "auth/operation-not-allowed": "Ta način prijave ni vklopljen v Firebase.",
    "auth/popup-blocked": "Brskalnik je blokiral okno za prijavo. Dovoli pojavna okna in poskusi znova.",
    "auth/unauthorized-domain": "Ta domena ni dovoljena v Firebase (Authentication → Settings → Authorized domains).",
    "auth/account-exists-with-different-credential": "Ta e-pošta je že registrirana z geslom. Prijavi se z geslom.",
    "auth/too-many-requests": "Preveč poskusov, poskusi čez nekaj minut.",
    "auth/network-request-failed": "Ni povezave z internetom. Poskusi znova.",
    "auth/requires-recent-login": "Zaradi varnosti se odjavi in znova prijavi, nato poskusi še enkrat.",
    "permission-denied": "Tega ne smeš narediti.",
    "unavailable": "Ni povezave s strežnikom. Preveri internet in poskusi znova.",
    "failed-precondition": "Baza za to še ni pripravljena. Obvesti skrbnika strani.",
    "not-found": "Vsebina ne obstaja več.",
  }[koda] || "Prišlo je do napake. Poskusi znova.";
}
// Sporočilo za katerokoli napako (naše slovensko ali prevedeno po kodi).
export const opisNapake = (err) => (err?.slovensko ? err.message : prevediNapako(err?.code));

// ---------- Ikone (ena debelina črte za vse) ----------
// Velikost in obliko ima ikona tudi brez CSS-ja, da nikoli ne postane velika črna lisa.
const svg = (d, razred = "ikona") => {
  const v = razred.includes("mala") ? 15 : 20;
  return `<svg viewBox="0 0 24 24" class="${razred}" width="${v}" height="${v}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
};
export const IKONE = {
  gora: svg('<path d="M2.5 19.5 9 8.5l3.5 5.5 2.5-3.5 6.5 9z"/>'),
  goraMala: svg('<path d="M2.5 19.5 9 8.5l3.5 5.5 2.5-3.5 6.5 9z"/>', "ikona mala"),
  ljudje: svg('<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5"/><circle cx="17" cy="9.5" r="2.4"/><path d="M16.2 14.6c2.2 0 3.8 1.3 4.4 3.9"/>'),
  roza: svg('<path d="M12 11.5c-3 0-5-2.6-5-6.5 2 0 3.6 1 5 2.6C13.4 6 15 5 17 5c0 3.9-2 6.5-5 6.5z"/><path d="M12 11.5V20"/><path d="M12 17c-2.4 0-4-1.2-4.6-3.2 2.4 0 3.9 1 4.6 3.2z"/>'),
  zival: svg('<path d="M8.5 16.5c0-2.2 1.6-4 3.5-4s3.5 1.8 3.5 4c0 1.4-1.1 2.5-2.5 2.5-.4 0-.7-.1-1-.2-.3.1-.6.2-1 .2-1.4 0-2.5-1.1-2.5-2.5z"/><circle cx="6.8" cy="11.3" r="1.6"/><circle cx="9.8" cy="7.6" r="1.6"/><circle cx="14.2" cy="7.6" r="1.6"/><circle cx="17.2" cy="11.3" r="1.6"/>'),
  naprej: svg('<path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5"/>'),
  kamera: svg('<path d="M4 8.5h3.2L8.8 6h6.4l1.6 2.5H20V19H4z"/><circle cx="12" cy="13.5" r="3.3"/>'),
  slika: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17.5 5-4.5 4 3.5 3-2.5 4 3.5"/>'),
  srce: svg('<path d="M12 20s-7.5-4.6-7.5-10.1A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>'),
  komentar: svg('<path d="M4.5 5.5h15v10.2H10.2L6.5 19v-3.3h-2z"/>'),
  smeti: svg('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5"/>'),
  smetiMala: svg('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5"/>', "ikona mala"),
  zastavica: svg('<path d="M5.5 20.5V4.5M5.5 5h11l-2 3.5 2 3.5h-11"/>'),
  zastavicaMala: svg('<path d="M5.5 20.5V4.5M5.5 5h11l-2 3.5 2 3.5h-11"/>', "ikona mala"),
  trend: svg('<path d="M3.5 17 9 11.5l3.5 3.5 8-8"/><path d="M15.5 7h5v5"/>'),
};
const ZNAK = '<span class="logo-znak"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 18.5 9.3 8l3.4 5.4 2.3-3.2 6 8.3z" fill="white"/></svg></span>';

// ---------- Stanje prijave ----------
export let uporabnik = null;   // Firebase uporabnik ali null
export let profil = null;      // { vzdevek } ali null, dokler si ga uporabnik ne izbere
export let jeSkrbnik = false;
let pripravljen = false;
const poslusalci = [];
export function onUporabnik(cb) {
  poslusalci.push(cb);
  if (pripravljen) cb(uporabnik, profil);
}
const obvestiPoslusalce = () => poslusalci.forEach((cb) => cb(uporabnik, profil));

// Google računi so že potrjeni, pri e-pošti mora uporabnik klikniti povezavo.
export const jePreverjen = (u) =>
  !!u && (u.emailVerified || u.providerData.some((p) => p.providerId === "google.com"));

// ---------- Glava, noga in okna ----------
const strani = [
  ["index.html", "Domov"],
  ["skupnost.html", "Skupnost"],
  ["vrhovi.html", "Vrhovi"],
  ["rastline.html", "Rože"],
  ["zivali.html", "Živali"],
];
const tren = location.pathname.split("/").pop() || "index.html";

const RAZLOGI = ["Žaljivo", "Neprimerna slika", "Oglaševanje / spam", "Osebni podatki", "Drugo"];

$("glava").innerHTML = `
  <header class="vrh">
    <div class="vrh-notranji">
      <a href="index.html" class="logo">${ZNAK}Stezosled</a>
      <nav class="nav" id="nav">
        ${strani.map(([url, ime_]) => `<a href="${url}" class="${url === tren ? "aktivna" : ""}">${ime_}</a>`).join("")}
      </nav>
      <div class="uporabnik-polje">
        <button id="gumb-prijava" class="gumb gumb-bel">Prijava</button>
        <div id="uporabnik-info" class="uporabnik-okvir" hidden>
          <button id="uporabnik-gumb" class="uporabnik-gumb" aria-haspopup="menu" aria-expanded="false">
            <span class="avatar" id="avatar-glava"></span><span id="uporabnik-ime"></span>
          </button>
          <div id="uporabnik-meni" class="uporabnik-meni" role="menu" hidden>
            <a href="skrbnik.html" role="menuitem" id="povezava-skrbnik" class="meni-povezava" hidden>Skrbniška plošča</a>
            <button type="button" role="menuitem" id="gumb-uredi-profil">Uredi profil</button>
            <button type="button" role="menuitem" id="gumb-odjava">Odjava</button>
            <button type="button" role="menuitem" id="gumb-izbrisi-racun" class="nevarno">Izbriši račun</button>
          </div>
        </div>
      </div>
    </div>
  </header>

  <dialog id="profil-dialog">
    <form id="obrazec-profil" method="dialog">
      <h2>Uredi profil</h2>
      <label class="majhno" for="profil-ime">Ime ali vzdevek (vidno vsem)</label>
      <input id="profil-ime" type="text" required minlength="3" maxlength="20" autocomplete="off">
      <p class="majhno">3–20 znakov: črke (tudi č, š, ž, ć, đ), številke, presledki ter _ . -</p>
      <p class="majhno">E-pošta (vidiš jo samo ti): <strong id="profil-email"></strong></p>
      <button type="button" class="povezava-gumb levo" id="profil-geslo">Pošlji mi povezavo za novo geslo</button>
      <p id="profil-napaka" class="napaka" role="alert"></p>
      <div class="gumbi">
        <button type="submit" class="gumb" id="profil-shrani">Shrani</button>
        <button type="button" class="povezava-gumb" id="profil-zapri">Prekliči</button>
      </div>
    </form>
  </dialog>

  <dialog id="prijava-dialog">
    <form id="obrazec-prijava" method="dialog">
      <h2>Prijava</h2>
      <p class="majhno">Pridruži se skupnosti planincev.</p>
      <button type="button" class="gumb gumb-svetel gumb-google" id="prijava-google"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7H2.1a11 11 0 0 0 0 9.9l3.7-2.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z"/></svg> Nadaljuj z Googlom</button>
      <div class="locilo"><span>ali z e-pošto</span></div>
      <input id="prijava-email" type="email" placeholder="E-pošta" required autocomplete="email">
      <input id="prijava-geslo" type="password" placeholder="Geslo (vsaj 6 znakov)" required minlength="6" autocomplete="current-password">
      <button type="button" class="povezava-gumb levo" id="pozabljeno-geslo">Pozabljeno geslo?</button>
      <p id="prijava-napaka" class="napaka" role="alert"></p>
      <div class="gumbi">
        <button type="submit" class="gumb" data-akcija="prijava">Prijava</button>
        <button type="submit" class="gumb gumb-svetel" data-akcija="registracija">Registracija</button>
        <button type="button" class="povezava-gumb" id="prijava-zapri">Prekliči</button>
      </div>
      <p class="majhno">Z registracijo se strinjaš s <a href="zasebnost.html">pravili zasebnosti</a>.</p>
    </form>
  </dialog>

  <dialog id="vzdevek-dialog">
    <form id="obrazec-vzdevek" method="dialog">
      <h2>Izberi ime ali vzdevek</h2>
      <p class="majhno">Ime bo vidno pri tvojih objavah in komentarjih.</p>
      <input id="vzdevek-polje" type="text" required minlength="3" maxlength="20" autocomplete="off"
        placeholder="npr. Luka ali gorski_svizec" aria-describedby="vzdevek-opozorilo">
      <p id="vzdevek-opozorilo" class="opozorilo-mala">Lahko uporabiš pravo ime ali vzdevek. Vidno bo vsem obiskovalcem.</p>
      <p class="majhno">3–20 znakov: črke (tudi č, š, ž, ć, đ), številke, presledki ter _ . -</p>
      <p id="vzdevek-napaka" class="napaka" role="alert"></p>
      <div class="gumbi">
        <button type="submit" class="gumb" id="vzdevek-shrani">Shrani</button>
        <button type="button" class="povezava-gumb" id="vzdevek-zapri">Kasneje</button>
      </div>
    </form>
  </dialog>

  <dialog id="potrdi-dialog">
    <form method="dialog">
      <h2 id="potrdi-naslov">Si prepričan?</h2>
      <p id="potrdi-besedilo"></p>
      <div class="gumbi">
        <button type="submit" value="da" class="gumb gumb-nevarno" id="potrdi-da">Izbriši</button>
        <button type="submit" value="ne" class="povezava-gumb">Prekliči</button>
      </div>
    </form>
  </dialog>

  <dialog id="prijavi-dialog">
    <form id="obrazec-prijavi" method="dialog">
      <h2>Prijavi vsebino</h2>
      <p class="majhno">Zakaj je ta vsebina neprimerna?</p>
      <div class="razlogi">
        ${RAZLOGI.map((r, i) => `<label><input type="radio" name="razlog" value="${esc(r)}" ${i === 0 ? "checked" : ""}> ${esc(r)}</label>`).join("")}
      </div>
      <textarea id="prijavi-opis" rows="3" maxlength="250" placeholder="Opis (neobvezno)"></textarea>
      <p id="prijavi-napaka" class="napaka" role="alert"></p>
      <div class="gumbi">
        <button type="submit" class="gumb" id="prijavi-poslji">Pošlji prijavo</button>
        <button type="button" class="povezava-gumb" id="prijavi-zapri">Prekliči</button>
      </div>
    </form>
  </dialog>

  <dialog id="izbris-dialog">
    <form id="obrazec-izbris" method="dialog">
      <h2>Izbriši račun</h2>
      <p>Izbrisani bodo tvoje objave, komentarji, všečki, oznake »Bil sem tu«, vzdevek in račun. Tega ni mogoče razveljaviti.</p>
      <label class="majhno" for="izbris-polje" id="izbris-navodilo">Za potrditev vpiši svoj vzdevek:</label>
      <input id="izbris-polje" type="text" autocomplete="off" required>
      <p id="izbris-stanje" class="majhno" role="status"></p>
      <p id="izbris-napaka" class="napaka" role="alert"></p>
      <div class="gumbi">
        <button type="submit" class="gumb gumb-nevarno" id="izbris-potrdi">Izbriši račun</button>
        <button type="button" class="povezava-gumb" id="izbris-zapri">Prekliči</button>
      </div>
    </form>
  </dialog>

  <div id="obvestilo" class="obvestilo" role="status" hidden></div>`;

if ($("noga")) {
  $("noga").innerHTML = `<footer class="noga"><p>${IKONE.goraMala} Stezosled · Skupnost ljubiteljev slovenskih gora · © 2026</p>
    <p class="noga-povezave"><a href="zasebnost.html">Zasebnost</a> · <a href="o-projektu.html">O projektu</a> · <a href="varnost.html">Varnost v gorah</a></p>
    <p class="majhno">Podatki o poteh so okvirni. Pred vzponom preveri razmere in vreme.</p></footer>`;
}

// Vstopna animacija samo ob prvem nalaganju, ne ob vsakem filtriranju.
setTimeout(() => document.querySelectorAll(".vstop").forEach((el) => el.classList.remove("vstop")), 1500);

// Meni na telefonu: aktivni zavihek pomaknemo v vidno polje, rob nakaže, da je še več.
{
  const nav = $("nav");
  const posodobiRob = () => {
    const vec = nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 4;
    nav.classList.toggle("se-desno", vec);
    nav.classList.toggle("se-levo", nav.scrollLeft > 4);
  };
  nav.querySelector(".aktivna")?.scrollIntoView({ inline: "center", block: "nearest" });
  nav.addEventListener("scroll", posodobiRob, { passive: true });
  addEventListener("resize", posodobiRob);
  requestAnimationFrame(posodobiRob);
}

// ---------- Kratko obvestilo na dnu zaslona ----------
let obvestiloCas = null;
export function obvesti(besedilo, sekunde = 8) {
  const el = $("obvestilo");
  el.textContent = besedilo;
  el.hidden = false;
  clearTimeout(obvestiloCas);
  obvestiloCas = setTimeout(() => { el.hidden = true; }, sekunde * 1000);
}

// ---------- Potrditveno okno (namesto confirm()) ----------
export function potrdi(besedilo, { naslov = "Si prepričan?", gumb = "Izbriši" } = {}) {
  const d = $("potrdi-dialog");
  $("potrdi-naslov").textContent = naslov;
  $("potrdi-besedilo").textContent = besedilo;
  $("potrdi-da").textContent = gumb;
  d.returnValue = "";
  d.showModal();
  return new Promise((res) => d.addEventListener("close", () => res(d.returnValue === "da"), { once: true }));
}

// ---------- Prijava ----------
export function odpriPrijavo() {
  $("prijava-napaka").textContent = "";
  $("prijava-dialog").showModal();
}

$("gumb-prijava").addEventListener("click", odpriPrijavo);
$("prijava-zapri").addEventListener("click", () => $("prijava-dialog").close());
$("prijava-google").addEventListener("click", async () => {
  $("prijava-napaka").textContent = "";
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    $("prijava-dialog").close();
  } catch (err) {
    if (err.code !== "auth/popup-closed-by-user" && err.code !== "auth/cancelled-popup-request") {
      $("prijava-napaka").textContent = prevediNapako(err.code);
    }
  }
});
$("obrazec-prijava").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("prijava-email").value.trim();
  const geslo = $("prijava-geslo").value;
  const registracija = e.submitter?.dataset.akcija === "registracija";
  try {
    if (registracija) {
      const { user } = await createUserWithEmailAndPassword(auth, email, geslo);
      try { await sendEmailVerification(user); } catch { /* pošljemo lahko tudi kasneje s »Pošlji znova« */ }
      obvesti("Na tvojo e-pošto smo poslali povezavo za potrditev. Potrdi jo, nato se vrni sem.", 14);
    } else {
      await signInWithEmailAndPassword(auth, email, geslo);
    }
    e.target.reset();
    $("prijava-dialog").close();
  } catch (err) {
    $("prijava-napaka").textContent = prevediNapako(err.code);
  }
});
// Pozabljeno geslo: vedno isto sporočilo, da nihče ne more preverjati, kateri naslovi so registrirani.
$("pozabljeno-geslo").addEventListener("click", async () => {
  const email = $("prijava-email").value.trim();
  if (!email) {
    $("prijava-napaka").textContent = prevediNapako("auth/missing-email");
    return;
  }
  try { await sendPasswordResetEmail(auth, email); } catch { /* namenoma isto sporočilo */ }
  $("prijava-napaka").textContent = "";
  obvesti("Če račun s to e-pošto obstaja, smo ti poslali povezavo za novo geslo.", 12);
});

// ---------- Uporabniški meni v glavi ----------
const meni = $("uporabnik-meni");
const zapriMeni = () => { meni.hidden = true; $("uporabnik-gumb").setAttribute("aria-expanded", "false"); };
$("uporabnik-gumb").addEventListener("click", (e) => {
  e.stopPropagation();
  meni.hidden = !meni.hidden;
  $("uporabnik-gumb").setAttribute("aria-expanded", String(!meni.hidden));
});
document.addEventListener("click", (e) => { if (!meni.hidden && !meni.contains(e.target)) zapriMeni(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") zapriMeni(); });
$("gumb-odjava").addEventListener("click", () => { zapriMeni(); signOut(auth); });

// ---------- Vzdevek ----------
// 3–20 znakov; dovoljeni so tudi presledki (za pravo ime), a ne na začetku ali koncu.
export const VZDEVEK_RE = /^[A-Za-z0-9ČŠŽčšžĆćĐđ_.-][A-Za-z0-9ČŠŽčšžĆćĐđ_. -]{1,18}[A-Za-z0-9ČŠŽčšžĆćĐđ_.-]$/;
// Ključ v zbirki »vzdevki«: enako kot .lower() v pravilih baze, ki spremeni v male črke samo A–Z
// (velikih Č, Š, Ž, Ć, Đ ne). Zato tukaj ne uporabljamo toLowerCase().
export const kljucVzdevka = (v) => v.replace(/[A-Z]/g, (c) => c.toLowerCase());

export function odpriVzdevek() {
  $("vzdevek-napaka").textContent = "";
  if (!$("vzdevek-dialog").open) $("vzdevek-dialog").showModal();
}
// Vrne true, če sme uporabnik objavljati, komentirati in všečkati; sicer odpre ustrezno okno.
export function potrebujeProfil() {
  if (!uporabnik) { odpriPrijavo(); return false; }
  if (!profil) { odpriVzdevek(); return false; }
  return true;
}

$("vzdevek-polje").addEventListener("input", () => {
  const v = $("vzdevek-polje").value.trim().replace(/\s+/g, " ");
  $("vzdevek-napaka").textContent = v && !VZDEVEK_RE.test(v)
    ? "Ime mora imeti 3–20 znakov: črke, številke, presledki ter _ . -" : "";
});
$("vzdevek-zapri").addEventListener("click", () => $("vzdevek-dialog").close());
$("obrazec-vzdevek").addEventListener("submit", async (e) => {
  e.preventDefault();
  const u = uporabnik;
  if (!u) return;
  const v = $("vzdevek-polje").value.trim().replace(/\s+/g, " ");
  if (!VZDEVEK_RE.test(v)) {
    $("vzdevek-napaka").textContent = "Ime mora imeti 3–20 znakov: črke, številke, presledki ter _ . -";
    return;
  }
  const gumb = $("vzdevek-shrani");
  gumb.disabled = true;
  try {
    const zaseden = await getDoc(doc(db, "vzdevki", kljucVzdevka(v)));
    if (zaseden.exists()) {
      $("vzdevek-napaka").textContent = "Ta vzdevek je že zaseden.";
      return;
    }
    const b = writeBatch(db);
    b.set(doc(db, "uporabniki", u.uid), { vzdevek: v, ustvarjeno: serverTimestamp() });
    b.set(doc(db, "vzdevki", kljucVzdevka(v)), { uid: u.uid });
    await b.commit();
    profil = { vzdevek: v };
    $("vzdevek-dialog").close();
    posodobiGlavo();
    obvestiPoslusalce();
  } catch (err) {
    // Če je nekdo vmes vzel isti vzdevek, pravila zapis zavrnejo.
    $("vzdevek-napaka").textContent = err.code === "permission-denied" ? "Ta vzdevek je že zaseden." : prevediNapako(err.code);
  } finally {
    gumb.disabled = false;
  }
});

// ---------- Uredi profil (sprememba imena, novo geslo) ----------
$("gumb-uredi-profil").addEventListener("click", () => {
  zapriMeni();
  if (!uporabnik) return;
  if (!profil) return odpriVzdevek();
  $("profil-ime").value = profil.vzdevek;
  $("profil-email").textContent = uporabnik.email || "";
  $("profil-napaka").textContent = "";
  $("profil-geslo").hidden = !uporabnik.providerData.some((p) => p.providerId === "password");
  $("profil-dialog").showModal();
});
$("profil-zapri").addEventListener("click", () => $("profil-dialog").close());
$("profil-geslo").addEventListener("click", async () => {
  try { await sendPasswordResetEmail(auth, uporabnik.email); } catch { /* isto sporočilo */ }
  obvesti("Poslali smo ti povezavo za novo geslo. Preveri e-pošto.", 10);
});
$("obrazec-profil").addEventListener("submit", async (e) => {
  e.preventDefault();
  const u = uporabnik;
  if (!u || !profil) return;
  const novo = $("profil-ime").value.trim().replace(/\s+/g, " ");
  const staro = profil.vzdevek;
  if (novo === staro) return $("profil-dialog").close();
  if (!VZDEVEK_RE.test(novo)) {
    $("profil-napaka").textContent = "Ime mora imeti 3–20 znakov: črke, številke, presledki ter _ . -";
    return;
  }
  const gumb = $("profil-shrani");
  gumb.disabled = true;
  try {
    const kNovo = kljucVzdevka(novo);
    const kStaro = kljucVzdevka(staro);
    if (kNovo !== kStaro && (await getDoc(doc(db, "vzdevki", kNovo))).exists()) {
      $("profil-napaka").textContent = "To ime je že zasedeno.";
      return;
    }
    // Hkrati: novo ime v profil, nov zapis v »vzdevki«, stari zapis izbrišemo.
    const b = writeBatch(db);
    b.update(doc(db, "uporabniki", u.uid), { vzdevek: novo });
    if (kNovo !== kStaro) {
      b.set(doc(db, "vzdevki", kNovo), { uid: u.uid });
      b.delete(doc(db, "vzdevki", kStaro));
    }
    await b.commit();
    profil = { vzdevek: novo };
    imena.set(u.uid, novo);
    $("profil-dialog").close();
    posodobiGlavo();
    obvestiPoslusalce();
    poslusalciImen.forEach((cb) => cb());
    obvesti("Ime je spremenjeno.");
  } catch (err) {
    $("profil-napaka").textContent = err.code === "permission-denied" ? "To ime je že zasedeno." : prevediNapako(err.code);
  } finally {
    gumb.disabled = false;
  }
});

// ---------- Trenutna imena uporabnikov ----------
// Objave hranijo ime ob objavi; če ga uporabnik spremeni, prikažemo novo ime iz profila.
const imena = new Map();
const poslusalciImen = [];
let imenaZagnana = false;
export function imeZa(uid, shranjeno) {
  return imena.get(uid) || shranjeno || "Planinec";
}
export function onImena(cb) {
  poslusalciImen.push(cb);
  if (imenaZagnana) return;
  imenaZagnana = true;
  onSnapshot(collection(db, "uporabniki"), (snap) => {
    imena.clear();
    snap.forEach((d) => imena.set(d.id, d.data().vzdevek));
    poslusalciImen.forEach((f) => f());
  }, () => { /* brez imen prikažemo shranjena */ });
}

// ---------- Prijava neprimerne vsebine ----------
let prijavaCilj = null;
export function prijaviVsebino(objavaId, komentarId = null) {
  if (!uporabnik) return odpriPrijavo();
  prijavaCilj = { objavaId, komentarId };
  $("obrazec-prijavi").reset();
  $("prijavi-napaka").textContent = "";
  $("prijavi-dialog").showModal();
}
$("prijavi-zapri").addEventListener("click", () => $("prijavi-dialog").close());
$("obrazec-prijavi").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!uporabnik || !prijavaCilj) return;
  const izbira = e.target.querySelector("input[name=razlog]:checked")?.value || "Drugo";
  const opis = $("prijavi-opis").value.trim();
  const razlog = (opis ? `${izbira}: ${opis}` : izbira).slice(0, 300);
  try {
    await addDoc(collection(db, "prijave"), {
      prijaviteljId: uporabnik.uid,
      objavaId: prijavaCilj.objavaId,
      komentarId: prijavaCilj.komentarId || null,
      razlog,
      cas: serverTimestamp(),
    });
    $("prijavi-dialog").close();
    obvesti("Hvala, prijavo bomo pregledali.");
  } catch (err) {
    $("prijavi-napaka").textContent = prevediNapako(err.code);
  }
});

// ---------- Brisanje objave skupaj s komentarji ----------
// Najprej komentarji, šele nato objava: ko objave ni več, pravila ne vidijo, kdo je njen avtor.
async function izbrisiDokumente(reference) {
  for (let i = 0; i < reference.length; i += 400) {
    const b = writeBatch(db);
    reference.slice(i, i + 400).forEach((r) => b.delete(r));
    await b.commit();
  }
}
export async function izbrisiObjavo(id) {
  const komentarji = await getDocs(collection(db, "objave", id, "komentarji"));
  await izbrisiDokumente(komentarji.docs.map((d) => d.ref));
  await deleteDoc(doc(db, "objave", id));
}

// ---------- Brisanje računa ----------
$("gumb-izbrisi-racun").addEventListener("click", () => {
  zapriMeni();
  $("obrazec-izbris").reset();
  $("izbris-stanje").textContent = "";
  $("izbris-napaka").textContent = "";
  $("izbris-navodilo").textContent = profil
    ? "Za potrditev vpiši svoj vzdevek:" : "Za potrditev vpiši besedo »izbriši«:";
  $("izbris-dialog").showModal();
});
$("izbris-zapri").addEventListener("click", () => $("izbris-dialog").close());
$("obrazec-izbris").addEventListener("submit", async (e) => {
  e.preventDefault();
  const u = uporabnik;
  if (!u) return;
  const pricakovano = profil ? profil.vzdevek : "izbriši";
  if ($("izbris-polje").value.trim() !== pricakovano) {
    $("izbris-napaka").textContent = profil ? "Vzdevek se ne ujema." : "Vpiši besedo »izbriši«.";
    return;
  }
  const gumb = $("izbris-potrdi");
  const stanje = (t) => { $("izbris-stanje").textContent = t; };
  gumb.disabled = true;
  $("izbris-napaka").textContent = "";
  try {
    stanje("Brišem objave …");
    const moje = await getDocs(query(collection(db, "objave"), where("avtorId", "==", u.uid)));
    for (const d of moje.docs) await izbrisiObjavo(d.id);

    stanje("Brišem komentarje …");
    const komentarji = await getDocs(query(collectionGroup(db, "komentarji"), where("avtorId", "==", u.uid)));
    await izbrisiDokumente(komentarji.docs.map((d) => d.ref));

    stanje("Odstranjujem všečke …");
    const vseckane = await getDocs(query(collection(db, "objave"), where("vsecki", "array-contains", u.uid)));
    for (const d of vseckane.docs) await updateDoc(d.ref, { vsecki: arrayRemove(u.uid) });

    stanje("Brišem oznake »Bil sem tu« …");
    const obiski = await getDocs(query(collection(db, "obiski"), where("uid", "==", u.uid)));
    await izbrisiDokumente(obiski.docs.map((d) => d.ref));

    stanje("Brišem vzdevek …");
    if (profil) {
      const b = writeBatch(db);
      b.delete(doc(db, "vzdevki", kljucVzdevka(profil.vzdevek)));
      b.delete(doc(db, "uporabniki", u.uid));
      await b.commit();
      profil = null;
    }

    stanje("Brišem račun …");
    await deleteUser(u);
    $("izbris-dialog").close();
    obvesti("Račun je izbrisan.");
  } catch (err) {
    stanje("");
    if (err.code === "failed-precondition" && /https:\/\/\S+/.test(err.message || "")) {
      // Prvi zagon: v bazi manjka indeks. Povezavo mora klikniti skrbnik strani.
      const povezava = err.message.match(/https:\/\/\S+/)[0];
      $("izbris-napaka").innerHTML = `V bazi manjka indeks. Skrbnik strani mora odpreti <a href="${esc(povezava)}" target="_blank" rel="noopener">to povezavo</a> in ga ustvariti, nato poskusi znova.`;
    } else {
      $("izbris-napaka").textContent = prevediNapako(err.code);
    }
  } finally {
    gumb.disabled = false;
  }
});

// ---------- Glava in stanje ----------
function posodobiGlavo() {
  const u = uporabnik;
  $("gumb-prijava").hidden = !!u;
  $("uporabnik-info").hidden = !u;
  $("povezava-skrbnik").hidden = !(u && jeSkrbnik);
  if (!u) { zapriMeni(); return; }
  const vzdevek = profil?.vzdevek || "Brez vzdevka";
  $("uporabnik-ime").textContent = vzdevek;
  $("avatar-glava").style.background = barva(u.uid);
  $("avatar-glava").textContent = (profil?.vzdevek || "?")[0].toUpperCase();
}

onAuthStateChanged(auth, async (u) => {
  uporabnik = u;
  profil = null;
  jeSkrbnik = false;
  if (u) {
    try {
      const p = await getDoc(doc(db, "uporabniki", u.uid));
      profil = p.exists() ? { vzdevek: p.data().vzdevek } : null;
    } catch { profil = null; }
    try {
      jeSkrbnik = (await getDoc(doc(db, "skrbniki", u.uid))).exists();
    } catch { jeSkrbnik = false; }
    if (uporabnik !== u) return; // vmes se je stanje že spremenilo
  }
  pripravljen = true;
  posodobiGlavo();
  obvestiPoslusalce();
  if (u && !profil) odpriVzdevek();
});
