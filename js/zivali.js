import "./skupno.js";
import { $, esc, sklanjaj } from "./skupno.js";
import { zivali } from "./podatki.js";

[...new Set(zivali.map((z) => z.skupina))].forEach((s) => {
  const o = document.createElement("option");
  o.textContent = s;
  $("filter-skupina").appendChild(o);
});

const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function izrisi() {
  const iskanje = norm($("iskanje").value.trim());
  const skupina = $("filter-skupina").value;
  const seznam = zivali
    .filter((z) => !skupina || z.skupina === skupina)
    .filter((z) => !iskanje || norm(z.ime).includes(iskanje) || norm(z.latinsko).includes(iskanje) || norm(z.opis).includes(iskanje));

  $("stevec").textContent = seznam.length === zivali.length ? `${zivali.length} ${sklanjaj(zivali.length, ["žival", "živali", "živali", "živali"])}` : `${seznam.length} od ${zivali.length} živali`;
  $("vodnik").innerHTML = seznam.length
    ? seznam.map((z) => `
      <article class="kartica vodnik-kartica zival-kartica">
        <div class="zival-slika">
          <img src="${esc(z.slika)}" alt="${esc(z.ime)}" loading="lazy" decoding="async"${z.poz ? ` style="object-position:${esc(z.poz)}"` : ""}>
        </div>
        <div class="zival-vsebina">
          <span class="skupina-oznaka">${esc(z.skupina)}</span>
          <h3>${esc(z.ime)}</h3>
          <p class="majhno"><em>${esc(z.latinsko)}</em></p>
          <p>${esc(z.opis)}</p>
          <a class="vir" href="${esc(z.vir)}" target="_blank" rel="noopener">Foto: Wikimedia</a>
        </div>
      </article>`).join("")
    : '<p class="majhno">Ni zadetkov.</p>';
}

// Če se slika ne naloži, pokažemo nevtralno ozadje namesto počene ikone.
$("vodnik").addEventListener("error", (e) => {
  if (e.target.tagName === "IMG") e.target.closest(".zival-slika")?.classList.add("brez-slike");
}, true);

["iskanje", "filter-skupina"].forEach((id) => $(id).addEventListener("input", izrisi));
izrisi();
