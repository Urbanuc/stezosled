import { db, $, esc, avatar, kdaj, imeZa, onImena, IKONE } from "./skupno.js";
import { collection, query, orderBy, limit, onSnapshot }
  from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

let zadnje = null;

function izrisi() {
  const el = $("zadnje-objave");
  if (!zadnje) return;
  el.innerHTML = "";
  if (zadnje.empty) {
    el.innerHTML = '<p class="majhno">Še ni objav. <a href="skupnost.html">Bodi prvi!</a></p>';
    return;
  }
  zadnje.forEach((d) => {
    const o = d.data();
    const ime = imeZa(o.avtorId, o.vzdevek);
    const kartica = document.createElement("a");
    kartica.href = "skupnost.html";
    kartica.className = "kartica mini-objava";
    kartica.innerHTML = `
      ${o.slikaUrl ? `<img src="${esc(o.slikaUrl)}" alt="" loading="lazy">` : ""}
      <div class="mini-vsebina">
        <p>${avatar(ime, o.avtorId)} <strong>${esc(ime)}</strong>
          <span class="majhno"> · ${kdaj(o.cas?.toDate ? o.cas.toDate() : null)}</span></p>
        ${o.vrh ? `<span class="vrh-oznaka">${IKONE.goraMala} ${esc(o.vrh)}</span>` : ""}
        ${o.besedilo ? `<p class="mini-besedilo">${esc(o.besedilo)}</p>` : ""}
      </div>`;
    el.appendChild(kartica);
  });
}

onImena(izrisi);
onSnapshot(
  query(collection(db, "objave"), orderBy("cas", "desc"), limit(6)),
  (snap) => { zadnje = snap; izrisi(); },
  () => { $("zadnje-objave").innerHTML = '<p class="majhno">Objav trenutno ni mogoče naložiti.</p>'; },
);
