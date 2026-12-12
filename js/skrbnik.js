// Stran za skrbnika: pregled prijavljene vsebine. Dostop preverijo tudi pravila baze.
import * as skupno from "./skupno.js";
import { db, $, esc, kdaj, onUporabnik, prevediNapako, potrdi, izbrisiObjavo } from "./skupno.js";
import {
  collection, query, orderBy, getDocs, getDoc, doc, deleteDoc,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const stanje = (t) => { $("skrbnik-stanje").textContent = t; };

async function vsebinaPrijave(p) {
  const pot = p.komentarId
    ? doc(db, "objave", p.objavaId, "komentarji", p.komentarId)
    : doc(db, "objave", p.objavaId);
  const d = await getDoc(pot);
  return d.exists() ? d.data() : null;
}

async function nalozi() {
  if (!skupno.uporabnik || !skupno.jeSkrbnik) {
    $("seznam-prijav").innerHTML = "";
    stanje("Nimaš dostopa.");
    return;
  }
  stanje("Nalagam …");
  try {
    const snap = await getDocs(query(collection(db, "prijave"), orderBy("cas", "desc")));
    if (snap.empty) {
      $("seznam-prijav").innerHTML = "";
      stanje("Ni odprtih prijav.");
      return;
    }
    stanje(`Odprte prijave: ${snap.size}`);
    const kartice = await Promise.all(snap.docs.map(async (d) => {
      const p = { id: d.id, ...d.data() };
      const v = await vsebinaPrijave(p).catch(() => null);
      const vrsta = p.komentarId ? "Komentar" : "Objava";
      const predogled = v
        ? `<div class="prijava-vsebina"><strong>${esc(v.vzdevek || "Planinec")}:</strong> ${esc(v.besedilo || "")}
           ${v.slikaUrl ? `<br><img src="${esc(v.slikaUrl)}" alt="">` : ""}</div>`
        : '<p class="majhno">Vsebina je že izbrisana.</p>';
      return `<article class="kartica prijava-kartica" data-id="${esc(p.id)}" data-objava="${esc(p.objavaId)}" data-komentar="${esc(p.komentarId || "")}">
        <p class="majhno">${kdaj(p.cas?.toDate ? p.cas.toDate() : null)} · ${vrsta}</p>
        <p><strong>Razlog:</strong> ${esc(p.razlog)}</p>
        ${predogled}
        <div class="gumbi">
          ${v ? '<button class="gumb gumb-nevarno" data-akcija="izbrisi">Izbriši vsebino</button>' : ""}
          <button class="gumb gumb-svetel" data-akcija="zavrzi">Zavrzi prijavo</button>
        </div>
      </article>`;
    }));
    $("seznam-prijav").innerHTML = kartice.join("");
  } catch (err) {
    stanje(prevediNapako(err.code));
  }
}

$("seznam-prijav").addEventListener("click", async (e) => {
  const g = e.target.closest("button[data-akcija]");
  if (!g) return;
  const k = g.closest("[data-id]");
  const { id, objava, komentar } = k.dataset;
  try {
    if (g.dataset.akcija === "izbrisi") {
      if (!(await potrdi(komentar ? "Komentar bo izbrisan." : "Objava in vsi njeni komentarji bodo izbrisani."))) return;
      if (komentar) await deleteDoc(doc(db, "objave", objava, "komentarji", komentar));
      else await izbrisiObjavo(objava);
    }
    await deleteDoc(doc(db, "prijave", id));
    await nalozi();
  } catch (err) {
    stanje(prevediNapako(err.code));
  }
});

onUporabnik(nalozi);
