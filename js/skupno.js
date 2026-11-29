// Skupno za vse strani: glava, noga, prijava in Firebase.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  GoogleAuthProvider, signInWithPopup,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// ---------- Pomožne funkcije ----------
export const $ = (id) => document.getElementById(id);
export const ime = (email = "") => email.split("@")[0] || "Neznanec";
export const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const barva = (s) => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 45% 40%)`;
};
export const avatar = (email, razred = "") =>
  `<span class="avatar ${razred}" style="background:${barva(email)}">${esc(ime(email)[0]?.toUpperCase() || "?")}</span>`;

export function kdaj(d) {
  if (!d) return "pravkar";
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "pravkar";
  if (s < 3600) return `pred ${Math.floor(s / 60)} min`;
  if (s < 86400) return `pred ${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `pred ${Math.floor(s / 86400)} d`;
  return d.toLocaleDateString("sl-SI");
}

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
      img.onerror = () => rej(new Error("Slike ni mogoče prebrati."));
      img.src = r.result;
    };
    r.onerror = rej;
    r.readAsDataURL(datoteka);
  });
}

export function prevediNapako(koda) {
  return {
    "auth/invalid-email": "Neveljaven e-poštni naslov.",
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
  }[koda] || "Napaka: " + (koda || "neznana");
}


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
  trend: svg('<path d="M3.5 17 9 11.5l3.5 3.5 8-8"/><path d="M15.5 7h5v5"/>'),
};
const ZNAK = '<span class="logo-znak"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 18.5 9.3 8l3.4 5.4 2.3-3.2 6 8.3z" fill="white"/></svg></span>';

// ---------- Stanje prijave ----------
export let uporabnik = null;
let pripravljen = false;
const poslusalci = [];
export function onUporabnik(cb) {
  poslusalci.push(cb);
  if (pripravljen) cb(uporabnik);
}
export function odpriPrijavo() {
  $("prijava-napaka").textContent = "";
  $("prijava-dialog").showModal();
}

// ---------- Glava in noga ----------
const strani = [
  ["index.html", "Domov"],
  ["skupnost.html", "Skupnost"],
  ["vrhovi.html", "Vrhovi"],
  ["rastline.html", "Rože"],
  ["zivali.html", "Živali"],
];
const tren = location.pathname.split("/").pop() || "index.html";

$("glava").innerHTML = `
  <header class="vrh">
    <div class="vrh-notranji">
      <a href="index.html" class="logo">${ZNAK}Stezosled</a>
      <nav class="nav">
        ${strani.map(([url, ime_]) => `<a href="${url}" class="${url === tren ? "aktivna" : ""}">${ime_}</a>`).join("")}
      </nav>
      <div class="uporabnik-polje">
        <button id="gumb-prijava" class="gumb gumb-bel">Prijava</button>
        <div id="uporabnik-info" hidden>
          <span class="avatar" id="avatar-glava"></span>
          <span id="uporabnik-ime"></span>
          <button id="gumb-odjava" class="gumb gumb-bel">Odjava</button>
        </div>
      </div>
    </div>
  </header>
  <dialog id="prijava-dialog">
    <form id="obrazec-prijava" method="dialog">
      <h2>Prijava</h2>
      <p class="majhno">Pridruži se skupnosti planincev.</p>
      <button type="button" class="gumb gumb-svetel gumb-google" id="prijava-google"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7H2.1a11 11 0 0 0 0 9.9l3.7-2.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z"/></svg> Nadaljuj z Googlom</button>
      <div class="locilo"><span>ali z e-pošto</span></div>
      <input id="prijava-email" type="email" placeholder="E-pošta" required autocomplete="email">
      <input id="prijava-geslo" type="password" placeholder="Geslo (vsaj 6 znakov)" required minlength="6" autocomplete="current-password">
      <p id="prijava-napaka" class="napaka" role="alert"></p>
      <div class="gumbi">
        <button type="submit" class="gumb" data-akcija="prijava">Prijava</button>
        <button type="submit" class="gumb gumb-svetel" data-akcija="registracija">Registracija</button>
        <button type="button" class="povezava-gumb" id="prijava-zapri">Prekliči</button>
      </div>
    </form>
  </dialog>`;
if ($("noga")) {
  $("noga").innerHTML = `<footer class="noga"><p>${IKONE.goraMala} Stezosled · Skupnost ljubiteljev slovenskih gora · © 2026</p>
    <p class="majhno">Podatki o poteh so okvirni. Pred vzponom preveri razmere in vreme.</p></footer>`;
}

// Vstopna animacija samo ob prvem nalaganju, ne ob vsakem filtriranju.
setTimeout(() => document.querySelectorAll(".vstop").forEach((el) => el.classList.remove("vstop")), 1500);

$("gumb-prijava").addEventListener("click", odpriPrijavo);
$("prijava-zapri").addEventListener("click", () => $("prijava-dialog").close());
$("gumb-odjava").addEventListener("click", () => signOut(auth));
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
    if (registracija) await createUserWithEmailAndPassword(auth, email, geslo);
    else await signInWithEmailAndPassword(auth, email, geslo);
    e.target.reset();
    $("prijava-dialog").close();
  } catch (err) {
    $("prijava-napaka").textContent = prevediNapako(err.code);
  }
});

onAuthStateChanged(auth, (u) => {
  uporabnik = u;
  pripravljen = true;
  $("gumb-prijava").hidden = !!u;
  $("uporabnik-info").hidden = !u;
  if (u) {
    $("uporabnik-ime").textContent = ime(u.email);
    $("avatar-glava").style.background = barva(u.email);
    $("avatar-glava").textContent = ime(u.email)[0].toUpperCase();
  }
  poslusalci.forEach((cb) => cb(u));
});
