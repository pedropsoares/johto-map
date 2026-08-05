/* Johto Map — SPA de mapa navegável sobre a arte de Brittlebear (HG/SS). */
(async function () {
  const $ = (s) => document.querySelector(s);

  const [meta, db] = await Promise.all([
    fetch("tiles/meta.json").then((r) => r.json()),
    fetch("data/pois.json").then((r) => r.json()),
  ]);

  const { width: W, height: H, maxZoom: NATIVE } = meta;
  const POIS = db.pois;
  const CATS = {
    city: { label: "Cidades", one: "Cidade", order: 0 },
    route: { label: "Rotas", one: "Rota", order: 1 },
    place: { label: "Locais", one: "Local", order: 2 },
  };

  /* ---------------- mapa ---------------- */

  const map = L.map("map", {
    crs: L.CRS.Simple,
    minZoom: 1,
    maxZoom: NATIVE + 2, // além do nativo o navegador só amplia os pixels (1:1 já é o topo da arte)
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    wheelPxPerZoomLevel: 110,
    zoomControl: false,
    attributionControl: true,
    maxBoundsViscosity: 0.9,
    keyboard: true,
  });

  // pixel da imagem -> coordenada do mapa
  const at = (x, y) => map.unproject([x, y], NATIVE);
  const BOUNDS = L.latLngBounds(at(0, 0), at(W, H));

  L.tileLayer("tiles/{z}/{x}/{y}.webp", {
    tileSize: meta.tileSize,
    minZoom: 0,
    maxNativeZoom: NATIVE,
    minNativeZoom: 0,
    noWrap: true,
    bounds: BOUNDS,
    attribution:
      'Mapa de Johto por <a href="https://www.deviantart.com/brittlebear" target="_blank" rel="noopener">Brittlebear</a> · Pokémon © Nintendo/Game Freak',
  }).addTo(map);

  map.setMaxBounds(BOUNDS.pad(0.08));
  L.control.zoom({ position: "bottomright" }).addTo(map);

  // No celular o painel é uma folha que cobre a parte de baixo do mapa: tudo que
  // enquadra precisa descontar essa altura.
  const isMobile = () => matchMedia("(max-width: 760px)").matches;
  const sheetPx = () =>
    isMobile() && !document.getElementById("app").classList.contains("side-hidden")
      ? document.getElementById("sidebar").offsetHeight
      : 0;

  const fitAll = (animate = true) =>
    map.fitBounds(BOUNDS, {
      animate,
      paddingTopLeft: [12, 12],
      paddingBottomRight: [12, 12 + sheetPx()],
    });

  if (isMobile()) document.getElementById("app").classList.add("side-hidden");
  fitAll(false);
  map.setMinZoom(Math.max(0.5, map.getBoundsZoom(BOUNDS, false) - 0.5));

  // Centraliza um ponto na área do mapa que está realmente visível.
  function flyToPoi(p, z, duration = 0.7) {
    let target = at(p.x, p.y);
    const off = sheetPx();
    if (off) {
      const pt = map.project(target, z);
      pt.y += off / 2;
      target = map.unproject(pt, z);
    }
    map.flyTo(target, z, { duration });
  }

  /* ---------------- marcadores ---------------- */

  const markers = new Map();
  const layer = L.layerGroup().addTo(map);

  for (const p of POIS) {
    const short = p.category === "route" ? p.name.replace("Route ", "Rt. ") : p.name;
    const m = L.marker(at(p.x, p.y), {
      icon: L.divIcon({
        className: "",
        html: `<div class="mk ${p.category}"><span class="bead"></span><span class="txt">${short}</span></div>`,
        iconSize: null,
        iconAnchor: [7, 7],
      }),
      riseOnHover: true,
      keyboard: false,
      title: p.name,
    });
    m.on("click", () => select(p.id, { fly: false }));
    m.addTo(layer);
    markers.set(p.id, m);
  }

  // Acima deste zoom as placas originais do mapa já são legíveis: some com o texto
  // dos nossos marcadores e sobe o ponto (na mesma proporção do zoom) para não
  // cobrir nenhuma informação da arte.
  const mapEl = document.getElementById("map");
  const syncDeclutter = () => {
    const z = map.getZoom();
    const close = z >= NATIVE - 1.5;
    mapEl.classList.toggle("zoomed", close);
    mapEl.classList.toggle("lod-far", z < 2.6);
    mapEl.style.setProperty("--lift", close ? `${Math.round(46 * 2 ** (z - NATIVE))}px` : "0px");
  };
  map.on("zoom zoomend", syncDeclutter);
  syncDeclutter();

  /* ---------------- estado / seleção ---------------- */

  let selected = null;
  let filter = new Set(["city", "route", "place"]);
  let query = "";

  const byId = (id) => POIS.find((p) => p.id === id);
  const byName = (name) => POIS.find((p) => p.name.toLowerCase() === name.toLowerCase());

  function select(id, { fly = true, push = true } = {}) {
    const p = byId(id);
    if (!p) return;
    if (selected && markers.has(selected)) markers.get(selected).getElement()?.firstChild?.classList.remove("sel");
    selected = id;
    markers.get(id).getElement()?.firstChild?.classList.add("sel");
    if (fly) flyToPoi(p, Math.max(map.getZoom(), p.category === "city" ? NATIVE - 1.5 : NATIVE - 1));
    renderDetail(p);
    if (push) history.replaceState(null, "", "#" + id);
    hideHint();
  }

  function deselect() {
    if (selected && markers.has(selected)) markers.get(selected).getElement()?.firstChild?.classList.remove("sel");
    selected = null;
    $("#detail").hidden = true;
    $("#list").hidden = false;
    renderList();
    history.replaceState(null, "", location.pathname + location.search);
  }

  map.on("click", () => { if (selected) deselect(); });

  /* ---------------- busca ---------------- */

  const norm = (s) =>
    s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9♀♂ ]/g, "");

  function haystack(p) {
    return [
      p.name,
      p.category === "route" ? p.name.replace("Route", "Rota") + " " + p.name.replace("Route", "Rt") : "",
      CATS[p.category].one,
      p.kind || "",
      p.desc || "",
      (p.encounters || []).join(" "),
      (p.connects || []).join(" "),
      p.gym ? `${p.gym.leader} ${p.gym.type} ${p.gym.badge} ginasio gym lider insignia badge` : "",
    ].join(" ");
  }

  function matches(p, q) {
    if (!q) return true;
    return norm(haystack(p)).includes(q);
  }

  function whyMatch(p, q) {
    if (!q) return null;
    const mon = (p.encounters || []).find((e) => norm(e).includes(q));
    if (mon) return `Pokémon: ${mon}`;
    if (p.gym && norm(`${p.gym.leader} ${p.gym.type} ${p.gym.badge}`).includes(q))
      return `Ginásio: ${p.gym.leader} (${p.gym.type})`;
    const con = (p.connects || []).find((c) => norm(c).includes(q));
    if (con && !norm(p.name).includes(q)) return `Conecta com ${con}`;
    return null;
  }

  function subtitle(p) {
    if (p.category === "city") return p.gym ? `Ginásio de ${p.gym.leader} · ${p.gym.type}` : "Sem ginásio";
    if (p.category === "route") return (p.connects || []).join(" ↔ ");
    return p.kind || "Local";
  }

  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function highlight(text, q) {
    if (!q) return esc(text);
    const i = norm(text).indexOf(q);
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + "<mark>" + esc(text.slice(i, i + q.length)) + "</mark>" + esc(text.slice(i + q.length));
  }

  /* ---------------- lista ---------------- */

  function visible() {
    const q = norm(query);
    return POIS.filter((p) => filter.has(p.category) && matches(p, q));
  }

  function renderList() {
    const q = norm(query);
    const items = visible();
    const el = $("#list");

    for (const cat of Object.keys(CATS)) {
      const n = POIS.filter((p) => p.category === cat).length;
      document.querySelector(`.chip[data-cat="${cat}"] .n`).textContent = n;
    }

    if (!items.length) {
      el.innerHTML = `<p class="empty">Nada encontrado para “${esc(query)}”.<br><small>Tente “Heracross”, “Rota 34”, “Clair” ou “caverna”.</small></p>`;
      syncMarkerVisibility(items);
      return;
    }

    const groups = Object.keys(CATS)
      .filter((c) => filter.has(c))
      .map((c) => [c, items.filter((p) => p.category === c)])
      .filter(([, arr]) => arr.length);

    el.innerHTML = groups
      .map(
        ([cat, arr]) => `
      <div class="group">
        <div class="group-h">${CATS[cat].label} · ${arr.length}</div>
        ${arr
          .map((p) => {
            const why = whyMatch(p, q);
            return `<button class="item${p.id === selected ? " is-active" : ""}" data-id="${p.id}" role="listitem">
              <span class="pin c-${p.category}"></span>
              <span>
                <span class="nm">${highlight(p.name, q)}</span>
                <span class="sub" style="display:block">${why ? esc(why) : esc(subtitle(p))}</span>
              </span>
            </button>`;
          })
          .join("")}
      </div>`
      )
      .join("");

    syncMarkerVisibility(items);
  }

  function syncMarkerVisibility(items) {
    const ok = new Set(items.map((p) => p.id));
    for (const [id, m] of markers) {
      const on = ok.has(id);
      if (on && !layer.hasLayer(m)) layer.addLayer(m);
      if (!on && layer.hasLayer(m)) layer.removeLayer(m);
    }
    if (selected) markers.get(selected)?.getElement()?.firstChild?.classList.add("sel");
  }

  /* ---------------- detalhe ---------------- */

  function renderDetail(p) {
    const el = $("#detail");
    const parts = [];

    parts.push(`<button class="back" type="button" id="d-back">
      <svg viewBox="0 0 24 24"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/></svg> Voltar para a lista
    </button>`);

    parts.push(`<div class="hero">
      <h2>${esc(p.name)}</h2>
      <span class="badge ${p.category}">${esc(p.kind || CATS[p.category].one)}</span>
      ${p.desc ? `<p class="desc">${esc(p.desc)}</p>` : ""}
    </div>`);

    if (p.gym) {
      parts.push(`<div class="sec">
        <h3>Ginásio</h3>
        <dl class="gym">
          <dt>Líder</dt><dd>${esc(p.gym.leader)}</dd>
          <dt>Tipo</dt><dd>${esc(p.gym.type)}</dd>
          <dt>Insígnia</dt><dd>${esc(p.gym.badge)}</dd>
        </dl>
      </div>`);
    }

    if (p.connects?.length) {
      parts.push(`<div class="sec">
        <h3>Conexões</h3>
        <div class="tags">${p.connects
          .map((c) =>
            byName(c)
              ? `<button class="tag link" data-goto="${byName(c).id}">${esc(c)}</button>`
              : `<span class="tag">${esc(c)}</span>`
          )
          .join("")}</div>
      </div>`);
    }

    if (p.encounters?.length) {
      parts.push(`<div class="sec">
        <h3>Pokémon selvagens · ${p.encounters.length}</h3>
        <div class="tags">${p.encounters.map((e) => `<span class="tag">${esc(e)}</span>`).join("")}</div>
        <p class="hintline">Método de captura e exclusividade HG/SS aparecem nos ícones da própria placa — dê zoom máximo para vê-los.</p>
      </div>`);
    }

    parts.push(`<div class="actions">
      <button class="primary" id="d-zoom">Zoom máximo</button>
      <button id="d-copy">Copiar link</button>
    </div>`);

    el.innerHTML = parts.join("");
    el.hidden = false;
    $("#list").hidden = true;
    el.parentElement.scrollTop = 0;

    $("#d-back").onclick = deselect;
    $("#d-zoom").onclick = () => flyToPoi(p, NATIVE, 0.8);
    $("#d-copy").onclick = async (ev) => {
      const url = location.origin + location.pathname + "#" + p.id;
      try {
        await navigator.clipboard.writeText(url);
        ev.target.textContent = "Link copiado!";
      } catch {
        ev.target.textContent = url;
      }
      setTimeout(() => (ev.target.textContent = "Copiar link"), 1800);
    };
    el.querySelectorAll("[data-goto]").forEach((b) => (b.onclick = () => select(b.dataset.goto)));
  }

  /* ---------------- eventos de UI ---------------- */

  $("#list").addEventListener("click", (e) => {
    const b = e.target.closest(".item");
    if (b) select(b.dataset.id);
  });

  $("#list").addEventListener("mouseover", (e) => {
    const b = e.target.closest(".item");
    if (b) markers.get(b.dataset.id)?.getElement()?.firstChild?.classList.add("sel");
  });
  $("#list").addEventListener("mouseout", (e) => {
    const b = e.target.closest(".item");
    if (b && b.dataset.id !== selected)
      markers.get(b.dataset.id)?.getElement()?.firstChild?.classList.remove("sel");
  });

  const input = $("#q");
  input.addEventListener("input", () => {
    query = input.value.trim();
    $("#q-clear").hidden = !query;
    if (selected) deselect();
    else renderList();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { input.value = ""; input.dispatchEvent(new Event("input")); input.blur(); }
    if (e.key === "Enter") {
      const first = visible()[0];
      if (first) { select(first.id); input.blur(); }
    }
  });
  $("#q-clear").onclick = () => { input.value = ""; input.dispatchEvent(new Event("input")); input.focus(); };

  $("#chips").addEventListener("click", (e) => {
    const c = e.target.closest(".chip");
    if (!c) return;
    const cat = c.dataset.cat;
    if (filter.has(cat) && filter.size > 1) filter.delete(cat);
    else filter.add(cat);
    c.classList.toggle("is-on", filter.has(cat));
    if (selected && !filter.has(byId(selected).category)) deselect();
    else renderList();
  });

  $("#btn-home").onclick = () => { fitAll(); };
  $("#btn-labels").onclick = (e) => {
    const on = document.getElementById("map").classList.toggle("no-markers");
    e.currentTarget.classList.toggle("is-on", !on);
  };
  $("#btn-full").onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  $("#side-toggle").onclick = () => {
    $("#app").classList.toggle("side-hidden");
    setTimeout(() => map.invalidateSize(), 300);
  };

  addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.key === "/") { e.preventDefault(); input.focus(); }
    else if (e.key === "Escape") deselect();
    else if (e.key.toLowerCase() === "h") fitAll();
    else if (e.key.toLowerCase() === "l") $("#btn-labels").click();
    else if (e.key.toLowerCase() === "f") $("#btn-full").click();
  });

  const hideHint = () => $("#hint")?.classList.add("gone");
  map.once("movestart", hideHint);
  setTimeout(hideHint, 7000);

  /* ---------------- boot ---------------- */

  // exposto para depuração e para integrações no console
  window.johto = { map, pois: POIS, at, select, fitAll };

  renderList();
  const initial = location.hash.slice(1);
  if (initial && byId(initial)) select(initial, { fly: true });
  addEventListener("hashchange", () => {
    const id = location.hash.slice(1);
    if (id && byId(id) && id !== selected) select(id);
  });
})();
