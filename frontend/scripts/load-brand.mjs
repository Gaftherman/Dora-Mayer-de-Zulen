#!/usr/bin/env node
// Carga y valida la configuración de marca para el build SSG (Cloudflare Pages / CI).
//
//   node scripts/load-brand.mjs              -> valida src/app/config/brand.config.json (sin red)
//   SCHOOL_BRAND_URL=https://api.../api/public/school-brand node scripts/load-brand.mjs
//        -> descarga la marca publicada, la valida y sobrescribe brand.config.json (solo en el workspace de CI)
//
// Variables:
//   SCHOOL_BRAND_URL       opcional. https (o http://localhost). Acepta {version,config} o la config directa.
//   SCHOOL_BRAND_REQUIRED  "true" => falla si no hay marca publicada o el servidor no responde.
//   SCHOOL_BRAND_OUT       ruta de salida (por defecto src/app/config/brand.config.json).
//
// Salida: imprime "brand-version=<n|local>" y "ga-measurement-id=<id|vacío>"; si existe $GITHUB_OUTPUT los añade.
// Código 1 ante configuración inválida: nunca se construye el sitio con datos corruptos.
// Mismo esquema que backend SchoolBrandValidator.java y frontend/src/app/config/brand.config.ts.

import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUT = resolve(HERE, '../src/app/config/brand.config.json');

const HEX = /^#[0-9A-Fa-f]{6}$/;
const GA = /^(G-[A-Z0-9]{6,12})?$/;
const SLUG = /^[a-z0-9][a-z0-9-]{1,63}$/;
const URL_LOCAL_OR_HTTPS = /^(\/[A-Za-z0-9_./-]{1,200}|https:\/\/[^\s"'<>]{4,300})$/;
const URL_HTTPS = /^https:\/\/[^\s"'<>]{4,300}$/;
const URL_PATH = /^\/[A-Za-z0-9_./-]{1,200}$/;
const TEL = /^\+?[0-9]{6,15}$/;
const WHATSAPP = /^[0-9]{8,15}$/;
const EMAIL = /^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$/;
const CONTROL = /[\u0000-\u001f\u007f]/;
export const MAX_CHARS = 20_000;

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Devuelve { ok, errors, config } con la configuración normalizada (orden y campos canónicos). */
export function validateBrand(input) {
  const errors = [];
  const unknown = (node, allowed, path) => {
    for (const key of Object.keys(node)) {
      if (!allowed.includes(key)) errors.push(`${path ? path + '.' : ''}${key} (campo desconocido)`);
    }
  };
  const section = (parent, key, allowed) => {
    const node = parent[key];
    if (!isObj(node)) {
      errors.push(`${key} debe ser un objeto`);
      return {};
    }
    unknown(node, allowed, key);
    return node;
  };
  const text = (src, key, path, max, pattern = null, allowEmpty = false) => {
    const raw = src[key];
    if (typeof raw !== 'string') {
      errors.push(`${path} (texto requerido)`);
      return '';
    }
    const value = raw.trim();
    if (value === '' && !allowEmpty) errors.push(`${path} (no puede estar vacío)`);
    else if (value.length > max) errors.push(`${path} (máximo ${max} caracteres)`);
    else if (CONTROL.test(value)) errors.push(`${path} (caracteres no permitidos)`);
    else if (pattern && !pattern.test(value)) errors.push(`${path} (formato inválido)`);
    return value;
  };

  if (!isObj(input)) return { ok: false, errors: ['la raíz debe ser un objeto'], config: null };
  if (JSON.stringify(input).length > MAX_CHARS) {
    return { ok: false, errors: [`la configuración supera ${MAX_CHARS} caracteres`], config: null };
  }
  unknown(input, ['schemaVersion', 'installationId', 'analytics', 'identity', 'palette', 'contact', 'header', 'hero', 'footer'], '');
  if (input.schemaVersion !== 1) errors.push('schemaVersion debe ser 1');

  const out = { schemaVersion: 1 };
  out.installationId = text(input, 'installationId', 'installationId', 64, SLUG);

  const analytics = section(input, 'analytics', ['gaMeasurementId']);
  out.analytics = { gaMeasurementId: text(analytics, 'gaMeasurementId', 'analytics.gaMeasurementId', 20, GA, true) };

  const id = section(input, 'identity', ['shortName', 'legalName', 'motto', 'foundedYear', 'city', 'crestUrl', 'crestAlt']);
  const year = id.foundedYear;
  if (!Number.isInteger(year) || year < 1800 || year > new Date().getFullYear()) {
    errors.push('identity.foundedYear (entero entre 1800 y el año actual)');
  }
  out.identity = {
    shortName: text(id, 'shortName', 'identity.shortName', 120),
    legalName: text(id, 'legalName', 'identity.legalName', 200),
    motto: text(id, 'motto', 'identity.motto', 120),
    foundedYear: year,
    city: text(id, 'city', 'identity.city', 80),
    crestUrl: text(id, 'crestUrl', 'identity.crestUrl', 300, URL_LOCAL_OR_HTTPS),
    crestAlt: text(id, 'crestAlt', 'identity.crestAlt', 160)
  };

  const pal = section(input, 'palette', ['navy', 'sky', 'gold', 'red', 'fog', 'action']);
  out.palette = {};
  for (const key of ['navy', 'sky', 'gold', 'red', 'fog', 'action']) {
    out.palette[key] = text(pal, key, `palette.${key}`, 7, HEX);
  }

  const c = section(input, 'contact', ['phoneDisplay', 'phoneTel', 'whatsappE164', 'whatsappDisplay', 'emails', 'address',
    'addressShort', 'mapQuery', 'facebookUrl', 'facebookHandle', 'scheduleLabel']);
  const emails = [];
  if (!Array.isArray(c.emails) || c.emails.length < 1 || c.emails.length > 5) {
    errors.push('contact.emails (de 1 a 5 correos)');
  } else {
    c.emails.forEach((mail, i) => {
      if (typeof mail !== 'string' || mail.length > 254 || !EMAIL.test(mail.trim())) errors.push(`contact.emails[${i}]`);
      else emails.push(mail.trim());
    });
  }
  out.contact = {
    phoneDisplay: text(c, 'phoneDisplay', 'contact.phoneDisplay', 40),
    phoneTel: text(c, 'phoneTel', 'contact.phoneTel', 20, TEL),
    whatsappE164: text(c, 'whatsappE164', 'contact.whatsappE164', 15, WHATSAPP),
    whatsappDisplay: text(c, 'whatsappDisplay', 'contact.whatsappDisplay', 40),
    emails,
    address: text(c, 'address', 'contact.address', 200),
    addressShort: text(c, 'addressShort', 'contact.addressShort', 120),
    mapQuery: text(c, 'mapQuery', 'contact.mapQuery', 200),
    facebookUrl: text(c, 'facebookUrl', 'contact.facebookUrl', 300, URL_HTTPS),
    facebookHandle: text(c, 'facebookHandle', 'contact.facebookHandle', 80),
    scheduleLabel: text(c, 'scheduleLabel', 'contact.scheduleLabel', 160)
  };

  const h = section(input, 'header', ['tagline', 'badgeTemplate']);
  out.header = {
    tagline: text(h, 'tagline', 'header.tagline', 160),
    badgeTemplate: text(h, 'badgeTemplate', 'header.badgeTemplate', 160)
  };

  const he = section(input, 'hero', ['badge', 'title', 'subtitle', 'primaryCta', 'visitCta', 'visitMessage', 'quickLinks',
    'formTitle', 'formSubtitle', 'imageBase']);
  const quickLinks = [];
  if (!Array.isArray(he.quickLinks) || he.quickLinks.length > 6) {
    errors.push('hero.quickLinks (arreglo de hasta 6)');
  } else {
    he.quickLinks.forEach((item, i) => {
      const path = `hero.quickLinks[${i}]`;
      if (!isObj(item)) {
        errors.push(path);
        return;
      }
      unknown(item, ['label', 'message'], path);
      quickLinks.push({
        label: text(item, 'label', `${path}.label`, 80),
        message: text(item, 'message', `${path}.message`, 300)
      });
    });
  }
  out.hero = {
    badge: text(he, 'badge', 'hero.badge', 120),
    title: text(he, 'title', 'hero.title', 200),
    subtitle: text(he, 'subtitle', 'hero.subtitle', 500),
    primaryCta: text(he, 'primaryCta', 'hero.primaryCta', 60),
    visitCta: text(he, 'visitCta', 'hero.visitCta', 60),
    visitMessage: text(he, 'visitMessage', 'hero.visitMessage', 300),
    quickLinks,
    formTitle: text(he, 'formTitle', 'hero.formTitle', 120),
    formSubtitle: text(he, 'formSubtitle', 'hero.formSubtitle', 300),
    imageBase: text(he, 'imageBase', 'hero.imageBase', 200, URL_PATH)
  };

  const f = section(input, 'footer', ['sectionBadge', 'sectionTitle', 'sectionIntro', 'sedeTitle', 'copyrightSuffix']);
  out.footer = {
    sectionBadge: text(f, 'sectionBadge', 'footer.sectionBadge', 120),
    sectionTitle: text(f, 'sectionTitle', 'footer.sectionTitle', 160),
    sectionIntro: text(f, 'sectionIntro', 'footer.sectionIntro', 400),
    sedeTitle: text(f, 'sedeTitle', 'footer.sedeTitle', 120),
    copyrightSuffix: text(f, 'copyrightSuffix', 'footer.copyrightSuffix', 200)
  };

  return errors.length ? { ok: false, errors, config: null } : { ok: true, errors: [], config: out };
}

/** Acepta {version, config} (GET público) o la config directa. */
export function unwrap(payload) {
  if (isObj(payload) && isObj(payload.config) && 'version' in payload) {
    return { version: String(payload.version), config: payload.config };
  }
  return { version: 'local', config: payload };
}

export function checkUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('SCHOOL_BRAND_URL no es una URL válida');
  }
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !local) throw new Error('SCHOOL_BRAND_URL debe ser https (o http://localhost)');
  return url;
}

async function download(url) {
  const response = await fetch(url, {
    redirect: 'error',
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(10_000)
  });
  if (response.status === 404) return { missing: true };
  if (!response.ok) throw new Error(`el servidor respondió ${response.status}`);
  const text = await response.text();
  if (text.length > MAX_CHARS * 2) throw new Error('respuesta demasiado grande');
  return { payload: JSON.parse(text) };
}

function emit(version, gaId) {
  console.log(`brand-version=${version}`);
  console.log(`ga-measurement-id=${gaId}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `brand-version=${version}\nga-measurement-id=${gaId}\n`);
  }
}

export async function main(env = process.env) {
  const out = env.SCHOOL_BRAND_OUT ? resolve(env.SCHOOL_BRAND_OUT) : DEFAULT_OUT;
  const required = env.SCHOOL_BRAND_REQUIRED === 'true';
  let source = { version: 'local', config: JSON.parse(readFileSync(out, 'utf8')) };

  if (env.SCHOOL_BRAND_URL) {
    try {
      const result = await download(checkUrl(env.SCHOOL_BRAND_URL));
      if (result.missing) {
        if (required) throw new Error('aún no hay marca publicada (404)');
        console.warn('Sin marca publicada (404): se usa la configuración del repositorio.');
      } else {
        source = unwrap(result.payload);
      }
    } catch (error) {
      if (required) throw error;
      console.warn(`No se pudo cargar la marca publicada (${error.message}): se usa la del repositorio.`);
    }
  }

  const checked = validateBrand(source.config);
  if (!checked.ok) {
    throw new Error(`Configuración de marca inválida: ${checked.errors.slice(0, 8).join('; ')}`);
  }
  if (source.version !== 'local') {
    writeFileSync(out, JSON.stringify(checked.config, null, 2) + '\n', 'utf8');
  }
  emit(source.version, checked.config.analytics.gaMeasurementId);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
