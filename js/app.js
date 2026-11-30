/* ═══════════════════════════════════════════════
   CFA Músicas · App principal
   ═══════════════════════════════════════════════ */

"use strict";

/* ---------- Íconos vectoriales ---------- */
function icon(id, cls = "icon") {
  return `<svg class="${cls}" aria-hidden="true"><use href="#${id}"></use></svg>`;
}

/* ---------- Utilidades de fecha ---------- */
const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];
const MESES_CORTO = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const DIAS_CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function pad(n) { return String(n).padStart(2, "0"); }
function keyOf(date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; }
function parseKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function isSaturday(d) { return d.getDay() === 6; }
function isSunday(d) { return d.getDay() === 0; }

/** Todos los sábados y domingos de un mes (como objetos Date) */
function getWeekendDays(year, month /* 0-based */) {
  const days = [];
  const last = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= last; d++) {
    const date = new Date(year, month, d);
    if (isSaturday(date) || isSunday(date)) days.push(date);
  }
  return days;
}

function longDate(date) {
  return `${DIAS[date.getDay()]} ${date.getDate()} de ${MESES[date.getMonth()]} ${date.getFullYear()}`;
}

/* ---------- Estado ---------- */
const STORAGE_KEY = "cfa_musicas_data_v1";

let data = null;
const ui = {
  year: new Date().getFullYear(),
  month: new Date().getMonth(), // 0-based
  tab: "calendar",
  isAdmin: false,
  currentService: null, // dateKey
  showSaturday: true,
  showSunday: true
};

/* ---------- Persistencia ---------- */
function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      data = JSON.parse(raw);
      if (!data.settings) data.settings = clone(CFA_SEED.settings);
      if (!data.services) data.services = {};
      return;
    }
  } catch (e) {
    console.warn("No se pudo leer localStorage, usando datos de ejemplo.", e);
  }
  data = clone(CFA_SEED);
  saveData();
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error("No se pudo guardar:", e);
    toast("No se pudo guardar en el navegador", "i-alert");
  }
}

/* ---------- Toast ---------- */
let toastTimer = null;
function toast(msg, iconId) {
  const el = document.getElementById("toast");
  el.innerHTML = (iconId ? icon(iconId) : "") + `<span>${escapeHtml(msg)}</span>`;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2600);
}

/* ---------- Navegación de pestañas ---------- */
function switchTab(tab) {
  ui.tab = tab;
  document.querySelectorAll(".nav-btn").forEach((b) => {
    const active = b.dataset.tab === tab;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", active ? "true" : "false");
  });
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
  document.getElementById(`tab-${tab}`).classList.add("active");
  renderAll();
}

/* ---------- Render: período superior ---------- */
function renderPeriod() {
  document.getElementById("period-month").textContent = MESES[ui.month];
  document.getElementById("period-year").textContent = ui.year;
}

/* ---------- Render: calendario mensual ---------- */
function renderCalendar() {
  const grid = document.getElementById("calendar-grid");
  grid.innerHTML = "";

  const satBtn = document.getElementById("filter-sat-btn");
  const sunBtn = document.getElementById("filter-sun-btn");
  if (satBtn) satBtn.classList.toggle("active", ui.showSaturday);
  if (sunBtn) sunBtn.classList.toggle("active", ui.showSunday);

  const days = getWeekendDays(ui.year, ui.month).filter((d) => {
    if (isSaturday(d) && !ui.showSaturday) return false;
    if (isSunday(d) && !ui.showSunday) return false;
    return true;
  });

  if (!days.length) {
    grid.innerHTML = `<p class="hint" style="grid-column: 1/-1; text-align: center; padding: 40px 20px;">No hay servicios que coincidan con los filtros seleccionados.</p>`;
    const mobileWrap = document.getElementById("cal-mobile-list");
    if (mobileWrap) mobileWrap.innerHTML = `<p class="hint">No hay servicios que coincidan.</p>`;
    return;
  }

  const todayKey = keyOf(new Date());

  days.forEach((date) => {
    const key = keyOf(date);
    const service = data.services[key];
    const isS = isSunday(date);
    const dow = isS ? "sunday" : "saturday";
    const tagLabel = isS ? "Domingo" : "Sábado";

    const cell = document.createElement("div");
    cell.className = `cal-cell day ${dow}`;
    cell.dataset.key = key;

    let preview = "";
    if (service) {
      const songs = service.sections.flatMap((s) => s.songs).filter((s) => s.name);
      const leads = [...new Set(songs.map((s) => s.lead).filter(Boolean))];
      preview = `
        <div class="cal-preview">
          <strong>${songs.length} cancione${songs.length === 1 ? "" : "s"}</strong>
          ${leads.length ? leads.slice(0, 3).join(" · ") : ""}
        </div>`;
    } else {
      preview = `<div class="cal-empty-note">Sin lista todavía</div>`;
    }

    cell.innerHTML = `
      ${service ? '<span class="cal-filled-mark" title="Con lista"></span>' : ""}
      <div class="cal-daynum">${date.getDate()}</div>
      <span class="cal-tag ${dow}">${tagLabel}</span>
      ${preview}
      ${key === todayKey ? '<div class="cal-empty-note" style="color:#2563eb;font-weight:700">Hoy</div>' : ""}
    `;

    cell.addEventListener("click", () => openService(key));
    grid.appendChild(cell);
  });

  const mobileWrap = document.getElementById("cal-mobile-list");
  if (mobileWrap) {
    mobileWrap.innerHTML = "";
    days.forEach((date) => {
      const key = keyOf(date);
      const service = data.services[key];
      const songs = service ? service.sections.flatMap((s) => s.songs).filter((s) => s.name) : [];
      const isS = isSunday(date);
      const item = document.createElement("button");
      item.type = "button";
      item.className = "m-day" + (service ? " has-list" : "");
      item.innerHTML = `
        <span class="m-day-num">${date.getDate()}</span>
        <span class="m-day-info">
          <span class="m-day-dow ${isS ? "sunday" : "saturday"}">${isS ? "Domingo" : "Sábado"} · ${DIAS[date.getDay()]} ${date.getDate()} de ${MESES[date.getMonth()]}</span>
          <span class="m-day-sub">${
            service
              ? `${songs.length} cancione${songs.length === 1 ? "" : "s"}${songs.length ? " · " + songs.slice(0, 2).map((s) => s.name).join(" · ") : ""}`
              : "Sin lista todavía"
          }</span>
        </span>
        <span class="m-day-status ${service ? "ok" : ""}">${service ? icon("i-check") : icon("i-chevron-right")}</span>
      `;
      item.addEventListener("click", () => openService(key));
      mobileWrap.appendChild(item);
    });
  }
}

/* ---------- Render: lista del mes ---------- */
function renderMonthList() {
  const wrap = document.getElementById("month-list");
  wrap.innerHTML = "";
  const days = getWeekendDays(ui.year, ui.month);

  if (!days.length) {
    wrap.innerHTML = `<p class="hint">No hay sábados ni domingos en este mes.</p>`;
    return;
  }

  days.forEach((date) => {
    const key = keyOf(date);
    const service = data.services[key];
    const songs = service ? service.sections.flatMap((s) => s.songs).filter((s) => s.name) : [];
    const isS = isSunday(date);

    const item = document.createElement("div");
    item.className = "month-item";
    item.innerHTML = `
      <div class="month-item-head">
        <div class="date-chip">
          <div class="dow" style="color:${isS ? "#2563eb" : "#7c3aed"}">${isS ? "DOM" : "SÁB"}</div>
          <div class="dnum">${date.getDate()}</div>
        </div>
        <div class="month-item-title">
          <h3>${longDate(date)}</h3>
          <p>${service ? `${songs.length} canciones · ${service.roles.filter(r => r.person).length} en equipo` : "Aún no se cargó la lista"}</p>
        </div>
        <span class="status-pill ${service ? "ok" : "empty"}">${service ? icon("i-check") + " Cargada" : "Pendiente"}</span>
        <span class="chev">${icon("i-chevron-down")}</span>
      </div>
      <div class="month-item-body"></div>
    `;

    const head = item.querySelector(".month-item-head");
    const body = item.querySelector(".month-item-body");

    if (service) {
      const people = [
        ...service.roles.filter((r) => r.person).map((r) => `<strong>${escapeHtml(r.name)}:</strong> ${escapeHtml(r.person)}`),
        service.voces.filter(Boolean).length
          ? `<strong>Voces:</strong> ${service.voces.filter(Boolean).map(escapeHtml).join(", ")}`
          : ""
      ].filter(Boolean).join("<br>");

      body.innerHTML = `
        <div class="mini-people">${people || "Sin equipo cargado"}</div>
        <div class="mini-songs">
          ${songs.map((s) => `<span class="mini-song">${icon("i-song")} ${escapeHtml(s.name)}${s.source ? ` <em>(${escapeHtml(s.source)})</em>` : ""}${s.lead ? ` · ${escapeHtml(s.lead)}` : ""}</span>`).join("")}
        </div>
        <div style="margin-top:12px">
          <button class="primary-btn" data-open="${key}">Abrir planilla completa</button>
        </div>
      `;
      body.querySelector("[data-open]").addEventListener("click", (e) => {
        e.stopPropagation();
        openService(key);
      });
    } else {
      body.innerHTML = `
        <p style="margin:0;color:#64748b;font-size:13.5px">Esta fecha todavía no tiene lista cargada.${
          ui.isAdmin ? "" : " Solo un administrador puede crearla."
        }</p>
        ${
          ui.isAdmin
            ? `<div style="margin-top:12px">
                <button class="primary-btn" data-create="${key}">${icon("i-plus")} Crear lista para este día</button>
              </div>`
            : ""
        }
      `;
      const createBtn = body.querySelector("[data-create]");
      if (createBtn) {
        createBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          ensureService(key);
          openService(key);
        });
      }
    }

    head.addEventListener("click", () => item.classList.toggle("open"));
    wrap.appendChild(item);
  });
}

/* ---------- Render: vista de año ---------- */
function renderYear() {
  const wrap = document.getElementById("year-grid");
  wrap.innerHTML = "";

  for (let m = 0; m < 12; m++) {
    const days = getWeekendDays(ui.year, m);
    const filled = days.filter((d) => data.services[keyOf(d)]).length;

    const card = document.createElement("div");
    card.className = "month-card";
    card.innerHTML = `
      <div class="month-card-head">
        <h3>${MESES[m]}</h3>
        <span>${filled}/${days.length} listas</span>
      </div>
      <div class="month-card-body"></div>
    `;
    const body = card.querySelector(".month-card-body");

    days.forEach((date) => {
      const key = keyOf(date);
      const service = data.services[key];
      const songs = service ? service.sections.flatMap((s) => s.songs).filter((s) => s.name) : [];
      const row = document.createElement("div");
      row.className = "year-day";
      row.innerHTML = `
        <span class="yd-dot ${isSunday(date) ? "sunday" : "saturday"}"></span>
        <span class="yd-date">${DIAS_CORTO[date.getDay()]} ${date.getDate()} ${MESES_CORTO[m]}</span>
        <span class="yd-info">${service ? songs.map((s) => s.name).filter(Boolean).slice(0, 3).join(" · ") || "Lista sin canciones" : "—"}</span>
        <span class="yd-badge ${service ? "" : "empty"}">${service ? `${songs.length} songs` : "vacía"}</span>
      `;
      row.addEventListener("click", () => openService(key));
      body.appendChild(row);
    });

    wrap.appendChild(card);
  }
}

/* ---------- Render: ajustes / stats ---------- */
function renderSettings() {
  const services = Object.values(data.services);
  const totalSongs = services.reduce(
    (acc, s) => acc + s.sections.reduce((a, sec) => a + sec.songs.filter((x) => x.name).length, 0), 0
  );
  const allSongs = new Set();
  services.forEach((s) =>
    s.sections.forEach((sec) => sec.songs.forEach((x) => { if (x.name) allSongs.add(x.name.trim().toLowerCase()); }))
  );
  document.getElementById("stats-box").innerHTML = `
    ${icon("i-list")} <strong>Resumen:</strong> ${services.length} servicios con lista ·
    ${totalSongs} canciones en total ·
    ${allSongs.size} títulos distintos ·
    Almacenado en este navegador (localStorage).
  `;
}

/* ---------- Servicios ---------- */
function ensureService(dateKey) {
  if (!data.services[dateKey]) {
    data.services[dateKey] = {
      roles: clone(data.settings.defaultRoles),
      voces: clone(data.settings.defaultVoces),
      sections: clone(data.settings.defaultSections)
    };
    saveData();
  }
  return data.services[dateKey];
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ---------- Panel de servicio (planilla) ---------- */
function openService(dateKey) {
  ui.currentService = dateKey;
  const overlay = document.getElementById("service-overlay");
  overlay.classList.remove("hidden");
  overlay.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  renderService();
  updateFilename();
  // Zoom: ajustar al ancho al abrir (como un PDF)
  requestAnimationFrame(() => {
    fitZoom();
  });
}

function closeService() {
  const overlay = document.getElementById("service-overlay");
  overlay.classList.add("hidden");
  overlay.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
  ui.currentService = null;
  renderAll();
}

/* ═══════════ ZOOM DEL VISOR PDF ═══════════ */
const zoomState = { level: 1, min: 0.35, max: 4 };

function setZoom(level, keepCenter = true) {
  const canvas = document.getElementById("pdf-canvas");
  const page = document.getElementById("service-sheet");
  if (!canvas || !page) return;

  const prev = zoomState.level;
  zoomState.level = Math.min(zoomState.max, Math.max(zoomState.min, level));

  // Punto de scroll relativo al centro (para conservar la vista al hacer zoom)
  const prevCenterY = canvas.scrollTop + canvas.clientHeight / 2;
  const ratio = prevCenterY / Math.max(0.01, prev);

  // CSS zoom escala el layout de verdad → scroll y barra funcionan solos
  page.style.zoom = zoomState.level;

  if (keepCenter) {
    canvas.scrollTop = ratio * zoomState.level - canvas.clientHeight / 2;
  }

  const pct = Math.round(zoomState.level * 100) + "%";
  const el1 = document.getElementById("zoom-level");
  const el2 = document.getElementById("zoom-level-f");
  if (el1) el1.textContent = pct;
  if (el2) el2.textContent = pct;
}

function fitZoom() {
  const canvas = document.getElementById("pdf-canvas");
  const page = document.getElementById("service-sheet");
  if (!canvas || !page) return;

  // Medir al 100% y ajustar TODA la página (ancho + alto) al lienzo
  page.style.zoom = 1;
  const baseW = page.scrollWidth || page.offsetWidth;
  const baseH = page.scrollHeight || page.offsetHeight;
  const cs = getComputedStyle(canvas);
  const availW =
    canvas.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
  const availH =
    canvas.clientHeight - parseFloat(cs.paddingTop || 0) - parseFloat(cs.paddingBottom || 0);

  const targetW = baseW > 0 ? availW / baseW : 1;
  const targetH = baseH > 0 ? availH / baseH : 1;
  // Elige el MENOR de los dos → que entre completa (ancho y alto)
  const target = Math.min(targetW, targetH);

  setZoom(target, false);
  canvas.scrollTop = 0;
  canvas.scrollLeft = 0;
}

function zoomBy(factor) {
  setZoom(zoomState.level * factor);
}

function updateFilename() {
  const el = document.getElementById("pdf-filename-text");
  if (!el || !ui.currentService) return;
  const d = parseKey(ui.currentService);
  const type = isSunday(d) ? "Domingo" : "Sábado";
  el.textContent = `Lista ${type} ${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}.pdf`;
}

function setupZoomControls() {
  const bind = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", fn);
  };
  bind("btn-zoom-in", () => zoomBy(1.2));
  bind("btn-zoom-out", () => zoomBy(1 / 1.2));
  bind("btn-zoom-fit", fitZoom);
  bind("btn-zoom-in-f", () => zoomBy(1.2));
  bind("btn-zoom-out-f", () => zoomBy(1 / 1.2));

  // Ctrl/Cmd + rueda para zoom (como Adobe)
  const canvas = document.getElementById("pdf-canvas");
  if (canvas) {
    canvas.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          zoomBy(e.deltaY < 0 ? 1.08 : 1 / 1.08);
        }
      },
      { passive: false }
    );
  }

  // Rueda normal: si está en zoom > 100%, shift+wheel horizontal, si no scroll vertical normal
  // (el scroll vertical normal ya funciona por ser overflow:auto)

  // Pellizco (pinch) para táctil
  let pinchStart = null;
  const getDist = (touches) => {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  };
  if (canvas) {
    canvas.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 2) {
          pinchStart = { dist: getDist(e.touches), zoom: zoomState.level };
        }
      },
      { passive: true }
    );
    canvas.addEventListener(
      "touchmove",
      (e) => {
        if (pinchStart && e.touches.length === 2) {
          e.preventDefault();
          const d = getDist(e.touches);
          setZoom(pinchStart.zoom * (d / pinchStart.dist), false);
        }
      },
      { passive: false }
    );
    canvas.addEventListener(
      "touchend",
      () => {
        pinchStart = null;
      },
      { passive: true }
    );
  }

  // Atajos de teclado: Ctrl/Cmd + Plus/Minus/0
  document.addEventListener("keydown", (e) => {
    if (!ui.currentService) return;
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomBy(1.2);
    } else if (e.key === "-") {
      e.preventDefault();
      zoomBy(1 / 1.2);
    } else if (e.key === "0") {
      e.preventDefault();
      fitZoom();
    }
  });
}

function renderService() {
  const dateKey = ui.currentService;
  if (!dateKey) return;
  const date = parseKey(dateKey);
  const service = ensureService(dateKey);
  const editable = ui.isAdmin;

  // Cabecera
  document.getElementById("sheet-title").textContent = `CALENDARIO ${MESES[date.getMonth()].toUpperCase()}`;
  document.getElementById("sheet-date").textContent = longDate(date);
  document.getElementById("sheet-badge").innerHTML = icon("i-music");

  // ---- Roles (izquierda) ----
  const rolesTable = document.getElementById("roles-table");
  rolesTable.innerHTML = "";
  service.roles.forEach((role, i) => {
    const row = document.createElement("div");
    row.className = "role-row";
    row.innerHTML = `
      <div class="role-name">${
        editable
          ? `<input class="edit-input bold" data-path="roles.${i}.name" value="${escapeHtml(role.name)}" placeholder="Instrumento" />`
          : escapeHtml(role.name)
      }</div>
      <div class="role-person">${
        editable
          ? `<input class="edit-input" data-path="roles.${i}.person" value="${escapeHtml(role.person)}" placeholder="Quién toca" />`
          : escapeHtml(role.person) || "—"
      }</div>
    `;
    if (editable) {
      const del = document.createElement("button");
      del.className = "song-del";
      del.innerHTML = icon("i-trash");
      del.title = "Quitar rol";
      del.style.opacity = "1";
      del.style.position = "absolute";
      del.style.right = "4px";
      row.style.position = "relative";
      del.addEventListener("click", () => { service.roles.splice(i, 1); saveData(); renderService(); });
      row.querySelector(".role-person").appendChild(del);
    }
    rolesTable.appendChild(row);
  });
  if (editable) {
    const add = document.createElement("button");
    add.className = "add-line-btn";
    add.innerHTML = icon("i-plus") + " Agregar instrumento / rol";
    add.addEventListener("click", () => {
      service.roles.push({ name: "", person: "" });
      saveData(); renderService();
    });
    rolesTable.appendChild(add);
  }

  // ---- Voces ----
  const vocesBlock = document.getElementById("voces-block");
  vocesBlock.innerHTML = `<div class="voces-head">VOCES</div><div class="voces-list"></div>`;
  const vocesList = vocesBlock.querySelector(".voces-list");
  service.voces.forEach((v, i) => {
    const row = document.createElement("div");
    row.className = "voces-row";
    if (editable) {
      row.innerHTML = `
        <div style="display:flex;gap:6px;align-items:center;justify-content:center">
          <input class="edit-input center" data-path="voces.${i}" value="${escapeHtml(v)}" placeholder="Nombre" style="max-width:170px" />
          <button class="song-del" style="opacity:1" title="Quitar">${icon("i-trash")}</button>
        </div>`;
      row.querySelector(".song-del").addEventListener("click", () => {
        service.voces.splice(i, 1); saveData(); renderService();
      });
    } else {
      row.textContent = v || "—";
      if (!v) row.style.color = "#cbd5e1";
    }
    vocesList.appendChild(row);
  });
  if (editable) {
    const add = document.createElement("button");
    add.className = "add-line-btn";
    add.innerHTML = icon("i-plus") + " Agregar voz";
    add.addEventListener("click", () => { service.voces.push(""); saveData(); renderService(); });
    vocesList.appendChild(add);
  }

  // ---- Secciones / canciones (derecha) ----
  const container = document.getElementById("sections-container");
  container.innerHTML = "";

  const sectionsTable = document.createElement("div");
  sectionsTable.className = "sections-table";

  // Header row: INICIO | VOCES
  const headerRow = document.createElement("div");
  headerRow.className = "sec-header-row";
  headerRow.innerHTML = `
    <div>INICIO</div>
    <div>VOCES</div>
  `;
  sectionsTable.appendChild(headerRow);

  service.sections.forEach((sec, si) => {
    // Section title row
    const titleRow = document.createElement("div");
    titleRow.className = "sec-title-row";
    if (editable) {
      titleRow.innerHTML = `
        <div style="position:relative; display:flex; align-items:center; justify-content:center;">
          <input class="edit-input bold center" data-path="sections.${si}.title" value="${escapeHtml(sec.title)}" placeholder="Título de sección" style="text-align:center;font-weight:800;letter-spacing:1px" />
          <button class="del-btn" title="Eliminar sección">${icon("i-x")}</button>
        </div>`;
      titleRow.querySelector(".del-btn").addEventListener("click", () => {
        if (service.sections.length <= 1) { toast("Debe haber al menos una sección"); return; }
        service.sections.splice(si, 1); saveData(); renderService();
      });
    } else {
      titleRow.textContent = sec.title;
    }
    sectionsTable.appendChild(titleRow);

    sec.songs.forEach((song, gi) => {
      const row = document.createElement("div");
      row.className = "song-row";
      if (editable) {
        row.innerHTML = `
          <div class="song-main" style="position:relative">
            <input class="edit-input bold" data-path="sections.${si}.songs.${gi}.name" value="${escapeHtml(song.name)}" placeholder="Título de la canción" />
            <input class="edit-input italic-src" data-path="sections.${si}.songs.${gi}.source" value="${escapeHtml(song.source)}" placeholder="Artista / álbum (opcional)" />
            <button class="song-del" style="position:absolute;right:2px;top:4px" title="Quitar canción">${icon("i-trash")}</button>
          </div>
          <div class="song-lead">
            <input class="edit-input center" data-path="sections.${si}.songs.${gi}.lead" value="${escapeHtml(song.lead)}" placeholder="Quién dirige" />
          </div>`;
        row.querySelector(".song-del").addEventListener("click", () => {
          sec.songs.splice(gi, 1); saveData(); renderService();
        });
      } else {
        row.innerHTML = `
          <div class="song-main">
            <span class="song-name">${escapeHtml(song.name) || "—"}</span>
            ${song.source ? `<span class="song-source">${escapeHtml(song.source)}</span>` : ""}
          </div>
          <div class="song-lead">${song.lead ? `<span class="song-lead-text">${escapeHtml(song.lead)}</span>` : ""}</div>`;
      }
      sectionsTable.appendChild(row);
    });

    if (editable) {
      const addRow = document.createElement("div");
      addRow.className = "sec-title-row";
      addRow.style.background = "var(--paper)";
      addRow.innerHTML = `<button class="add-line-btn">${icon("i-plus")} Agregar canción a ${escapeHtml(sec.title || 'sección')}</button>`;
      addRow.querySelector("button").addEventListener("click", () => {
        sec.songs.push({ name: "", source: "", lead: "", note: "" });
        saveData(); renderService();
      });
      sectionsTable.appendChild(addRow);
    } else if (!sec.songs.length) {
      const empty = document.createElement("div");
      empty.className = "song-row";
      empty.innerHTML = `<div class="song-main"><span class="song-source">Sin canciones en esta sección</span></div><div class="song-lead"></div>`;
      sectionsTable.appendChild(empty);
    }
  });

  if (editable) {
    const addSecRow = document.createElement("div");
    addSecRow.style.padding = "10px";
    addSecRow.innerHTML = `<button class="add-line-btn">${icon("i-plus")} Agregar nueva sección</button>`;
    addSecRow.querySelector("button").addEventListener("click", () => {
      service.sections.push({ title: "NUEVA SECCIÓN", songs: [] });
      saveData(); renderService();
    });
    sectionsTable.appendChild(addSecRow);
  }

  container.appendChild(sectionsTable);

  // Pie
  const songsCount = service.sections.reduce((a, s) => a + s.songs.filter((x) => x.name).length, 0);
  document.getElementById("sheet-foot").innerHTML = `
    <span>CFA ARTES CAACUPÉ · Ministerio de música</span>
    <span>${songsCount} canciones · ${service.roles.filter((r) => r.person).length} ministerios</span>
  `;

  // Toolbar / hints
  const toolbar = document.getElementById("admin-toolbar");
  toolbar.classList.toggle("hidden", !editable);
  document.getElementById("viewer-hint").classList.toggle("hidden", editable);

  // Inputs de edición → guardar en vivo
  container.querySelectorAll("[data-path], #roles-table [data-path], #voces-block [data-path]").forEach(bindPathInput);
  rolesTable.querySelectorAll("[data-path]").forEach(bindPathInput);
  vocesBlock.querySelectorAll("[data-path]").forEach(bindPathInput);
}

function bindPathInput(input) {
  input.addEventListener("input", () => {
    const service = data.services[ui.currentService];
    if (!service) return;
    const parts = input.dataset.path.split(".");
    let obj = service;
    for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
    obj[parts[parts.length - 1]] = input.value;
    saveData();
  });
}

/* ---------- Acciones de administrador ---------- */
function setupAdminActions() {
  document.getElementById("btn-add-role").addEventListener("click", () => {
    const s = data.services[ui.currentService];
    s.roles.push({ name: "", person: "" }); saveData(); renderService();
  });
  document.getElementById("btn-add-section").addEventListener("click", () => {
    const s = data.services[ui.currentService];
    s.sections.push({ title: "NUEVA SECCIÓN", songs: [{ name: "", source: "", lead: "", note: "" }] });
    saveData(); renderService();
  });
  document.getElementById("btn-clear-service").addEventListener("click", () => {
    if (!confirm("¿Vaciar toda la lista de este día?")) return;
    const dateKey = ui.currentService;
    delete data.services[dateKey];
    ensureService(dateKey);
    renderService();
    toast("Lista vaciada");
  });
  document.getElementById("btn-save-service").addEventListener("click", () => {
    saveData();
    toast("Lista guardada", "i-check");
  });

  // Duplicar
  document.getElementById("btn-duplicate").addEventListener("click", () => {
    const sel = document.getElementById("dup-target");
    sel.innerHTML = "";
    const days = getWeekendDays(ui.year, ui.month);
    days.forEach((d) => {
      const k = keyOf(d);
      if (k === ui.currentService) return;
      const opt = document.createElement("option");
      opt.value = k;
      opt.textContent = longDate(d) + (data.services[k] ? " (ya tiene lista)" : "");
      sel.appendChild(opt);
    });
    if (!sel.options.length) { toast("No hay otros días en este mes"); return; }
    document.getElementById("dup-overlay").classList.remove("hidden");
  });

  document.getElementById("btn-dup-confirm").addEventListener("click", () => {
    const target = document.getElementById("dup-target").value;
    if (!target) return;
    const src = clone(data.services[ui.currentService]);
    data.services[target] = src;
    saveData();
    document.getElementById("dup-overlay").classList.add("hidden");
    toast(`Lista copiada a ${longDate(parseKey(target))}`, "i-copy");
    renderAll();
  });
  document.getElementById("btn-close-dup").addEventListener("click", () =>
    document.getElementById("dup-overlay").classList.add("hidden")
  );
}

/* ---------- Login ---------- */
function setupLogin() {
  const overlay = document.getElementById("login-overlay");
  const form = document.getElementById("login-form");
  const err = document.getElementById("login-error");

  document.getElementById("btn-admin").addEventListener("click", () => {
    if (ui.isAdmin) {
      ui.isAdmin = false;
      updateAdminUI();
      toast("Sesión de administrador cerrada");
      if (ui.currentService) renderService();
      return;
    }
    err.classList.add("hidden");
    document.getElementById("login-password").value = "";
    overlay.classList.remove("hidden");
    overlay.setAttribute("aria-hidden", "false");
    setTimeout(() => document.getElementById("login-password").focus(), 50);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = document.getElementById("login-password").value;
    if (val === data.settings.adminPassword) {
      ui.isAdmin = true;
      overlay.classList.add("hidden");
      updateAdminUI();
      toast("Modo administrador activado", "i-unlock");
      if (ui.currentService) renderService();
    } else {
      err.classList.remove("hidden");
    }
  });

  document.getElementById("btn-close-login").addEventListener("click", () => overlay.classList.add("hidden"));
  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.add("hidden"); });
}

function updateAdminUI() {
  const btn = document.getElementById("btn-admin");
  btn.classList.toggle("is-admin", ui.isAdmin);
  btn.innerHTML = ui.isAdmin
    ? icon("i-unlock") + " Salir de edición"
    : icon("i-lock") + " Administrar";

  // La pestaña Ajustes (contraseña, exportar, reiniciar) solo existe para admins
  const navSettings = document.getElementById("nav-settings");
  if (navSettings) {
    navSettings.classList.toggle("hidden", !ui.isAdmin);
    // Si cerrás sesión estando en Ajustes, volvé al calendario
    if (!ui.isAdmin && ui.tab === "settings") {
      switchTab("calendar");
      return;
    }
  }

  // Refrescar la vista actual (botones de crear lista, etc.)
  renderAll();
}

/* ---------- Ajustes ---------- */
function setupSettings() {
  document.getElementById("btn-export").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cfa-musicas-backup-${keyOf(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Respaldo descargado", "i-download");
  });

  document.getElementById("input-import").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed.services) throw new Error("Formato inválido");
        if (!confirm("Esto reemplazará todos los datos actuales. ¿Continuar?")) return;
        data = parsed;
        if (!data.settings) data.settings = clone(CFA_SEED.settings);
        saveData();
        renderAll();
        toast("Datos importados correctamente", "i-upload");
      } catch (err) {
        toast("Archivo inválido: " + err.message, "i-alert");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  document.getElementById("btn-save-pwd").addEventListener("click", () => {
    const val = document.getElementById("input-new-pwd").value;
    const masterCode = document.getElementById("input-master-code") ? document.getElementById("input-master-code").value : "";
    const MASTER_SECRET = "CFA-ARTES-2026"; // Código maestro del creador de la página
    if (masterCode !== MASTER_SECRET) {
      toast("Código maestro del creador incorrecto", "i-alert");
      return;
    }
    if (val.length < 4) { toast("Mínimo 4 caracteres para la contraseña"); return; }
    data.settings.adminPassword = val;
    saveData();
    document.getElementById("input-new-pwd").value = "";
    if (document.getElementById("input-master-code")) document.getElementById("input-master-code").value = "";
    toast("Contraseña actualizada con éxito", "i-key");
  });

  document.getElementById("btn-reset").addEventListener("click", () => {
    if (!confirm("¿Seguro? Se borrarán todas las listas y volverán los datos de ejemplo.")) return;
    data = clone(CFA_SEED);
    saveData();
    renderAll();
    toast("Datos reiniciados", "i-refresh");
  });
}

/* ---------- Render global ---------- */
function renderAll() {
  renderPeriod();
  if (ui.tab === "calendar") renderCalendar();
  else if (ui.tab === "month") renderMonthList();
  else if (ui.tab === "year") renderYear();
  else if (ui.tab === "settings") renderSettings();
}

/* ---------- Init ---------- */
function init() {
  loadData();

  // Ajustar período al mes actual si existe, si no al del seed
  const now = new Date();
  if (now.getFullYear() >= 2026) {
    ui.year = now.getFullYear();
    ui.month = now.getMonth();
  } else {
    ui.year = 2026;
    ui.month = 10; // Noviembre
  }

  // Navegación
  document.querySelectorAll(".nav-btn").forEach((b) =>
    b.addEventListener("click", () => switchTab(b.dataset.tab))
  );
  document.getElementById("btn-prev").addEventListener("click", () => {
    ui.month--;
    if (ui.month < 0) { ui.month = 11; ui.year--; }
    renderAll();
  });
  document.getElementById("btn-next").addEventListener("click", () => {
    ui.month++;
    if (ui.month > 11) { ui.month = 0; ui.year++; }
    renderAll();
  });
  document.getElementById("btn-today").addEventListener("click", () => {
    const n = new Date();
    ui.year = n.getFullYear();
    ui.month = n.getMonth();
    renderAll();
  });

  document.getElementById("btn-print").addEventListener("click", () => {
    // Si hay un servicio abierto, imprimirlo; si no, abrir el primero del mes
    if (!ui.currentService) {
      const days = getWeekendDays(ui.year, ui.month);
      const withData = days.find((d) => data.services[keyOf(d)]) || days[0];
      if (withData) openService(keyOf(withData));
      setTimeout(() => window.print(), 350);
    } else {
      window.print();
    }
  });

  document.getElementById("btn-close-service").addEventListener("click", closeService);
  document.getElementById("service-overlay").addEventListener("click", (e) => {
    if (e.target.id === "service-overlay") closeService();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeService();
      document.getElementById("login-overlay").classList.add("hidden");
      document.getElementById("dup-overlay").classList.add("hidden");
    }
  });

  setupLogin();
  setupSettings();
  setupAdminActions();
  setupZoomControls();

  const satBtn = document.getElementById("filter-sat-btn");
  const sunBtn = document.getElementById("filter-sun-btn");
  if (satBtn && sunBtn) {
    satBtn.addEventListener("click", () => {
      ui.showSaturday = !ui.showSaturday;
      if (!ui.showSaturday && !ui.showSunday) ui.showSunday = true;
      renderCalendar();
    });
    sunBtn.addEventListener("click", () => {
      ui.showSunday = !ui.showSunday;
      if (!ui.showSaturday && !ui.showSunday) ui.showSaturday = true;
      renderCalendar();
    });
  }

  updateAdminUI();
  renderAll();
}

document.addEventListener("DOMContentLoaded", init);
