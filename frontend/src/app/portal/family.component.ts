import { CurrencyPipe, DatePipe, registerLocaleData } from '@angular/common';
import esPeru from '@angular/common/locales/es-PE';
import { ChangeDetectionStrategy, Component, afterNextRender, inject, signal } from '@angular/core';
import { AreaApi, FamilyView, PortalSession, portalError } from './area-api';
import { AreaSession } from './area-session';
import { PortalLoginComponent } from './portal-login.component';

registerLocaleData(esPeru);

@Component({
  selector: 'app-family',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, PortalLoginComponent],
  providers: [AreaSession],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './portal.css',
  template: `
    <main class="portal">
      <header class="portal-header">
        <a href="/">Inicio del colegio</a>
        <h1>Portal de familias</h1>
        @if (session.current(); as account) {
          <div class="portal-header-row">
            <p>{{ account.displayName }}</p>
            <button type="button" class="secondary" [disabled]="session.loggingOut()" (click)="logout()">
              Cerrar sesión
            </button>
          </div>
        }
      </header>
      <p class="feedback error" aria-live="polite">{{ session.error() || error() }}</p>
      @if (session.checking()) {
        <p>Verificando sesión…</p>
      } @else if (!session.current()) {
        @if (session.available()) {
          <app-portal-login area="FAMILY" (signedIn)="signedIn($event)" />
        }
      } @else {
        @if (data(); as family) {
          @if (family.students.length) {
            <div class="field student-selection">
              <label for="family-student">Estudiante</label>
              <select id="family-student" name="student" #student [disabled]="loading()"
                (change)="refresh(student.value)">
                @for (option of family.students; track option.code) {
                  <option [value]="option.code" [selected]="option.code === family.selectedStudent">{{ option.name }}</option>
                }
              </select>
            </div>
          }
        }
        <div class="dashboard" [attr.aria-busy]="loading()">
          <section class="card" aria-labelledby="family-balances">
            <div class="actions">
              <h2 id="family-balances">Saldos de tesorería</h2>
              <button type="button" class="secondary" [disabled]="loading()" (click)="refresh()">Actualizar</button>
            </div>
            @if (data(); as family) {
              @if (family.balances.length) {
                <div class="table-wrap">
                  <table aria-labelledby="family-balances">
                    <thead>
                      <tr><th scope="col">Periodo</th><th scope="col">Concepto</th><th scope="col">Vencimiento</th><th scope="col">Saldo</th><th scope="col">Fecha de corte</th></tr>
                    </thead>
                    <tbody>
                      @for (balance of family.balances; track balance.period) {
                        <tr>
                          <td>{{ balance.period }}</td>
                          <td>{{ balance.concept ?? '-' }}</td>
                          <td>{{ balance.dueDate ? (balance.dueDate | date:'dd/MM/yyyy') : '-' }}</td>
                          <td>{{ balance.amount | currency:'PEN':'S/ ':'1.2-2':'es-PE' }}@if (balance.amount === 0) { <span> · al día</span> }</td>
                          <td>{{ balance.importedAt | date:'dd/MM/yyyy':'-0500' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <p>Saldo pendiente de actualización: tesorería aún no ha cargado datos para tu cuenta. Esto no significa que no tengas deuda ni que estés al día.</p>
              }
            }
          </section>
          <section class="card" aria-labelledby="family-announcements">
            <h2 id="family-announcements">Comunicados</h2>
            @if (data(); as family) {
              <ul class="items">
                @for (notice of family.announcements; track notice.id) {
                  <li>
                    <h3>{{ notice.title }}</h3>
                    <time class="muted" [attr.datetime]="notice.publishedAt">
                      {{ notice.publishedAt | date:'dd/MM/yyyy':'-0500' }}
                    </time>
                    <p class="body">{{ notice.body }}</p>
                  </li>
                } @empty {
                  <li>No hay comunicados disponibles para tu cuenta.</li>
                }
              </ul>
            }
          </section>
        </div>
      }
    </main>
  `
})
export class FamilyComponent {
  private readonly api = inject(AreaApi);
  readonly session = inject(AreaSession);
  readonly data = signal<FamilyView | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');

  constructor() {
    afterNextRender(async () => {
      await this.session.open('FAMILY');
      if (this.session.current()) await this.refresh();
    });
  }

  async signedIn(account: PortalSession): Promise<void> {
    this.session.signedIn(account);
    await this.refresh();
  }

  async logout(): Promise<void> {
    if (await this.session.logout()) {
      this.data.set(null);
      this.error.set('');
    }
  }

  async refresh(student = this.data()?.selectedStudent): Promise<void> {
    const account = this.session.current();
    if (!account || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const path = student ? '/family?student=' + encodeURIComponent(student) : '/family';
      const view = await this.api.get<FamilyView>(path);
      if (this.session.current() === account) this.data.set(view);
    } catch (error) {
      if (this.session.current() !== account) return;
      if (this.session.expired(error)) this.data.set(null);
      else this.error.set(portalError(error, 'No se pudo consultar el portal de familias.'));
    } finally {
      this.loading.set(false);
    }
  }
}
