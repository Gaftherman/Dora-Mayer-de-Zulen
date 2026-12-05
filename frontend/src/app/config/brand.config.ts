import brandJson from './brand.config.json';

/**
 * Configuración de marca por instalación. Una sola fuente (brand.config.json) importada por
 * el build SSG y por el navegador (mismo bundle), validada al cargar: un JSON inválido rompe
 * el build en vez de publicar un sitio a medias.
 */
export interface BrandPalette {
  navy: string;
  sky: string;
  gold: string;
  red: string;
  fog: string;
  action: string;
}

export interface BrandQuickLink {
  label: string;
  message: string;
}

export interface BrandConfig {
  schemaVersion: 1;
  installationId: string;
  analytics: { gaMeasurementId: string };
  identity: {
    shortName: string;
    legalName: string;
    motto: string;
    foundedYear: number;
    city: string;
    crestUrl: string;
    crestAlt: string;
  };
  palette: BrandPalette;
  contact: {
    phoneDisplay: string;
    phoneTel: string;
    whatsappE164: string;
    whatsappDisplay: string;
    emails: string[];
    address: string;
    addressShort: string;
    mapQuery: string;
    facebookUrl: string;
    facebookHandle: string;
    scheduleLabel: string;
  };
  header: { tagline: string; badgeTemplate: string };
  hero: {
    badge: string;
    title: string;
    subtitle: string;
    primaryCta: string;
    visitCta: string;
    visitMessage: string;
    quickLinks: BrandQuickLink[];
    formTitle: string;
    formSubtitle: string;
    imageBase: string;
  };
  footer: {
    sectionBadge: string;
    sectionTitle: string;
    sectionIntro: string;
    sedeTitle: string;
    copyrightSuffix: string;
  };
}

const HEX = /^#[0-9A-Fa-f]{6}$/;
const GA_ID = /^(G-[A-Z0-9]{6,12})?$/;

function fail(path: string): never {
  throw new Error(`brand.config.json inválido: ${path}`);
}

function str(obj: unknown, path: string): string {
  if (typeof obj !== 'string' || obj.trim() === '') {
    fail(path);
  }
  return obj;
}

function rec(obj: unknown, path: string): Record<string, unknown> {
  if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
    fail(path);
  }
  return obj as Record<string, unknown>;
}

function hex(obj: unknown, path: string): string {
  const v = str(obj, path);
  if (!HEX.test(v)) {
    fail(`${path} (se esperaba #RRGGBB)`);
  }
  return v;
}

export function parseBrandConfig(raw: unknown): BrandConfig {
  const r = rec(raw, 'raíz');
  if (r['schemaVersion'] !== 1) {
    fail('schemaVersion debe ser 1');
  }
  const id = rec(r['identity'], 'identity');
  const pal = rec(r['palette'], 'palette');
  const c = rec(r['contact'], 'contact');
  const h = rec(r['header'], 'header');
  const hero = rec(r['hero'], 'hero');
  const f = rec(r['footer'], 'footer');
  const gaRaw = rec(r['analytics'], 'analytics')['gaMeasurementId'] ?? '';
  if (typeof gaRaw !== 'string' || !GA_ID.test(gaRaw)) {
    fail('analytics.gaMeasurementId (vacío o formato G-XXXXXXXXXX)');
  }
  const ga: string = gaRaw;

  const founded = id['foundedYear'];
  if (typeof founded !== 'number' || !Number.isInteger(founded)) {
    fail('identity.foundedYear');
  }
  const emails = c['emails'];
  if (!Array.isArray(emails) || emails.length === 0) {
    fail('contact.emails');
  }
  const links = hero['quickLinks'];
  if (!Array.isArray(links)) {
    fail('hero.quickLinks');
  }

  return {
    schemaVersion: 1,
    installationId: str(r['installationId'], 'installationId'),
    analytics: { gaMeasurementId: ga },
    identity: {
      shortName: str(id['shortName'], 'identity.shortName'),
      legalName: str(id['legalName'], 'identity.legalName'),
      motto: str(id['motto'], 'identity.motto'),
      foundedYear: founded as number,
      city: str(id['city'], 'identity.city'),
      crestUrl: str(id['crestUrl'], 'identity.crestUrl'),
      crestAlt: str(id['crestAlt'], 'identity.crestAlt')
    },
    palette: {
      navy: hex(pal['navy'], 'palette.navy'),
      sky: hex(pal['sky'], 'palette.sky'),
      gold: hex(pal['gold'], 'palette.gold'),
      red: hex(pal['red'], 'palette.red'),
      fog: hex(pal['fog'], 'palette.fog'),
      action: hex(pal['action'], 'palette.action')
    },
    contact: {
      phoneDisplay: str(c['phoneDisplay'], 'contact.phoneDisplay'),
      phoneTel: str(c['phoneTel'], 'contact.phoneTel'),
      whatsappE164: str(c['whatsappE164'], 'contact.whatsappE164'),
      whatsappDisplay: str(c['whatsappDisplay'], 'contact.whatsappDisplay'),
      emails: (emails as unknown[]).map((e, i) => str(e, `contact.emails[${i}]`)),
      address: str(c['address'], 'contact.address'),
      addressShort: str(c['addressShort'], 'contact.addressShort'),
      mapQuery: str(c['mapQuery'], 'contact.mapQuery'),
      facebookUrl: str(c['facebookUrl'], 'contact.facebookUrl'),
      facebookHandle: str(c['facebookHandle'], 'contact.facebookHandle'),
      scheduleLabel: str(c['scheduleLabel'], 'contact.scheduleLabel')
    },
    header: {
      tagline: str(h['tagline'], 'header.tagline'),
      badgeTemplate: str(h['badgeTemplate'], 'header.badgeTemplate')
    },
    hero: {
      badge: str(hero['badge'], 'hero.badge'),
      title: str(hero['title'], 'hero.title'),
      subtitle: str(hero['subtitle'], 'hero.subtitle'),
      primaryCta: str(hero['primaryCta'], 'hero.primaryCta'),
      visitCta: str(hero['visitCta'], 'hero.visitCta'),
      visitMessage: str(hero['visitMessage'], 'hero.visitMessage'),
      quickLinks: (links as unknown[]).map((l, i) => {
        const q = rec(l, `hero.quickLinks[${i}]`);
        return {
          label: str(q['label'], `hero.quickLinks[${i}].label`),
          message: str(q['message'], `hero.quickLinks[${i}].message`)
        };
      }),
      formTitle: str(hero['formTitle'], 'hero.formTitle'),
      formSubtitle: str(hero['formSubtitle'], 'hero.formSubtitle'),
      imageBase: str(hero['imageBase'], 'hero.imageBase')
    },
    footer: {
      sectionBadge: str(f['sectionBadge'], 'footer.sectionBadge'),
      sectionTitle: str(f['sectionTitle'], 'footer.sectionTitle'),
      sectionIntro: str(f['sectionIntro'], 'footer.sectionIntro'),
      sedeTitle: str(f['sedeTitle'], 'footer.sedeTitle'),
      copyrightSuffix: str(f['copyrightSuffix'], 'footer.copyrightSuffix')
    }
  };
}

export const BRAND: BrandConfig = parseBrandConfig(brandJson);

/** wa.me con mensaje opcional (número de la instalación). */
export function brandWhatsappUrl(message?: string): string {
  const base = `https://wa.me/${BRAND.contact.whatsappE164}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function brandTelHref(): string {
  return `tel:${BRAND.contact.phoneTel}`;
}

export function brandMapEmbedUrl(): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(BRAND.contact.mapQuery)}&t=&z=16&ie=UTF8&iwloc=&output=embed`;
}

export function brandMapLink(): string {
  return `https://maps.google.com/?q=${encodeURIComponent(BRAND.contact.mapQuery)}`;
}

export function brandWazeLink(): string {
  return `https://www.waze.com/ul?q=${encodeURIComponent(BRAND.contact.mapQuery)}`;
}

export function brandYearsActive(now: Date = new Date()): number {
  return now.getFullYear() - BRAND.identity.foundedYear;
}

export function brandHeaderBadge(now: Date = new Date()): string {
  return BRAND.header.badgeTemplate
    .replace('{foundedYear}', String(BRAND.identity.foundedYear))
    .replace('{years}', String(brandYearsActive(now)));
}

function rgbTriplet(hexColor: string): string {
  const n = parseInt(hexColor.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/**
 * Publica la paleta como variables CSS en <html>. Seguro en SSG (usa el Document inyectado).
 * Además de --brand-x se expone --brand-x-rgb ("r g b") para usar con opacidad desde Tailwind:
 * brand.navy: 'rgb(var(--brand-navy-rgb) / <alpha-value>)'.
 */
export function applyBrandTheme(doc: Document): void {
  const style = doc.documentElement?.style;
  if (!style) {
    return;
  }
  for (const [name, value] of Object.entries(BRAND.palette)) {
    style.setProperty(`--brand-${name}`, value);
    style.setProperty(`--brand-${name}-rgb`, rgbTriplet(value));
  }
}

/**
 * ID de GA4: el <meta name="ga-measurement-id"> que fija el integrador en el build tiene
 * prioridad sobre el JSON. Solo resuelve el ID; la carga del tag exige consentimiento (opt-in).
 */
export function resolveGaMeasurementId(doc?: Document): string {
  const fromMeta = doc?.querySelector?.('meta[name="ga-measurement-id"]')?.getAttribute('content')?.trim() ?? '';
  const id = fromMeta || BRAND.analytics.gaMeasurementId;
  return GA_ID.test(id) ? id : '';
}
