import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AreaApi, ArcoItem, Conversation, PortalSession, StaffThread, StaffView, TreasuryPreview, channelName, portalError } from './area-api';
import { AreaSession } from './area-session';
import { PortalLoginComponent } from './portal-login.component';

type TreasuryFile = { csv: string } | { xlsx: string };

@Component({
  selector: 'app-staff',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, PortalLoginComponent],
  providers: [AreaSession],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './portal.css',
  templateUrl: './staff.component.html'
})
export class StaffComponent {
  private readonly api = inject(AreaApi);
  readonly session = inject(AreaSession);
  readonly data = signal<StaffView | null>(null);
  readonly awaitingStaff = computed(() => this.data()?.conversations.filter(c =>
    c.handoffRequested && !c.assignedTo && c.state === 'OPEN').length ?? 0);
  private polling = false;
  private revision = 0;
  readonly thread = signal<StaffThread | null>(null);
  readonly busy = signal(false);
  readonly feedback = signal('');
  readonly error = signal('');
  readonly preview = signal<TreasuryPreview | null>(null);
  readonly invitation = signal<{ token: string; expiresAt: string } | null>(null);
  readonly reversal = signal<number | null>(null);
  private reviewedFile: TreasuryFile | null = null;
  readonly channelName = channelName;
  readonly replyBody = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly announcement = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    body: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    accountCode: new FormControl('', { nonNullable: true }),
    studentCode: new FormControl('', { nonNullable: true })
  });

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(async () => {
      const timer = setInterval(() => void this.pollInbox(), 12_000);
      destroy.onDestroy(() => clearInterval(timer));
      await this.session.open('STAFF');
      if (this.session.current()) await this.refresh();
    });
  }

  private async pollInbox(): Promise<void> {
    const account = this.session.current();
    if (account?.role !== 'SECRETARIA' || document.hidden || this.busy() || this.polling || this.session.loggingOut()) return;
    this.polling = true;
    const revision = this.revision;
    const selected = this.thread()?.conversation.reference;
    try {
      const conversations = await this.api.get<Conversation[]>('/staff/chat');
      const thread = selected ? await this.api.get<StaffThread>('/staff/chat/' + selected) : null;
      if (revision !== this.revision || this.session.current() !== account || this.session.loggingOut()) return;
      this.data.update(data => data && ({ ...data, conversations }));
      if (thread) this.thread.set(thread);
    } catch (error) {
      if (this.session.current() === account && this.session.expired(error)) this.clear();
    } finally {
      this.polling = false;
    }
  }

  async signedIn(account: PortalSession): Promise<void> {
    this.session.signedIn(account);
    await this.refresh();
  }

  async logout(): Promise<void> {
    if (await this.session.logout()) {
      this.clear();
      this.error.set('');
      this.feedback.set('');
    }
  }

  refresh(): Promise<void> {
    return this.run(async () => {
      await this.load();
      const selected = this.thread()?.conversation.reference;
      if (selected) await this.openThread(selected);
    });
  }

  private listScroll = 0;

  backToList(): void {
    this.thread.set(null);
    requestAnimationFrame(() => window.scrollTo({ top: this.listScroll }));
  }

  select(reference: string): Promise<void> {
    this.listScroll = window.scrollY;
    return this.run(async () => {
      await this.openThread(reference);
      this.replyBody.reset();
    });
  }

  assign(): Promise<void> {
    return this.run(async account => {
      const reference = this.thread()?.conversation.reference;
      if (!reference) return;
      const thread = await this.api.post<StaffThread>('/staff/chat/' + reference + '/assign', null, account.csrf);
      this.thread.set(thread);
      this.feedback.set('Conversación asignada.');
      await this.load();
    });
  }

  changeThread(action: 'close' | 'reopen' | 'release'): Promise<void> {
    return this.run(async account => {
      const reference = this.thread()?.conversation.reference;
      if (!reference) return;
      const thread = await this.api.post<StaffThread>('/staff/chat/' + reference + '/' + action, null, account.csrf);
      this.thread.set(thread);
      this.feedback.set({ close: 'Conversación cerrada.', reopen: 'Conversación reabierta.',
        release: 'Atención automática reanudada.' }[action]);
      await this.load();
    });
  }

  reply(): Promise<void> {
    return this.run(async account => {
      const body = this.replyBody.value.trim();
      const reference = this.thread()?.conversation.reference;
      if (!reference || !body) return;
      try {
        const thread = await this.api.post<StaffThread>('/staff/chat/' + reference + '/messages', { body }, account.csrf);
        this.thread.set(thread);
        this.replyBody.reset();
        this.feedback.set('Respuesta enviada.');
      } catch (error) {
        await this.openThread(reference).catch(() => undefined);
        throw error;
      }
    });
  }

  previewFile(input: HTMLInputElement): Promise<void> {
    return this.run(async account => {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > 120_000) {
        this.error.set('El archivo debe pesar como máximo 120 KB.');
        return;
      }
      const payload = file.name.toLowerCase().endsWith('.xlsx')
        ? { xlsx: await this.encodeWorkbook(file) }
        : { csv: await file.text() };
      this.preview.set(await this.api.post<TreasuryPreview>('/staff/treasury/preview', payload, account.csrf));
      this.reviewedFile = payload;
    });
  }

  importFile(input: HTMLInputElement): Promise<void> {
    return this.run(async account => {
      const preview = this.preview();
      if (!preview || !this.reviewedFile) return;
      const result = await this.api.post<{ count: number; repeated: boolean }>('/staff/treasury',
        { file: this.reviewedFile, token: preview.token }, account.csrf);
      input.value = '';
      this.clearPreview();
      this.feedback.set(result.repeated ? 'Este archivo ya está registrado.' : `Saldos importados: ${result.count}.`);
      await this.load();
    });
  }

  clearPreview(): void {
    this.reviewedFile = null;
    this.preview.set(null);
  }

  reverseBatch(id: number): Promise<void> {
    return this.run(async account => {
      if (this.reversal() !== id) return;
      const result = await this.api.post<{ count: number; repeated: boolean }>('/staff/treasury/' + id + '/reverse',
        null, account.csrf);
      this.reversal.set(null);
      this.feedback.set(result.repeated ? 'El lote ya estaba revertido.' : `Lote revertido: ${result.count} saldo(s).`);
      await this.load();
    });
  }

  private async encodeWorkbook(file: File): Promise<string> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let index = 0; index < bytes.length; index += 8192) {
      binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
    }
    return btoa(binary);
  }

  publish(): Promise<void> {
    return this.run(async account => {
      const { title, body, accountCode, studentCode } = this.announcement.getRawValue();
      if (!title.trim() || !body.trim()) {
        this.error.set('Escribe el título y el mensaje.');
        return;
      }
      await this.api.post('/staff/announcements', { title, body, accountCode, studentCode }, account.csrf);
      this.announcement.reset();
      this.feedback.set('Comunicado publicado.');
      await this.load();
    });
  }

  readonly inviteTarget = signal('');
  readonly linkedStudents = computed(() => {
    const family = (this.data()?.inviteFamilies ?? []).find(f => f.code === this.inviteTarget());
    return family?.students || 'ninguno registrado';
  });

  invite(accountCode: string, restablecer = false): Promise<void> {
    return this.run(async account => {
      if (!accountCode) return;
      this.invitation.set(await this.api.post<{ token: string; expiresAt: string }>('/staff/invitations',
        { accountCode, restablecer }, account.csrf));
    });
  }

  private async load(): Promise<void> {
    const [view, arco] = await Promise.all([
      this.api.get<StaffView>('/staff'), this.api.get<ArcoItem[]>('/staff/arco')]);
    this.data.set({ ...view, arco });
  }

  resolveArco(id: number, estado: 'ATENDIDA' | 'DENEGADA', resolucion: string): Promise<void> {
    return this.run(async account => {
      const text = resolucion.trim();
      if (!text) { this.error.set('Escribe la resolución antes de cerrar la solicitud.'); return; }
      await this.api.post<void>('/staff/arco/' + id + '/resolve', { estado, resolucion: text }, account.csrf);
      this.feedback.set('Solicitud ARCO cerrada.');
      await this.load();
    });
  }

  private async openThread(reference: string): Promise<void> {
    this.thread.set(await this.api.get<StaffThread>('/staff/chat/' + reference));
  }

  private async run(work: (account: PortalSession) => Promise<void>): Promise<void> {
    const account = this.session.current();
    if (!account || this.busy() || this.session.loggingOut()) return;
    this.revision++;
    this.busy.set(true);
    this.feedback.set('');
    this.error.set('');
    try {
      await work(account);
    } catch (error) {
      if (this.session.expired(error)) this.clear();
      else this.error.set(portalError(error, 'No se pudo completar la operación. Vuelve a intentarlo.'));
    } finally {
      this.busy.set(false);
    }
  }

  private clear(): void {
    this.data.set(null);
    this.thread.set(null);
    this.announcement.reset();
    this.replyBody.reset();
    this.clearPreview();
    this.invitation.set(null);
    this.reversal.set(null);
  }
}
