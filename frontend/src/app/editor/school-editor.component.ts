import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { BRAND, BrandConfig, parseBrandConfig } from '../config/brand.config';

interface SessionView {
  username: string;
  displayName: string;
  role: 'SECRETARIA' | 'TESORERIA' | 'FAMILY';
  csrf: string;
}

interface PublishedView {
  version: number;
  publishedAt: string;
  config: BrandConfig;
}

interface VersionRow {
  id: number;
  note: string;
  createdBy: string;
  createdAt: string;
  revertedFrom: number | null;
  published: boolean;
}

interface EditorView {
  draft: BrandConfig | null;
  draftBy: string | null;
  draftUpdatedAt: string | null;
  published: PublishedView | null;
  versions: VersionRow[];
  unpublishedChanges: boolean;
}

type Phase = 'loading' | 'anonymous' | 'forbidden' | 'ready' | 'unavailable';
type Kind = 'text' | 'textarea' | 'color' | 'number' | 'lines';

interface Field {
  path: string;
  label: string;
  kind: Kind;
  hint?: string;
}

interface Group {
  id: string;
  title: string;
  fields: Field[];
}

const GROUPS: Group[] = [
  {
    id: 'identidad',
    title: 'Identidad',
    fields: [
      { path: 'installationId', label: 'Identificador de la instalación', kind: 'text', hint: 'minúsculas, números y guiones' },
      { path: 'identity.shortName', label: 'Nombre corto', kind: 'text' },
      { path: 'identity.legalName', label: 'Nombre legal', kind: 'text' },
      { path: 'identity.motto', label: 'Lema', kind: 'text' },
      { path: 'identity.foundedYear', label: 'Año de fundación', kind: 'number' },
      { path: 'identity.city', label: 'Distrito / ciudad', kind: 'text' },
      { path: 'identity.crestUrl', label: 'Escudo (ruta o URL https)', kind: 'text' },
      { path: 'identity.crestAlt', label: 'Texto alternativo del escudo', kind: 'text' }
    ]
  },
  {
    id: 'colores',
    title: 'Colores',
    fields: [
      { path: 'palette.navy', label: 'Azul institucional', kind: 'color' },
      { path: 'palette.sky', label: 'Celeste', kind: 'color' },
      { path: 'palette.gold', label: 'Dorado', kind: 'color' },
      { path: 'palette.red', label: 'Rojo del escudo', kind: 'color' },
      { path: 'palette.fog', label: 'Fondo', kind: 'color' },
      { path: 'palette.action', label: 'Acción (botones)', kind: 'color' }
    ]
  },
  {
    id: 'contactos',
    title: 'Contactos',
    fields: [
      { path: 'contact.phoneDisplay', label: 'Teléfono (visible)', kind: 'text' },
      { path: 'contact.phoneTel', label: 'Teléfono (enlace tel:)', kind: 'text', hint: 'Ej. +5114815770' },
      { path: 'contact.whatsappE164', label: 'WhatsApp (solo dígitos, con país)', kind: 'text', hint: 'Ej. 51966057981' },
      { path: 'contact.whatsappDisplay', label: 'WhatsApp (visible)', kind: 'text' },
      { path: 'contact.emails', label: 'Correos (uno por línea)', kind: 'lines' },
      { path: 'contact.address', label: 'Dirección completa', kind: 'text' },
      { path: 'contact.addressShort', label: 'Dirección corta', kind: 'text' },
      { path: 'contact.mapQuery', label: 'Búsqueda del mapa', kind: 'text' },
      { path: 'contact.facebookUrl', label: 'Facebook (URL https)', kind: 'text' },
      { path: 'contact.facebookHandle', label: 'Facebook (usuario visible)', kind: 'text' },
      { path: 'contact.scheduleLabel', label: 'Horario de atención', kind: 'text' }
    ]
  },
  {
    id: 'textos',
    title: 'Textos del sitio',
    fields: [
      { path: 'header.tagline', label: 'Encabezado: lema', kind: 'text' },
      { path: 'header.badgeTemplate', label: 'Encabezado: insignia', kind: 'text', hint: 'Use {foundedYear} y {years}' },
      { path: 'hero.badge', label: 'Portada: etiqueta', kind: 'text' },
      { path: 'hero.title', label: 'Portada: título', kind: 'textarea' },
      { path: 'hero.subtitle', label: 'Portada: subtítulo', kind: 'textarea' },
      { path: 'hero.primaryCta', label: 'Portada: botón principal', kind: 'text' },
      { path: 'hero.visitCta', label: 'Portada: botón de visita', kind: 'text' },
      { path: 'hero.visitMessage', label: 'Portada: mensaje de WhatsApp para visita', kind: 'textarea' },
      { path: 'hero.formTitle', label: 'Formulario: título', kind: 'text' },
      { path: 'hero.formSubtitle', label: 'Formulario: subtítulo', kind: 'text' },
      { path: 'footer.sectionBadge', label: 'Pie: etiqueta', kind: 'text' },
      { path: 'footer.sectionTitle', label: 'Pie: título', kind: 'text' },
      { path: 'footer.sectionIntro', label: 'Pie: introducción', kind: 'textarea' },
      { path: 'footer.sedeTitle', label: 'Pie: título de la sede', kind: 'text' },
      { path: 'footer.copyrightSuffix', label: 'Pie: derechos', kind: 'text' }
    ]
  }
];

function getAt(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => (acc as Record<string, unknown> | undefined)?.[key], obj);
}

function setAt(obj: BrandConfig, path: string, value: unknown): BrandConfig {
  const copy = structuredClone(obj) as unknown as Record<string, unknown>;
  const keys = path.split('.');
  let node = copy;
  for (const key of keys.slice(0, -1)) {
    node = node[key] as Record<string, unknown>;
  }
  node[keys[keys.length - 1]] = value;
  return copy as unknown as BrandConfig;
}

@Component({
  selector: 'app-school-editor',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-[#F8FAFC] text-[#1E2A4A] font-sans">
      <header class="bg-[#0F296B] text-white px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
        <h1 class="font-serif text-xl font-bold">Editor del sitio del colegio</h1>
        <nav class="flex gap-4 text-sm">
          <a href="/" class="underline">Ver sitio</a>
          <a href="/secretaria" class="underline">Panel de secretaría</a>
        </nav>
      </header>

      @switch (phase()) {
        @case ('loading') {
          <p class="p-8 text-sm" role="status">Cargando editor…</p>
        }
        @case ('anonymous') {
          <section class="max-w-xl mx-auto p-8 space-y-3">
            <h2 class="font-serif text-lg font-bold text-[#0F296B]">Necesita iniciar sesión</h2>
            <p class="text-sm">El editor usa la sesión de secretaría. No hay un inicio de sesión independiente.</p>
            <a href="/secretaria" class="inline-block px-4 py-2 rounded-sm bg-[#254EB6] text-white text-sm font-bold">
              Ir a /secretaria para iniciar sesión
            </a>
          </section>
        }
        @case ('forbidden') {
          <section class="max-w-xl mx-auto p-8 space-y-3">
            <h2 class="font-serif text-lg font-bold text-[#0F296B]">Cuenta sin permiso</h2>
            <p class="text-sm" role="alert">Solo la cuenta de secretaría puede editar el sitio.</p>
            <a href="/secretaria" class="underline text-sm">Volver a /secretaria</a>
          </section>
        }
        @case ('unavailable') {
          <section class="max-w-xl mx-auto p-8 space-y-3">
            <h2 class="font-serif text-lg font-bold text-[#0F296B]">Editor no disponible</h2>
            <p class="text-sm" role="alert">{{ message() }}</p>
            <button type="button" (click)="load()" class="px-4 py-2 rounded-sm bg-[#0F296B] text-white text-sm font-bold cursor-pointer">Reintentar</button>
          </section>
        }
        @case ('ready') {
          <div class="grid grid-cols-1 xl:grid-cols-2 gap-6 p-4 sm:p-8">

            <!-- ================= FORMULARIO ================= -->
            <section aria-labelledby="ed-config" class="space-y-6">
              <div class="flex flex-wrap items-center gap-3">
                <h2 id="ed-config" class="font-serif text-lg font-bold text-[#0F296B]">Configuración institucional</h2>
                <span class="text-xs px-2 py-0.5 rounded-full border"
                      [class]="dirty() ? 'border-amber-400 bg-amber-50 text-amber-900' : 'border-emerald-300 bg-emerald-50 text-emerald-800'">
                  {{ dirty() ? 'Cambios sin guardar' : 'Borrador guardado' }}
                </span>
                @if (view()?.unpublishedChanges) {
                  <span class="text-xs px-2 py-0.5 rounded-full border border-sky-300 bg-sky-50 text-sky-900">Borrador sin publicar</span>
                }
              </div>

              @if (message()) {
                <p role="status" class="p-3 rounded-sm border border-emerald-300 bg-emerald-50 text-sm text-emerald-900">{{ message() }}</p>
              }
              @if (errorMessage()) {
                <p role="alert" class="p-3 rounded-sm border border-red-300 bg-red-50 text-sm text-red-900">{{ errorMessage() }}</p>
              }
              @if (validationError()) {
                <p role="alert" class="p-3 rounded-sm border border-amber-300 bg-amber-50 text-sm text-amber-900">{{ validationError() }}</p>
              }

              @for (group of groups; track group.id) {
                <fieldset class="bg-white border border-[#0F296B]/15 rounded-sm p-4 space-y-3">
                  <legend class="px-1 font-bold text-[#0F296B] text-sm">{{ group.title }}</legend>
                  @for (field of group.fields; track field.path) {
                    <div>
                      <label [for]="'f-' + field.path" class="block text-xs font-bold mb-1">{{ field.label }}</label>
                      @switch (field.kind) {
                        @case ('color') {
                          <div class="flex items-center gap-2">
                            <input type="color" [id]="'f-' + field.path" [value]="text(field.path)"
                                   (input)="setText(field.path, $any($event.target).value)"
                                   class="h-9 w-12 border border-slate-300 rounded-sm" />
                            <input type="text" [value]="text(field.path)" [attr.aria-label]="field.label + ' (hex)'"
                                   (input)="setText(field.path, $any($event.target).value)"
                                   class="w-32 text-xs px-2 py-2 border border-slate-300 rounded-sm font-mono" />
                          </div>
                        }
                        @case ('textarea') {
                          <textarea rows="3" [id]="'f-' + field.path" [value]="text(field.path)"
                                    (input)="setText(field.path, $any($event.target).value)"
                                    class="w-full text-sm px-3 py-2 border border-slate-300 rounded-sm"></textarea>
                        }
                        @case ('number') {
                          <input type="number" [id]="'f-' + field.path" [value]="text(field.path)"
                                 (input)="setNumber(field.path, $any($event.target).value)"
                                 class="w-40 text-sm px-3 py-2 border border-slate-300 rounded-sm" />
                        }
                        @case ('lines') {
                          <textarea rows="3" [id]="'f-' + field.path" [value]="lines(field.path)"
                                    (input)="setLines(field.path, $any($event.target).value)"
                                    class="w-full text-sm px-3 py-2 border border-slate-300 rounded-sm"></textarea>
                        }
                        @default {
                          <input type="text" [id]="'f-' + field.path" [value]="text(field.path)"
                                 (input)="setText(field.path, $any($event.target).value)"
                                 class="w-full text-sm px-3 py-2 border border-slate-300 rounded-sm" />
                        }
                      }
                      @if (field.hint) {
                        <p class="text-[11px] text-slate-500 mt-0.5">{{ field.hint }}</p>
                      }
                    </div>
                  }
                </fieldset>
              }

              <fieldset class="bg-white border border-[#0F296B]/15 rounded-sm p-4 space-y-3">
                <legend class="px-1 font-bold text-[#0F296B] text-sm">Accesos rápidos de WhatsApp (máx. 6)</legend>
                @for (link of config().hero.quickLinks; track $index; let i = $index) {
                  <div class="grid grid-cols-1 sm:grid-cols-[1fr_2fr_auto] gap-2 items-end">
                    <div>
                      <label [for]="'ql-label-' + i" class="block text-xs font-bold mb-1">Etiqueta {{ i + 1 }}</label>
                      <input type="text" [id]="'ql-label-' + i" [value]="link.label"
                             (input)="setQuickLink(i, 'label', $any($event.target).value)"
                             class="w-full text-sm px-3 py-2 border border-slate-300 rounded-sm" />
                    </div>
                    <div>
                      <label [for]="'ql-msg-' + i" class="block text-xs font-bold mb-1">Mensaje {{ i + 1 }}</label>
                      <input type="text" [id]="'ql-msg-' + i" [value]="link.message"
                             (input)="setQuickLink(i, 'message', $any($event.target).value)"
                             class="w-full text-sm px-3 py-2 border border-slate-300 rounded-sm" />
                    </div>
                    <button type="button" (click)="removeQuickLink(i)"
                            class="px-3 py-2 text-xs border border-slate-300 rounded-sm cursor-pointer">Quitar</button>
                  </div>
                }
                <button type="button" (click)="addQuickLink()" [disabled]="config().hero.quickLinks.length >= 6"
                        class="px-3 py-2 text-xs border border-slate-300 rounded-sm cursor-pointer disabled:opacity-50">Agregar acceso</button>
              </fieldset>

              <fieldset class="bg-white border border-[#0F296B]/15 rounded-sm p-4 space-y-3">
                <legend class="px-1 font-bold text-[#0F296B] text-sm">Analítica (GA4)</legend>
                <label for="f-ga" class="block text-xs font-bold mb-1">ID de medición (vacío = sin GA)</label>
                <input type="text" id="f-ga" [value]="config().analytics.gaMeasurementId" placeholder="G-XXXXXXXXXX"
                       (input)="setText('analytics.gaMeasurementId', $any($event.target).value)"
                       class="w-56 text-sm px-3 py-2 border border-slate-300 rounded-sm font-mono" />
                <p class="text-[11px] text-slate-500">GA4 solo se carga con consentimiento del visitante (opt-in).</p>
              </fieldset>

              <div class="bg-white border border-[#0F296B]/15 rounded-sm p-4 space-y-3">
                <label for="f-note" class="block text-xs font-bold">Nota de la versión (opcional)</label>
                <input type="text" id="f-note" maxlength="200" [value]="note()"
                       (input)="note.set($any($event.target).value)"
                       class="w-full text-sm px-3 py-2 border border-slate-300 rounded-sm" />
                <div class="flex flex-wrap gap-3">
                  <button type="button" (click)="saveDraft()" [disabled]="busy() || !!validationError() || !dirty()"
                          class="px-4 py-2 rounded-sm border border-[#0F296B] text-[#0F296B] text-sm font-bold cursor-pointer disabled:opacity-50">
                    Guardar borrador
                  </button>
                  <button type="button" (click)="publish()" [disabled]="busy() || !!validationError()"
                          class="px-4 py-2 rounded-sm bg-[#254EB6] text-white text-sm font-bold cursor-pointer disabled:opacity-50">
                    Publicar versión
                  </button>
                  <button type="button" (click)="resetToPublished()" [disabled]="busy() || !view()?.published"
                          class="px-4 py-2 rounded-sm border border-slate-300 text-sm cursor-pointer disabled:opacity-50">
                    Descartar cambios locales
                  </button>
                </div>
                <p class="text-[11px] text-slate-500">
                  Publicar crea una versión inmutable y actualiza al instante el endpoint público. El sitio estático en
                  producción cambia cuando el CI reconstruye Pages con SCHOOL_BRAND_URL.
                </p>
              </div>
            </section>

            <!-- ================= PREVIEW + VERSIONES ================= -->
            <section class="space-y-6" aria-labelledby="ed-preview">
              <div class="flex flex-wrap items-center gap-3">
                <h2 id="ed-preview" class="font-serif text-lg font-bold text-[#0F296B]">Vista previa</h2>
                <div role="group" aria-label="Origen de la vista previa" class="flex text-xs">
                  <button type="button" (click)="previewSource.set('draft')" [attr.aria-pressed]="previewSource() === 'draft'"
                          class="px-3 py-1.5 border border-slate-300 rounded-l-sm cursor-pointer"
                          [class.bg-[#0F296B]]="previewSource() === 'draft'" [class.text-white]="previewSource() === 'draft'">Borrador (en edición)</button>
                  <button type="button" (click)="previewSource.set('published')" [attr.aria-pressed]="previewSource() === 'published'"
                          [disabled]="!view()?.published"
                          class="px-3 py-1.5 border border-slate-300 rounded-r-sm cursor-pointer disabled:opacity-50"
                          [class.bg-[#0F296B]]="previewSource() === 'published'" [class.text-white]="previewSource() === 'published'">Publicada</button>
                </div>
              </div>

              <div class="border border-[#0F296B]/20 rounded-sm overflow-hidden bg-white" aria-label="Vista previa del sitio">
                <div class="px-4 py-2 text-[11px] text-white flex flex-wrap justify-between gap-2" [style.background]="preview().palette.navy">
                  <span>{{ preview().contact.phoneDisplay }} · WhatsApp {{ preview().contact.whatsappDisplay }}</span>
                  <span [style.color]="preview().palette.gold" class="font-bold">{{ previewBadge() }}</span>
                </div>
                <div class="px-4 py-3 flex items-center gap-3 border-b border-slate-200">
                  <img [src]="preview().identity.crestUrl" [alt]="preview().identity.crestAlt" class="w-12 h-12 object-contain" />
                  <div class="min-w-0">
                    <div class="font-serif font-bold truncate" [style.color]="preview().palette.navy">{{ preview().identity.shortName }}</div>
                    <div class="text-xs text-slate-500 truncate">{{ preview().header.tagline }}</div>
                  </div>
                </div>
                <div class="px-4 py-8 space-y-3 text-white" [style.background]="preview().palette.navy">
                  <div class="text-[11px] font-bold uppercase" [style.color]="preview().palette.gold">{{ preview().hero.badge }}</div>
                  <div class="font-serif text-2xl font-bold leading-snug">{{ preview().hero.title }}</div>
                  <p class="text-sm opacity-90">{{ preview().hero.subtitle }}</p>
                  <div class="flex flex-wrap gap-2">
                    <span class="px-4 py-2 rounded-sm text-xs font-bold" [style.background]="preview().palette.action">{{ preview().hero.primaryCta }}</span>
                    <span class="px-4 py-2 rounded-sm text-xs font-bold bg-white/15">{{ preview().hero.visitCta }}</span>
                  </div>
                  <div class="text-xs opacity-90 flex flex-wrap gap-3 underline">
                    @for (q of preview().hero.quickLinks; track $index) {
                      <span>{{ q.label }}</span>
                    }
                  </div>
                </div>
                <div class="px-4 py-5 space-y-1 text-xs" [style.background]="preview().palette.fog">
                  <div class="font-serif font-bold text-base" [style.color]="preview().palette.navy">{{ preview().footer.sectionTitle }}</div>
                  <p class="text-slate-600">{{ preview().footer.sectionIntro }}</p>
                  <div><strong>{{ preview().footer.sedeTitle }}:</strong> {{ preview().contact.address }}</div>
                  <div>{{ preview().contact.scheduleLabel }}</div>
                  @for (mail of preview().contact.emails; track mail) {
                    <div>{{ mail }}</div>
                  }
                  <div class="text-slate-500 pt-1">© {{ preview().identity.shortName }} · {{ preview().footer.copyrightSuffix }}</div>
                </div>
              </div>

              <section aria-labelledby="ed-versions" class="bg-white border border-[#0F296B]/15 rounded-sm p-4 space-y-3">
                <h2 id="ed-versions" class="font-serif text-lg font-bold text-[#0F296B]">Versiones publicadas</h2>
                @if (view()?.versions?.length) {
                  <ul class="divide-y divide-slate-200 text-sm">
                    @for (v of view()!.versions; track v.id) {
                      <li class="py-2 flex flex-wrap items-center justify-between gap-2">
                        <div class="min-w-0">
                          <div class="font-bold">
                            Versión {{ v.id }}
                            @if (v.published) {
                              <span class="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900">En producción</span>
                            }
                          </div>
                          <div class="text-xs text-slate-500">{{ v.createdAt | date: 'dd/MM/yyyy HH:mm' }} · {{ v.createdBy }} · {{ v.note }}</div>
                        </div>
                        @if (!v.published) {
                          <button type="button" (click)="revert(v.id)" [disabled]="busy()"
                                  class="px-3 py-1.5 text-xs border rounded-sm cursor-pointer disabled:opacity-50"
                                  [class]="confirmRevert() === v.id ? 'border-red-500 text-red-700 font-bold' : 'border-slate-300'">
                            {{ confirmRevert() === v.id ? 'Confirmar reversión' : 'Revertir a esta versión' }}
                          </button>
                        }
                      </li>
                    }
                  </ul>
                } @else {
                  <p class="text-sm text-slate-600">Aún no hay versiones publicadas.</p>
                }
              </section>
            </section>
          </div>
        }
      }
    </main>
  `
})
export class SchoolEditorComponent implements OnInit {
  private http = inject(HttpClient);
  private platformId = inject(PLATFORM_ID);

  readonly groups = GROUPS;
  phase = signal<Phase>('loading');
  session = signal<SessionView | null>(null);
  view = signal<EditorView | null>(null);
  config = signal<BrandConfig>(structuredClone(BRAND));
  note = signal('');
  busy = signal(false);
  message = signal('');
  errorMessage = signal('');
  confirmRevert = signal<number | null>(null);
  previewSource = signal<'draft' | 'published'>('draft');

  /** Referencia contra la que se mide "cambios sin guardar": borrador, o publicada, o ninguna. */
  private baseline = computed(() => {
    const v = this.view();
    return JSON.stringify(v?.draft ?? v?.published?.config ?? null);
  });
  dirty = computed(() => JSON.stringify(this.config()) !== this.baseline());

  validationError = computed(() => {
    try {
      parseBrandConfig(this.config());
      return '';
    } catch (e) {
      return e instanceof Error ? e.message : 'Configuración inválida';
    }
  });

  preview = computed<BrandConfig>(() => {
    const published = this.view()?.published?.config;
    return this.previewSource() === 'published' && published ? published : this.config();
  });

  previewBadge = computed(() => {
    const c = this.preview();
    return c.header.badgeTemplate
      .replace('{foundedYear}', String(c.identity.foundedYear))
      .replace('{years}', String(new Date().getFullYear() - c.identity.foundedYear));
  });

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      void this.load();
    }
  }

  async load(): Promise<void> {
    this.phase.set('loading');
    this.errorMessage.set('');
    try {
      const session = await firstValueFrom(this.http.get<SessionView>('/api/portal/session'));
      this.session.set(session);
      if (session.role !== 'SECRETARIA') {
        this.phase.set('forbidden');
        return;
      }
      this.apply(await firstValueFrom(this.http.get<EditorView>('/api/portal/staff/school-editor')), true);
      this.phase.set('ready');
    } catch (error) {
      this.handleLoadError(error);
    }
  }

  text(path: string): string {
    const value = getAt(this.config(), path);
    return value === undefined || value === null ? '' : String(value);
  }

  lines(path: string): string {
    const value = getAt(this.config(), path);
    return Array.isArray(value) ? value.join('\n') : '';
  }

  setText(path: string, value: string): void {
    this.config.update(c => setAt(c, path, value));
  }

  setNumber(path: string, value: string): void {
    const n = Number(value);
    this.config.update(c => setAt(c, path, Number.isFinite(n) ? n : 0));
  }

  setLines(path: string, value: string): void {
    this.config.update(c => setAt(c, path, value.split('\n').map(s => s.trim()).filter(Boolean)));
  }

  setQuickLink(index: number, key: 'label' | 'message', value: string): void {
    this.config.update(c => setAt(c, `hero.quickLinks.${index}.${key}`, value));
  }

  addQuickLink(): void {
    this.config.update(c => setAt(c, 'hero.quickLinks', [...c.hero.quickLinks, { label: 'Nuevo acceso', message: 'Hola, deseo información.' }]));
  }

  removeQuickLink(index: number): void {
    this.config.update(c => setAt(c, 'hero.quickLinks', c.hero.quickLinks.filter((_, i) => i !== index)));
  }

  resetToPublished(): void {
    const published = this.view()?.published?.config;
    if (published) {
      this.config.set(structuredClone(published));
      this.message.set('Cambios locales descartados. Guarde el borrador si desea conservarlo.');
    }
  }

  async saveDraft(): Promise<void> {
    await this.run('Borrador guardado.', () => this.putDraft());
  }

  async publish(): Promise<void> {
    await this.run('', async () => {
      if (this.dirty()) {
        await this.putDraft();
      }
      const view = await firstValueFrom(this.http.post<EditorView>(
        '/api/portal/staff/school-editor/publish', { note: this.note() }, { headers: this.headers() }));
      this.apply(view, false);
      this.note.set('');
      this.previewSource.set('published');
      this.message.set(`Versión ${view.published?.version ?? ''} publicada. Ya está en el endpoint público; ` +
        'el sitio en producción cambia cuando el CI reconstruya Pages.');
    });
  }

  async revert(id: number): Promise<void> {
    if (this.confirmRevert() !== id) {
      this.confirmRevert.set(id);
      return;
    }
    this.confirmRevert.set(null);
    await this.run('', async () => {
      const view = await firstValueFrom(this.http.post<EditorView>(
        `/api/portal/staff/school-editor/versions/${id}/revert`, null, { headers: this.headers() }));
      this.apply(view, false);
      this.previewSource.set('published');
      this.message.set(`Se revirtió a la versión ${id}; ahora es la versión ${view.published?.version}.`);
    });
  }

  private async putDraft(): Promise<void> {
    const view = await firstValueFrom(this.http.put<EditorView>(
      '/api/portal/staff/school-editor/draft', this.config(), { headers: this.headers() }));
    this.apply(view, false);
  }

  private apply(view: EditorView, replaceConfig: boolean): void {
    this.view.set(view);
    if (replaceConfig) {
      this.config.set(structuredClone(view.draft ?? view.published?.config ?? BRAND));
    }
    if (!view.published) {
      this.previewSource.set('draft');
    }
  }

  private headers(): HttpHeaders {
    return new HttpHeaders({
      'X-Requested-With': 'DoraPortal',
      'X-Portal-CSRF': this.session()?.csrf ?? ''
    });
  }

  private async run(success: string, action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.errorMessage.set('');
    this.message.set('');
    try {
      await action();
      if (success) {
        this.message.set(success);
      }
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.phase.set('anonymous');
      } else {
        this.errorMessage.set(this.describe(error));
      }
    } finally {
      this.busy.set(false);
    }
  }

  private handleLoadError(error: unknown): void {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      this.phase.set('anonymous');
    } else if (error instanceof HttpErrorResponse && error.status === 403) {
      this.phase.set('forbidden');
    } else {
      this.message.set(this.describe(error));
      this.phase.set('unavailable');
    }
  }

  private describe(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const detail = (error.error as { detail?: string } | null)?.detail;
      if (detail) {
        return detail;
      }
      if (error.status === 0) {
        return 'Sin conexión con el servidor.';
      }
      return `El servidor respondió ${error.status}.`;
    }
    return 'Ocurrió un error inesperado.';
  }
}
