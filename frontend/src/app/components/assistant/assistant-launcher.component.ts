import { ChangeDetectionStrategy, Component, HostListener, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom, retry, timer, throwError } from 'rxjs';
import { OutlineIconComponent } from '../icon/outline-icon.component';
import { BRAND, brandMapLink, brandTelHref, brandWhatsappUrl } from '../../config/brand.config';

interface Topic { id: string; pregunta: string }
interface AssistantAction { tipo: 'whatsapp' | 'tel' | 'mapa' | 'seccion'; etiqueta: string; destino: string }
interface Reply { texto: string; acciones: AssistantAction[]; derivar: boolean }
interface Bubble { from: 'user' | 'bot'; text: string; actions: ResolvedAction[] }
interface ResolvedAction { etiqueta: string; href: string | null; section: string | null; external: boolean }

/**
 * Lanzador flotante único con dos canales: el asistente del colegio (preguntas frecuentes con respuestas
 * aprobadas desde el servidor) y WhatsApp directo con mensajes ya escritos. No guarda datos de la familia.
 */
@Component({
  selector: 'app-assistant-launcher',
  standalone: true,
  imports: [ReactiveFormsModule, OutlineIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fixed right-3 bottom-3 sm:right-5 sm:bottom-5 z-40 flex flex-col items-end gap-2 font-sans">
      @switch (view()) {
        @case ('menu') {
          <div id="assistant-menu" class="w-[min(20rem,calc(100vw-1.5rem))] rounded-md border border-brand-navy/20 bg-white p-3 shadow-2xl">
            <p class="px-1 pb-2 text-sm font-semibold text-slate-700">¿Cómo prefieres escribirnos?</p>
            <button id="assistant-open" type="button" (click)="openAssistant()"
              class="flex min-h-14 w-full items-center gap-3 rounded-sm px-3 py-2 text-left text-sm font-semibold text-slate-900 hover:bg-brand-fog focus:outline-none focus:ring-2 focus:ring-brand-action cursor-pointer">
              <span class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-action text-white"><app-icon name="message-circle" [size]="20"></app-icon></span>
              <span>Asistente del colegio<span class="block text-xs font-normal text-slate-600">Respuestas al instante</span></span>
            </button>
            <button id="assistant-whatsapp" type="button" (click)="view.set('whatsapp')"
              class="flex min-h-14 w-full items-center gap-3 rounded-sm px-3 py-2 text-left text-sm font-semibold text-slate-900 hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer">
              <span class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-700 text-white"><app-icon name="whatsapp" [size]="20"></app-icon></span>
              <span>Chat de WhatsApp<span class="block text-xs font-normal text-slate-600">{{ brand.contact.whatsappDisplay }} · con secretaría</span></span>
            </button>
            <p class="mt-1 border-t border-slate-100 px-1 pt-2 text-xs text-slate-600">{{ brand.contact.scheduleLabel }}</p>
          </div>
        }
        @case ('whatsapp') {
          <section id="whatsapp-options" aria-labelledby="whatsapp-heading"
            class="w-[min(22rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-md border border-brand-navy/25 bg-white shadow-2xl">
            <div class="flex items-center justify-between gap-3 bg-emerald-800 px-4 py-3 text-white">
              <h2 id="whatsapp-heading" class="font-sans text-sm font-bold">Chat de WhatsApp</h2>
              <button type="button" (click)="view.set('menu')" aria-label="Volver"
                class="grid h-10 w-10 place-items-center rounded-full hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-white cursor-pointer">
                <app-icon name="arrow-left" [size]="18"></app-icon>
              </button>
            </div>
            <div class="space-y-2 p-3">
              <p class="px-1 text-sm text-slate-700">Elige un mensaje; se abrirá WhatsApp con el texto ya escrito.</p>
              @for (option of whatsappMessages; track option.label) {
                <a [href]="option.href" target="_blank" rel="noopener noreferrer"
                  class="flex min-h-12 items-center justify-between gap-2 rounded-sm border border-emerald-700/30 px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-600">
                  <span>{{ option.label }}</span>
                  <app-icon name="external-link" [size]="16" className="shrink-0 text-emerald-800"></app-icon>
                </a>
              }
            </div>
          </section>
        }
        @case ('assistant') {
          <section id="assistant-panel" aria-labelledby="assistant-heading"
            class="flex w-[min(24rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-6rem)] flex-col overflow-hidden rounded-md border border-brand-navy/25 bg-white shadow-2xl">
            <div class="flex items-center justify-between gap-3 bg-brand-navy px-4 py-3 text-white">
              <h2 id="assistant-heading" class="font-sans text-sm font-bold">Asistente del colegio</h2>
              <button type="button" (click)="close()" aria-label="Cerrar asistente"
                class="grid h-10 w-10 place-items-center rounded-full hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-brand-gold cursor-pointer">
                <app-icon name="close" [size]="18"></app-icon>
              </button>
            </div>
            <div id="assistant-log" class="min-h-0 flex-1 space-y-3 overflow-y-auto p-3" role="log" aria-live="polite" aria-label="Conversación con el asistente">
              <p class="rounded-md bg-brand-fog px-3 py-2 text-sm text-slate-800">
                Hola, soy el asistente del colegio. Elige una pregunta o escribe la tuya. No escribas datos personales.
              </p>
              @for (bubble of bubbles(); track $index) {
                <div [class]="bubble.from === 'user' ? 'ml-8' : 'mr-4'">
                  <p class="rounded-md px-3 py-2 text-sm"
                    [class]="bubble.from === 'user' ? 'bg-brand-action/10 border border-brand-action/30 text-slate-900' : 'bg-brand-fog text-slate-800'">{{ bubble.text }}</p>
                  @if (bubble.actions.length) {
                    <div class="mt-2 flex flex-wrap gap-2">
                      @for (action of bubble.actions; track action.etiqueta) {
                        @if (action.href; as href) {
                          <a [href]="href" [attr.target]="action.external ? '_blank' : null" [attr.rel]="action.external ? 'noopener noreferrer' : null"
                            class="inline-flex min-h-11 items-center rounded-full bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-action focus:outline-none focus:ring-2 focus:ring-brand-gold">{{ action.etiqueta }}</a>
                        } @else {
                          <button type="button" (click)="goTo(action.section)"
                            class="inline-flex min-h-11 items-center rounded-full bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-action focus:outline-none focus:ring-2 focus:ring-brand-gold cursor-pointer">{{ action.etiqueta }}</button>
                        }
                      }
                    </div>
                  }
                </div>
              }
              @if (pending()) {
                <p role="status" class="text-sm text-slate-600">Buscando la respuesta… si el servidor estaba inactivo puede tardar hasta un minuto.</p>
              }
              @if (error()) {
                <p role="alert" class="rounded-md border border-brand-red/30 bg-red-50 px-3 py-2 text-sm text-slate-800">
                  {{ error() }}
                  <a [href]="fallbackWhatsapp" target="_blank" rel="noopener noreferrer" class="ml-1 font-bold text-brand-action underline">Escribir por WhatsApp</a>
                </p>
              }
            </div>
            <div class="border-t border-slate-200 p-3 space-y-2">
              <div class="flex flex-wrap gap-2" aria-label="Preguntas frecuentes">
                @for (topic of topics(); track topic.id) {
                  <button type="button" (click)="askTopic(topic)" [disabled]="pending()"
                    class="min-h-11 rounded-full border border-brand-navy/30 bg-white px-3 text-left text-sm text-brand-navy hover:bg-brand-fog disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-brand-action cursor-pointer">{{ topic.pregunta }}</button>
                }
              </div>
              <form (submit)="$event.preventDefault(); askText()" class="flex gap-2">
                <label for="assistant-input" class="sr-only">Escribe tu pregunta</label>
                <input id="assistant-input" type="text" name="q" maxlength="300" autocomplete="off" [formControl]="question"
                  placeholder="Escribe tu pregunta"
                  class="min-h-11 min-w-0 flex-1 rounded-sm border border-slate-300 px-3 text-base focus:border-brand-action focus:outline-none focus:ring-1 focus:ring-brand-action" />
                <button type="submit" [disabled]="pending() || question.invalid"
                  class="min-h-11 rounded-sm bg-brand-action px-4 text-sm font-bold text-white hover:bg-brand-navy disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-brand-gold cursor-pointer">Enviar</button>
              </form>
            </div>
          </section>
        }
      }
      <button id="assistant-toggle" type="button" [attr.aria-expanded]="view() !== 'closed'" aria-controls="assistant-menu"
        (click)="toggle()"
        class="inline-flex min-h-12 items-center gap-2 rounded-full bg-brand-navy px-5 py-3 text-sm font-bold text-white shadow-lg hover:bg-mayer-navy-600 focus:outline-none focus:ring-2 focus:ring-brand-gold focus:ring-offset-2 cursor-pointer">
        <app-icon [name]="view() === 'closed' ? 'message-circle' : 'close'" [size]="20" className="text-brand-gold"></app-icon>
        <span>{{ view() === 'closed' ? '¿Necesitas ayuda?' : 'Cerrar' }}</span>
      </button>
    </div>
  `
})
export class AssistantLauncherComponent {
  private readonly http = inject(HttpClient);
  readonly brand = BRAND;
  readonly view = signal<'closed' | 'menu' | 'whatsapp' | 'assistant'>('closed');
  readonly topics = signal<Topic[]>([]);
  readonly bubbles = signal<Bubble[]>([]);
  readonly pending = signal(false);
  readonly error = signal('');
  readonly question = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(300)] });
  readonly fallbackWhatsapp = brandWhatsappUrl('Hola, tengo una consulta para secretaría.');
  readonly whatsappMessages = [
    { label: 'Quiero información de admisión', text: 'Hola, quiero información de admisión.' },
    { label: 'Consultar vacantes y pensiones', text: 'Hola, quisiera consultar vacantes y pensiones.' },
    { label: 'Hablar con secretaría', text: 'Hola, quisiera hablar con secretaría.' },
    { label: 'Otra consulta', text: 'Hola, tengo una consulta.' }
  ].map(o => ({ label: o.label, href: brandWhatsappUrl(o.text) }));

  toggle(): void {
    this.view.update(v => (v === 'closed' ? 'menu' : 'closed'));
  }

  close(): void {
    this.view.set('closed');
  }

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (this.view() !== 'closed') this.close();
  }

  openAssistant(): void {
    this.view.set('assistant');
    if (!this.topics().length) void this.loadTopics();
    setTimeout(() => document.getElementById('assistant-input')?.focus({ preventScroll: true }), 0);
  }

  askTopic(topic: Topic): void {
    this.say(topic.pregunta, `topic=${encodeURIComponent(topic.id)}`);
  }

  askText(): void {
    const text = this.question.value.trim();
    if (!text || this.question.invalid || this.pending()) return;
    this.question.reset();
    this.say(text, `q=${encodeURIComponent(text)}`);
  }

  goTo(selector: string | null): void {
    if (!selector) return;
    this.close();
    const target = document.querySelector<HTMLElement>(selector);
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  }

  private async loadTopics(): Promise<void> {
    try {
      this.topics.set(await this.fetch<Topic[]>('/api/assistant/topics'));
    } catch {
      this.error.set('No pudimos cargar las preguntas frecuentes en este momento.');
    }
  }

  private async say(text: string, query: string): Promise<void> {
    this.error.set('');
    this.bubbles.update(list => [...list, { from: 'user', text, actions: [] }]);
    this.pending.set(true);
    this.scrollLog();
    try {
      const reply = await this.fetch<Reply>(`/api/assistant/answer?${query}`);
      this.bubbles.update(list => [...list, { from: 'bot', text: reply.texto, actions: reply.acciones.map(a => this.resolve(a)) }]);
    } catch {
      this.error.set('No pudimos responder ahora.');
    } finally {
      this.pending.set(false);
      this.scrollLog();
    }
  }

  private resolve(action: AssistantAction): ResolvedAction {
    switch (action.tipo) {
      case 'whatsapp': return { etiqueta: action.etiqueta, href: brandWhatsappUrl(action.destino), section: null, external: true };
      case 'tel': return { etiqueta: action.etiqueta, href: brandTelHref(), section: null, external: false };
      case 'mapa': return { etiqueta: action.etiqueta, href: brandMapLink(), section: null, external: true };
      default: return { etiqueta: action.etiqueta, href: null, section: action.destino, external: false };
    }
  }

  /** Reintenta fallos de red o del servidor (arranque en frío del hosting) con espera creciente. */
  private fetch<T>(url: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(url).pipe(retry({
      count: 3,
      delay: (error, attempt) => {
        const status = (error as { status?: number })?.status ?? 0;
        return status === 0 || status >= 500 ? timer(2500 * attempt) : throwError(() => error);
      }
    })));
  }

  private scrollLog(): void {
    setTimeout(() => {
      const log = document.getElementById('assistant-log');
      if (log) log.scrollTop = log.scrollHeight;
    }, 0);
  }
}
