import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { AreaApi, PortalArea, PortalSession, portalError } from './area-api';

@Injectable()
export class AreaSession {
  private readonly api = inject(AreaApi);
  readonly current = signal<PortalSession | null>(null);
  readonly checking = signal(true);
  readonly available = signal(true);
  readonly loggingOut = signal(false);
  readonly error = signal('');

  async open(area: PortalArea): Promise<void> {
    this.checking.set(true);
    this.available.set(true);
    this.error.set('');
    try {
      const session = await this.api.get<PortalSession>('/session');
      if ((session.role === 'FAMILY') === (area === 'FAMILY')) this.current.set(session);
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 503) {
        this.available.set(false);
        this.error.set('El acceso privado aún no está habilitado.');
      } else if (!(error instanceof HttpErrorResponse && error.status === 401)) {
        this.error.set('No se pudo verificar la sesión. Puedes intentar iniciar sesión.');
      }
    } finally {
      this.checking.set(false);
    }
  }

  signedIn(session: PortalSession): void {
    this.error.set('');
    this.current.set(session);
  }

  async logout(): Promise<boolean> {
    const session = this.current();
    if (!session || this.loggingOut()) return false;
    this.loggingOut.set(true);
    this.error.set('');
    try {
      await this.api.post('/session/logout', null, session.csrf);
      this.current.set(null);
      return true;
    } catch (error) {
      if (this.expired(error)) return true;
      this.error.set(portalError(error, 'No se pudo cerrar la sesión. Vuelve a intentarlo.'));
      return false;
    } finally {
      this.loggingOut.set(false);
    }
  }

  expired(error: unknown): boolean {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      this.current.set(null);
      this.error.set('La sesión terminó. Inicia sesión para continuar.');
      return true;
    }
    return false;
  }
}
