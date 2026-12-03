"use strict";
/* Redes HC Liceo — web del equipo de redes. Sin dependencias.
   Datos en Netlify (funciones /api/*). Vistas por hash: #/inicio, #/calendario, #/tareas, … */

// ---------- utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = (n = 12) => { const a = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; const r = crypto.getRandomValues(new Uint8Array(n)); for (const x of r) s += a[x % a.length]; return s; };
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

function toast(msg, ms = 2400) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms); }

// ---------- fechas (todo en hora local del móvil; el club está en Madrid) ----------
const pad = (n) => String(n).padStart(2, "0");
const diaStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoyStr = () => diaStr(new Date());
const aFecha = (f) => { if (!f) return null; const [d, h] = f.split("T"); const [y, m, dd] = d.split("-").map(Number); const [hh, mi] = (h || "00:00").split(":").map(Number); return new Date(y, m - 1, dd, hh || 0, mi || 0); };
const sumarDias = (s, n) => { const d = aFecha(s); d.setDate(d.getDate() + n); return diaStr(d); };
const DSEM = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const hora = (f) => (f && f.length > 10 ? f.slice(11, 16) : "");
function fechaCorta(f) { if (!f) return ""; const d = aFecha(f); return `${DSEM[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}${hora(f) ? " · " + hora(f) : ""}`; }
function fechaLarga(s) { if (!s) return "Fecha por confirmar"; const d = aFecha(s); const h = hoyStr(); const pre = s === h ? "Hoy · " : s === sumarDias(h, 1) ? "Mañana · " : ""; return `${pre}${DSEM[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`; }
function cuentaAtras(f) {
  if (!f) return "fecha por confirmar";
  const ms = aFecha(f) - new Date(); if (ms < 0) return "jugado";
  const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5);
  return d > 0 ? `faltan ${d} d ${h} h` : `faltan ${h} h ${Math.floor((ms % 36e5) / 6e4)} min`;
}

// ---------- Markdown sencillo ----------
function inline(s) {
  return s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
}
function md(txt) {
  const lineas = esc(txt || "").split("\n"); let html = "", lista = null, parr = [];
  const cerrarP = () => { if (parr.length) { html += `<p>${inline(parr.join("<br>"))}</p>`; parr = []; } };
  const cerrarL = () => { if (lista) { html += `</${lista}>`; lista = null; } };
  for (const l of lineas) {
    let m;
    if (!l.trim()) { cerrarP(); cerrarL(); continue; }
    if ((m = l.match(/^(#{1,3})\s+(.*)/))) { cerrarP(); cerrarL(); const n = m[1].length; html += `<h${n}>${inline(m[2])}</h${n}>`; continue; }
    if (/^\s*(---|\*\*\*)\s*$/.test(l)) { cerrarP(); cerrarL(); html += "<hr>"; continue; }
    if ((m = l.match(/^&gt;\s?(.*)/))) { cerrarP(); cerrarL(); html += `<blockquote>${inline(m[1])}</blockquote>`; continue; }
    if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { cerrarP(); if (lista !== "ul") { cerrarL(); html += "<ul>"; lista = "ul"; } html += `<li>${inline(m[1].replace(/^\[( |x)\]\s*/i, (x, c) => (c.trim() ? "☑ " : "☐ ")))}</li>`; continue; }
    if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { cerrarP(); if (lista !== "ol") { cerrarL(); html += "<ol>"; lista = "ol"; } html += `<li>${inline(m[1])}</li>`; continue; }
    cerrarL(); parr.push(l);
  }
  cerrarP(); cerrarL(); return html;
}

// ---------- estado ----------
const COLS = ["personas", "partidos", "entrenos", "tareas", "ideas", "contactos", "archivos"];
let D = Object.fromEntries(COLS.map((c) => [c, []]));
let clave = ls.get("rl-clave", "");
let yoId = ls.get("rl-yo", "");
const yo = () => D.personas.find((p) => p.id === yoId);
const persona = (id) => D.personas.find((p) => p.id === id);
const partido = (id) => D.partidos.find((p) => p.id === id);
const iniciales = (n) => (n || "?").trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
const COLORES = ["#ACD4B7", "#8EC5FF", "#F3C66E", "#F5A3C7", "#C9B8FF", "#FFB38A", "#7FE0D2", "#E6E08A"];
const av = (p) => (p ? `<span class="av" style="--pc:${esc(p.color || "#ACD4B7")}" title="${esc(p.nombre)}">${esc(iniciales(p.nombre))}</span>` : "");
const avs = (ids = []) => `<span class="avs">${ids.map(persona).filter(Boolean).map(av).join("")}</span>`;
const vsTxt = (p) => (p.casa ? `Liceo – ${p.rival}` : `${p.rival} – Liceo`);

async function api(ruta, opts = {}) {
  const r = await fetch(ruta, { ...opts, headers: { "x-clave": clave, ...(opts.body && !(opts.body instanceof Blob) ? { "content-type": "application/json" } : {}), ...(opts.headers || {}) } });
  if (r.status === 401) { ls.del("rl-clave"); clave = ""; render(); throw new Error("clave"); }
  return r;
}
async function cargar() {
  const r = await api("/api/datos"); if (!r.ok) throw new Error("datos");
  const j = await r.json(); for (const c of COLS) D[c] = j[c] || [];
  asegurarEquipo();
  asegurarCalendarios();
  asegurarVideos();
}
// Vídeos de patrocinio 2026/27 (lista del club). [id, patrocinador, nº vídeos, ya hechos, nota]
const GRUPO_VIDEOS = "Vídeos patrocinio 26/27";
const VIDEOS_2627 = [
  ["csc", "CSC Coruña Sport Centre", 2, 1, "Uno ya realizado por Kiko."],
  ["culuca", "Obrador Culuca", 1, 0, ""],
  ["savisu", "Savisu Soluciones", 3, 0, "Grada Solidaria."],
  ["marineda", "Marineda City", 1, 0, ""],
  ["longomatch", "Longomatch", 0, 0, "EXENTO"],
  ["llaves", "Llaves Unión", 1, 0, ""],
  ["kia", "Kia Corgal", 1, 0, ""],
  ["dorirocha", "Frutería Dori Rocha", 0, 0, "EXENTO"],
  ["226ers", "226ERS", 0, 0, "EXENTO"],
  ["empanada", "Empanada Viajera", 2, 0, ""],
  ["dntl", "DNTL Chao", 2, 0, ""],
  ["bonilla", "Bonilla a la Vista", 1, 0, ""],
  ["aldeade", "Aldeade", 2, 0, ""],
  ["laparda", "La Parda", 2, 0, ""],
];
// Crea una vez los patrocinadores (Contactos) y una tarea por patrocinador con un paso por vídeo.
function asegurarVideos() {
  if (D.contactos.some((c) => c.id.startsWith("pat2627-")) || D.tareas.some((t) => t.grupo === GRUPO_VIDEOS)) return;
  const ahora = new Date().toISOString(); const ops = [];
  for (const [id, nombre, n, hechos, nota] of VIDEOS_2627) {
    const exento = nota === "EXENTO";
    ops.push({ op: "set", col: "contactos", id: `pat2627-${id}`, data: { nombre, empresa: nombre, tipo: "Patrocinador", estado: "cerrado", notas: exento ? "Exento de vídeo de patrocinio en la temporada 2026/27." : `Vídeos de patrocinio 2026/27: ${n}.${nota ? " " + nota : ""}`, creado: ahora } });
    if (exento) continue;
    ops.push({ op: "set", col: "tareas", id: `vid2627-${id}`, data: {
      titulo: `🎬 Vídeo${n > 1 ? "s" : ""} patrocinio · ${nombre}`, grupo: GRUPO_VIDEOS, contactoId: `pat2627-${id}`,
      estado: hechos >= n ? "hecho" : hechos ? "curso" : "pendiente", asignados: [], prioridad: "normal",
      descripcion: `Grabar ${n} vídeo${n > 1 ? "s" : ""} para **${nombre}** (patrocinio temporada 2026/27).${nota ? `\n\n${nota}` : ""}`,
      checklist: Array.from({ length: n }, (_, i) => ({ t: `Vídeo ${i + 1}${i < hechos ? " (hecho por Kiko)" : ""}`, ok: i < hechos })),
      creado: ahora,
    } });
  }
  escribir(ops);
}
// Si aún no hay partidos de una competición, carga su calendario 2026/27 una vez.
function asegurarCalendarios() {
  const ops = [];
  for (const [comp, lista, pref] of [["OK Liga", OKLIGA_2627, "okliga2627-j"], ["Champions", CHAMPIONS_2627, "champions2627-j"]]) {
    if (D.partidos.some((p) => p.competicion === comp)) continue;
    lista.forEach((x, i) => ops.push({ op: "set", col: "partidos", id: `${pref}${i + 1}`, data: { ...x, creado: new Date().toISOString() } }));
  }
  if (ops.length) escribir(ops);
}
// Aplica cambios en local al instante y los manda a Netlify.
async function escribir(lista) {
  for (const w of lista) {
    const arr = D[w.col]; const i = arr.findIndex((x) => x.id === w.id);
    if (w.op === "delete") { if (i >= 0) arr.splice(i, 1); }
    else if (w.op === "set") { const doc = { ...w.data, id: w.id }; i >= 0 ? (arr[i] = doc) : arr.push(doc); }
    else if (w.op === "update") { i >= 0 ? Object.assign(arr[i], w.data) : arr.push({ ...w.data, id: w.id }); }
  }
  try {
    const r = await api("/api/escribir", { method: "POST", body: JSON.stringify({ escrituras: lista }) });
    if (!r.ok) throw new Error();
    marcarGuardado();
  } catch (e) { if (e.message !== "clave") toast("No se pudo guardar. Revisa la conexión."); }
}
const guardar = (col, id, data) => escribir([{ op: "update", col, id, data: { ...data, editado: new Date().toISOString() } }]);
const crear = (col, data) => { const id = uid(); escribir([{ op: "set", col, id, data: { ...data, creado: new Date().toISOString(), creadoPor: yoId } }]); return id; };
const borrar = (col, id) => escribir([{ op: "delete", col, id }]);
function marcarGuardado() { const g = $("#guardado"); if (g) { g.textContent = "Guardado ✓"; clearTimeout(marcarGuardado._t); marcarGuardado._t = setTimeout(() => (g.textContent = ""), 1500); } }

// ---------- eventos unificados (calendario) ----------
const TIPOS = { partido: "Partidos", entreno: "Entrenos", tarea: "Trabajos", seguimiento: "Seguimientos" };
function eventos() {
  const ev = [];
  for (const p of D.partidos) if (p.fecha) ev.push({ tipo: "partido", id: p.id, fecha: p.fecha, titulo: vsTxt(p), sub: [p.competicion, p.casa ? "Casa" : "Fuera", p.lugar].filter(Boolean).join(" · "), href: `#/partido/${p.id}`, mio: true });
  for (const e of D.entrenos) if (e.fecha) ev.push({ tipo: "entreno", id: e.id, fecha: e.fecha, titulo: "Entreno" + (e.titulo ? ` · ${e.titulo}` : ""), sub: e.lugar || "", accion: () => formEntreno(e), mio: true });
  for (const t of D.tareas) if (t.fecha) ev.push({ tipo: "tarea", id: t.id, fecha: t.fecha, titulo: t.titulo || "Sin título", sub: (t.asignados || []).map((a) => persona(a)?.nombre).filter(Boolean).join(", "), href: `#/tarea/${t.id}`, hecho: t.estado === "hecho", mio: (t.asignados || []).includes(yoId), avs: t.asignados });
  for (const c of D.contactos) if (c.fechaSeguimiento) ev.push({ tipo: "seguimiento", id: c.id, fecha: c.fechaSeguimiento, titulo: `Seguimiento · ${c.nombre}`, sub: c.proximoPaso || c.empresa || "", accion: () => formContacto(c), mio: c.responsable === yoId });
  return ev.sort((a, b) => a.fecha.localeCompare(b.fecha));
}
function evHTML(e) {
  return `<${e.href ? `a href="${e.href}"` : `button type="button" data-ev="${e.tipo}:${e.id}" style="width:100%;text-align:left;font:inherit;cursor:pointer"`} class="ev t-${e.tipo}${e.hecho ? " hecho" : ""}">
    <span class="hora">${hora(e.fecha) || "día"}</span>
    <span><span class="tit">${esc(e.titulo)}</span>${e.sub ? `<br><span class="sub">${esc(e.sub)}</span>` : ""}</span>
    <span class="row"><span class="dot"></span></span></${e.href ? "a" : "button"}>`;
}
function enganchaEventos(el, lista) {
  $$("[data-ev]", el).forEach((b) => b.addEventListener("click", () => { const [t, id] = b.dataset.ev.split(":"); lista.find((x) => x.tipo === t && x.id === id)?.accion?.(); }));
}
function agendaHTML(lista, { vacia = "Nada por aquí." } = {}) {
  if (!lista.length) return `<div class="vacio">${vacia}</div>`;
  let html = "", dia = ""; const h = hoyStr();
  for (const e of lista) { const d = e.fecha.slice(0, 10); if (d !== dia) { dia = d; html += `<div class="ag-dia${d === h ? " hoy" : ""}">${fechaLarga(d)}</div>`; } html += evHTML(e); }
  return `<div class="agenda">${html}</div>`;
}

// ---------- router ----------
const app = $("#app");
let limpiar = null; // función de limpieza de la vista actual
function ruta() { const h = location.hash.replace(/^#\/?/, "") || "inicio"; const [r, id] = h.split("/"); return { r, id }; }
function titulo(t) { $("#topTit").textContent = t || ""; }

let hayCambios = null; // si hay un editor abierto: función que dice si tiene cambios sin guardar
let hashActual = location.hash || "#/inicio", rutaAnterior = "";
// Vuelve a la página de la que se venía (o a la indicada si no hay).
function volver(porDefecto = "#/inicio") {
  const destino = rutaAnterior && !/\/nueva$/.test(rutaAnterior) && rutaAnterior !== location.hash ? rutaAnterior : porDefecto;
  location.hash = destino;
}

async function render() {
  hayCambios = null;
  if (limpiar) { limpiar(); limpiar = null; }
  $("#nav").hidden = true; $("#btnYo").hidden = true;
  if (!clave) return vistaLogin();
  if (!D._cargado) {
    try { await cargar(); D._cargado = true; } catch (e) { if (e.message !== "clave") app.innerHTML = `<div class="aviso">No se pudieron cargar los datos. <button class="btn sm" onclick="location.reload()">Reintentar</button></div>`; return; }
  }
  if (!yo()) return vistaQuienEres();
  $("#nav").hidden = false;
  const b = $("#btnYo"); b.hidden = false; b.textContent = iniciales(yo().nombre); b.style.background = yo().color || "";
  const { r, id } = ruta();
  const base = { tarea: "tareas", idea: "ideas", partido: "mas", partidos: "mas", contactos: "mas", archivos: "mas", equipo: "mas", sincronizar: "mas", instalar: "mas", entrenos: "mas" }[r] || r;
  $$("#nav a").forEach((a) => (a.dataset.r === base ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  const V = { inicio: vistaInicio, calendario: vistaCalendario, tareas: vistaTareas, tarea: vistaTarea, ideas: vistaIdeas, idea: vistaIdea, mas: vistaMas, partidos: vistaPartidos, partido: vistaPartido, contactos: vistaContactos, archivos: vistaArchivos, equipo: vistaEquipo, sincronizar: vistaSincronizar, instalar: vistaInstalar, entrenos: vistaEntrenos };
  (V[r] || vistaInicio)(id);
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", () => {
  // Si se sale de un editor con cambios sin guardar, se pregunta antes.
  if (hayCambios && hayCambios() && !confirm("Tienes cambios sin guardar. ¿Salir sin guardar?")) { history.replaceState(null, "", hashActual); return; }
  rutaAnterior = hashActual; hashActual = location.hash || "#/inicio";
  render();
});
window.addEventListener("beforeunload", (e) => { if (hayCambios && hayCambios()) { e.preventDefault(); e.returnValue = ""; } });
$("#btnYo").addEventListener("click", () => (location.hash = "#/mas"));

// ---------- acceso ----------
function vistaLogin() {
  titulo("");
  app.innerHTML = `<form class="login" id="fLogin">
    <img src="/icon-192.png" alt="">
    <h1>Redes HC Liceo</h1>
    <p class="muted">Calendario, tareas, ideas y contactos del equipo de redes.</p>
    <input class="inp" type="password" id="kIn" placeholder="Clave del equipo" autocomplete="current-password" required>
    <button class="btn pri full">Entrar</button>
  </form>`;
  $("#fLogin").addEventListener("submit", async (e) => {
    e.preventDefault(); clave = $("#kIn").value.trim(); ls.set("rl-clave", clave);
    try { await cargar(); D._cargado = true; render(); } catch { toast("Clave incorrecta"); }
  });
}
// El equipo de redes: se crea solo la primera vez (ids fijos, así no se duplica).
const EQUIPO_BASE = [
  { id: "kiko", nombre: "Kiko", color: "#ACD4B7" },
  { id: "adri", nombre: "Adri", color: "#8EC5FF" },
  { id: "gonga", nombre: "Gonga", color: "#F3C66E" },
];
function asegurarEquipo() {
  const faltan = EQUIPO_BASE.filter((b) => !D.personas.some((p) => p.id === b.id || (p.nombre || "").trim().toLowerCase() === b.nombre.toLowerCase()));
  if (faltan.length) escribir(faltan.map((b) => ({ op: "set", col: "personas", id: b.id, data: { nombre: b.nombre, color: b.color, calToken: uid(24), creado: new Date().toISOString() } })));
}
function vistaQuienEres() {
  titulo("");
  app.innerHTML = `<div class="login" style="max-width:560px">
    <h1>¿Quién eres?</h1>
    <p class="muted">Así sabremos qué tareas son tuyas y te prepararemos tu calendario.</p>
    <div class="personas-ini">${D.personas.map((p) => `<button data-p="${p.id}">${av(p)}${esc(p.nombre)}</button>`).join("")}</div>
    <details class="small muted"><summary>No estoy en la lista</summary>
    <form id="fNueva" class="row" style="justify-content:center;margin-top:10px"><input class="inp" id="nNom" placeholder="Mi nombre" style="flex:1" required><button class="btn pri">Añadirme</button></form></details>
  </div>`;
  $$("[data-p]").forEach((b) => b.addEventListener("click", () => { yoId = b.dataset.p; ls.set("rl-yo", yoId); render(); }));
  $("#fNueva").addEventListener("submit", (e) => {
    e.preventDefault(); const nombre = $("#nNom").value.trim(); if (!nombre) return;
    yoId = crear("personas", { nombre, color: COLORES[D.personas.length % COLORES.length], calToken: uid(24) });
    ls.set("rl-yo", yoId); render();
  });
}

// ---------- INICIO ----------
// ---------- INICIO: calendario de los próximos días + próximas tareas ----------
const inicioEstado = Object.assign({ quien: "mias" }, ls.get("rl-inicio", {}));
function filtroPersonaTareas(ts, quien) {
  if (quien === "mias") return ts.filter((t) => (t.asignados || []).includes(yoId));
  if (quien === "todas") return ts;
  if (quien === "compartidas") return ts.filter((t) => (t.asignados || []).length > 1);
  if (quien === "sin") return ts.filter((t) => !(t.asignados || []).length);
  if (quien === "videos") return ts.filter((t) => t.grupo === GRUPO_VIDEOS);
  return ts.filter((t) => (t.asignados || []).includes(quien));
}
function chipsPersonas(sel, extra = []) {
  const otros = D.personas.filter((p) => p.id !== yoId);
  return [["mias", "Mías"], ...otros.map((p) => [p.id, p.nombre.split(" ")[0]]), ["compartidas", "🤝 Compartidas"], ["todas", "👥 Todas"], ...extra]
    .map(([k, v]) => `<button class="chip" data-quien="${esc(k)}" aria-pressed="${sel === k}">${k === "mias" ? av(yo()) : persona(k) ? av(persona(k)) : ""}${esc(v)}</button>`).join("");
}
function vistaInicio() {
  titulo("");
  const ahora = new Date(); const h = hoyStr();
  if (!inicioEstado.dia || inicioEstado.dia < h) inicioEstado.dia = h;
  const saludo = ahora.getHours() < 13 ? "Buenos días" : ahora.getHours() < 21 ? "Buenas tardes" : "Buenas noches";
  const instalada = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const evs = eventos().filter((e) => !(e.tipo === "tarea" && e.hecho));
  const porDia = {}; for (const e of evs) (porDia[e.fecha.slice(0, 10)] ||= []).push(e);
  const proximo = D.partidos.filter((p) => p.fecha && aFecha(p.fecha) > new Date(ahora - 3 * 36e5)).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];

  const pinta = () => {
    let tira = "";
    for (let i = 0; i < 21; i++) {
      const s = sumarDias(h, i); const d = aFecha(s); const lista = porDia[s] || []; const pa = lista.find((e) => e.tipo === "partido");
      tira += `<button class="tdia${s === inicioEstado.dia ? " sel" : ""}${s === h ? " hoy" : ""}" data-dia="${s}">
        <span class="ds">${i === 0 ? "hoy" : DSEM[d.getDay()]}</span><b>${d.getDate()}</b>
        <span class="dots">${pa ? `<span class="dot t-partido gordo"></span>` : ""}${lista.filter((e) => e.tipo !== "partido").slice(0, 4).map((e) => `<span class="dot t-${e.tipo}"></span>`).join("")}</span></button>`;
    }
    const delDia = porDia[inicioEstado.dia] || [];
    const ts = filtroPersonaTareas(D.tareas.filter((t) => t.estado !== "hecho"), inicioEstado.quien)
      .sort((a, b) => (a.fecha || "9999").localeCompare(b.fecha || "9999") || (b.prioridad === "alta") - (a.prioridad === "alta"));
    app.innerHTML = `
      <p class="eyebrow">${esc(fechaLarga(h))}</p><h1>${saludo}, ${esc(yo().nombre.split(" ")[0])}</h1>
      ${!instalada && /iPhone|iPad/.test(navigator.userAgent) ? `<a class="aviso row" href="#/instalar" style="margin-top:12px;text-decoration:none">📲 <span>Añádela a tu pantalla de inicio</span></a>` : ""}
      <div class="sec">
        <div class="between"><h2>Calendario</h2><a class="btn sm ghost" href="#/calendario">Ver mes ›</a></div>
        <div class="tira" id="tira">${tira}</div>
        <div class="between" style="margin:12px 0 8px"><h3>${esc(fechaLarga(inicioEstado.dia))}</h3><button class="btn sm" id="anadirDia">+ Añadir</button></div>
        ${delDia.length ? `<div class="agenda">${delDia.map(evHTML).join("")}</div>` : `<div class="vacio">Nada este día.</div>`}
      </div>
      <div class="sec">
        <div class="between"><h2>Próximas tareas</h2><button class="btn sm pri" id="nuevaT">+ Tarea</button></div>
        <div class="chips">${chipsPersonas(inicioEstado.quien)}</div>
        <div class="stack" style="margin-top:10px">${ts.slice(0, 10).map(tareaHTML).join("") || `<div class="vacio">No hay tareas pendientes aquí. 🎉</div>`}</div>
        ${ts.length > 10 ? `<a class="btn sm ghost full" href="#/tareas" style="margin-top:8px">Ver las ${ts.length} ›</a>` : ""}
      </div>
      <div class="sec">
        <div class="between"><h2>Próximo partido</h2><a class="btn sm ghost" href="#/partidos">Todos ›</a></div>
        ${proximo ? partidoCard(proximo, true) : `<div class="vacio">No hay partidos próximos. <a href="#/partidos">Añádelos</a>.</div>`}
      </div>`;
    $$("[data-dia]").forEach((b) => b.addEventListener("click", () => { inicioEstado.dia = b.dataset.dia; const x = $("#tira").scrollLeft; pinta(); $("#tira").scrollLeft = x; }));
    $$("[data-quien]").forEach((b) => b.addEventListener("click", () => { inicioEstado.quien = b.dataset.quien; ls.set("rl-inicio", { quien: inicioEstado.quien }); const y = scrollY; pinta(); scrollTo(0, y); }));
    $("#anadirDia").addEventListener("click", () => menuAnadir(inicioEstado.dia));
    $("#nuevaT").addEventListener("click", () => nuevaTarea({ asignados: persona(inicioEstado.quien) ? [inicioEstado.quien] : [yoId] }));
    enganchaTareas(app); enganchaEventos(app, delDia);
  };
  pinta();
}
function partidoCard(p, destacado) {
  const nT = D.tareas.filter((t) => t.partidoId === p.id); const hechas = nT.filter((t) => t.estado === "hecho").length;
  return `<a class="card${destacado ? " prox" : ""}" href="#/partido/${p.id}">
    <div class="row"><span class="badge ${p.casa ? "casa" : "fuera"}">${p.casa ? "Casa" : "Fuera"}</span>${p.competicion ? `<span class="badge comp">${esc(p.competicion)}</span>` : ""}${p.jornada ? `<span class="muted small">${esc(p.jornada)}</span>` : ""}</div>
    <div class="vs">${esc(vsTxt(p))}</div>
    <div class="meta"><span>📅 ${esc(fechaCorta(p.fecha) || "Fecha por confirmar")}</span>${p.lugar ? `<span>📍 ${esc(p.lugar)}</span>` : ""}${p.tv ? `<span>📺 ${esc(p.tv)}</span>` : ""}${p.resultado ? `<b>${esc(p.resultado)}</b>` : ""}</div>
    ${destacado ? `<div class="between" style="margin-top:8px"><span class="cuenta">${cuentaAtras(p.fecha)}</span>${nT.length ? `<span class="muted small">${hechas}/${nT.length} tareas hechas</span>` : ""}</div>` : ""}
  </a>`;
}

// ---------- CALENDARIO ----------
const calEstado = Object.assign({ modo: "mes", filtros: ["partido", "entreno", "tarea", "seguimiento"], soloMias: false }, ls.get("rl-cal", {}));
function vistaCalendario() {
  titulo("Calendario");
  calEstado.mes ||= hoyStr().slice(0, 7); calEstado.sel ||= hoyStr();
  const guardaEstado = () => ls.set("rl-cal", { modo: calEstado.modo, filtros: calEstado.filtros, soloMias: calEstado.soloMias });
  const pinta = () => {
    const todos = eventos().filter((e) => calEstado.filtros.includes(e.tipo) && (!calEstado.soloMias || e.mio || e.tipo === "partido"));
    let cuerpo = "";
    if (calEstado.modo === "mes") {
      const [y, m] = calEstado.mes.split("-").map(Number);
      const primero = new Date(y, m - 1, 1); const ini = new Date(primero); ini.setDate(1 - ((primero.getDay() + 6) % 7));
      const porDia = {}; for (const e of todos) (porDia[e.fecha.slice(0, 10)] ||= []).push(e);
      let celdas = ["L", "M", "X", "J", "V", "S", "D"].map((d) => `<div class="dsem">${d}</div>`).join("");
      for (let i = 0; i < 42; i++) {
        const d = new Date(ini); d.setDate(ini.getDate() + i); const s = diaStr(d); const evs = porDia[s] || [];
        if (i >= 35 && d.getMonth() !== m - 1) break;
        const pa = evs.find((e) => e.tipo === "partido");
        celdas += `<button class="dia${d.getMonth() !== m - 1 ? " fuera" : ""}${s === hoyStr() ? " hoy" : ""}${s === calEstado.sel ? " sel" : ""}" data-d="${s}">
          <b>${d.getDate()}</b>${pa ? `<span class="escu">${esc(partido(pa.id)?.casa ? "🏠" : "✈️")}${esc((partido(pa.id)?.rival || "").slice(0, 8))}</span>` : ""}
          <span class="dots">${evs.filter((e) => e.tipo !== "partido").slice(0, 6).map((e) => `<span class="dot t-${e.tipo}"></span>`).join("")}</span></button>`;
      }
      const delDia = porDia[calEstado.sel] || [];
      cuerpo = `<div class="mes-cab"><button class="btn sm" data-mes="-1" aria-label="Mes anterior">‹</button><h2>${MESES[m - 1]} ${y}</h2><button class="btn sm" data-mes="1" aria-label="Mes siguiente">›</button></div>
        <div class="mes">${celdas}</div>
        <div class="sec" style="margin-top:16px"><div class="between"><h3>${fechaLarga(calEstado.sel)}</h3><button class="btn sm" data-hoy>Hoy</button></div>
        ${delDia.length ? `<div class="agenda" style="margin-top:8px">${delDia.map(evHTML).join("")}</div>` : `<div class="vacio" style="margin-top:8px">Nada este día.</div>`}</div>`;
    } else {
      const desde = sumarDias(hoyStr(), -1);
      cuerpo = agendaHTML(todos.filter((e) => e.fecha.slice(0, 10) >= desde).slice(0, 150), { vacia: "No hay nada próximo con estos filtros." });
    }
    app.innerHTML = `
      <div class="between"><div class="seg"><button data-modo="mes" aria-pressed="${calEstado.modo === "mes"}">Mes</button><button data-modo="lista" aria-pressed="${calEstado.modo === "lista"}">Lista</button></div>
      <a class="btn sm" href="#/sincronizar">📲 En mi calendario</a></div>
      <div class="chips" style="margin-top:12px">
        ${Object.entries(TIPOS).map(([k, v]) => `<button class="chip t-${k}" data-f="${k}" aria-pressed="${calEstado.filtros.includes(k)}"><i class="dot"></i>${v}</button>`).join("")}
        <button class="chip" data-mias aria-pressed="${calEstado.soloMias}">👤 Solo lo mío</button>
      </div>
      ${cuerpo}
      <div style="height:72px"></div>
      <button class="fab" id="fab" aria-label="Añadir">+</button>`;
    $$("[data-modo]").forEach((b) => b.addEventListener("click", () => { calEstado.modo = b.dataset.modo; guardaEstado(); pinta(); }));
    $$("[data-f]").forEach((b) => b.addEventListener("click", () => { const f = b.dataset.f; calEstado.filtros = calEstado.filtros.includes(f) ? calEstado.filtros.filter((x) => x !== f) : [...calEstado.filtros, f]; guardaEstado(); pinta(); }));
    $("[data-mias]").addEventListener("click", () => { calEstado.soloMias = !calEstado.soloMias; guardaEstado(); pinta(); });
    $$("[data-mes]").forEach((b) => b.addEventListener("click", () => { const [y, m] = calEstado.mes.split("-").map(Number); const d = new Date(y, m - 1 + Number(b.dataset.mes), 1); calEstado.mes = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; pinta(); }));
    $$("[data-d]").forEach((b) => b.addEventListener("click", () => { calEstado.sel = b.dataset.d; if (b.dataset.d.slice(0, 7) !== calEstado.mes) calEstado.mes = b.dataset.d.slice(0, 7); pinta(); }));
    $("[data-hoy]")?.addEventListener("click", () => { calEstado.sel = hoyStr(); calEstado.mes = hoyStr().slice(0, 7); pinta(); });
    enganchaEventos(app, todos);
    $("#fab").addEventListener("click", () => menuAnadir(calEstado.modo === "mes" ? calEstado.sel : hoyStr()));
  };
  pinta();
  calEstado._repinta = pinta;
}
function menuAnadir(dia) {
  abrirModal(`<h2>Añadir al calendario</h2><div class="menu">
    <button data-a="tarea"><span class="ico t-tarea">✅</span><span>Trabajo / tarea<small>Con fecha y quién se encarga</small></span></button>
    <button data-a="partido"><span class="ico t-partido">🏑</span><span>Partido<small>OK Liga, Copa del Rey, Champions…</small></span></button>
    <button data-a="entreno"><span class="ico t-entreno">⏱️</span><span>Entreno<small>Uno o varios recurrentes</small></span></button>
  </div><button class="btn ghost" data-cerrar>Cancelar</button>`, (m) => {
    $("[data-a=tarea]", m).addEventListener("click", () => { cerrarModal(); nuevaTarea({ fecha: dia }); });
    $("[data-a=partido]", m).addEventListener("click", () => formPartido({ fecha: dia + "T18:00", casa: true, competicion: "OK Liga" }));
    $("[data-a=entreno]", m).addEventListener("click", () => formEntreno({ fecha: dia + "T20:00", duracion: 90 }));
  });
}

// ---------- TAREAS ----------
const ESTADOS_T = { pendiente: "Pendiente", curso: "En curso", hecho: "Hecho" };
const tareaEstado = Object.assign({ quien: "mias" }, ls.get("rl-tareas", {}));
function tareaHTML(t) {
  const tarde = t.fecha && t.estado !== "hecho" && t.fecha.slice(0, 10) < hoyStr();
  const pa = t.partidoId && partido(t.partidoId);
  const ck = (t.checklist || []); const ckH = ck.filter((c) => c.ok).length;
  return `<div class="tarea ${t.estado === "hecho" ? "hecho" : t.estado === "curso" ? "curso" : ""}">
    <button class="check" data-check="${t.id}" aria-label="Cambiar estado">✓</button>
    <a href="#/tarea/${t.id}"><span class="tt">${esc(t.titulo || "Sin título")}</span>
    <span class="meta">${t.estado === "curso" ? `<span class="lbl curso">En curso</span>` : ""}${t.prioridad === "alta" ? `<span class="lbl alta">Alta</span>` : ""}${t.fecha ? `<span class="${tarde ? "lbl tarde" : ""}">📅 ${esc(fechaCorta(t.fecha))}</span>` : ""}${pa ? `<span>🏑 ${esc(pa.rival)}</span>` : ""}${ck.length ? `<span>☑ ${ckH}/${ck.length}</span>` : ""}${avs(t.asignados)}</span></a>
  </div>`;
}
function enganchaTareas(el) {
  $$("[data-check]", el).forEach((b) => b.addEventListener("click", () => {
    const t = D.tareas.find((x) => x.id === b.dataset.check); if (!t) return;
    const sig = t.estado === "hecho" ? "pendiente" : "hecho";
    guardar("tareas", t.id, { estado: sig, ...(sig === "hecho" ? { hechoPor: yoId, hechoEn: new Date().toISOString() } : {}) });
    if (sig === "hecho") toast("¡Hecho! ✓");
    render();
  }));
}
function progresoVideos() {
  const ts = D.tareas.filter((t) => t.grupo === GRUPO_VIDEOS);
  const total = ts.reduce((n, t) => n + (t.checklist || []).length, 0);
  const hechos = ts.reduce((n, t) => n + (t.checklist || []).filter((c) => c.ok).length, 0);
  const pct = total ? Math.round((hechos / total) * 100) : 0;
  return `<div class="card" style="margin-top:12px"><div class="between"><b>🎬 Vídeos grabados</b><span class="cuenta">${hechos} de ${total}</span></div>
    <div style="height:8px;border-radius:4px;background:var(--line);overflow:hidden;margin-top:8px"><i style="display:block;height:100%;width:${pct}%;background:var(--done)"></i></div>
    <p class="muted small" style="margin:8px 0 0">Marca cada vídeo en el checklist de su tarea. Exentos: Longomatch, Frutería Dori Rocha y 226ERS.</p></div>`;
}
function vistaTareas() {
  titulo("Tareas");
  const pinta = () => {
    const ts = filtroPersonaTareas(D.tareas.slice(), tareaEstado.quien);
    const orden = (a, b) => (a.fecha || "9999").localeCompare(b.fecha || "9999") || (b.prioridad === "alta") - (a.prioridad === "alta");
    const grupo = (k, lista, max) => lista.length ? `<div class="grupo-cab">${ESTADOS_T[k]} <span>· ${lista.length}</span></div><div class="stack">${lista.slice(0, max).map(tareaHTML).join("")}</div>` : "";
    const hechas = ts.filter((t) => t.estado === "hecho").sort((a, b) => (b.hechoEn || b.editado || "").localeCompare(a.hechoEn || a.editado || ""));
    app.innerHTML = `
      <div class="between"><h1>Tareas</h1><button class="btn pri sm" id="nueva">+ Nueva</button></div>
      <div class="chips" style="margin-top:12px">${chipsPersonas(tareaEstado.quien, [["videos", "🎬 Vídeos patrocinio"], ["sin", "Sin asignar"]])}</div>
      ${tareaEstado.quien === "videos" ? progresoVideos() : ""}
      ${grupo("curso", ts.filter((t) => t.estado === "curso").sort(orden), 999)}
      ${grupo("pendiente", ts.filter((t) => (t.estado || "pendiente") === "pendiente").sort(orden), 999)}
      ${grupo("hecho", hechas, 15)}
      ${ts.length ? "" : `<div class="vacio" style="margin-top:16px">No hay tareas aquí.</div>`}`;
    $$("[data-quien]").forEach((b) => b.addEventListener("click", () => { tareaEstado.quien = b.dataset.quien; ls.set("rl-tareas", tareaEstado); pinta(); }));
    $("#nueva").addEventListener("click", () => nuevaTarea(persona(tareaEstado.quien) ? { asignados: [tareaEstado.quien] } : {}));
    enganchaTareas(app);
  };
  pinta();
}

// Editor de tarea o idea. Se trabaja sobre un borrador: nada se guarda hasta pulsar «Guardar».
let nuevoBorrador = {}; // valores iniciales para la próxima tarea/idea nueva
function nuevaTarea(def = {}) { nuevoBorrador.tareas = { estado: "pendiente", asignados: [yoId], prioridad: "normal", ...def }; location.hash = "#/tarea/nueva"; }
function nuevaIdea(def = {}) { nuevoBorrador.ideas = { estado: "idea", autor: yoId, ...def }; location.hash = "#/idea/nueva"; }

function selPersonas(nombre, sel = []) {
  return `<div class="pick">${D.personas.map((p) => `<label><input type="checkbox" name="${nombre}" value="${p.id}" ${sel.includes(p.id) ? "checked" : ""}>${av(p)} ${esc(p.nombre.split(" ")[0])}</label>`).join("")}</div>`;
}
function opcionesPartido(sel) {
  const ps = D.partidos.slice().sort((a, b) => (a.fecha || "9999").localeCompare(b.fecha || "9999"));
  return `<option value="">Ninguno</option>` + ps.map((p) => `<option value="${p.id}" ${p.id === sel ? "selected" : ""}>${esc(fechaCorta(p.fecha).split(" · ")[0] || "Sin fecha")} · ${esc(vsTxt(p))}</option>`).join("");
}
// Día + hora con caja visible y texto de ayuda cuando están vacíos.
function campoFechaHora(valor = "") {
  return `<div class="dos">
    <label class="f">Día<span class="fh"><input class="inp" type="date" data-fd value="${esc((valor || "").slice(0, 10))}"><span class="ph">Elegir día</span></span></label>
    <label class="f">Hora<span class="fh"><input class="inp" type="time" data-fh value="${esc(hora(valor))}"><span class="ph">Opcional</span></span></label>
  </div>`;
}
const leeFecha = (el) => { const d = $("[data-fd]", el).value; const h = $("[data-fh]", el).value; return d ? (h ? `${d}T${h}` : d) : ""; };
// Marca los campos de fecha/hora rellenos para ocultar su texto de ayuda.
function prepararFechas(root) {
  $$(".fh input", root).forEach((i) => {
    const marca = () => i.parentElement.classList.toggle("lleno", !!i.value);
    marca(); i.addEventListener("input", marca); i.addEventListener("change", marca);
  });
}

function vistaTarea(id) { editorPagina("tareas", id); }
function vistaIdea(id) { editorPagina("ideas", id); }
function editorPagina(col, id) {
  const esTarea = col === "tareas";
  const esNuevo = id === "nueva";
  const original = esNuevo ? (nuevoBorrador[col] || (esTarea ? { estado: "pendiente", asignados: [yoId] } : { estado: "idea", autor: yoId })) : D[col].find((x) => x.id === id);
  if (!original) { app.innerHTML = `<div class="vacio">No existe (o se ha borrado). <a href="#/${col}">Volver</a></div>`; return; }
  delete nuevoBorrador[col];
  const b = JSON.parse(JSON.stringify(original)); // borrador
  b.checklist = b.checklist || [];
  const campoTexto = esTarea ? "descripcion" : "cuerpo";
  const nombre = esTarea ? "tarea" : "idea";
  const REDES = ["Instagram", "TikTok", "X", "YouTube", "Facebook", "Web", "WhatsApp"];
  const EST_I = { idea: "💡 Idea", desarrollo: "🛠️ En desarrollo", aprobada: "👍 Aprobada", publicada: "✅ Publicada", descartada: "🗑️ Descartada" };
  titulo(esNuevo ? `Nueva ${nombre}` : esTarea ? "Tarea" : "Idea");

  app.innerHTML = `<form class="pagina editor" id="fEd" novalidate>
    <h1>${esNuevo ? `Nueva ${nombre}` : `Editar ${nombre}`}</h1>
    <label class="f">Título<input class="inp inp-grande" id="tit" value="${esc(b.titulo || "")}" placeholder="${esTarea ? "¿Qué hay que hacer?" : "¿Cuál es la idea?"}" autocomplete="off"></label>
    ${esTarea ? `
      <div class="f"><span>¿Quién se encarga?</span>${selPersonas("asig", b.asignados || [])}</div>
      <div class="f"><span>¿Para cuándo?</span><div id="pFecha">${campoFechaHora(b.fecha || "")}</div>
        <button type="button" class="btn sm ghost" id="sinFecha" style="justify-self:start;padding-left:0">✕ Sin fecha</button></div>
      <div class="dos">
        <label class="f">Estado<select class="inp" id="pEstado">${Object.entries(ESTADOS_T).map(([k, v]) => `<option value="${k}" ${(b.estado || "pendiente") === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <label class="f">Prioridad<select class="inp" id="pPrio">${[["baja", "Baja"], ["normal", "Normal"], ["alta", "Alta"]].map(([k, v]) => `<option value="${k}" ${(b.prioridad || "normal") === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      </div>`
    : `
      <div class="dos">
        <label class="f">Estado<select class="inp" id="pEstado">${Object.entries(EST_I).map(([k, v]) => `<option value="${k}" ${(b.estado || "idea") === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <label class="f">De<select class="inp" id="pAutor"><option value="">—</option>${D.personas.map((p) => `<option value="${p.id}" ${p.id === (b.autor || b.creadoPor) ? "selected" : ""}>${esc(p.nombre)}</option>`).join("")}</select></label>
      </div>
      <div class="f"><span>Redes</span><div class="pick">${REDES.map((r) => `<label><input type="checkbox" name="redes" value="${r}" ${(b.redes || []).includes(r) ? "checked" : ""}>${r}</label>`).join("")}</div></div>`}
    <label class="f">Partido relacionado<select class="inp" id="pPartido">${opcionesPartido(b.partidoId)}</select></label>
    <label class="f">${esTarea ? "Explicación" : "Desarrollo"}<textarea class="inp cuerpo" id="cuerpo" placeholder="${esTarea ? "Qué hay que hacer, cómo, material, contactos…" : "Desarrolla la idea: formato, gancho, texto, cuándo publicarla…"}">${esc(b[campoTexto] || "")}</textarea></label>
    ${esTarea ? `<div class="f"><div class="between"><span>Pasos</span><button type="button" class="btn sm" id="ckAdd">+ Añadir paso</button></div><div class="checklist" id="ck"></div></div>` : ""}
    ${!esNuevo ? `<div class="pie" style="margin-top:6px">
      ${!esTarea ? `<button type="button" class="btn sm" id="aTarea">➜ Convertir en tarea</button>` : ""}
      ${b.ideaId && D.ideas.find((i) => i.id === b.ideaId) ? `<a class="btn sm" href="#/idea/${b.ideaId}">💡 Ver idea original</a>` : ""}
      <button type="button" class="btn sm danger" id="borrar">Borrar ${nombre}</button>
    </div>
    <p class="muted small" style="margin:0">${b.creadoPor && persona(b.creadoPor) ? `Creada por ${esc(persona(b.creadoPor).nombre)}` : ""}${b.creado ? ` · ${esc(fechaCorta(b.creado.slice(0, 10)))}` : ""}</p>` : ""}
    <div class="barra-guardar"><div class="wrap"><button type="button" class="btn" id="descartar">Descartar</button><button type="submit" class="btn pri" id="guardar">Guardar</button></div></div>
  </form>`;

  const f = $("#fEd");
  prepararFechas(f);

  // Lee el formulario y devuelve los datos tal como se guardarían.
  const leer = () => {
    const d = { titulo: $("#tit").value.trim(), estado: $("#pEstado").value, partidoId: $("#pPartido").value, [campoTexto]: $("#cuerpo").value };
    if (esTarea) {
      Object.assign(d, { asignados: $$("input[name=asig]:checked", f).map((x) => x.value), fecha: leeFecha($("#pFecha")), prioridad: $("#pPrio").value, checklist: b.checklist.filter((c) => c.t.trim() || c.ok).map((c) => ({ t: c.t.trim(), ok: !!c.ok })) });
    } else {
      Object.assign(d, { autor: $("#pAutor").value, redes: $$("input[name=redes]:checked", f).map((x) => x.value) });
    }
    return d;
  };
  const inicial = JSON.stringify(leer());
  hayCambios = () => JSON.stringify(leer()) !== inicial;

  $("#sinFecha")?.addEventListener("click", () => { $$("#pFecha input").forEach((i) => { i.value = ""; i.dispatchEvent(new Event("input")); }); });
  if (esNuevo) setTimeout(() => $("#tit").focus(), 50);

  // Pasos (checklist): se editan en el borrador.
  if (esTarea) {
    const pintaCk = () => {
      $("#ck").innerHTML = b.checklist.map((c, i) => `<div class="ck ${c.ok ? "ok" : ""}"><input type="checkbox" data-i="${i}" ${c.ok ? "checked" : ""} aria-label="Hecho"><input type="text" class="inp" data-t="${i}" value="${esc(c.t)}" placeholder="Escribe el paso…"><button type="button" class="btn sm ghost" data-x="${i}" aria-label="Quitar paso">✕</button></div>`).join("") || `<p class="muted small" style="margin:4px 0 0">Si la tarea tiene varias partes, añade un paso por cada una.</p>`;
      $$("[data-i]", $("#ck")).forEach((x) => x.addEventListener("change", () => {
        b.checklist[x.dataset.i].ok = x.checked;
        // Estado según los pasos: todos → hecho; alguno → en curso.
        const n = b.checklist.filter((c) => c.ok).length; const sel = $("#pEstado");
        sel.value = n === b.checklist.length ? "hecho" : n ? "curso" : sel.value === "hecho" ? "pendiente" : sel.value;
        pintaCk();
      }));
      $$("[data-t]", $("#ck")).forEach((x) => x.addEventListener("input", () => { b.checklist[x.dataset.t].t = x.value; }));
      $$("[data-x]", $("#ck")).forEach((x) => x.addEventListener("click", () => { b.checklist.splice(x.dataset.x, 1); pintaCk(); }));
    };
    $("#ckAdd").addEventListener("click", () => { b.checklist.push({ t: "", ok: false }); pintaCk(); $$("[data-t]", $("#ck")).pop()?.focus(); });
    pintaCk();
  }

  const salir = () => { hayCambios = null; volver(`#/${col}`); };
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    const d = leer();
    if (!d.titulo) { toast("Ponle un título"); $("#tit").focus(); $("#tit").classList.add("error"); return; }
    if (d.estado === "hecho" && original.estado !== "hecho") Object.assign(d, { hechoPor: yoId, hechoEn: new Date().toISOString() });
    if (esNuevo) crear(col, { ...original, ...d });
    else guardar(col, id, d);
    toast(esNuevo ? `${esTarea ? "Tarea creada" : "Idea creada"} ✓` : "Cambios guardados ✓");
    salir();
  });
  $("#descartar").addEventListener("click", () => {
    if (hayCambios() && !confirm(esNuevo ? `¿Descartar esta ${nombre}?` : "¿Descartar los cambios?")) return;
    salir();
  });
  $("#tit").addEventListener("input", () => $("#tit").classList.remove("error"));

  if (!esNuevo) {
    confirmarBorrado($("#borrar"), () => { borrar(col, id); toast(`${esTarea ? "Tarea" : "Idea"} borrada`); salir(); });
    $("#aTarea")?.addEventListener("click", () => {
      if (hayCambios()) return toast("Guarda primero los cambios de la idea");
      if (original.estado === "idea") guardar("ideas", id, { estado: "aprobada" });
      hayCambios = null;
      nuevaTarea({ titulo: original.titulo || "", descripcion: original.cuerpo || "", partidoId: original.partidoId || "", ideaId: id });
    });
  }
}
function confirmarBorrado(btn, fn) {
  btn.addEventListener("click", () => {
    if (btn.classList.contains("arm")) return fn();
    btn.classList.add("arm"); const txt = btn.textContent; btn.textContent = "¿Seguro? Toca otra vez";
    setTimeout(() => { btn.classList.remove("arm"); btn.textContent = txt; }, 3000);
  });
}

// ---------- IDEAS ----------
const ideaEstado = Object.assign({ f: "activas" }, ls.get("rl-ideas", {}));
function vistaIdeas() {
  titulo("Ideas");
  const pinta = () => {
    let is = D.ideas.slice().sort((a, b) => (b.editado || b.creado || "").localeCompare(a.editado || a.creado || ""));
    if (ideaEstado.f === "activas") is = is.filter((i) => !["publicada", "descartada"].includes(i.estado));
    else if (ideaEstado.f !== "todas") is = is.filter((i) => (i.estado || "idea") === ideaEstado.f);
    const EST = { idea: "Idea", desarrollo: "En desarrollo", aprobada: "Aprobada", publicada: "Publicada", descartada: "Descartada" };
    app.innerHTML = `
      <div class="between"><h1>Ideas</h1><button class="btn pri sm" id="nueva">+ Nueva idea</button></div>
      <p class="muted small" style="margin:6px 0 0">Apunta cualquier idea de contenido y desarróllala. Cuando esté lista, conviértela en tarea.</p>
      <div class="chips" style="margin-top:12px">${[["activas", "Activas"], ["idea", "💡 Ideas"], ["desarrollo", "🛠️ En desarrollo"], ["aprobada", "👍 Aprobadas"], ["publicada", "✅ Publicadas"], ["todas", "Todas"]].map(([k, v]) => `<button class="chip" data-f="${k}" aria-pressed="${ideaEstado.f === k}">${v}</button>`).join("")}</div>
      <div class="stack" style="margin-top:14px">${is.map((i) => {
        const pa = i.partidoId && partido(i.partidoId); const aut = persona(i.autor || i.creadoPor);
        return `<a class="card" href="#/idea/${i.id}"><div class="between"><b>${esc(i.titulo || "Sin título")}</b><span class="estado e-${esc(i.estado || "idea")}">${EST[i.estado || "idea"]}</span></div>
          ${i.cuerpo ? `<p class="muted small" style="margin:6px 0 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(i.cuerpo.replace(/[#*_>`-]/g, "").slice(0, 220))}</p>` : ""}
          <div class="meta" style="margin-top:6px">${(i.redes || []).map((r) => `<span class="lbl">${esc(r)}</span>`).join("")}${pa ? `<span>🏑 ${esc(pa.rival)}</span>` : ""}${aut ? av(aut) : ""}</div></a>`;
      }).join("") || `<div class="vacio">No hay ideas aquí todavía.</div>`}</div>`;
    $$("[data-f]").forEach((b) => b.addEventListener("click", () => { ideaEstado.f = b.dataset.f; ls.set("rl-ideas", ideaEstado); pinta(); }));
    $("#nueva").addEventListener("click", () => nuevaIdea());
  };
  pinta();
}


// ---------- MÁS ----------
function vistaMas() {
  titulo("");
  const tema = document.documentElement.dataset.tema;
  app.innerHTML = `
    <div class="row" style="gap:14px">${av(yo()).replace('class="av"', 'class="av" style="width:52px;height:52px;font-size:18px;border:0;--pc:' + esc(yo().color || "#ACD4B7") + '"')}<div><h1>${esc(yo().nombre)}</h1><button class="btn sm ghost" id="cambiar" style="padding-left:0">No soy yo · cambiar</button></div></div>
    <div class="menu sec">
      <a href="#/partidos"><span class="ico t-partido">🏑</span><span>Partidos<small>Casa y fuera · OK Liga, Copa, Champions</small></span></a>
      <a href="#/entrenos"><span class="ico t-entreno">⏱️</span><span>Entrenos<small>Calendario de entrenamientos</small></span></a>
      <a href="#/contactos"><span class="ico t-seguimiento">🤝</span><span>Contactos y patrocinadores<small>Seguimiento, teléfonos, próximos pasos</small></span></a>
      <a href="#/archivos"><span class="ico">📁</span><span>Archivos<small>Documentos, fotos, dosieres…</small></span></a>
      <a href="#/equipo"><span class="ico">👥</span><span>Equipo<small>${D.personas.length} personas</small></span></a>
    </div>
    <div class="menu sec">
      <a href="#/sincronizar"><span class="ico">📅</span><span>Sincronizar con mi calendario<small>Partidos y tus trabajos en el calendario del iPhone</small></span></a>
      <a href="#/instalar"><span class="ico">📲</span><span>Instalar en el iPhone<small>Acceso directo en la pantalla de inicio</small></span></a>
      <button id="tema"><span class="ico">${tema === "claro" ? "🌙" : "☀️"}</span><span>Tono ${tema === "claro" ? "oscuro" : "claro"}<small>Cambiar los colores de la app</small></span></button>
      <button id="salir"><span class="ico">🚪</span><span>Cerrar sesión<small>Olvidar la clave en este móvil</small></span></button>
    </div>`;
  $("#cambiar").addEventListener("click", () => { ls.del("rl-yo"); yoId = ""; render(); });
  $("#tema").addEventListener("click", () => { const t = tema === "claro" ? "oscuro" : "claro"; document.documentElement.dataset.tema = t; ls.set("rl-tema", t); try { localStorage.setItem("rl-tema", t); } catch {} render(); });
  $("#salir").addEventListener("click", () => { ls.del("rl-clave"); clave = ""; D._cargado = false; render(); });
}

// ---------- PARTIDOS ----------
const COMPETICIONES = ["OK Liga", "Copa del Rey", "Champions", "Supercopa", "Copa Continental", "Intercontinental", "Liga Gallega", "Amistoso", "Otra"];
function vistaPartidos() {
  titulo("Partidos");
  const f = ls.get("rl-partidos", "prox");
  const ahora = new Date(Date.now() - 3 * 36e5);
  let ps = D.partidos.slice().sort((a, b) => (a.fecha || "9999").localeCompare(b.fecha || "9999"));
  ps = f === "prox" ? ps.filter((p) => !p.fecha || aFecha(p.fecha) >= ahora) : f === "jugados" ? ps.filter((p) => p.fecha && aFecha(p.fecha) < ahora).reverse() : ps.filter((p) => p.competicion === f);
  app.innerHTML = `
    <a class="btn sm ghost" href="#/mas">‹ Más</a>
    <div class="between" style="margin-top:6px"><h1>Partidos</h1><span class="row"><button class="btn sm" id="imp">Importar</button><button class="btn pri sm" id="nuevo">+ Partido</button></span></div>
    <div class="chips" style="margin-top:12px">${[["prox", "Próximos"], ["jugados", "Jugados"], ...["OK Liga", "Copa del Rey", "Champions"].map((c) => [c, c])].map(([k, v]) => `<button class="chip" data-f="${k}" aria-pressed="${f === k}">${v}</button>`).join("")}</div>
    <div class="stack" style="margin-top:14px">${ps.map((p) => `<div class="con-editar">${partidoCard(p)}<button class="btn sm editar" data-editar="${p.id}" aria-label="Editar partido">✏️</button></div>`).join("") || `<div class="vacio">No hay partidos aquí. Añádelos uno a uno o impórtalos pegando el calendario.</div>`}</div>`;
  $$("[data-editar]").forEach((x) => x.addEventListener("click", () => formPartido(partido(x.dataset.editar))));
  $$("[data-f]").forEach((b) => b.addEventListener("click", () => { ls.set("rl-partidos", b.dataset.f); render(); }));
  $("#nuevo").addEventListener("click", () => formPartido({ casa: true, competicion: "OK Liga" }));
  $("#imp").addEventListener("click", importarPartidos);
}
function vistaPartido(id) {
  const p = partido(id); if (!p) { app.innerHTML = `<div class="vacio">Partido no encontrado. <a href="#/partidos">Volver</a></div>`; return; }
  titulo(p.rival);
  const ts = D.tareas.filter((t) => t.partidoId === id).sort((a, b) => (a.fecha || "9").localeCompare(b.fecha || "9"));
  const is = D.ideas.filter((i) => i.partidoId === id);
  const mapa = p.lugar ? `https://maps.apple.com/?q=${encodeURIComponent(p.lugar)}` : "";
  app.innerHTML = `
    <a class="btn sm ghost" href="#/partidos">‹ Partidos</a>
    <div class="card prox" style="margin-top:8px">
      <div class="row"><span class="badge ${p.casa ? "casa" : "fuera"}">${p.casa ? "Casa" : "Fuera"}</span>${p.competicion ? `<span class="badge comp">${esc(p.competicion)}</span>` : ""}${p.jornada ? `<span class="muted small">${esc(p.jornada)}</span>` : ""}</div>
      <h1 style="margin:8px 0">${esc(vsTxt(p))}</h1>
      <div class="stack small">
        <span>📅 ${esc(fechaLarga((p.fecha || "").slice(0, 10)))}${hora(p.fecha) ? ` · ${hora(p.fecha)}` : ""}${p.fecha ? ` · <span class="cuenta">${cuentaAtras(p.fecha)}</span>` : ""}</span>
        ${p.lugar ? `<span>📍 <a href="${mapa}" target="_blank" rel="noopener">${esc(p.lugar)}</a></span>` : ""}
        ${p.tv ? `<span>📺 ${esc(p.tv)}</span>` : ""}${p.resultado ? `<span>🏁 Resultado: <b>${esc(p.resultado)}</b></span>` : ""}
        ${p.notas ? `<div class="md">${md(p.notas)}</div>` : ""}
      </div>
      <div class="row" style="margin-top:12px"><button class="btn sm" id="editar">✏️ Editar partido</button></div>
    </div>
    <div class="sec"><div class="between"><h2>Tareas del partido</h2><button class="btn sm" id="nT">+ Tarea</button></div><div class="stack">${ts.map(tareaHTML).join("") || `<div class="vacio">Sin tareas para este partido.</div>`}</div></div>
    <div class="sec"><div class="between"><h2>Ideas</h2><button class="btn sm" id="nI">+ Idea</button></div><div class="stack">${is.map((i) => `<a class="item" href="#/idea/${i.id}"><span class="ico">💡</span><span class="tt">${esc(i.titulo || "Sin título")}</span><span></span></a>`).join("") || `<div class="vacio">Sin ideas todavía.</div>`}</div></div>`;
  enganchaTareas(app);
  $("#editar").addEventListener("click", () => formPartido(p));
  $("#nT").addEventListener("click", () => nuevaTarea({ partidoId: id, fecha: (p.fecha || "").slice(0, 10) }));
  $("#nI").addEventListener("click", () => nuevaIdea({ partidoId: id }));
}

// formulario genérico
function formulario({ titulo: t, campos, datos = {}, onGuardar, onBorrar, extra = "" }) {
  const campo = (c) => {
    const v = datos[c.k] ?? c.def ?? "";
    if (c.t === "fecha") return `<div class="f" style="display:grid;gap:5px;font-weight:600;font-size:14px">${c.l}<div class="dos">
      <span class="fh"><input class="inp" type="date" name="${c.k}__d" value="${esc(String(v).slice(0, 10))}" ${c.req ? "required" : ""} aria-label="Día"><span class="ph">Elegir día</span></span>
      <span class="fh"><input class="inp" type="time" name="${c.k}__h" value="${esc(hora(v))}" aria-label="Hora"><span class="ph">Hora</span></span></div></div>`;
    if (c.t === "textarea") return `<label class="f">${c.l}<textarea class="inp" name="${c.k}" placeholder="${esc(c.ph || "")}">${esc(v)}</textarea></label>`;
    if (c.t === "select") return `<label class="f">${c.l}<select class="inp" name="${c.k}">${c.ops.map((o) => { const [val, txt] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(v) === String(val) ? "selected" : ""}>${esc(txt)}</option>`; }).join("")}</select></label>`;
    if (c.t === "check") return `<label class="ck-lbl"><input type="checkbox" name="${c.k}" ${v ? "checked" : ""}>${c.l}</label>`;
    if (c.t === "persona") return `<label class="f">${c.l}<select class="inp" name="${c.k}"><option value="">—</option>${D.personas.map((p) => `<option value="${p.id}" ${p.id === v ? "selected" : ""}>${esc(p.nombre)}</option>`).join("")}</select></label>`;
    return `<label class="f">${c.l}<input class="inp" name="${c.k}" type="${c.t || "text"}" value="${esc(v)}" placeholder="${esc(c.ph || "")}" ${c.req ? "required" : ""} ${c.t === "tel" ? 'inputmode="tel"' : ""}></label>`;
  };
  const filas = campos.map((c) => (Array.isArray(c) ? `<div class="dos">${c.map(campo).join("")}</div>` : campo(c))).join("");
  abrirModal(`<form id="fGen" class="stack"><h2>${t}</h2>${filas}${extra}<div class="pie">${onBorrar ? `<button type="button" class="btn danger" id="fBorrar">Borrar</button>` : "<span></span>"}<span class="row"><button type="button" class="btn ghost" data-cerrar>Cancelar</button><button class="btn pri">Guardar</button></span></div></form>`, (m) => {
    prepararFechas(m);
    $("#fGen", m).addEventListener("submit", (e) => {
      e.preventDefault(); const fd = new FormData(e.target); const out = {};
      for (const c of campos.flat()) {
        if (c.t === "fecha") { const d = fd.get(c.k + "__d"); const h = fd.get(c.k + "__h"); out[c.k] = d ? (h ? `${d}T${h}` : d) : ""; }
        else if (c.t === "check") out[c.k] = fd.get(c.k) === "on";
        else if (c.t === "number") out[c.k] = Number(fd.get(c.k)) || 0;
        else out[c.k] = String(fd.get(c.k) ?? "").trim();
      }
      onGuardar(out, m); cerrarModal(); render();
    });
    if (onBorrar) confirmarBorrado($("#fBorrar", m), () => { onBorrar(); cerrarModal(); render(); });
  });
}
function formPartido(p = {}) {
  formulario({
    titulo: p.id ? "Editar partido" : "Nuevo partido", datos: p,
    campos: [{ k: "rival", l: "Rival", req: true, ph: "Ej.: Barça" }, { k: "fecha", l: "Fecha y hora", t: "fecha", req: true }, [{ k: "competicion", l: "Competición", t: "select", ops: COMPETICIONES }, { k: "jornada", l: "Jornada / ronda", ph: "Jornada 7" }], { k: "casa", l: "Jugamos en casa (Riazor)", t: "check" }, { k: "lugar", l: "Lugar", ph: "Pabellón, ciudad" }, [{ k: "tv", l: "TV / streaming", ph: "OKLiga TV, TVG…" }, { k: "resultado", l: "Resultado", ph: "4-2" }], { k: "notas", l: "Notas", t: "textarea" }],
    onGuardar: (o) => { if (o.casa && !o.lugar) o.lugar = "Pazo dos Deportes de Riazor, A Coruña"; p.id ? guardar("partidos", p.id, o) : crear("partidos", o); toast("Partido guardado"); },
    onBorrar: p.id ? () => { borrar("partidos", p.id); if (location.hash.includes(p.id)) location.hash = "#/partidos"; } : null,
  });
}
// OK Liga 2026/27: partidos del Liceo (copiados a mano del calendario de la RFEP, informe del 22-11-2026).
// Formato: [jornada, fecha, hora, casa, rival, lugar, resultado]. Fecha vacía = por confirmar.
const RIAZOR = "Pazo dos Deportes de Riazor, A Coruña";
const OKLIGA_2627 = [
  [1, "2026-10-31", "20:00", false, "Caldes", "Pavelló Hoquei Caldes de Montbui", "3-1"],
  [2, "2026-11-08", "12:30", true, "Barça", RIAZOR, "0-1"],
  [3, "2026-11-14", "20:00", false, "Shum", "Pavelló Municipal Maçanet de la Selva", "2-3"],
  [4, "2026-11-21", "17:00", true, "Rivas", RIAZOR, "4-0"],
  [5, "2026-11-29", "12:30", false, "Igualada", "Complejo Deportivo Les Comes, Igualada", ""],
  [6, "2026-12-02", "20:30", true, "Reus", RIAZOR, ""],
  [7, "2026-12-05", "19:00", true, "Vilafranca", RIAZOR, ""],
  [8, "2026-12-16", "21:00", false, "PAS Alcoi", "Polideportivo Francisco Laporta, Alcoi", ""],
  [9, "2026-12-19", "19:00", true, "Lloret", RIAZOR, ""],
  [10, "2026-12-22", "20:00", false, "Calafell", "Pavelló Municipal Joan Ortoll, Calafell", ""],
  [11, "2027-01-03", "12:00", true, "Noia", RIAZOR, ""],
  [12, "2027-01-10", "12:30", false, "Voltregà", "Pabelló Municipal Oliveras de la Riva", ""],
  [13, "", "", true, "Lleida", RIAZOR, ""],
  [14, "2027-01-24", "12:00", true, "Caldes", RIAZOR, ""],
  [15, "2027-01-30", "18:00", false, "Barça", "Palau Blaugrana, Barcelona", ""],
  [16, "2027-02-03", "20:30", true, "Shum", RIAZOR, ""],
  [17, "2027-02-06", "13:00", false, "Rivas", "Polideportivo Cerro del Telégrafo, Rivas-Vaciamadrid", ""],
  [18, "2027-02-14", "12:00", true, "Igualada", RIAZOR, ""],
  [19, "2027-02-20", "21:00", false, "Reus", "Palau d'Esports de Reus", ""],
  [20, "2027-02-27", "20:00", false, "Vilafranca", "Club Patí Vilafranca Capital del Vi", ""],
  [21, "2027-03-13", "19:00", true, "PAS Alcoi", RIAZOR, ""],
  [22, "2027-04-03", "20:30", false, "Lloret", "Pavelló Municipal de Lloret de Mar", ""],
  [23, "2027-04-10", "19:00", true, "Calafell", RIAZOR, ""],
  [24, "2027-04-14", "21:00", false, "Noia", "Pavelló Olímpic de l'Ateneu, Sant Sadurní", ""],
  [25, "", "", true, "Voltregà", RIAZOR, ""],
  [26, "", "", false, "Lleida", "Pavelló Municipal Onze de Setembre, Lleida", ""],
].map(([j, f, h, casa, rival, lugar, resultado]) => ({ fecha: f ? `${f}T${h}` : "", rival, casa, competicion: "OK Liga", jornada: `Jornada ${j}`, lugar, resultado, notas: f ? "" : "Fecha y hora por confirmar." }));

// WSE Champions League 2026/27, fase de grupos: partidos del Liceo (copiados a mano del calendario de la WSE, 20-11-2026).
const HORA_PT = "Hora tal como sale en el calendario de la WSE: confirmar si es hora de Portugal (una hora menos que en España).";
const CHAMPIONS_2627 = [
  [1, "2026-11-26", "20:00", false, "Calafell", "Pavelló Municipal Joan Ortoll, Calafell", ""],
  [2, "2026-12-10", "20:30", true, "Benfica", RIAZOR, ""],
  [3, "2027-01-07", "21:00", false, "Braga", "Braga (Portugal)", HORA_PT],
  [4, "2027-01-21", "20:30", true, "Porto", RIAZOR, ""],
  [5, "2027-02-11", "20:00", false, "Sporting CP", "Lisboa (Portugal)", HORA_PT],
  [6, "2027-02-25", "", true, "Igualada", RIAZOR, "Hora por confirmar."],
].map(([j, f, h, casa, rival, lugar, notas]) => ({ fecha: h ? `${f}T${h}` : f, rival, casa, competicion: "Champions", jornada: `Fase de grupos J${j}`, lugar, resultado: "", notas }));
const normaliza = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
// ¿Ya tenemos este partido? Mismo rival y competición, y misma jornada (o misma fecha si no hay jornada).
function partidoExistente(x) {
  const r = normaliza(x.rival);
  return D.partidos.find((p) => {
    const pr = normaliza(p.rival);
    if (!(pr === r || pr.includes(r) || r.includes(pr)) || p.competicion !== x.competicion || !!p.casa !== !!x.casa) return false;
    if (p.jornada && x.jornada) return normaliza(p.jornada) === normaliza(x.jornada);
    return (p.fecha || "").slice(0, 10) === (x.fecha || "").slice(0, 10);
  });
}

function importarPartidos() {
  abrirModal(`<h2>Importar partidos</h2>
    <div class="row"><button class="btn sm" id="impOK">🏑 OK Liga 2026/27</button><button class="btn sm" id="impCH">⭐ Champions 2026/27</button></div>
    <label class="f">O pega partidos, uno por línea<textarea class="inp" id="impTxt" style="min-height:120px" placeholder="2026-12-06 18:00; Reus; casa; OK Liga; Riazor"></textarea></label>
    <span class="muted small">Formato: <code>fecha hora; rival; casa o fuera; competición; lugar</code>. Los partidos que ya estén se actualizan en vez de duplicarse. Para cambiar un solo partido, usa su ✏️.</span>
    <div id="impPrev"></div>
    <div class="pie"><button class="btn ghost" data-cerrar>Cancelar</button><button class="btn pri" id="impGo">Revisar</button></div>`, (m) => {
    let encontrados = [];
    const b = $("#impGo", m);
    const analizar = async (cuerpo, etiqueta) => {
      b.disabled = true;
      $("#impPrev", m).innerHTML = `<div class="vacio">${esc(etiqueta)}…</div>`;
      try {
        if (cuerpo.lista) encontrados = cuerpo.lista.map((x) => ({ ...x }));
        else encontrados = cuerpo.texto.split("\n").map((l) => l.split(";").map((x) => x.trim())).filter((c) => c.length >= 3).map(([f, rival, cf, competicion = "OK Liga", lugar = ""]) => ({ fecha: f.replace(" ", "T"), rival, casa: /casa/i.test(cf), competicion, lugar: lugar || (/casa/i.test(cf) ? "Pazo dos Deportes de Riazor, A Coruña" : ""), jornada: "" }));
      } catch (e) { encontrados = []; toast(e.message || "No se pudo analizar", 5000); }
      b.disabled = false;
      encontrados.sort((a, c) => (a.fecha || "9999").localeCompare(c.fecha || "9999"));
      const filas = encontrados.map((x, i) => {
        const ex = partidoExistente(x); x._ex = ex;
        const cambia = ex && ((x.fecha && ex.fecha !== x.fecha) || (x.lugar && ex.lugar !== x.lugar) || (x.resultado && ex.resultado !== x.resultado));
        const nota = !ex ? "nuevo" : cambia ? (ex.fecha !== x.fecha && x.fecha ? `cambia: ${fechaCorta(ex.fecha) || "sin fecha"} → ${fechaCorta(x.fecha)}` : "se actualiza") : "ya estaba";
        return `<label class="item"><input type="checkbox" id="imp${i}" ${!ex || cambia ? "checked" : ""} style="width:22px;height:22px;accent-color:var(--accent)"><span><span class="tt">${esc(vsTxt(x))}${x.resultado ? ` · ${esc(x.resultado)}` : ""}</span><br><span class="muted small">${esc(fechaCorta(x.fecha) || "Fecha por confirmar")} · ${esc(x.competicion)}${x.jornada ? " · " + esc(x.jornada) : ""}</span><br><span class="small" style="color:${!ex ? "var(--accent)" : cambia ? "var(--warn)" : "var(--muted)"}">${esc(nota)}</span></span><span></span></label>`;
      });
      $("#impPrev", m).innerHTML = encontrados.length ? `<div class="stack"><b>${encontrados.length} partidos encontrados</b>${filas.join("")}</div>` : `<div class="vacio">No he encontrado partidos.</div>`;
      b.textContent = encontrados.length ? "Guardar los marcados" : "Revisar";
    };
    $("#impOK", m).addEventListener("click", () => { encontrados = []; analizar({ lista: OKLIGA_2627 }, "OK Liga"); });
    $("#impCH", m).addEventListener("click", () => { encontrados = []; analizar({ lista: CHAMPIONS_2627 }, "Champions"); });
    b.addEventListener("click", async () => {
      if (encontrados.length) {
        const ops = [];
        encontrados.forEach((x, i) => {
          if (!$(`#imp${i}`, m)?.checked) return;
          const { _ex, ...datos } = x;
          if (_ex) ops.push({ op: "update", col: "partidos", id: _ex.id, data: { fecha: datos.fecha || _ex.fecha, lugar: datos.lugar || _ex.lugar, jornada: datos.jornada || _ex.jornada, resultado: datos.resultado || _ex.resultado || "", editado: new Date().toISOString() } });
          else ops.push({ op: "set", col: "partidos", id: uid(), data: { ...datos, creado: new Date().toISOString(), creadoPor: yoId } });
        });
        if (ops.length) escribir(ops);
        toast(`${ops.length} partidos guardados`); cerrarModal(); render(); return;
      }
      const texto = $("#impTxt", m).value.trim();
      if (!texto) return toast("Pega el calendario en el cuadro de texto");
      analizar({ texto }, "Analizando");
    });
  });
}

// ---------- ENTRENOS ----------
function vistaEntrenos() {
  titulo("Entrenos");
  const desde = sumarDias(hoyStr(), -1);
  const es = D.entrenos.filter((e) => e.fecha && e.fecha.slice(0, 10) >= desde).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const lista = es.slice(0, 60).map((e) => ({ tipo: "entreno", id: e.id, fecha: e.fecha, titulo: "Entreno" + (e.titulo ? ` · ${e.titulo}` : ""), sub: [e.lugar, e.duracion ? `${e.duracion} min` : ""].filter(Boolean).join(" · "), accion: () => formEntreno(e) }));
  app.innerHTML = `<a class="btn sm ghost" href="#/mas">‹ Más</a>
    <div class="between" style="margin-top:6px"><h1>Entrenos</h1><span class="row"><button class="btn sm" id="rec">🔁 Recurrentes</button><button class="btn pri sm" id="nuevo">+ Entreno</button></span></div>
    <p class="muted small">Más adelante los traeremos automáticamente del calendario del club. Mientras, puedes crearlos aquí (también semanas enteras de golpe).</p>
    ${agendaHTML(lista, { vacia: "No hay entrenos próximos." })}`;
  enganchaEventos(app, lista);
  $("#nuevo").addEventListener("click", () => formEntreno({ fecha: hoyStr() + "T20:00", duracion: 90 }));
  $("#rec").addEventListener("click", entrenosRecurrentes);
}
function formEntreno(e = {}) {
  formulario({
    titulo: e.id ? "Editar entreno" : "Nuevo entreno", datos: { duracion: 90, ...e },
    campos: [{ k: "fecha", l: "Día y hora", t: "fecha", req: true }, [{ k: "duracion", l: "Duración (min)", t: "number" }, { k: "titulo", l: "Tipo", ph: "Pista, físico, vídeo…" }], { k: "lugar", l: "Lugar", ph: "Riazor" }, { k: "notas", l: "Notas", t: "textarea" }],
    onGuardar: (o) => (e.id ? guardar("entrenos", e.id, o) : crear("entrenos", o)),
    onBorrar: e.id ? () => borrar("entrenos", e.id) : null,
  });
}
function entrenosRecurrentes() {
  const DS = ["L", "M", "X", "J", "V", "S", "D"];
  abrirModal(`<form id="fRec" class="stack"><h2>Entrenos recurrentes</h2>
    <div class="pick">${DS.map((d, i) => `<label><input type="checkbox" name="d" value="${(i + 1) % 7}">${d}</label>`).join("")}</div>
    <div class="dos"><label class="f">Hora<input class="inp" type="time" name="h" value="20:00" required></label><label class="f">Duración (min)<input class="inp" type="number" name="dur" value="90"></label></div>
    <div class="dos"><label class="f">Desde<input class="inp" type="date" name="desde" value="${hoyStr()}" required></label><label class="f">Hasta<input class="inp" type="date" name="hasta" value="${sumarDias(hoyStr(), 28)}" required></label></div>
    <label class="f">Lugar<input class="inp" name="lugar" placeholder="Riazor"></label>
    <div class="pie"><button type="button" class="btn ghost" data-cerrar>Cancelar</button><button class="btn pri">Crear</button></div></form>`, (m) => {
    $("#fRec", m).addEventListener("submit", (ev) => {
      ev.preventDefault(); const fd = new FormData(ev.target); const dias = fd.getAll("d").map(Number);
      if (!dias.length) return toast("Elige al menos un día");
      const out = []; for (let s = fd.get("desde"); s <= fd.get("hasta") && out.length < 300; s = sumarDias(s, 1)) if (dias.includes(aFecha(s).getDay())) out.push({ op: "set", col: "entrenos", id: uid(), data: { fecha: `${s}T${fd.get("h")}`, duracion: Number(fd.get("dur")) || 90, lugar: String(fd.get("lugar") || ""), creado: new Date().toISOString() } });
      if (out.length) escribir(out); toast(`${out.length} entrenos creados`); cerrarModal(); render();
    });
  });
}

// ---------- CONTACTOS ----------
const TIPOS_C = ["Patrocinador", "Prensa", "Club / Federación", "Proveedor", "Creador / Fotógrafo", "Afición / Peñas", "Institución", "Otro"];
const EST_C = [["porcontactar", "Por contactar"], ["contactado", "Contactado"], ["negociando", "Negociando"], ["cerrado", "Cerrado ✓"], ["descartado", "Descartado"], ["activo", "Activo"]];
function vistaContactos() {
  titulo("Contactos");
  const f = ls.get("rl-contactos", "Todos"); const q = (vistaContactos._q || "").toLowerCase();
  let cs = D.contactos.slice().sort((a, b) => (a.fechaSeguimiento || "9").localeCompare(b.fechaSeguimiento || "9") || a.nombre.localeCompare(b.nombre));
  if (f !== "Todos") cs = cs.filter((c) => c.tipo === f);
  if (q) cs = cs.filter((c) => [c.nombre, c.empresa, c.notas, c.cargo].join(" ").toLowerCase().includes(q));
  const pats = D.contactos.filter((c) => c.tipo === "Patrocinador");
  const resumen = EST_C.slice(0, 5).map(([k, v]) => [v, pats.filter((c) => c.estado === k).length]).filter(([, n]) => n);
  app.innerHTML = `<a class="btn sm ghost" href="#/mas">‹ Más</a>
    <div class="between" style="margin-top:6px"><h1>Contactos</h1><button class="btn pri sm" id="nuevo">+ Contacto</button></div>
    ${pats.length ? `<div class="card" style="margin-top:12px"><div class="eyebrow">Patrocinadores</div><div class="row" style="margin-top:6px">${resumen.map(([v, n]) => `<span class="estado">${esc(v)}: <b>${n}</b></span>`).join("")}</div></div>` : ""}
    <input class="inp" id="busca" placeholder="Buscar…" value="${esc(vistaContactos._q || "")}" style="margin-top:12px">
    <div class="chips" style="margin-top:10px">${["Todos", ...TIPOS_C].map((t) => `<button class="chip" data-f="${esc(t)}" aria-pressed="${f === t}">${esc(t)}</button>`).join("")}</div>
    <div class="stack" style="margin-top:12px">${cs.map((c) => {
      const tarde = c.fechaSeguimiento && c.fechaSeguimiento.slice(0, 10) <= hoyStr();
      return `<div class="item" data-c="${c.id}" style="cursor:pointer"><span class="ico">${c.tipo === "Patrocinador" ? "💼" : c.tipo === "Prensa" ? "🎙️" : "👤"}</span>
        <span><span class="tt">${esc(c.nombre)}</span>${c.empresa ? ` <span class="muted small">· ${esc(c.empresa)}</span>` : ""}
        <span class="meta">${c.estado ? `<span class="estado e-${esc(c.estado)}">${esc(EST_C.find((x) => x[0] === c.estado)?.[1] || c.estado)}</span>` : ""}${c.fechaSeguimiento ? `<span class="${tarde ? "lbl tarde" : ""}">📞 ${esc(fechaCorta(c.fechaSeguimiento))}</span>` : ""}${c.responsable ? avs([c.responsable]) : ""}</span>
        ${c.proximoPaso ? `<span class="muted small">➜ ${esc(c.proximoPaso)}</span>` : ""}</span>
        <span class="row" style="flex-wrap:nowrap">${c.telefono ? `<a class="btn sm" href="tel:${esc(c.telefono.replace(/\s/g, ""))}" aria-label="Llamar">📞</a>` : ""}${c.email ? `<a class="btn sm" href="mailto:${esc(c.email)}" aria-label="Email">✉️</a>` : ""}</span></div>`;
    }).join("") || `<div class="vacio">No hay contactos aquí.</div>`}</div>`;
  $$("[data-f]").forEach((b) => b.addEventListener("click", () => { ls.set("rl-contactos", b.dataset.f); render(); }));
  $("#busca").addEventListener("input", debounce((e) => { vistaContactos._q = e.target.value; render(); setTimeout(() => { const i = $("#busca"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 350));
  $$("[data-c]").forEach((el) => el.addEventListener("click", (e) => { if (e.target.closest("a")) return; formContacto(D.contactos.find((c) => c.id === el.dataset.c)); }));
  $("#nuevo").addEventListener("click", () => formContacto({ tipo: f !== "Todos" ? f : "Patrocinador", estado: "porcontactar", responsable: yoId }));
}
function formContacto(c = {}) {
  formulario({
    titulo: c.id ? c.nombre : "Nuevo contacto", datos: c,
    campos: [{ k: "nombre", l: "Nombre", req: true }, [{ k: "empresa", l: "Empresa / medio" }, { k: "cargo", l: "Cargo" }], [{ k: "tipo", l: "Tipo", t: "select", ops: TIPOS_C }, { k: "estado", l: "Estado", t: "select", ops: EST_C }], [{ k: "telefono", l: "Teléfono", t: "tel" }, { k: "email", l: "Email", t: "email" }], { k: "instagram", l: "Instagram / web" }, { k: "responsable", l: "Quién lo lleva", t: "persona" }, { k: "fechaSeguimiento", l: "Próximo seguimiento", t: "fecha" }, { k: "proximoPaso", l: "Próximo paso", ph: "Enviar dosier, llamar el lunes…" }, { k: "importe", l: "Importe / acuerdo", ph: "Opcional" }, { k: "notas", l: "Notas e historial", t: "textarea", ph: "Qué se habló, cuándo…" }],
    onGuardar: (o) => (c.id ? guardar("contactos", c.id, o) : crear("contactos", o)),
    onBorrar: c.id ? () => borrar("contactos", c.id) : null,
  });
}

// ---------- ARCHIVOS ----------
function icono(tipo = "", nombre = "") {
  if (tipo.startsWith("image/")) return "🖼️"; if (tipo === "application/pdf") return "📕"; if (tipo.startsWith("video/")) return "🎬";
  if (/sheet|excel|csv/.test(tipo + nombre)) return "📊"; if (/presentation|powerpoint|key$/.test(tipo + nombre)) return "📽️"; if (/word|document|text/.test(tipo)) return "📄"; return "📎";
}
const tamano = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
async function comprimirImagen(f) {
  if (!f.type.startsWith("image/") || f.size < 3.5 * 1048576 || f.type === "image/gif") return f;
  try {
    const bmp = await createImageBitmap(f); const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    return new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch { return f; }
}
async function subirArchivo(f0, notas = "") {
  const f = await comprimirImagen(f0);
  if (f.size > 5 * 1048576) { toast("Máximo 5 MB por archivo. Para vídeos o archivos grandes, guarda el enlace de Drive en las notas."); return null; }
  toast("Subiendo…", 20000);
  const id = uid(); const q = new URLSearchParams({ id, nombre: f.name, por: yoId, notas });
  try {
    const r = await api(`/api/archivo?${q}`, { method: "POST", body: f, headers: { "content-type": f.type || "application/octet-stream" } });
    if (!r.ok) throw new Error(); const j = await r.json(); delete j.ok;
    D.archivos.push(j); toast("Archivo subido ✓"); return id;
  } catch { toast("No se pudo subir el archivo"); return null; }
}
function vistaArchivos() {
  titulo("Archivos");
  const q = (vistaArchivos._q || "").toLowerCase();
  const as = D.archivos.slice().sort((a, b) => (b.creado || "").localeCompare(a.creado || "")).filter((a) => !q || [a.nombre, a.notas].join(" ").toLowerCase().includes(q));
  app.innerHTML = `<a class="btn sm ghost" href="#/mas">‹ Más</a>
    <div class="between" style="margin-top:6px"><h1>Archivos</h1><label class="btn pri sm">⬆️ Subir<input type="file" id="sube" multiple hidden></label></div>
    <p class="muted small">Dosieres, logos, fotos, contratos… (máx. 5 MB cada uno).</p>
    <input class="inp" id="busca" placeholder="Buscar…" value="${esc(vistaArchivos._q || "")}">
    <div class="stack" style="margin-top:12px">${as.map((a) => `<div class="item"><span class="ico">${icono(a.tipo, a.nombre)}</span>
      <a href="/api/archivo?id=${a.id}&k=${encodeURIComponent(clave)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none;min-width:0"><span class="tt">${esc(a.nombre)}</span><br><span class="muted small">${tamano(a.tam || 0)} · ${esc(fechaCorta((a.creado || "").slice(0, 10)))}${persona(a.subidoPor) ? " · " + esc(persona(a.subidoPor).nombre) : ""}</span>${a.notas ? `<br><span class="small">${esc(a.notas)}</span>` : ""}</a>
      <button class="btn sm" data-ed="${a.id}" aria-label="Editar">✏️</button></div>`).join("") || `<div class="vacio">Aún no hay archivos.</div>`}</div>`;
  $("#sube").addEventListener("change", async (e) => { for (const f of e.target.files) await subirArchivo(f); render(); });
  $("#busca").addEventListener("input", debounce((e) => { vistaArchivos._q = e.target.value; render(); setTimeout(() => { const i = $("#busca"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 350));
  $$("[data-ed]").forEach((b) => b.addEventListener("click", () => {
    const a = D.archivos.find((x) => x.id === b.dataset.ed);
    formulario({ titulo: "Archivo", datos: a, campos: [{ k: "nombre", l: "Nombre", req: true }, { k: "notas", l: "Notas", t: "textarea" }], onGuardar: (o) => guardar("archivos", a.id, o), onBorrar: () => borrar("archivos", a.id) });
  }));
}

// ---------- EQUIPO ----------
function vistaEquipo() {
  titulo("Equipo");
  app.innerHTML = `<a class="btn sm ghost" href="#/mas">‹ Más</a>
    <div class="between" style="margin-top:6px"><h1>Equipo</h1><button class="btn pri sm" id="nuevo">+ Persona</button></div>
    <div class="stack" style="margin-top:14px">${D.personas.map((p) => { const n = D.tareas.filter((t) => t.estado !== "hecho" && (t.asignados || []).includes(p.id)).length; return `<button class="item" data-p="${p.id}" style="font:inherit;text-align:left;cursor:pointer">${av(p).replace('class="av"', 'class="av" style="width:40px;height:40px;font-size:14px;margin:0;border:0;--pc:' + esc(p.color || "#ACD4B7") + '"')}<span><span class="tt">${esc(p.nombre)}</span>${p.rol ? `<br><span class="muted small">${esc(p.rol)}</span>` : ""}</span><span class="muted small">${n} pendientes</span></button>`; }).join("")}</div>`;
  const form = (p = {}) => formulario({
    titulo: p.id ? p.nombre : "Nueva persona", datos: { color: COLORES[D.personas.length % COLORES.length], ...p },
    campos: [{ k: "nombre", l: "Nombre", req: true }, { k: "rol", l: "Rol", ph: "Fotografía, diseño, community…" }, [{ k: "telefono", l: "Teléfono", t: "tel" }, { k: "color", l: "Color", t: "color" }]],
    onGuardar: (o) => (p.id ? guardar("personas", p.id, o) : crear("personas", { ...o, calToken: uid(24) })),
    onBorrar: p.id && p.id !== yoId ? () => borrar("personas", p.id) : null,
  });
  $("#nuevo").addEventListener("click", () => form());
  $$("[data-p]").forEach((b) => b.addEventListener("click", () => form(persona(b.dataset.p))));
}

// ---------- SINCRONIZAR CALENDARIO ----------
function vistaSincronizar() {
  titulo("Sincronizar");
  const p = yo();
  if (!p.calToken) { p.calToken = uid(24); guardar("personas", p.id, { calToken: p.calToken }); }
  const pref = Object.assign({ partidos: true, entrenos: false, tareas: true, seguimientos: true, todo: false }, ls.get("rl-sync", {}));
  const pinta = () => {
    const ver = ["partidos", "entrenos", "tareas", "seguimientos"].filter((k) => pref[k]).join(",");
    const ruta = `${location.host}/cal/${p.calToken}.ics?ver=${ver}${pref.todo ? "&todo=1" : ""}`;
    app.innerHTML = `<a class="btn sm ghost" href="#/mas">‹ Más</a>
      <h1 style="margin-top:6px">Tu calendario</h1>
      <p class="muted">Suscríbete una vez y los partidos y tus trabajos aparecerán en el calendario de tu iPhone, junto a tus cosas. Se actualiza solo cuando cambiamos algo aquí.</p>
      <div class="card stack">
        <b>¿Qué quieres ver?</b>
        ${[["partidos", "🏑 Partidos del Liceo"], ["entrenos", "⏱️ Entrenos"], ["tareas", "✅ Mis trabajos con fecha"], ["seguimientos", "📞 Mis seguimientos de contactos"], ["todo", "👥 Trabajos de todo el equipo (no solo los míos)"]].map(([k, v]) => `<label class="ck-lbl"><input type="checkbox" data-k="${k}" ${pref[k] ? "checked" : ""}>${v}</label>`).join("")}
      </div>
      <a class="btn pri full" style="margin-top:16px" href="webcal://${ruta}">📅 Suscribirme en el iPhone</a>
      <ol class="pasos sec">
        <li><span>Toca el botón de arriba <b>desde el iPhone</b>. Se abrirá Calendario.</span></li>
        <li><span>Pulsa <b>Suscribirse</b> y luego <b>Añadir</b>. Puedes cambiarle el color.</span></li>
        <li><span>Si no se actualiza a menudo: <b>Ajustes › Calendario › Cuentas › Obtener datos</b> y elige “Cada 15 minutos” o “Cada hora”.</span></li>
      </ol>
      <div class="sec stack"><b>¿Google Calendar u otro?</b><span class="muted small">En Google Calendar (desde el ordenador): Otros calendarios › + › Desde URL, y pega este enlace:</span>
        <div class="url">https://${esc(ruta)}</div><button class="btn sm" id="copiar">Copiar enlace</button>
        <p class="muted small">Si cambias las opciones de arriba, tendrás que volver a suscribirte (y borrar la suscripción antigua). El enlace es personal: no lo compartas.</p></div>`;
    $$("[data-k]").forEach((i) => i.addEventListener("change", () => { pref[i.dataset.k] = i.checked; ls.set("rl-sync", pref); pinta(); }));
    $("#copiar").addEventListener("click", async () => { try { await navigator.clipboard.writeText("https://" + ruta); toast("Enlace copiado"); } catch { toast("Mantén pulsado el enlace para copiarlo"); } });
  };
  pinta();
}

// ---------- INSTALAR ----------
function vistaInstalar() {
  titulo("Instalar");
  const instalada = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  app.innerHTML = `<a class="btn sm ghost" href="#/mas">‹ Más</a>
    <h1 style="margin-top:6px">Instalar en el iPhone</h1>
    ${instalada ? `<div class="aviso" style="margin-top:12px">✓ Ya la estás usando como app.</div>` : ""}
    <p class="muted">Queda como una app más en la pantalla de inicio, con el escudo del Liceo y a pantalla completa.</p>
    <ol class="pasos sec">
      <li><span>Abre esta web en <b>Safari</b>.</span></li>
      <li><span>Toca el botón <b>Compartir</b> <svg viewBox="0 0 24 24" width="18" height="18" style="vertical-align:-3px;fill:none;stroke:currentColor;stroke-width:2"><path d="M12 3v12M8 7l4-4 4 4M5 11v9h14v-9"/></svg> (abajo, o arriba a la derecha).</span></li>
      <li><span>Baja y elige <b>Añadir a pantalla de inicio</b>. Si no aparece, toca “Editar acciones” y añádelo.</span></li>
      <li><span>Pulsa <b>Añadir</b>. La primera vez que la abras desde el icono te pedirá la clave del equipo otra vez (el iPhone guarda la app aparte de Safari).</span></li>
    </ol>
    <div class="card sec small">💡 Truco: en el ordenador con Chrome o Edge también se puede instalar desde el icono de la barra de direcciones.</div>`;
}

// ---------- modal ----------
function abrirModal(html, enganchar) {
  const bg = $("#modal"), m = $("#modalIn"); m.innerHTML = html; bg.hidden = false; document.body.style.overflow = "hidden";
  $$("[data-cerrar]", m).forEach((b) => b.addEventListener("click", cerrarModal));
  enganchar?.(m); setTimeout(() => $("input:not([type=checkbox]):not([type=file]),textarea", m)?.focus?.({ preventScroll: true }), 50);
}
function cerrarModal() { $("#modal").hidden = true; $("#modalIn").innerHTML = ""; document.body.style.overflow = ""; }
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") cerrarModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").hidden) cerrarModal(); });

// ---------- arranque ----------
(function inicio() {
  const k = new URLSearchParams(location.search).get("k");
  if (k) { clave = k; ls.set("rl-clave", k); history.replaceState(null, "", location.pathname + location.hash); }
  render();
  // Al volver a la app (p. ej. desde otra app del iPhone), recarga datos por si alguien cambió algo.
  let oculto = 0;
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden) { oculto = Date.now(); return; }
    if (clave && D._cargado && Date.now() - oculto > 60000 && $("#modal").hidden && !hayCambios && !document.activeElement?.matches("input,textarea")) { try { await cargar(); render(); } catch {} }
  });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
})();
