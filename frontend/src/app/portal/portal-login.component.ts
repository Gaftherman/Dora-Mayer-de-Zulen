import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AreaApi, PortalArea, PortalSession, portalError } from './area-api';
import { PortalActivateComponent } from './portal-activate.component';

@Component({
  selector: 'app-portal-login',
  standalone: true,
  imports: [ReactiveFormsModule, PortalActivateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './portal.css',
  template: `
    <section class="card login" aria-labelledby="portal-login-heading">
      <h2 id="portal-login-heading">Iniciar sesión</h2>
      <form method="post" action="/api/portal/session" [formGroup]="form" (ngSubmit)="login()">
        <div class="field">
          <label for="portal-username">Usuario</label>
          <input id="portal-username" name="username" formControlName="username" autocomplete="username"
            autocorrect="off" autocapitalize="none" spellcheck="false" maxlength="64" required>
        </div>
        <div class="field">
          <label for="portal-password">Contraseña</label>
          <input id="portal-password" name="password" formControlName="password"
            [type]="passwordVisible() ? 'text' : 'password'" autocomplete="current-password"
            maxlength="128" required>
        </div>
        @if (area() === 'STAFF') {
          <div class="field">
            <label for="portal-otp">Código de verificación, si corresponde</label>
            <input id="portal-otp" name="otp" formControlName="otp" inputmode="numeric" pattern="[0-9]{6}"
              maxlength="6" autocomplete="one-time-code">
          </div>
        }
        <button type="button" class="secondary" (click)="passwordVisible.update(toggle)">
          {{ passwordVisible() ? 'Ocultar contraseña' : 'Mostrar contraseña' }}
        </button>
        <button type="submit" [disabled]="pending()">{{ pending() ? 'Ingresando…' : 'Ingresar' }}</button>
        <p class="feedback error" aria-live="polite">{{ error() }}</p>
      </form>
      <a href="mailto:secretaria@doramayerdezulen.edu.pe">Solicitar ayuda con mi acceso</a>
      <details>
        <summary>Activar cuenta con una invitación</summary>
        <app-portal-activate />
      </details>
    </section>
  `
})
export class PortalLoginComponent {
  private readonly api = inject(AreaApi);
  readonly area = input.required<PortalArea>();
  readonly signedIn = output<PortalSession>();
  readonly pending = signal(false);
  readonly error = signal('');
  readonly passwordVisible = signal(false);
  readonly toggle = (value: boolean) => !value;
  readonly form = new FormGroup({
    username: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(64)] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(128)] }),
    otp: new FormControl('', { nonNullable: true, validators: [Validators.pattern('[0-9]{6}')] })
  });

  async login(): Promise<void> {
    if (this.form.invalid || this.pending()) return;
    this.pending.set(true);
    this.error.set('');
    try {
      const session = await this.api.post<PortalSession>('/session', { ...this.form.getRawValue(), role: this.area() });
      this.form.reset();
      this.signedIn.emit(session);
    } catch (error) {
      this.error.set(portalError(error, 'No se pudo iniciar sesión. Vuelve a intentarlo.'));
    } finally {
      this.pending.set(false);
    }
  }
}
