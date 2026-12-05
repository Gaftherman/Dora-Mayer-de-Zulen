import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PortalApiService, SubmissionError } from './services/portal-api.service';

@Component({
  standalone: true,
  selector: 'app-arco-request',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto max-w-2xl p-4 text-slate-900">
      <h1 class="text-2xl font-bold mb-2">Derechos ARCO y revocación de consentimiento</h1>
      <p class="mb-4">Ley N° 29733. Su solicitud recibe un código y una fecha límite de respuesta; la respuesta llega al correo indicado.</p>
      @if (receipt(); as r) {
        <p role="status" class="border rounded p-3 bg-emerald-50">{{ r }}</p>
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" class="grid gap-3" novalidate>
          <label>Tipo de solicitud
            <select formControlName="tipo" class="block w-full border rounded p-2">
              <option value="ACCESO">Acceso</option>
              <option value="RECTIFICACION">Rectificación</option>
              <option value="CANCELACION">Cancelación</option>
              <option value="OPOSICION">Oposición</option>
              <option value="REVOCACION">Revocar consentimiento</option>
            </select>
          </label>
          <label>Nombre completo
            <input formControlName="nombre" autocomplete="name" class="block w-full border rounded p-2" />
          </label>
          <label>DNI (8 dígitos) o carné de extranjería (9 a 12 caracteres)
            <input formControlName="documento" inputmode="text" class="block w-full border rounded p-2" />
          </label>
          <label>Correo electrónico
            <input type="email" formControlName="correo" autocomplete="email" class="block w-full border rounded p-2" />
          </label>
          <label>Detalle de la solicitud
            <textarea formControlName="detalle" rows="5" class="block w-full border rounded p-2"></textarea>
          </label>
          <div class="hidden" aria-hidden="true">
            <input formControlName="website" tabindex="-1" autocomplete="off" />
          </div>
          @if (error(); as e) { <p role="alert" class="text-red-800">{{ e }}</p> }
          <button type="submit" [disabled]="form.invalid || sending()"
            class="rounded px-4 py-2 bg-blue-900 text-white disabled:bg-slate-200 disabled:text-slate-700 disabled:cursor-not-allowed">
            {{ sending() ? 'Enviando…' : 'Enviar solicitud' }}
          </button>
        </form>
      }
      <p class="mt-4"><a href="/" class="underline">Volver al portal</a></p>
    </main>`
})
export class ArcoRequestComponent {
  private readonly api = inject(PortalApiService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly sending = signal(false);
  readonly error = signal<string | null>(null);
  readonly receipt = signal<string | null>(null);
  readonly form = this.fb.group({
    tipo: ['ACCESO' as const, Validators.required],
    nombre: ['', [Validators.required, Validators.maxLength(150)]],
    documento: ['', [Validators.required, Validators.pattern(/^([0-9]{8}|[A-Za-z0-9]{9,12})$/)]],
    correo: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    detalle: ['', [Validators.required, Validators.maxLength(4000)]],
    website: ['']
  });

  constructor() {
    // /privacidad/arco?tipo=REVOCACION&finalidad=ADMISION precarga la solicitud de revocación.
    const query = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
    const tipo = query.get('tipo');
    const finalidad = query.get('finalidad');
    const tipos = ['ACCESO', 'RECTIFICACION', 'CANCELACION', 'OPOSICION', 'REVOCACION'] as const;
    const known = tipos.find(t => t === tipo);
    if (known) this.form.controls.tipo.setValue(known as never);
    if (finalidad && /^[A-Z_]{3,20}$/.test(finalidad)) {
      this.form.controls.detalle.setValue('Revoco mi consentimiento para la finalidad: ' + finalidad + '.');
    }
  }

  submit() {
    if (this.form.invalid || this.sending()) return;
    this.sending.set(true);
    this.error.set(null);
    this.api.submitArco(this.form.getRawValue() as never).subscribe({
      next: res => { this.sending.set(false); this.receipt.set(res.message); },
      error: (e: unknown) => {
        this.sending.set(false);
        this.error.set(e instanceof SubmissionError ? e.message : 'No se pudo enviar la solicitud.');
      }
    });
  }
}
