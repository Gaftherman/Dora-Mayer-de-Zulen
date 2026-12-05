import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { PortalApiService } from '../../services/portal-api.service';
import { EventModel } from '../../models/portal.models';
import { OutlineIconComponent } from '../icon/outline-icon.component';
import { BRAND } from '../../config/brand.config';

@Component({
  selector: 'app-latest-announcement-modal',
  standalone: true,
  imports: [CommonModule, OutlineIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Sección en flujo normal. El modal solo abre por acción manual; la tarjeta no descarga imágenes. -->
    <section id="comunicado" aria-labelledby="comunicado-titulo" class="bg-white border-b border-brand-navy/10">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 min-h-[8.5rem]">
        <h2 id="comunicado-titulo" class="text-[11px] font-sans font-bold uppercase tracking-wider text-brand-sky mb-2">
          Último comunicado oficial
        </h2>

        @if (loading()) {
          <!-- Skeleton con la misma altura que la tarjeta final -->
          <div class="h-24 rounded-sm motion-reduce:animate-none" [class.bg-slate-100]="skeletonVisible()" [class.animate-pulse]="skeletonVisible()" aria-hidden="true"></div>
          <span class="sr-only" role="status">Cargando comunicado…</span>
        } @else if (loadError()) {
          <div role="alert" class="h-24 flex flex-wrap items-center gap-3 p-4 rounded-sm border border-slate-300 bg-slate-50 text-sm text-slate-700">
            <span>No pudimos cargar el último comunicado.</span>
            <button type="button" (click)="load()" class="px-3 py-1.5 rounded-sm bg-brand-navy text-white text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-gold">
              Reintentar
            </button>
            <a [href]="brand.contact.facebookUrl" target="_blank" rel="noopener noreferrer" class="underline text-brand-navy text-xs font-semibold">
              Ver en Facebook
            </a>
          </div>
        } @else if (announcement()) {
          <div class="min-h-24 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-sm border border-brand-navy/15 bg-brand-fog">
            <div class="min-w-0">
              <div class="text-xs text-slate-500">{{ formatDate(announcement()!.fecha) }}</div>
              <div class="font-serif font-bold text-brand-navy truncate">{{ announcement()!.titulo }}</div>
              <p class="text-xs text-slate-600 line-clamp-2">{{ announcement()!.resumen }}</p>
            </div>
            <button
              type="button"
              (click)="openModal()"
              class="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sm bg-brand-navy hover:bg-mayer-royal-600 text-white text-xs font-bold uppercase tracking-wider cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-gold"
            >
              <app-icon name="facebook" [size]="16" className="text-brand-gold"></app-icon>
              <span>Leer comunicado</span>
            </button>
          </div>
        } @else {
          <p class="text-sm text-slate-600">No hay comunicados publicados por el momento.</p>
        }
      </div>
    </section>

    @if (isOpen() && announcement()) {
      <!-- Fondo sólido semitransparente (sin blur) -->
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-announcement-title"
        (click)="onBackdropClick($event)"
      >
        <!-- Modal Card con MARCO GRUESO institucional -->
        <div
          #modalContainer
          tabindex="-1"
          class="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border-4 border-brand-navy ring-4 ring-brand-gold/40 overflow-hidden flex flex-col max-h-[92vh] focus:outline-none transition-transform animate-scale-up"
          (click)="$event.stopPropagation()"
        >
          <!-- Barra superior dorada institucional -->
          <div class="h-2 w-full bg-gradient-to-r from-brand-navy via-brand-gold to-brand-action"></div>

          <!-- Cabecera de la Card -->
          <div class="px-4 sm:px-7 pt-4 pb-3 flex items-start justify-between gap-3 border-b border-gray-100 bg-[#F4F6FB]">
            <div class="flex flex-col gap-1.5 flex-1 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase bg-brand-gold/25 text-brand-navy border border-brand-gold/60 shrink-0">
                  <span class="w-2 h-2 rounded-full bg-[#E5A500] shrink-0"></span>
                  <span>Último Comunicado Oficial</span>
                </span>
                <span class="inline-flex items-center gap-1 text-xs text-brand-action font-semibold bg-white px-2.5 py-0.5 rounded-full border border-blue-200 shrink-0">
                  <app-icon name="facebook" [size]="14" className="text-brand-action"></app-icon>
                  <span>Facebook Oficial</span>
                </span>
              </div>
              <div class="flex items-center gap-1.5 text-xs text-gray-500 font-medium">
                <app-icon name="calendar" [size]="14" className="text-gray-400"></app-icon>
                <span>{{ formatDate(announcement()!.fecha) }}</span>
              </div>
            </div>

            <!-- Botón de cierre superior -->
            <button
              type="button"
              (click)="closeModal()"
              class="text-gray-400 hover:text-brand-navy hover:bg-gray-200/60 p-2 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-brand-navy shrink-0"
              aria-label="Cerrar comunicado"
            >
              <app-icon name="close" [size]="20"></app-icon>
            </button>
          </div>

          <!-- Cuerpo deslizable con la información del comunicado -->
          <div class="px-5 sm:px-7 py-4 overflow-y-auto space-y-4">
            <!-- Título del Comunicado -->
            <h3
              id="modal-announcement-title"
              class="font-serif text-xl sm:text-2xl font-bold text-brand-navy leading-tight"
            >
              {{ announcement()!.titulo }}
            </h3>

            <!-- Galería Multi-imagen con rotación automática suave -->
            @if (activeImages().length > 0) {
              <div class="relative w-full rounded-xl overflow-hidden border-2 border-gray-200/80 bg-gray-100 shadow-sm group">
                <div
                  (click)="openLightbox(activeImageIndex())"
                  class="relative h-48 sm:h-64 w-full overflow-hidden bg-slate-900 cursor-zoom-in"
                  title="Clic para ampliar imagen"
                >
                  <!-- Solo se monta la imagen seleccionada; el skeleton cubre hasta load/error -->
                  @if (!isReady()) {
                    <div class="absolute inset-0 img-skeleton motion-reduce:animate-none" aria-hidden="true"></div>
                  }
                  <img
                    [src]="currentSrc()"
                    [alt]="announcement()!.titulo + ' foto ' + (activeImageIndex() + 1) + ' de ' + activeImages().length"
                    (load)="markLoaded(currentSrc())"
                    (error)="onImgError($event); markLoaded(currentSrc())"
                    class="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-300 motion-reduce:transition-none"
                    [class.opacity-0]="!isReady()"
                    decoding="async"
                  />

                  <!-- Indicador de zoom al pasar el cursor -->
                  <div class="absolute top-2.5 right-2.5 z-10 px-2.5 py-1 bg-black/70 hover:bg-black/85 text-white rounded-full text-[11px] font-sans font-medium flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <app-icon name="sparkles" [size]="12" className="text-brand-gold"></app-icon>
                    <span>Clic para ampliar</span>
                  </div>
                </div>

                <!-- Indicadores de fotos múltiples si hay más de 1 -->
                @if (activeImages().length > 1) {
                  <div
                    role="group"
                    aria-label="Seleccionar foto del comunicado"
                    class="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-black/55 px-2.5 py-1 rounded-full z-10"
                  >
                    @for (img of activeImages(); track img; let i = $index) {
                      <button
                        type="button"
                        (click)="setActiveImage(i); $event.stopPropagation()"
                        [class]="activeImageIndex() === i ? 'w-5 bg-brand-gold' : 'w-1.5 bg-white/70 hover:bg-white'"
                        class="h-1.5 rounded-full transition-all motion-reduce:transition-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-white"
                        [attr.aria-label]="'Ver foto ' + (i + 1) + ' de ' + activeImages().length"
                        [attr.aria-current]="activeImageIndex() === i ? 'true' : null"
                      ></button>
                    }
                  </div>
                  <span class="sr-only" aria-live="polite">Foto {{ activeImageIndex() + 1 }} de {{ activeImages().length }}</span>
                }
              </div>
            }

            <!-- Resumen destacado -->
            <div class="bg-[#F4F6FB] border-l-4 border-brand-gold p-4 rounded-r-lg text-gray-800 text-sm sm:text-base leading-relaxed italic font-serif">
              "{{ announcement()!.resumen }}"
            </div>

            <!-- Contenido detallado -->
            <div class="text-gray-700 text-sm sm:text-base leading-relaxed whitespace-pre-line space-y-2">
              {{ announcement()!.contenido }}
            </div>
          </div>

          <!-- Pie con acciones y botón directo a Facebook -->
          <div class="px-5 sm:px-7 py-4 bg-gray-50 border-t border-gray-200 flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
            @if (announcement()!.facebookPermalink) {
              <a
                [href]="announcement()!.facebookPermalink"
                target="_blank"
                rel="noopener noreferrer"
                class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 border-brand-action text-brand-action hover:bg-blue-50 font-semibold text-sm transition-colors group"
              >
                <app-icon name="facebook" [size]="16" className="text-brand-action group-hover:scale-110 transition-transform"></app-icon>
                <span>Ver publicación original en Facebook</span>
                <app-icon name="external-link" [size]="14" className="text-gray-400 group-hover:text-brand-action"></app-icon>
              </a>
            } @else {
              <a
                [href]="brand.contact.facebookUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 border-brand-action text-brand-action hover:bg-blue-50 font-semibold text-sm transition-colors group"
              >
                <app-icon name="facebook" [size]="16" className="text-brand-action group-hover:scale-110 transition-transform"></app-icon>
                <span>Visitar Facebook Oficial</span>
                <app-icon name="external-link" [size]="14" className="text-gray-400 group-hover:text-brand-action"></app-icon>
              </a>
            }

            <button
              type="button"
              (click)="closeModal()"
              class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-brand-navy hover:bg-mayer-royal-600 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all focus:outline-none focus:ring-2 focus:ring-brand-gold"
            >
              <app-icon name="check-circle" [size]="16" className="text-brand-gold"></app-icon>
              <span>Entendido / Continuar al portal</span>
            </button>
          </div>
        </div>

        <!-- ======================= LIGHTBOX DE IMAGEN AMPLIADA (ZOOM) ======================= -->
        @if (isLightboxOpen()) {
          <div
            class="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-black/95 animate-fade-in"
            role="dialog"
            aria-modal="true"
            aria-label="Imagen ampliada"
            (click)="closeLightbox()"
          >
            <div
              class="relative max-w-5xl w-full max-h-[92vh] flex flex-col items-center justify-center"
              (click)="$event.stopPropagation()"
            >
              <!-- Cabecera del Lightbox con Cápsula Protectora de Alto Contraste -->
              <div class="w-full flex items-center justify-between pb-3">
                <div class="flex items-center gap-2.5 max-w-[85%] bg-slate-950/90 px-4 py-2 rounded-xl border border-white/15 shadow-2xl">
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-gold text-slate-950 text-[10px] font-bold uppercase tracking-wider shrink-0 shadow-xs">
                    <app-icon name="sparkles" [size]="10"></app-icon>
                    Foto Oficial
                  </span>
                  <span class="font-bold text-white text-xs sm:text-sm truncate font-serif">
                    {{ announcement()!.titulo }}
                  </span>
                  @if (activeImages().length > 1) {
                    <span class="text-white/70 text-xs shrink-0 font-medium font-sans">· {{ activeImageIndex() + 1 }}/{{ activeImages().length }}</span>
                  }
                </div>

                <button
                  type="button"
                  (click)="closeLightbox()"
                  class="w-9 h-9 rounded-full bg-slate-950/85 hover:bg-white hover:text-slate-950 text-white transition-all cursor-pointer flex items-center justify-center border border-white/20 shadow-2xl shrink-0 ml-2"
                  aria-label="Cerrar ampliación"
                >
                  <app-icon name="close" [size]="20"></app-icon>
                </button>
              </div>

              <!-- Imagen Ampliada con Zoom Scale Up -->
              <div class="relative overflow-hidden rounded-xl shadow-2xl flex items-center justify-center max-h-[80vh]"
                   [class.min-h-[40vh]]="!isReady()" [class.w-full]="!isReady()">
                @if (!isReady()) {
                  <div class="absolute inset-0 img-skeleton motion-reduce:animate-none" aria-hidden="true"></div>
                }
                <img
                  [src]="currentSrc()"
                  [alt]="announcement()!.titulo + ' foto ' + (activeImageIndex() + 1) + ' de ' + activeImages().length"
                  (load)="markLoaded(currentSrc())"
                  (error)="onImgError($event); markLoaded(currentSrc())"
                  class="max-h-[80vh] max-w-full w-auto object-contain rounded-xl animate-scale-up"
                  [class.opacity-0]="!isReady()"
                />

                <!-- Flechas de navegación en Lightbox -->
                @if (activeImages().length > 1) {
                  <button
                    type="button"
                    (click)="prevLightboxImage()"
                    class="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-all cursor-pointer shadow-lg hover:scale-110"
                    aria-label="Foto anterior"
                  >
                    <app-icon name="arrow-left" [size]="20"></app-icon>
                  </button>
                  <button
                    type="button"
                    (click)="nextLightboxImage()"
                    class="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-all cursor-pointer shadow-lg hover:scale-110"
                    aria-label="Foto siguiente"
                  >
                    <app-icon name="arrow-right" [size]="20"></app-icon>
                  </button>
                }
              </div>

              <!-- Miniaturas / dots en Lightbox -->
              @if (activeImages().length > 1) {
                <div role="group" aria-label="Seleccionar foto ampliada" class="flex items-center gap-2 pt-3">
                  @for (img of activeImages(); track img; let i = $index) {
                    <button
                      type="button"
                      (click)="setActiveImage(i)"
                      [class]="activeImageIndex() === i ? 'w-6 bg-brand-gold' : 'w-2 bg-white/50 hover:bg-white'"
                      class="h-2 rounded-full transition-all motion-reduce:transition-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-white"
                      [attr.aria-label]="'Ir a foto ' + (i + 1) + ' de ' + activeImages().length"
                      [attr.aria-current]="activeImageIndex() === i ? 'true' : null"
                    ></button>
                  }
                </div>
              }
            </div>
          </div>
        }
      </div>
    }
  `,
  styles: [`
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes scaleUp {
      from { transform: scale(0.97); }
      to { transform: scale(1); }
    }
    .animate-fade-in {
      animation: fadeIn 0.2s ease-out forwards;
    }
    .animate-scale-up {
      animation: scaleUp 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    @media (prefers-reduced-motion: reduce) {
      .animate-fade-in, .animate-scale-up { animation: none; }
    }
  `]
})
export class LatestAnnouncementModalComponent implements OnInit, OnDestroy {
  private api = inject(PortalApiService);
  private platformId = inject(PLATFORM_ID);

  announcement = signal<EventModel | null>(null);
  isOpen = signal<boolean>(false);
  isLightboxOpen = signal<boolean>(false);
  activeImageIndex = signal<number>(0);
  readonly brand = BRAND;

  /** Fotos cuyo load/error ya ocurrió: hasta entonces se muestra el skeleton. */
  private loadedSrcs = signal<ReadonlySet<string>>(new Set());
  currentSrc = computed(() => this.activeImages()[this.activeImageIndex()] ?? '');
  isReady = computed(() => this.loadedSrcs().has(this.currentSrc()));

  markLoaded(src: string): void {
    if (src && !this.loadedSrcs().has(src)) {
      this.loadedSrcs.update(set => new Set(set).add(src));
    }
  }

  activeImages = computed(() => {
    const a = this.announcement();
    if (!a) return [];
    if (a.imagenes && a.imagenes.length > 0) {
      return a.imagenes;
    }
    return a.imagenUrl ? [a.imagenUrl] : [];
  });

  @ViewChild('modalContainer') modalContainer?: ElementRef<HTMLDivElement>;

  private previousActiveElement: HTMLElement | null = null;

  loading = signal<boolean>(true);
  /** El esqueleto se pinta tras 200 ms de espera (y siempre en el HTML prerenderizado) para evitar parpadeos. */
  skeletonVisible = signal<boolean>(!isPlatformBrowser(this.platformId));
  loadError = signal<boolean>(false);

  ngOnInit(): void {
    // Solo navegador: el servidor/SSG no consulta ni toca el DOM (muestra el skeleton).
    if (isPlatformBrowser(this.platformId)) {
      this.load();
    }
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    setTimeout(() => { if (this.loading()) this.skeletonVisible.set(true); }, 200);
    this.api.fetchLatestAnnouncement().subscribe({
      next: (event) => {
        this.announcement.set(event);
        this.activeImageIndex.set(0);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      }
    });
  }

  ngOnDestroy(): void {
    if (this.isOpen() && isPlatformBrowser(this.platformId)) {
      document.body.style.overflow = '';
    }
  }

  setActiveImage(index: number): void {
    this.activeImageIndex.set(index);
  }

  openModal(): void {
    this.previousActiveElement = document.activeElement as HTMLElement;
    this.activeImageIndex.set(0);
    this.isOpen.set(true);
    document.body.style.overflow = 'hidden';

    setTimeout(() => {
      this.modalContainer?.nativeElement.focus();
    }, 50);
  }

  closeModal(): void {
    this.isOpen.set(false);
    this.isLightboxOpen.set(false);
    document.body.style.overflow = '';

    if (this.previousActiveElement) {
      this.previousActiveElement.focus();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeModal();
    }
  }

  @HostListener('window:keydown.escape', ['$event'])
  onEscapeKey(event: KeyboardEvent): void {
    if (this.isLightboxOpen()) {
      event.preventDefault();
      this.closeLightbox();
      return;
    }
    if (this.isOpen()) {
      event.preventDefault();
      this.closeModal();
    }
  }

  openLightbox(index?: number): void {
    if (typeof index === 'number') {
      this.activeImageIndex.set(index);
    }
    this.isLightboxOpen.set(true);
  }

  closeLightbox(): void {
    this.isLightboxOpen.set(false);
  }

  prevLightboxImage(): void {
    const total = this.activeImages().length;
    if (total > 1) {
      this.activeImageIndex.update(i => (i - 1 + total) % total);
    }
  }

  nextLightboxImage(): void {
    const total = this.activeImages().length;
    if (total > 1) {
      this.activeImageIndex.update(i => (i + 1) % total);
    }
  }

  onImgError(event: Event): void {
    const target = event.target as HTMLImageElement;
    if (target && !target.src.includes('placeholder_evento.svg')) {
      target.src = '/images/placeholder_evento.svg';
    }
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const year = parts[0];
        const monthNum = parseInt(parts[1], 10);
        const day = parseInt(parts[2], 10);
        const months = [
          'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
          'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'
        ];
        const monthName = months[monthNum - 1] || '';
        return `Publicado el ${day} de ${monthName} de ${year}`;
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  }
}
