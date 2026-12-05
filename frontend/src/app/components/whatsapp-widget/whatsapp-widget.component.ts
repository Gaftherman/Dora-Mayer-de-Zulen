import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { OutlineIconComponent } from '../icon/outline-icon.component';
import { BRAND, brandWhatsappUrl } from '../../config/brand.config';

interface QuickLink {
  icon: string;
  label: string;
  message: string;
}

/** Panel de atención por WhatsApp en flujo normal de la página (sin elementos flotantes). */
@Component({
  selector: 'app-whatsapp-widget',
  standalone: true,
  imports: [CommonModule, OutlineIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="atencion-whatsapp" aria-labelledby="wa-titulo" class="bg-brand-fog border-t border-brand-navy/10">
      <div class="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div class="bg-white rounded-lg border border-brand-navy/20 overflow-hidden shadow-sm">

          <div class="bg-brand-navy text-white p-4 flex items-center gap-3">
            <div class="relative shrink-0">
              <div class="w-10 h-10 bg-emerald-700 rounded-full flex items-center justify-center">
                <app-icon name="whatsapp" size="20"></app-icon>
              </div>
              <span
                class="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-brand-navy"
                [class.bg-emerald-400]="isOnline()"
                [class.bg-amber-400]="!isOnline()"
              ></span>
            </div>
            <div class="min-w-0">
              <h2 id="wa-titulo" class="font-bold text-sm tracking-wide">Admisión Mayerina por WhatsApp</h2>
              <p class="text-[11px] text-white/90">{{ statusLabel() }}</p>
            </div>
          </div>

          <div
            class="px-4 py-1.5 text-[11px] font-medium flex items-center gap-1 border-b"
            [class.bg-emerald-50]="isOnline()"
            [class.text-emerald-800]="isOnline()"
            [class.bg-amber-50]="!isOnline()"
            [class.text-amber-900]="!isOnline()"
          >
            <app-icon name="clock" [size]="12"></app-icon>
            <span>{{ isOnline() ? 'Secretaría disponible ahora' : 'Horario: Lun-Vie 8:00 a 17:00, Sáb 8:30 a 13:00' }}</span>
          </div>

          <div class="p-4 space-y-3 bg-slate-50 text-xs">
            <p class="bg-white p-3 rounded-md border border-brand-navy/10 text-slate-800 leading-relaxed">
              {{ welcomeMessage() }}
            </p>

            <div class="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Consultas frecuentes</div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              @for (q of quickLinks(); track q.label) {
                <a
                  [href]="waUrl(q.message)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="p-2.5 bg-white hover:bg-slate-50 rounded-md border border-brand-navy/15 text-slate-800 flex items-center justify-between"
                >
                  <span class="font-semibold flex items-center gap-2">
                    <app-icon [name]="q.icon" [size]="14" className="text-brand-sky shrink-0"></app-icon>
                    <span>{{ q.label }}</span>
                  </span>
                  <app-icon name="arrow-right" [size]="13" className="text-slate-400 shrink-0"></app-icon>
                </a>
              }
            </div>

            <a
              [href]="waUrl('Hola Secretaría ' + brand.identity.shortName + ', deseo realizar una consulta general.')"
              target="_blank"
              rel="noopener noreferrer"
              class="w-full py-2.5 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md font-bold text-[11px] uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
            >
              <app-icon name="whatsapp" [size]="14"></app-icon>
              <span>Abrir WhatsApp con mensaje libre</span>
            </a>

            <p class="text-[11px] text-slate-500 text-center">
              También: teléfono {{ brand.contact.phoneDisplay }} · {{ brand.contact.emails[0] }}
            </p>
          </div>
        </div>
      </div>
    </section>
  `
})
export class WhatsappWidgetComponent implements OnInit, OnDestroy {
  private platformId = inject(PLATFORM_ID);
  private clockTimer: ReturnType<typeof setInterval> | null = null;
  readonly brand = BRAND;

  /** null hasta hidratar en navegador: el servidor nunca afirma "en línea". */
  currentTime = signal<Date | null>(null);

  isOnline = computed(() => {
    const now = this.currentTime();
    if (!now) {
      return false;
    }
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Lima',
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23'
    }).formatToParts(now);
    const get = (t: string) => parts.find(p => p.type === t)?.value ?? '';
    const weekday = get('weekday');
    const time = parseInt(get('hour'), 10) + parseInt(get('minute'), 10) / 60;

    if (['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(weekday)) {
      return time >= 8 && time < 17;
    }
    if (weekday === 'Sat') {
      return time >= 8.5 && time < 13;
    }
    return false;
  });

  statusLabel = computed(() =>
    this.isOnline()
      ? `En horario de atención · +${BRAND.contact.whatsappE164}`
      : `Fuera de horario · +${BRAND.contact.whatsappE164}`
  );

  welcomeMessage = computed(() =>
    this.isOnline()
      ? `¡Hola! Bienvenido a ${BRAND.identity.shortName}. La secretaría atiende en este momento. ¿En qué podemos orientarle?`
      : '¡Hola! El horario de secretaría es de lunes a viernes de 8:00 a 17:00 y sábados de 8:30 a 13:00. Déjenos su consulta y le responderemos en el siguiente horario laboral.'
  );

  quickLinks = computed<QuickLink[]>(() => {
    const now = this.currentTime();
    const year = now ? now.getFullYear() : new Date().getFullYear();
    return [
      { icon: 'clipboard-list', label: `Matrícula ${year} (nuevo)`, message: `Hola, deseo información sobre la matrícula ${year} para alumno nuevo.` },
      { icon: 'currency', label: 'Pensiones y vacantes', message: 'Hola, quisiera consultar las pensiones y las vacantes disponibles.' },
      { icon: 'sun', label: 'Vacaciones Útiles', message: 'Hola, deseo información sobre los talleres de Vacaciones Útiles.' },
      { icon: 'map-pin', label: 'Horarios y ubicación', message: `Hola, ¿cuál es el horario de atención y la dirección exacta en ${BRAND.identity.city}?` }
    ];
  });

  ngOnInit() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.currentTime.set(new Date());
    this.clockTimer = setInterval(() => this.currentTime.set(new Date()), 60000);
  }

  ngOnDestroy() {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
  }

  waUrl(message: string): string {
    return brandWhatsappUrl(message);
  }
}
