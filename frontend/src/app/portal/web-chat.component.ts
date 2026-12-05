import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { AreaApi, WebChat, portalError } from './area-api';
import { OutlineIconComponent } from '../components/icon/outline-icon.component';
import { BRAND, brandWhatsappUrl } from '../config/brand.config';

/**
 * Lanzador flotante único: ofrece dos canales (WhatsApp o chat en línea con secretaría) sin ocupar espacio en la página.
 * El botón y el panel conservan los ids web-chat-toggle / web-chat-panel que usan las pruebas de Selenium.
 */
@Component({
  selector: 'app-web-chat',
  standalone: true,
  imports: [ReactiveFormsModule, OutlineIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fixed right-3 bottom-3 sm:right-5 sm:bottom-5 z-40 flex flex-col items-end gap-2 font-sans">
      @if (open()) {
        <section id="web-chat-panel" aria-labelledby="web-chat-heading"
          class="w-[min(24rem,calc(100vw-1.5rem))] max-h-[75vh] overflow-y-auto rounded-md border border-brand-navy/25 bg-white shadow-2xl">
          <div class="sticky top-0 flex items-center justify-between gap-3 bg-brand-navy px-4 py-3 text-white">
            <h2 id="web-chat-heading" class="font-sans text-sm font-bold">Chat con secretaría</h2>
            <button type="button" (click)="closeChat()" aria-label="Cerrar chat"
              class="grid h-9 w-9 place-items-center rounded-full hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-brand-gold">
              <app-icon name="close" [size]="18"></app-icon>
            </button>
          </div>
          <div class="space-y-3 p-4 text-sm text-slate-800">
            <p id="web-chat-help" class="text-xs leading-relaxed text-slate-600">
              Envía una consulta general. Evita incluir datos personales o documentos.
            </p>
            @if (chat(); as conversation) {
              <p class="rounded-sm bg-brand-fog px-3 py-2 text-xs text-slate-700">{{ conversation.closed ? 'Secretaría cerró esta conversación.' : conversation.assigned
                ? 'Secretaría está atendiendo tu consulta.' : 'Consulta en espera de atención.' }}</p>
            }
            <ol class="max-h-64 space-y-2 overflow-y-auto" role="log" aria-label="Mensajes del chat">
              @for (message of chat()?.messages ?? []; track message.id) {
                <li class="rounded-md border px-3 py-2"
                  [class]="message.direction === 'INBOUND' ? 'ml-6 border-brand-action/30 bg-brand-action/10' : 'mr-6 border-slate-200 bg-slate-50'">
                  <p class="text-xs font-semibold text-slate-600">{{ message.direction === 'INBOUND' ? 'Tú' : message.senderRole === 'BOT' ? 'Asistente del colegio' : message.senderRole === 'STAFF' ? 'Secretaría' : 'Colegio' }}</p>
                  <p class="whitespace-pre-wrap break-words">{{ message.body }}</p>
                </li>
              }
            </ol>
            @if (!chat()?.closed) {
              <form method="post" (submit)="$event.preventDefault(); send()" class="space-y-2">
                <label for="web-chat-message" class="block text-xs font-semibold text-slate-700">Tu mensaje</label>
                <textarea id="web-chat-message" name="message" rows="3" maxlength="2000" required
                  [formControl]="body" aria-describedby="web-chat-help"
                  class="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm focus:border-brand-action focus:outline-none focus:ring-1 focus:ring-brand-action"></textarea>
                <button type="submit" [disabled]="pending()"
                  class="w-full rounded-sm bg-brand-action px-4 py-3 text-sm font-bold text-white hover:bg-mayer-royal-600 disabled:cursor-wait disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-brand-gold">
                  Enviar mensaje
                </button>
              </form>
            }
            <p class="min-h-4 text-xs text-brand-red" aria-live="polite">{{ error() }}</p>
          </div>
        </section>
      } @else if (menu()) {
        <div id="web-chat-menu" class="w-[min(20rem,calc(100vw-1.5rem))] rounded-md border border-brand-navy/20 bg-white p-3 shadow-2xl">
          <p class="px-1 pb-2 text-xs font-semibold text-slate-600">¿Cómo prefieres escribirnos?</p>
          <a [href]="whatsappHref" target="_blank" rel="noopener noreferrer"
            class="flex min-h-12 items-center gap-3 rounded-sm px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-600">
            <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-700 text-white"><app-icon name="whatsapp" [size]="18"></app-icon></span>
            <span>Chat de WhatsApp<span class="block text-xs font-normal text-slate-600">{{ brand.contact.whatsappDisplay }}</span></span>
          </a>
          <button id="web-chat-open" type="button" (click)="openChat()"
            class="flex min-h-12 w-full items-center gap-3 rounded-sm px-3 py-2 text-left text-sm font-semibold text-slate-900 hover:bg-brand-fog focus:outline-none focus:ring-2 focus:ring-brand-action">
            <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-action text-white"><app-icon name="message-circle" [size]="18"></app-icon></span>
            <span>Chat en línea con secretaría<span class="block text-xs font-normal text-slate-600">Respuesta en horario de atención</span></span>
          </button>
          <p class="mt-1 border-t border-slate-100 px-1 pt-2 text-xs text-slate-600">{{ brand.contact.scheduleLabel }}</p>
        </div>
      }
      <button id="web-chat-toggle" type="button" [attr.aria-expanded]="menu() || open()" aria-controls="web-chat-menu"
        (click)="toggleMenu()"
        class="inline-flex min-h-12 items-center gap-2 rounded-full bg-brand-navy px-5 py-3 text-sm font-bold text-white shadow-lg hover:bg-mayer-navy-600 focus:outline-none focus:ring-2 focus:ring-brand-gold focus:ring-offset-2">
        <app-icon [name]="menu() || open() ? 'close' : 'message-circle'" [size]="20" className="text-brand-gold"></app-icon>
        <span>{{ menu() || open() ? 'Cerrar' : '¿Necesitas ayuda?' }}</span>
      </button>
    </div>
  `
})
export class WebChatComponent {
  private readonly api = inject(AreaApi);
  private timer: ReturnType<typeof setInterval> | undefined;
  private revision = 0;
  private refreshing = false;
  readonly open = signal(false);
  readonly menu = signal(false);
  readonly brand = BRAND;
  readonly whatsappHref = brandWhatsappUrl('Hola, quisiera información sobre admisión.');
  readonly chat = signal<WebChat | null>(null);
  readonly pending = signal(false);
  readonly error = signal('');
  readonly body = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(2000)] });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
  }

  toggleMenu(): void {
    if (this.open()) {
      this.closeChat();
      return;
    }
    this.menu.update(v => !v);
  }

  openChat(): void {
    this.menu.set(false);
    if (!this.open()) this.toggle();
  }

  closeChat(): void {
    this.menu.set(false);
    if (this.open()) this.toggle();
  }

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (this.menu() || this.open()) this.closeChat();
  }

  toggle(): void {
    if (this.open()) {
      this.open.set(false);
      clearInterval(this.timer);
      return;
    }
    this.open.set(true);
    this.error.set('');
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), 12_000);
  }

  async send(): Promise<void> {
    const body = this.body.value.trim();
    if (!body || this.body.invalid || this.pending()) return;
    this.pending.set(true);
    this.error.set('');
    this.revision++;
    try {
      this.chat.set(await this.api.post<WebChat>('/chat', { body }));
      this.body.reset();
    } catch (error) {
      this.error.set(portalError(error, 'El mensaje no se pudo confirmar. Vuelve a intentarlo.'));
    } finally {
      this.pending.set(false);
    }
  }

  private async refresh(): Promise<void> {
    if (this.pending() || this.refreshing) return;
    const revision = this.revision;
    this.refreshing = true;
    try {
      const latest = await this.api.get<WebChat | null>('/chat');
      if (revision === this.revision) this.chat.set(latest);
    } catch (error) {
      if (revision === this.revision && !this.error()) {
        this.error.set(portalError(error, 'El chat no está disponible en este momento.'));
      }
    } finally {
      this.refreshing = false;
    }
  }
}
