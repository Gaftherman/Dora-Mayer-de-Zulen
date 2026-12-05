import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { AreaApi, WebChat, portalError } from './area-api';

@Component({
  selector: 'app-web-chat',
  standalone: true,
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './portal.css',
  styles: `
    :host { display: block; background: #f8fafc; }
    .chat-entry { max-width: 72rem; margin-inline: auto; padding: 1rem clamp(1rem, 5vw, 3.5rem); }
    .card { max-width: 36rem; margin-block-start: .75rem; }
    .messages li { border-inline-start: .2rem solid #b9d7ed; padding-inline-start: .6rem; }
  `,
  template: `
    <div class="chat-entry">
      <button id="web-chat-toggle" type="button" [attr.aria-expanded]="open()"
        aria-controls="web-chat-panel" (click)="toggle()">
        {{ open() ? 'Cerrar chat' : 'Chat con secretaría' }}
      </button>
      <section id="web-chat-panel" [hidden]="!open()" [class.card]="open()" aria-labelledby="web-chat-heading">
        @if (open()) {
          <h2 id="web-chat-heading">Chat con secretaría</h2>
          <p id="web-chat-help" class="muted">Envía una consulta general. Evita incluir datos personales o documentos.</p>
          @if (chat(); as conversation) {
            <p>{{ conversation.closed ? 'Secretaría cerró esta conversación.' : conversation.assigned
              ? 'Secretaría está atendiendo tu consulta.' : 'Consulta en espera de atención.' }}</p>
          }
          <ol class="items messages" role="log" aria-label="Mensajes del chat">
            @for (message of chat()?.messages ?? []; track message.id) {
              <li>
                <p class="muted">{{ message.direction === 'INBOUND' ? 'Tú' : message.senderRole === 'BOT' ? 'Asistente del colegio' : message.senderRole === 'STAFF' ? 'Secretaría' : 'Colegio' }}</p>
                <p class="body">{{ message.body }}</p>
              </li>
            }
          </ol>
          @if (!chat()?.closed) {
          <form method="post" (submit)="$event.preventDefault(); send()">
            <div class="field">
              <label for="web-chat-message">Tu mensaje</label>
              <textarea id="web-chat-message" name="message" rows="2" maxlength="2000" required
                [formControl]="body" aria-describedby="web-chat-help"></textarea>
            </div>
            <button type="submit" [disabled]="pending()">Enviar mensaje</button>
          </form>
          }
          <p class="feedback error" aria-live="polite">{{ error() }}</p>
        }
      </section>
    </div>
  `
})
export class WebChatComponent {
  private readonly api = inject(AreaApi);
  private timer: ReturnType<typeof setInterval> | undefined;
  private revision = 0;
  private refreshing = false;
  readonly open = signal(false);
  readonly chat = signal<WebChat | null>(null);
  readonly pending = signal(false);
  readonly error = signal('');
  readonly body = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(2000)] });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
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
