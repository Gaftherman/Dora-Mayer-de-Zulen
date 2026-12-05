import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators
} from '@angular/forms';
import { OutlineIconComponent } from '../icon/outline-icon.component';
import { PortalApiService } from '../../services/portal-api.service';
import { BRAND, brandWhatsappUrl } from '../../config/brand.config';

export const DICCIONARIO_GRADOS: Record<string, string[]> = {
  INICIAL: ['Inicial - 3 años', 'Inicial - 4 años', 'Inicial - 5 años'],
  PRIMARIA: [
    '1° de Primaria',
    '2° de Primaria',
    '3° de Primaria',
    '4° de Primaria',
    '5° de Primaria',
    '6° de Primaria'
  ],
  SECUNDARIA: [
    '1° de Secundaria',
    '2° de Secundaria',
    '3° de Secundaria',
    '4° de Secundaria',
    '5° de Secundaria'
  ]
};

/**
 * Validador que garantiza que al menos un medio de contacto (celular o correo) esté presente.
 */
export function atLeastOneContactValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const celular = control.get('celular')?.value?.toString().trim();
    const correo = control.get('correo')?.value?.toString().trim();
    if (!celular && !correo) {
      return { contactRequired: true };
    }
    return null;
  };
}

@Component({
  selector: 'app-hero',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, OutlineIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="matricula" class="relative overflow-hidden pt-10 pb-16 lg:pt-16 lg:pb-24 border-b border-brand-navy/15 bg-brand-navy">
      
      <!-- Imagen única de portada (LCP): responsive, sin rotación -->
      <div class="absolute inset-0 overflow-hidden pointer-events-none">
        <picture>
          <source type="image/avif" [attr.srcset]="heroSrcsetAvif" sizes="100vw" />
          <source type="image/webp" [attr.srcset]="heroSrcset" sizes="100vw" />
          <img
            [src]="heroSrc"
            width="1280"
            height="720"
            fetchpriority="high"
            decoding="async"
            alt="Fachada e instalaciones de la I.E.P. Dora Mayer de Zulen"
            class="absolute inset-0 w-full h-full object-cover object-center"
          />
        </picture>
        <!-- Overlay Azul Marino Equilibrado para Legibilidad y Contraste -->
        <div class="absolute inset-0 bg-gradient-to-r from-brand-navy/90 via-brand-navy/80 to-brand-navy/65 pointer-events-none z-2"></div>
      </div>

      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          
          <!-- COLUMNA IZQUIERDA: Titular, Frase y Dos Botones de Acción -->
          <div class="lg:col-span-7 space-y-6 text-white">
            
            <!-- Etiqueta Conmemorativa Sutil -->
            <div class="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-brand-gold text-xs font-sans font-semibold tracking-wider uppercase">
              <span class="w-2 h-2 rounded-full bg-brand-gold shrink-0"></span>
              <span>{{ brand.hero.badge }}</span>
            </div>

            <!-- UN Titular Editorial en Serif con Interlineado Holgado y Respiración -->
            <h1 class="font-serif text-3xl sm:text-5xl lg:text-[3.25rem] font-bold text-white tracking-normal leading-snug sm:leading-[1.28] lg:leading-[1.25] drop-shadow-xs">
              {{ brand.hero.title }}
            </h1>

            <!-- UNA Frase Sobria y Cercana para la Familia -->
            <p class="text-base sm:text-lg text-white/90 leading-relaxed font-sans max-w-2xl font-normal">
              {{ brand.hero.subtitle }}
            </p>

            <!-- DOS Botones de Acción Directa -->
            <div class="pt-2 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                (click)="scrollToForm()"
                class="px-6 py-3 rounded-sm bg-brand-action hover:bg-mayer-royal-600 text-white text-sm font-sans font-bold tracking-wider uppercase shadow-md transition-all flex items-center space-x-2 cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-white/40"
              >
                <span>{{ brand.hero.primaryCta }}</span>
                <app-icon name="arrow-right" size="15" className="text-brand-gold"></app-icon>
              </button>

              <a
                [href]="visitHref"
                target="_blank"
                rel="noopener noreferrer"
                class="px-6 py-3 rounded-sm bg-white/15 hover:bg-white/25 text-white text-sm font-sans font-semibold tracking-wider uppercase border border-white/30 transition-all flex items-center space-x-2 focus:outline-hidden"
              >
                <app-icon name="calendar" size="15" className="text-brand-gold"></app-icon>
                <span>{{ brand.hero.visitCta }}</span>
              </a>
            </div>

            <!-- Enlaces Secundarios hacia WhatsApp con Mensaje Prellenado Específico -->
            <div class="pt-3 border-t border-white/15 flex flex-wrap items-center gap-4 text-xs font-sans text-white/80">
              <span class="text-white/60">Accesos directos:</span>
              @for (q of quickLinks; track q.label; let last = $last) {
                <a
                  [href]="q.href"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="hover:text-brand-gold underline underline-offset-4 decoration-white/30 transition-colors"
                >
                  {{ q.label }}
                </a>
                @if (!last) {
                  <span class="text-white/30">•</span>
                }
              }
            </div>

          </div>

          <!-- COLUMNA DERECHA: Formulario Corto y Esencial de Admisión -->
          <div id="formulario-admision" class="lg:col-span-5">
            <div class="bg-white rounded-sm border border-brand-navy/15 p-6 sm:p-7 shadow-elevated">
              
              <!-- Encabezado del Formulario -->
              <div class="border-b border-slate-100 pb-4 mb-5">
                <div class="text-xs font-sans text-brand-action font-bold uppercase tracking-wider">
                  Proceso de Admisión {{ currentAdmissionCycle() }}
                </div>
                <h2 class="font-serif text-xl sm:text-2xl font-bold text-brand-navy leading-tight mt-1">
                  {{ brand.hero.formTitle }}
                </h2>
                <p class="text-xs text-slate-500 font-sans mt-1">
                  {{ brand.hero.formSubtitle }}
                </p>
              </div>

              <!-- Formulario Reactivo Angular -->
              <form [formGroup]="leadForm" (ngSubmit)="onSubmit()" class="space-y-3.5">
                
                <!-- Campo Honeypot Oculto (Anti-bot) -->
                <div class="hidden" aria-hidden="true">
                  <input type="text" formControlName="website" tabindex="-1" autocomplete="off" />
                </div>

                <!-- Nombre y Apellidos del Apoderado -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label for="lead-nombres" class="block font-sans text-xs font-semibold text-slate-700 mb-1">
                      Nombres del apoderado *
                    </label>
                    <input
                      id="lead-nombres"
                      type="text"
                      autocomplete="given-name"
                      formControlName="apoderadoNombres"
                      placeholder="Ej. María Elena"
                      class="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm focus:border-brand-action focus:ring-1 focus:ring-brand-action outline-hidden transition"
                    />
                  </div>
                  <div>
                    <label for="lead-apellidos" class="block font-sans text-xs font-semibold text-slate-700 mb-1">
                      Apellidos del apoderado *
                    </label>
                    <input
                      id="lead-apellidos"
                      type="text"
                      autocomplete="family-name"
                      formControlName="apoderadoApellidos"
                      placeholder="Ej. Flores Ríos"
                      class="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm focus:border-brand-action focus:ring-1 focus:ring-brand-action outline-hidden transition"
                    />
                  </div>
                </div>

                <!-- Celular y Correo (Flexibles: al menos uno requerido) -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label for="lead-celular" class="block font-sans text-xs font-semibold text-slate-700 mb-1">
                      Celular WhatsApp *
                      <span class="text-xs text-slate-500 font-normal ml-0.5">(o correo)</span>
                    </label>
                    <input
                      id="lead-celular"
                      type="tel"
                      autocomplete="tel"
                      formControlName="celular"
                      placeholder="987 654 321"
                      maxlength="15"
                      class="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm focus:border-brand-action focus:ring-1 focus:ring-brand-action outline-hidden transition"
                    />
                  </div>
                  <div>
                    <label for="lead-correo" class="block font-sans text-xs font-semibold text-slate-700 mb-1">
                      Correo electrónico *
                      <span class="text-xs text-slate-500 font-normal ml-0.5">(o celular)</span>
                    </label>
                    <input
                      id="lead-correo"
                      type="email"
                      autocomplete="email"
                      formControlName="correo"
                      placeholder="correo@ejemplo.com"
                      class="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm focus:border-brand-action focus:ring-1 focus:ring-brand-action outline-hidden transition"
                    />
                  </div>
                </div>

                <!-- Aviso contextual si falta contacto -->
                @if (leadForm.hasError('contactRequired') && (leadForm.get('celular')?.touched || leadForm.get('correo')?.touched)) {
                  <div class="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xs px-2.5 py-1">
                    * Ingrese al menos un medio de contacto (número celular o correo) para poder comunicarnos.
                  </div>
                }

                <!-- Nombre y Apellidos del Estudiante a Inscribir -->
                <div>
                  <label for="lead-alumno" class="block font-sans text-xs font-semibold text-slate-700 mb-1">
                    Nombres y apellidos del estudiante *
                  </label>
                  <input
                    id="lead-alumno"
                    type="text"
                    formControlName="alumnoNombre"
                    placeholder="Ej. Mateo Flores"
                    class="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm focus:border-brand-action focus:ring-1 focus:ring-brand-action outline-hidden transition"
                  />
                </div>

                <!-- Nivel Educativo y Grado al que Postula (Sincronización Reactiva) -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label for="lead-nivel" class="block font-sans text-xs font-semibold text-slate-700 mb-1">
                      Nivel educativo del estudiante a inscribir *
                    </label>
                    <select
                      id="lead-nivel"
                      formControlName="nivel"
                      (change)="onNivelChange($event)"
                      class="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white focus:border-brand-action focus:ring-1 focus:ring-brand-action outline-hidden transition"
                    >
                      <option value="INICIAL">Inicial (3 a 5 años)</option>
                      <option value="PRIMARIA">Primaria (1° a 6°)</option>
                      <option value="SECUNDARIA">Secundaria (1° a 5°)</option>
                    </select>
                  </div>
                  <div>
                    <label for="lead-grado" class="block font-sans text-xs font-semibold text-slate-700 mb-1">
                      Grado al que postula el estudiante *
                    </label>
                    <select
                      id="lead-grado"
                      formControlName="grado"
                      class="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white focus:border-brand-action focus:ring-1 focus:ring-brand-action outline-hidden transition"
                    >
                      @for (g of gradosDisponibles(); track g) {
                        <option [value]="g">{{ g }}</option>
                      }
                    </select>
                  </div>
                </div>

                <!-- Mensajes de Estado Amables -->
                @if (submitSuccess()) {
                  <div role="status" class="p-3 bg-[#F4F6FB] border border-brand-action/30 rounded-sm text-xs text-brand-navy leading-relaxed">
                    <div class="font-bold">Solicitud registrada.</div>
                    @if (whatsappUrl(); as wa) {
                      <a [href]="wa" target="_blank" rel="noopener noreferrer" class="underline font-semibold">
                        Continuar la atención por WhatsApp
                      </a>
                    } @else {
                      <div>Nos comunicaremos con usted por el medio de contacto indicado.</div>
                    }
                  </div>
                }

                <!-- Consentimiento explícito (Ley 29733): casillas desmarcadas por defecto -->
                <div class="space-y-2 text-xs text-slate-600 font-sans leading-snug">
                  <label class="flex items-start gap-2 cursor-pointer">
                    <input type="checkbox" formControlName="aceptaPoliticaDatos" class="mt-0.5 shrink-0" />
                    <span>
                      Autorizo el tratamiento de mis datos y los del estudiante únicamente para el proceso de admisión.
                      Puedo ejercer mis derechos ARCO escribiendo a {{ brand.contact.emails[0] }}.
                      Lea la <a href="/privacidad.html" target="_blank" rel="noopener noreferrer" class="underline font-semibold text-brand-navy">política de privacidad</a>. *
                    </span>
                  </label>
                  <label class="flex items-start gap-2 cursor-pointer">
                    <input type="checkbox" formControlName="aceptaTerminos" class="mt-0.5 shrink-0" />
                    <span>Acepto los términos y condiciones del proceso de admisión (consulte la <a href="/privacidad.html" target="_blank" rel="noopener noreferrer" class="underline font-semibold text-brand-navy">política de privacidad</a>). *</span>
                  </label>
                </div>

                @if (submitError()) {
                  <div role="alert" class="p-3 bg-slate-50 border border-slate-300 rounded-sm text-xs text-slate-700 leading-relaxed">
                    {{ submitError() }}
                  </div>
                }

                @if (issues().length) {
                  <div id="lead-issues" aria-live="polite" class="p-3 bg-red-50 border border-brand-red/40 rounded-sm text-xs sm:text-sm text-slate-800 leading-relaxed">
                    <div class="font-bold text-brand-red">Para enviar la solicitud falta:</div>
                    <ul class="list-disc pl-5 mt-1">
                      @for (item of issues(); track item) { <li>{{ item }}</li> }
                    </ul>
                  </div>
                }

                <!-- Botón de Envío -->
                <button
                  type="submit"
                  [disabled]="isSubmitting()"
                  class="w-full py-3.5 px-4 rounded-sm bg-brand-action hover:bg-mayer-royal-600 disabled:opacity-70 disabled:cursor-wait text-white text-xs sm:text-sm font-sans font-bold uppercase tracking-wider shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer focus:outline-hidden"
                >
                  @if (isSubmitting()) {
                    <span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Procesando solicitud...</span>
                  } @else {
                    <span class="leading-none">{{ leadForm.get('celular')?.value ? 'Enviar solicitud y continuar por WhatsApp' : 'Enviar solicitud de vacante' }}</span>
                    <app-icon
                      name="whatsapp"
                      size="18"
                      className="text-[#25D366] shrink-0"
                    ></app-icon>
                  }
                </button>

                <p class="text-xs text-slate-500 text-center font-sans">
                  Sus datos están protegidos conforme a la Ley N° 29733 de Protección de Datos Personales.
                </p>

              </form>

            </div>
          </div>

        </div>
      </div>
    </section>
  `
})
export class HeroComponent implements OnInit {
  private fb = inject(FormBuilder);
  private api = inject(PortalApiService);

  isSubmitting = signal<boolean>(false);
  submitSuccess = signal<boolean>(false);
  submitError = signal<string | null>(null);
  issues = signal<string[]>([]);
  whatsappUrl = signal<string | null>(null);

  // Una sola imagen inicial; variantes 480/768/1280/1920 las genera el integrador.
  readonly brand = BRAND;
  readonly visitHref = brandWhatsappUrl(BRAND.hero.visitMessage);
  readonly quickLinks = BRAND.hero.quickLinks.map(q => ({ label: q.label, href: brandWhatsappUrl(q.message) }));

  private readonly heroBase = BRAND.hero.imageBase;
  private static readonly HERO_WIDTHS = [480, 768, 1280, 1920];
  readonly heroSrc = `${this.heroBase}-768.webp`;
  readonly heroSrcset = HeroComponent.srcset(this.heroBase, 'webp');
  readonly heroSrcsetAvif = HeroComponent.srcset(this.heroBase, 'avif');

  private static srcset(base: string, ext: string): string {
    return HeroComponent.HERO_WIDTHS.map(w => `${base}-${w}.${ext} ${w}w`).join(', ');
  }

  // Señal reactiva pura para el nivel seleccionado
  nivelSeleccionado = signal<string>('PRIMARIA');

  gradosDisponibles = computed(() => {
    return DICCIONARIO_GRADOS[this.nivelSeleccionado()] || [];
  });

  currentAdmissionCycle = computed(() => {
    const now = new Date();
    const year = now.getFullYear();
    return now.getMonth() >= 6 ? year + 1 : year;
  });

  leadForm: FormGroup = this.fb.group({
    apoderadoNombres: ['', [Validators.required, Validators.minLength(2)]],
    apoderadoApellidos: ['', [Validators.required, Validators.minLength(2)]],
    documento: [''], // Opcional
    celular: ['', [Validators.pattern(/^[0-9+ ]{9,15}$/)]], // Opcional si hay correo
    correo: ['', [Validators.email]], // Opcional si hay celular
    alumnoNombre: ['', [Validators.required, Validators.minLength(2)]],
    nivel: ['PRIMARIA', Validators.required],
    grado: ['1° de Primaria', Validators.required],
    aceptaPoliticaDatos: [false, Validators.requiredTrue], // Ley 29733: desmarcado por defecto
    aceptaTerminos: [false, Validators.requiredTrue],
    website: [''] // Honeypot
  }, {
    validators: [atLeastOneContactValidator()]
  });

  ngOnInit() {
    // El aviso de campos faltantes se actualiza mientras la persona los completa.
    this.leadForm.valueChanges.subscribe(() => {
      if (this.issues().length) this.issues.set(this.collectIssues());
    });
    // Sincronización reactiva continua del formulario
    this.leadForm.get('nivel')?.valueChanges.subscribe(nivel => {
      if (nivel && nivel !== this.nivelSeleccionado()) {
        this.nivelSeleccionado.set(nivel);
        const grados = DICCIONARIO_GRADOS[nivel] || [];
        if (grados.length > 0 && !grados.includes(this.leadForm.get('grado')?.value)) {
          this.leadForm.get('grado')?.setValue(grados[0]);
        }
      }
    });
  }

  onNivelChange(event?: Event) {
    let nivel = this.leadForm.get('nivel')?.value;
    if (event && event.target) {
      nivel = (event.target as HTMLSelectElement).value;
      this.leadForm.get('nivel')?.setValue(nivel, { emitEvent: false });
    }
    if (nivel) {
      this.nivelSeleccionado.set(nivel);
      const grados = DICCIONARIO_GRADOS[nivel] || [];
      if (grados.length > 0) {
        this.leadForm.get('grado')?.setValue(grados[0]);
      }
    }
  }

  scrollToForm() {
    const formElement = document.getElementById('formulario-admision');
    if (formElement) {
      formElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const firstInput = formElement.querySelector('input') as HTMLInputElement;
      if (firstInput) {
        firstInput.focus();
      }
    }
  }

  setNivelFromExternal(nivel: 'INICIAL' | 'PRIMARIA' | 'SECUNDARIA') {
    this.leadForm.get('nivel')?.setValue(nivel, { emitEvent: false });
    this.nivelSeleccionado.set(nivel);
    const grados = DICCIONARIO_GRADOS[nivel] || [];
    if (grados.length > 0) {
      this.leadForm.get('grado')?.setValue(grados[0]);
    }
    this.scrollToForm();
  }

  private static readonly FIELD_LABELS: Record<string, string> = {
    apoderadoNombres: 'Sus nombres',
    apoderadoApellidos: 'Sus apellidos',
    alumnoNombre: 'Nombres y apellidos del estudiante',
    nivel: 'El nivel educativo del estudiante',
    grado: 'El grado al que postula el estudiante',
    aceptaPoliticaDatos: 'Marcar la autorización de tratamiento de datos',
    aceptaTerminos: 'Marcar la aceptación de los términos del proceso de admisión'
  };

  /** Lista en lenguaje llano lo que impide enviar; así el botón nunca queda inerte sin explicación. */
  private collectIssues(): string[] {
    const found: string[] = [];
    for (const [name, label] of Object.entries(HeroComponent.FIELD_LABELS)) {
      if (this.leadForm.get(name)?.invalid) found.push(label);
    }
    if (this.leadForm.hasError('contactRequired')) found.push('Un celular o un correo para comunicarnos');
    if (this.leadForm.get('celular')?.errors?.['pattern']) found.push('Un celular válido (9 dígitos)');
    if (this.leadForm.get('correo')?.errors?.['email']) found.push('Un correo válido');
    return found;
  }

  private focusFirstIssue(): void {
    const order = ['apoderadoNombres', 'apoderadoApellidos', 'celular', 'correo', 'alumnoNombre', 'nivel', 'grado', 'aceptaPoliticaDatos', 'aceptaTerminos'];
    const name = order.find(n => this.leadForm.get(n)?.invalid)
      ?? (this.leadForm.hasError('contactRequired') ? 'celular' : null);
    const el = name ? document.querySelector<HTMLElement>(`#formulario-admision [formControlName="${name}"]`) : null;
    el?.scrollIntoView({ behavior: 'auto', block: 'center' });
    el?.focus({ preventScroll: true });
  }

  onSubmit() {
    if (this.leadForm.invalid) {
      this.leadForm.markAllAsTouched();
      this.issues.set(this.collectIssues());
      this.focusFirstIssue();
      return;
    }
    this.issues.set([]);

    this.isSubmitting.set(true);
    this.submitError.set(null);
    this.submitSuccess.set(false);
    this.whatsappUrl.set(null);

    const formValue = this.leadForm.value;

    this.api.submitLead({
      apoderadoNombres: formValue.apoderadoNombres,
      apoderadoApellidos: formValue.apoderadoApellidos,
      documento: formValue.documento || undefined,
      celular: formValue.celular || undefined,
      correo: formValue.correo || undefined,
      alumnoNombre: formValue.alumnoNombre,
      nivel: formValue.nivel,
      grado: formValue.grado,
      aceptaPoliticaDatos: formValue.aceptaPoliticaDatos === true,
      aceptaTerminos: formValue.aceptaTerminos === true,
      website: formValue.website
    }).subscribe({
      next: (response) => {
        // Éxito solo si el backend confirmó el registro (data.id presente).
        this.isSubmitting.set(false);
        this.submitSuccess.set(true);
        this.whatsappUrl.set(this.safeWhatsappUrl(response.data?.whatsappRedirectUrl));

        this.leadForm.reset({
          nivel: 'PRIMARIA',
          grado: '1° de Primaria',
          aceptaPoliticaDatos: false,
          aceptaTerminos: false,
          website: ''
        });
        this.nivelSeleccionado.set('PRIMARIA');
      },
      error: (err: unknown) => {
        this.isSubmitting.set(false);
        const msg = err instanceof Error ? err.message : 'No se pudo registrar su solicitud.';
        this.submitError.set(`${msg} Si lo prefiere, escríbanos al WhatsApp ${BRAND.contact.whatsappDisplay}.`);
      }
    });
  }

  /** Solo se enlazan URLs https de WhatsApp; cualquier otro valor se descarta. */
  private safeWhatsappUrl(url?: string): string | null {
    if (!url) {
      return null;
    }
    try {
      const u = new URL(url);
      const ok = u.protocol === 'https:' && (u.hostname === 'wa.me' || u.hostname === 'api.whatsapp.com');
      return ok ? u.toString() : null;
    } catch {
      return null;
    }
  }
}
