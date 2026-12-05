// Plugin local de Figma: construye frames nativos (auto-layout, texto y formas editables).
// Sin red. Paleta = frontend/src/app/config/brand.config.json (mantener en sincronía).
// Todos los datos son FICTICIOS.

const P = {
  navy: '#0F296B', sky: '#0284C7', gold: '#F59E0B', red: '#DC2626', fog: '#F8FAFC',
  action: '#254EB6', ink: '#1E2A4A', white: '#FFFFFF', slate: '#64748B', line: '#E2E8F0'
};
const BRAND = {
  name: 'I.E.P. Dora Mayer de Zulen',
  tagline: 'Estudio, Trabajo y Amistad · Rímac',
  founded: 'Fundado en 1957 · Rímac',
  phone: '(01) 481 5770',
  whatsapp: '966 057 981',
  email: 'secretaria@doramayerdezulen.edu.pe',
  address: 'Calle Ricardo Bentín 749, Urb. Ventura Rossi, Rímac'
};
const WIDTHS = [360, 768, 1280];

let crestBytes = null;

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}
function solid(hex) { return [{ type: 'SOLID', color: rgb(hex) }]; }

function box(parent, o = {}) {
  const f = figma.createFrame();
  f.name = o.name || 'Frame';
  f.layoutMode = o.dir || 'VERTICAL';
  f.primaryAxisSizingMode = 'AUTO';
  f.counterAxisSizingMode = 'AUTO';
  f.itemSpacing = o.gap || 0;
  f.paddingTop = f.paddingBottom = o.py || 0;
  f.paddingLeft = f.paddingRight = o.px || 0;
  f.fills = o.fill ? solid(o.fill) : [];
  if (o.radius) f.cornerRadius = o.radius;
  if (o.stroke) { f.strokes = solid(o.stroke); f.strokeWeight = 1; }
  if (o.align) f.counterAxisAlignItems = o.align;
  if (o.justify) f.primaryAxisAlignItems = o.justify;
  parent.appendChild(f);
  if (o.stretch) f.layoutAlign = 'STRETCH';
  if (o.grow) f.layoutGrow = 1;
  return f;
}

function txt(parent, str, o = {}) {
  const t = figma.createText();
  t.fontName = { family: 'Inter', style: o.bold ? 'Bold' : 'Regular' };
  t.characters = str;
  t.fontSize = o.size || 14;
  t.fills = solid(o.color || P.ink);
  parent.appendChild(t);
  if (o.fill !== false) { t.layoutAlign = 'STRETCH'; t.textAutoResize = 'HEIGHT'; }
  return t;
}

function crest(parent, size) {
  const r = figma.createRectangle();
  r.name = 'Escudo';
  r.resize(size, size);
  r.cornerRadius = size / 2;
  if (crestBytes) {
    const img = figma.createImage(crestBytes);
    r.fills = [{ type: 'IMAGE', imageHash: img.hash, scaleMode: 'FIT' }];
  } else {
    r.fills = solid(P.fog);
    r.strokes = solid(P.gold);
    r.strokeWeight = 3;
  }
  parent.appendChild(r);
  return r;
}

function button(parent, label, fill, color) {
  const b = box(parent, { name: 'Botón', fill, radius: 4, py: 12, px: 20, align: 'CENTER', justify: 'CENTER', stretch: false });
  txt(b, label, { bold: true, size: 13, color: color || P.white, fill: false });
  return b;
}

function field(parent, label, value) {
  const f = box(parent, { name: 'Campo', gap: 4, stretch: true });
  txt(f, label, { size: 12, bold: true, color: P.ink });
  const input = box(f, { name: 'Input', fill: P.white, stroke: P.line, radius: 4, py: 10, px: 12, stretch: true });
  txt(input, value, { size: 13, color: P.slate });
}

function check(parent, label) {
  const row = box(parent, { name: 'Consentimiento', dir: 'HORIZONTAL', gap: 8, stretch: true });
  const sq = figma.createRectangle();
  sq.name = 'Casilla (desmarcada)';
  sq.resize(16, 16);
  sq.fills = solid(P.white);
  sq.strokes = solid(P.slate);
  row.appendChild(sq);
  const t = txt(row, label, { size: 11, color: P.slate });
  t.layoutGrow = 1;
}

function cols(parent, w, name) {
  // En 360 apila; desde 768 reparte en columnas.
  return box(parent, { name, dir: w >= 768 ? 'HORIZONTAL' : 'VERTICAL', gap: 16, stretch: true });
}

function card(parent, title, lines, o = {}) {
  const c = box(parent, { name: 'Tarjeta', fill: P.white, stroke: P.line, radius: 6, py: 16, px: 16, gap: 8, stretch: true, grow: !!o.grow });
  txt(c, title, { bold: true, size: 15, color: o.accent || P.navy });
  lines.forEach(l => txt(c, l, { size: 13, color: P.slate }));
  return c;
}

function pad(w) { return w < 768 ? 16 : w < 1280 ? 32 : 64; }

function screen(name, w) {
  const f = figma.createFrame();
  f.name = name + ' / ' + w;
  f.resize(w, 800);
  f.layoutMode = 'VERTICAL';
  f.primaryAxisSizingMode = 'AUTO';
  f.counterAxisSizingMode = 'FIXED';
  f.fills = solid(P.fog);
  figma.currentPage.appendChild(f);
  return f;
}

function header(root, w, rightLabel) {
  const top = box(root, { name: 'Topbar', dir: 'HORIZONTAL', fill: P.navy, px: pad(w), py: 8, gap: 12, stretch: true, justify: 'SPACE_BETWEEN' });
  txt(top, BRAND.phone + ' · WhatsApp ' + BRAND.whatsapp, { size: 11, color: P.white, fill: false });
  if (w >= 768) txt(top, BRAND.founded, { size: 11, bold: true, color: P.gold, fill: false });

  const nav = box(root, { name: 'Navbar', dir: 'HORIZONTAL', fill: P.white, px: pad(w), py: 12, gap: 12, stretch: true, align: 'CENTER', justify: 'SPACE_BETWEEN' });
  const brand = box(nav, { name: 'Marca', dir: 'HORIZONTAL', gap: 10, align: 'CENTER' });
  crest(brand, w < 768 ? 40 : 56);
  const names = box(brand, { name: 'Nombre', gap: 2 });
  txt(names, BRAND.name, { bold: true, size: w < 768 ? 14 : 20, color: P.navy, fill: false });
  if (w >= 768) txt(names, BRAND.tagline, { size: 12, color: P.slate, fill: false });
  if (w >= 1280) {
    const links = box(nav, { name: 'Enlaces', dir: 'HORIZONTAL', gap: 24 });
    ['Propuesta', 'Niveles', 'Historia', 'Noticias', 'Contacto', 'Familia', 'Secretaría'].forEach(l =>
      txt(links, l, { size: 14, bold: true, color: P.ink, fill: false }));
  } else {
    txt(nav, rightLabel || 'Menú', { size: 13, bold: true, color: P.action, fill: false });
  }
}

function footer(root, w) {
  const f = box(root, { name: 'Contacto y Libro de Reclamaciones', fill: P.white, px: pad(w), py: 32, gap: 16, stretch: true });
  txt(f, 'Contáctanos o visítanos en el Rímac', { bold: true, size: w < 768 ? 20 : 26, color: P.navy });
  const c = cols(f, w, 'Datos');
  card(c, 'Sede central', [BRAND.address, BRAND.phone, 'WhatsApp ' + BRAND.whatsapp, BRAND.email], { grow: true });
  const map = box(c, { name: 'Mapa (se carga al pulsar)', fill: P.line, radius: 6, py: 40, px: 16, align: 'CENTER', justify: 'CENTER', stretch: true, grow: true });
  txt(map, 'Cargar mapa interactivo', { bold: true, size: 13, color: P.navy });
  const legal = box(f, { name: 'Legal', dir: 'HORIZONTAL', gap: 16, stretch: true, justify: 'SPACE_BETWEEN' });
  txt(legal, '© ' + BRAND.name, { size: 11, color: P.slate });
  txt(legal, 'Libro de Reclamaciones Virtual', { size: 11, bold: true, color: P.action });
}

// ---------- Recorrido 1: Portada (familia prospecta) ----------
function buildPortada(w) {
  const root = screen('Portada', w);
  header(root, w);

  const hero = box(root, { name: 'Hero', fill: P.navy, px: pad(w), py: w < 768 ? 24 : 48, gap: 24, stretch: true, dir: w >= 1280 ? 'HORIZONTAL' : 'VERTICAL' });
  const left = box(hero, { name: 'Mensaje', gap: 14, stretch: w < 1280, grow: w >= 1280 });
  txt(left, BRAND.founded.toUpperCase(), { size: 11, bold: true, color: P.gold });
  txt(left, 'Formación con valores, rigor y calidez en el corazón del Rímac', { bold: true, size: w < 768 ? 26 : 38, color: P.white });
  txt(left, 'Tareas realizadas en el colegio, psicopedagogía continua y un entorno seguro donde aprender es crecer en familia.', { size: 14, color: '#E2E8F0' });
  const ctas = box(left, { name: 'CTAs', dir: 'HORIZONTAL', gap: 12 });
  button(ctas, 'Solicitar información', P.action);
  button(ctas, 'Agendar visita', '#1E3A8A');

  const form = box(hero, { name: '#formulario-admision', fill: P.white, radius: 6, py: 20, px: 20, gap: 12, stretch: w < 1280, grow: w >= 1280 });
  txt(form, 'Solicite su vacante escolar', { bold: true, size: 20, color: P.navy });
  field(form, 'Nombres del apoderado *', 'Ej. María Elena');
  field(form, 'Celular WhatsApp * (o correo)', '987 654 321');
  field(form, 'Nombres y apellidos del estudiante *', 'Ej. Mateo Quispe');
  field(form, 'Nivel / Grado *', 'Primaria · 1° de Primaria');
  check(form, 'Autorizo el tratamiento de datos solo para la admisión (ver política de privacidad). *');
  check(form, 'Acepto los términos y condiciones del proceso de admisión. *');
  button(form, 'Enviar y continuar por WhatsApp', P.action);
  txt(form, 'Estado de éxito: "Solicitud registrada" + enlace a WhatsApp (solo tras confirmar el registro).', { size: 11, color: P.sky });

  const niveles = box(root, { name: 'Niveles', fill: P.white, px: pad(w), py: 32, gap: 16, stretch: true });
  txt(niveles, 'Niveles educativos', { bold: true, size: 24, color: P.navy });
  const nc = cols(niveles, w, 'Tarjetas de nivel');
  card(nc, 'Inicial', ['3, 4 y 5 años', 'Psicomotricidad y lectoescritura'], { grow: true, accent: P.sky });
  card(nc, 'Primaria', ['1° a 6° grado', 'Inglés intensivo y talleres'], { grow: true, accent: P.sky });
  card(nc, 'Secundaria', ['1° a 5° año', 'Orientación preuniversitaria'], { grow: true, accent: P.sky });

  const com = box(root, { name: 'Último comunicado', fill: P.fog, px: pad(w), py: 20, gap: 8, stretch: true });
  txt(com, 'ÚLTIMO COMUNICADO OFICIAL', { size: 11, bold: true, color: P.sky });
  card(com, 'Inicio de clases (ficticio)', ['Reunión de padres el lunes 8:00 a.m. · Leer comunicado']);

  footer(root, w);
  return root;
}

// ---------- Recorrido 2: Familia (portal de familias) ----------
function buildFamilia(w) {
  const root = screen('Familia', w);
  header(root, w, 'Mi cuenta');
  const body = box(root, { name: 'Contenido', px: pad(w), py: 24, gap: 16, stretch: true });
  txt(body, 'Hola, familia Quispe Rojas', { bold: true, size: w < 768 ? 22 : 30, color: P.navy });
  txt(body, 'Datos ficticios de demostración · Saldos importados de tesorería', { size: 12, color: P.slate });
  const c = cols(body, w, 'Resumen');
  card(c, 'Mateo Quispe Rojas', ['Primaria · 3° grado · Sección B', 'Tutora: Prof. Elena Torres'], { grow: true });
  card(c, 'Estado de cuenta', ['Pensión de octubre: S/ 250.00 — Pendiente', 'Última actualización: tesorería (ficticia)'], { grow: true, accent: P.red });
  const c2 = cols(body, w, 'Comunicación');
  card(c2, 'Comunicados', ['Simulacro de evacuación — jueves', 'Entrega de libretas — viernes 18'], { grow: true });
  const chat = card(c2, 'Escribir a secretaría', ['Chat web (WEB_CHAT) · respuesta en horario de atención'], { grow: true, accent: P.sky });
  button(chat, 'Abrir conversación', P.action);
  footer(root, w);
  return root;
}

// ---------- Recorrido 3: Secretaría (bandeja y admisión) ----------
function buildSecretaria(w) {
  const root = screen('Secretaría', w);
  header(root, w, 'Panel');
  const body = box(root, { name: 'Panel', px: pad(w), py: 24, gap: 16, stretch: true });
  txt(body, 'Panel de secretaría', { bold: true, size: w < 768 ? 22 : 30, color: P.navy });
  const k = cols(body, w, 'Indicadores');
  card(k, 'Solicitudes nuevas', ['7 hoy (ficticio)'], { grow: true, accent: P.sky });
  card(k, 'Mensajes sin responder', ['3 · WEB_CHAT 2 / WhatsApp 1'], { grow: true, accent: P.gold });
  card(k, 'Reclamos abiertos', ['1 · vence en 12 días hábiles'], { grow: true, accent: P.red });

  const main = box(body, { name: 'Tablas', dir: w >= 1280 ? 'HORIZONTAL' : 'VERTICAL', gap: 16, stretch: true });
  const tabla = box(main, { name: 'Solicitudes de admisión', fill: P.white, stroke: P.line, radius: 6, py: 16, px: 16, gap: 8, stretch: w < 1280, grow: w >= 1280 });
  txt(tabla, 'Solicitudes de admisión', { bold: true, size: 15, color: P.navy });
  [['Luna Paredes', 'Inicial 4 años', 'Nueva'], ['Mateo Quispe', 'Primaria 3°', 'Contactada'], ['Diego Salas', 'Secundaria 1°', 'Visita agendada']].forEach(r => {
    const row = box(tabla, { name: 'Fila', dir: 'HORIZONTAL', gap: 8, stretch: true, justify: 'SPACE_BETWEEN' });
    txt(row, r[0], { size: 13, bold: true, fill: false });
    if (w >= 768) txt(row, r[1], { size: 13, color: P.slate, fill: false });
    txt(row, r[2], { size: 12, bold: true, color: P.action, fill: false });
  });

  const bandeja = box(main, { name: 'Bandeja', fill: P.white, stroke: P.line, radius: 6, py: 16, px: 16, gap: 8, stretch: w < 1280, grow: w >= 1280 });
  txt(bandeja, 'Bandeja de mensajes', { bold: true, size: 15, color: P.navy });
  [['WEB_CHAT', 'Consulta por pensiones', 'Bot → secretaría (handoff)'], ['WhatsApp', 'Quiero agendar visita', 'Sin asignar'], ['Messenger', 'Horario de atención', 'Respondido']].forEach(m => {
    const row = box(bandeja, { name: 'Conversación', gap: 2, stretch: true });
    txt(row, m[0] + ' · ' + m[1], { size: 13, bold: true });
    txt(row, m[2], { size: 12, color: P.slate });
  });
  footer(root, w);
  return root;
}

async function build(bytes) {
  crestBytes = bytes || null;
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  await figma.loadFontAsync({ family: 'Inter', style: 'Bold' });

  const journeys = [buildPortada, buildFamilia, buildSecretaria];
  const created = [];
  let y = 0;
  for (const make of journeys) {
    let x = 0;
    let rowHeight = 0;
    for (const w of WIDTHS) {
      const f = make(w);
      f.x = x;
      f.y = y;
      x += w + 80;
      rowHeight = Math.max(rowHeight, f.height);
      created.push(f);
    }
    y += rowHeight + 160;
  }
  figma.currentPage.selection = created;
  figma.viewport.scrollAndZoomIntoView(created);
}

figma.showUI(__html__, { width: 320, height: 230 });
figma.ui.onmessage = async (msg) => {
  if (msg.type === 'cancel') {
    figma.closePlugin();
    return;
  }
  if (msg.type === 'build') {
    try {
      await build(msg.crest);
      figma.closePlugin('Listo: 9 frames creados (3 recorridos × 360/768/1280).');
    } catch (e) {
      figma.closePlugin('Error: ' + (e && e.message ? e.message : e));
    }
  }
};
