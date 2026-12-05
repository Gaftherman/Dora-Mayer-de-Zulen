import { afterNextRender, ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { resolveGaMeasurementId } from './config/brand.config';

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

@Component({
  standalone: true,
  selector: 'app-privacy-preferences',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside aria-label="Privacidad" class="bg-slate-50 p-4 text-sm text-slate-800">
      <div class="mx-auto max-w-5xl">
        <a href="/privacidad.html" class="underline">Aviso de privacidad y derechos ARCO</a>
        <a href="/privacidad/arco" class="ml-3 underline">Ejercer derechos ARCO o revocar consentimiento</a>
        @if (open()) {
          <p class="my-2">Podemos medir las visitas al portal público para mejorar su funcionamiento. La elección es opcional y puedes cambiarla.</p>
          <button class="border rounded px-3 py-2 mr-2" (click)="choose(true)">Aceptar analítica</button>
          <button class="border rounded px-3 py-2" (click)="choose(false)">Rechazar analítica</button>
        } @else {
          <button class="ml-3 underline" (click)="open.set(true)">Preferencias de privacidad</button>
        }
        <button class="ml-3 underline" (click)="purposes.set(!purposes())" [attr.aria-expanded]="purposes()"
          aria-controls="privacy-purposes">Finalidades de tus datos</button>
        @if (purposes()) {
          <ul id="privacy-purposes" class="my-2 grid gap-2">
            @for (p of purposeList; track p.code) {
              <li class="border rounded p-2">
                <strong>{{ p.name }}</strong>: {{ p.detail }}
                <a class="ml-2 underline" [href]="'/privacidad/arco?tipo=REVOCACION&finalidad=' + p.code">Revocar esta finalidad</a>
              </li>
            }
          </ul>
        }
      </div>
    </aside>`
})
export class PrivacyPreferencesComponent {
  readonly open = signal(false);
  readonly purposes = signal(false);
  readonly purposeList = [
    { code: 'ADMISION', name: 'Admisión', detail: 'datos del apoderado y del estudiante para atender tu solicitud de admisión.' },
    { code: 'CONSULTAS', name: 'Consultas', detail: 'datos de contacto para responder tu mensaje.' },
    { code: 'SERVICIO', name: 'Libro de Reclamaciones', detail: 'datos del reclamante para tramitar tu reclamo o queja.' },
    { code: 'ANALITICA', name: 'Analítica', detail: 'medición opcional de visitas; se decide con los botones de arriba.' }
  ];
  private readonly storageKey = 'school.analytics.v1';
  private measurementId = '';

  constructor() {
    afterNextRender(() => {
      const id = resolveGaMeasurementId(document);
      if (!/^G-[A-Z0-9]+$/.test(id)) return;
      this.measurementId = id;
      let choice: string | null = null;
      try { choice = localStorage.getItem(this.storageKey); } catch { /* optional storage */ }
      this.open.set(choice === null);
      if (choice === 'allow') this.enable();
    });
  }

  choose(allow: boolean) {
    try { localStorage.setItem(this.storageKey, allow ? 'allow' : 'deny'); } catch { /* tab only */ }
    this.open.set(false);
    if (!this.measurementId) return;
    if (allow) this.enable();
    else {
      Reflect.set(window, 'ga-disable-' + this.measurementId, true);
      for (const pair of document.cookie.split(';')) {
        const name = pair.split('=')[0].trim();
        if (/^_ga($|_)/.test(name)) document.cookie = name + '=; Max-Age=0; Path=/; SameSite=Lax';
      }
    }
  }

  private enable() {
    Reflect.set(window, 'ga-disable-' + this.measurementId, false);
    const w = window as AnalyticsWindow;
    if (document.getElementById('school-ga')) return;
    w.dataLayer ??= [];
    w.gtag = function () { w.dataLayer!.push(arguments); };
    w.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied' });
    w.gtag('js', new Date());
    w.gtag('config', this.measurementId, { send_page_view: false, cookie_domain: 'none',
      allow_google_signals: false, allow_ad_personalization_signals: false });
    w.gtag('event', 'page_view', { page_location: location.origin + '/', page_title: 'Portal institucional',
      page_referrer: '' });
    const script = document.createElement('script');
    script.id = 'school-ga'; script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + this.measurementId;
    document.head.appendChild(script);
  }
}
