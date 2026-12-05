import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AreaApi, portalError } from './area-api';

interface Setup {
  username: string;
  setupKey: string | null;
}

@Component({
  selector: 'app-portal-activate',
  standalone: true,
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './portal.css',
  styles: 'form { margin-block-start: .8rem; }',
  template: `
    @if (setup(); as account) {
      <form method="post" aria-label="Configurar cuenta" [formGroup]="credentials" (ngSubmit)="redeem()">
        <p>Usuario: <strong>{{ account.username }}</strong></p>
        <div class="field">
          <label for="activation-password">Nueva contraseña</label>
          <input id="activation-password" name="password" type="password" formControlName="password"
            autocomplete="new-password" minlength="12" maxlength="128" required aria-describedby="activation-format">
          <p class="muted" id="activation-format">Debe tener entre 12 y 128 caracteres.</p>
        </div>
        @if (account.setupKey) {
          <div class="field">
            <label for="activation-key">Clave de la aplicación autenticadora</label>
            <input id="activation-key" name="setupKey" [value]="account.setupKey" readonly autocomplete="off">
            <p class="muted" id="activation-totp">Agrégala como clave de configuración en tu aplicación autenticadora.
              Usa un código basado en tiempo de seis dígitos.</p>
            <label for="activation-otp">Código de verificación</label>
            <input id="activation-otp" name="otp" formControlName="otp" inputmode="numeric"
              pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required aria-describedby="activation-totp">
          </div>
        }
        <button type="submit" [disabled]="busy()">Activar cuenta</button>
        <button type="button" class="secondary" [disabled]="busy()" (click)="reset()">Cambiar invitación</button>
      </form>
    } @else if (!success()) {
      <form method="post" aria-label="Revisar invitación" (submit)="$event.preventDefault(); load()">
        <label for="activation-token">Código de invitación</label>
        <input id="activation-token" name="token" [formControl]="token" maxlength="43" required autocomplete="off"
          autocorrect="off" autocapitalize="none" spellcheck="false">
        <button type="submit" [disabled]="busy()">Revisar invitación</button>
      </form>
    }
    <p class="feedback" role="status">{{ success() }}</p>
    <p class="feedback error" aria-live="polite">{{ error() }}</p>
  `
})
export class PortalActivateComponent {
  private readonly api = inject(AreaApi);
  readonly setup = signal<Setup | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly token = new FormControl('', { nonNullable: true, validators: [Validators.pattern('[A-Za-z0-9_-]{43}')] });
  readonly credentials = new FormGroup({
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(12)] }),
    otp: new FormControl('', { nonNullable: true, validators: [Validators.pattern('[0-9]{6}')] })
  });

  load(): Promise<void> {
    return this.run(async () => {
      const token = this.token.value.trim();
      if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
        this.error.set('Revisa el código de invitación.');
        return;
      }
      this.setup.set(await this.api.post<Setup>('/invite/setup', { token }));
    });
  }

  redeem(): Promise<void> {
    return this.run(async () => {
      const account = this.setup();
      if (!account || this.credentials.invalid) return;
      await this.api.post('/invite/redeem', { token: this.token.value.trim(), ...this.credentials.getRawValue() });
      this.reset();
      const codeHint = account.setupKey ? ' Usa el siguiente código que muestre tu aplicación autenticadora.' : '';
      this.success.set('Cuenta activada. Ya puedes iniciar sesión.' + codeHint);
    });
  }

  reset(): void {
    this.setup.set(null);
    this.error.set('');
    this.token.reset();
    this.credentials.reset();
  }

  private async run(work: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await work();
    } catch (error) {
      this.error.set(portalError(error, 'No se pudo validar la invitación.'));
    } finally {
      this.busy.set(false);
    }
  }
}
