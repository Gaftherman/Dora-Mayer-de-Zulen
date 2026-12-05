import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, catchError, finalize, map, of, retry, tap, throwError, timer } from 'rxjs';
import {
  ApiResponse,
  EventModel,
  TestimonialModel,
  LevelModel,
  LeadSubmission,
  LeadResult,
  ContactSubmission,
  ReclamoSubmission,
  ReclamoResult,
  ArcoSubmission
} from '../models/portal.models';

/** Error de envío con mensaje apto para el usuario. Nunca se simula un éxito. */
export class SubmissionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

@Injectable({
  providedIn: 'root'
})
export class PortalApiService {
  private http = inject(HttpClient);
  private readonly baseUrl = '/api';

  isLoading = signal<boolean>(false);
  errorMessage = signal<string | null>(null);

  /**
   * Comunicados y eventos públicos filtrados por tipo, año o todos.
   * Alimentado exclusivamente de la base de datos (cero fallbacks hardcodeados).
   */
  getEvents(tipo?: string, year?: number, all?: boolean): Observable<EventModel[]> {
    return this.fetchEvents(tipo, year, all).pipe(catchError(() => of([])));
  }

  /** Igual que getEvents pero propaga el error HTTP: permite distinguir "falló" de "sin publicaciones". */
  fetchEvents(tipo?: string, year?: number, all?: boolean): Observable<EventModel[]> {
    let params = new HttpParams();
    if (tipo && tipo !== 'TODOS') {
      params = params.set('tipo', tipo);
    }
    if (year) {
      params = params.set('year', year.toString());
    }
    if (all) {
      params = params.set('all', 'true');
    }

    return this.http.get<ApiResponse<EventModel[]>>(`${this.baseUrl}/events`, { params }).pipe(
      retry(PortalApiService.RETRY),
      map(res => (res?.data || []).map(e => this.parseEvent(e)))
    );
  }

  /** Último comunicado oficial publicado. */
  getLatestAnnouncement(): Observable<EventModel | null> {
    return this.http.get<ApiResponse<EventModel>>(`${this.baseUrl}/events/latest?tipo=COMUNICADO`).pipe(
      map(res => res?.data ? this.parseEvent(res.data) : null),
      catchError(() => of(null))
    );
  }

  /** Igual que getLatestAnnouncement pero propaga el error HTTP (permite mostrar estado de error). */
  fetchLatestAnnouncement(): Observable<EventModel | null> {
    return this.http.get<ApiResponse<EventModel>>(`${this.baseUrl}/events/latest?tipo=COMUNICADO`).pipe(
      map(res => (res?.data ? this.parseEvent(res.data) : null))
    );
  }

  /** Años con publicaciones, ordenados de más reciente a más antiguo. */
  getEventYears(): Observable<number[]> {
    return this.http.get<ApiResponse<number[]>>(`${this.baseUrl}/events/years`).pipe(
      map(res => {
        // Solo años enteros plausibles: fundación (1957) hasta el próximo año.
        const maxYear = new Date().getFullYear() + 1;
        const raw: unknown[] = Array.isArray(res?.data) ? res.data : [];
        const valid = raw.filter((y): y is number => Number.isInteger(y) && (y as number) >= 1957 && (y as number) <= maxYear);
        return Array.from(new Set(valid)).sort((a, b) => b - a);
      }),
      catchError(() => of([]))
    );
  }

  /** Detalle de un evento por ID para el modal de lectura completa. */
  getEventById(id: number): Observable<EventModel | null> {
    return this.http.get<ApiResponse<EventModel>>(`${this.baseUrl}/events/${id}`).pipe(
      map(res => res?.data ? this.parseEvent(res.data) : null),
      catchError(() => of(null))
    );
  }

  /** Reintenta solo fallos de red o del servidor (p. ej. arranque en frío del hosting): 3 veces con espera creciente. */
  private static readonly RETRY = {
    count: 3,
    delay: (error: unknown, attempt: number) => {
      const status = (error as { status?: number })?.status ?? 0;
      return status === 0 || status >= 500 ? timer(2500 * attempt) : throwError(() => error);
    }
  };

  /** Testimonios aleatorios de exalumnos; propaga el error tras los reintentos. */
  fetchRandomTestimonials(limit: number = 6): Observable<TestimonialModel[]> {
    return this.http.get<ApiResponse<TestimonialModel[]>>(`${this.baseUrl}/testimonials/random?limit=${limit}`).pipe(
      retry(PortalApiService.RETRY),
      map(res => res?.data || [])
    );
  }

  /** Testimonios aleatorios de exalumnos. */
  getRandomTestimonials(limit: number = 6): Observable<TestimonialModel[]> {
    return this.fetchRandomTestimonials(limit).pipe(catchError(() => of([])));
  }

  /** Niveles educativos desde la base de datos; propaga el error tras los reintentos. */
  fetchLevels(): Observable<LevelModel[]> {
    return this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/levels`).pipe(
      retry(PortalApiService.RETRY),
      map(res => (res?.data || []).map(item => this.parseLevel(item)))
    );
  }

  /** Niveles educativos desde la base de datos. */
  getLevels(): Observable<LevelModel[]> {
    return this.fetchLevels().pipe(catchError(() => of([])));
  }

  /**
   * Registra una solicitud de admisión. Emite solo si el backend confirmó (HTTP 2xx y success=true);
   * en cualquier otro caso lanza SubmissionError.
   */
  submitLead(payload: LeadSubmission): Observable<ApiResponse<LeadResult>> {
    return this.postIdempotent<LeadResult>('leads', payload, res => typeof res.data?.id === 'number');
  }

  /** Registra un mensaje de contacto general. */
  submitContact(payload: ContactSubmission): Observable<ApiResponse<unknown>> {
    return this.postIdempotent<unknown>('contact', payload);
  }

  /** Registra un reclamo o queja; requiere codigoReclamacion del backend. */
  submitReclamo(payload: ReclamoSubmission): Observable<ApiResponse<ReclamoResult>> {
    return this.postIdempotent<ReclamoResult>('reclamos', payload, res => !!res.data?.codigoReclamacion);
  }

  /** Solicitud ARCO / revocación de consentimiento (Ley N° 29733). */
  submitArco(payload: ArcoSubmission): Observable<ApiResponse<{ codigo: string; fechaLimite: string }>> {
    return this.postIdempotent<{ codigo: string; fechaLimite: string }>(
      'privacy/arco', payload, res => !!res.data?.codigo);
  }

  /**
   * Mismo payload tras timeout/error => misma clave (el backend deduplica y no consume otro correlativo);
   * payload distinto => clave nueva. Tras un éxito confirmado la clave se descarta.
   */
  private postIdempotent<T>(
    path: string,
    payload: unknown,
    confirmed: (res: ApiResponse<T>) => boolean = () => true
  ): Observable<ApiResponse<T>> {
    const fingerprint = JSON.stringify(payload);
    let sent = this.pendingKeys.get(path);
    if (!sent || sent.fingerprint !== fingerprint) {
      sent = { fingerprint, key: this.newUuid() };
      this.pendingKeys.set(path, sent);
    }
    const current = sent;
    return this.post<T>(path, payload, confirmed, { 'Idempotency-Key': current.key }).pipe(
      tap(() => {
        if (this.pendingKeys.get(path) === current) {
          this.pendingKeys.delete(path);
        }
      })
    );
  }

  // Métodos heredados para compatibilidad (delegan a los métodos actuales)
  getEventos(): Observable<EventModel[]> {
    return this.getEvents();
  }

  registrarLead(payload: any): Observable<ApiResponse<LeadResult>> {
    return this.submitLead(payload);
  }

  enviarMensajeContacto(payload: any): Observable<ApiResponse<unknown>> {
    return this.submitContact(payload);
  }

  registrarLibroReclamaciones(payload: any): Observable<ApiResponse<ReclamoResult>> {
    return this.submitReclamo(payload);
  }

  private readonly pendingKeys = new Map<string, { fingerprint: string; key: string }>();

  private newUuid(): string {
    const c = (globalThis as { crypto?: Crypto }).crypto;
    if (c?.randomUUID) {
      return c.randomUUID();
    }
    const b = new Uint8Array(16);
    if (c?.getRandomValues) {
      c.getRandomValues(b);
    } else {
      for (let i = 0; i < 16; i++) {
        b[i] = Math.floor(Math.random() * 256);
      }
    }
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  private post<T>(
    path: string,
    payload: unknown,
    confirmed: (res: ApiResponse<T>) => boolean = () => true,
    headers?: Record<string, string>
  ): Observable<ApiResponse<T>> {
    this.isLoading.set(true);
    return this.http.post<ApiResponse<T>>(`${this.baseUrl}/${path}`, payload, { headers }).pipe(
      map(res => {
        if (!res || res.success !== true || !confirmed(res)) {
          throw new SubmissionError(
            'No pudimos confirmar el registro. Por favor, inténtelo nuevamente.',
            0
          );
        }
        return res;
      }),
      catchError((error: unknown) => throwError(() => this.toSubmissionError(error))),
      finalize(() => this.isLoading.set(false))
    );
  }

  private toSubmissionError(error: unknown): SubmissionError {
    if (error instanceof SubmissionError) {
      return error;
    }
    if (error instanceof HttpErrorResponse) {
      if (error.status === 429) {
        return new SubmissionError('Demasiados envíos seguidos. Espere un minuto e inténtelo de nuevo.', 429);
      }
      if (error.status === 400 || error.status === 422) {
        const detail = typeof error.error?.detail === 'string' ? error.error.detail : null;
        return new SubmissionError(detail ?? 'Revise los datos ingresados e inténtelo nuevamente.', error.status);
      }
      if (error.status === 0) {
        return new SubmissionError('Sin conexión con el servidor. Su solicitud NO fue registrada.', 0);
      }
    }
    return new SubmissionError('No se pudo registrar su solicitud. Inténtelo más tarde o llámenos al (01) 4815770.', 500);
  }

  private parseLevel(item: any): LevelModel {
    let puntos: string[] = [];
    if (Array.isArray(item.puntos)) {
      puntos = item.puntos;
    } else if (typeof item.puntos === 'string') {
      try {
        puntos = JSON.parse(item.puntos);
      } catch {
        puntos = [];
      }
    }
    return { ...item, puntos };
  }

  private parseEvent(item: any): EventModel {
    let imagenes: string[] = [];
    if (Array.isArray(item.imagenes)) {
      imagenes = item.imagenes;
    } else if (typeof item.imagenes === 'string' && item.imagenes.trim().length > 0) {
      try {
        imagenes = JSON.parse(item.imagenes);
      } catch {
        imagenes = [];
      }
    }
    if (imagenes.length === 0 && item.imagenUrl) {
      imagenes = [item.imagenUrl];
    }
    return { ...item, imagenes };
  }
}
