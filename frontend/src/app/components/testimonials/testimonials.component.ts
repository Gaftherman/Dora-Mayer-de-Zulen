import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { OutlineIconComponent } from '../icon/outline-icon.component';
import { BRAND } from '../../config/brand.config';
import { PortalApiService } from '../../services/portal-api.service';
import { TestimonialModel } from '../../models/portal.models';

@Component({
  selector: 'app-testimonials',
  standalone: true,
  imports: [CommonModule, OutlineIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="testimonios" class="py-20 bg-white border-b border-brand-navy/15 overflow-hidden">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        
        <!-- Header de Sección Sobrio y Editorial -->
        <div class="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 pb-6 border-b border-brand-navy/15">
          <div class="space-y-2 max-w-2xl">
            <div class="inline-flex items-center space-x-2 bg-white text-brand-navy font-sans text-xs uppercase px-3.5 py-1.5 font-bold tracking-wider border border-brand-navy/15 rounded-full shadow-2xs">
              <span class="w-2 h-2 rounded-full bg-brand-gold shrink-0"></span>
              <span>Voces de nuestra comunidad mayerina</span>
            </div>
            <h2 class="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-brand-navy tracking-tight">
              Voces de la Familia Mayerina
            </h2>
            <p class="font-sans text-sm text-slate-600 leading-relaxed font-normal">
              Testimonios de exalumnos egresados y familias que vivieron en primera persona el lema de Estudio, Trabajo y Amistad forjado en nuestras aulas del Rímac.
            </p>
          </div>
          
          <div class="hidden md:flex items-center space-x-2 font-sans text-xs text-slate-500 font-medium">
            <span class="w-2 h-2 rounded-full bg-brand-action"></span>
            <span>Testimonios registrados en archivo escolar</span>
          </div>
        </div>

        @if (!testimonials().length) {
          @if (status() === 'loading') {
            <p role="status" class="text-center text-sm text-slate-600">
              Cargando testimonios… Si el servidor estaba inactivo puede tardar hasta un minuto.
            </p>
          } @else {
            <p role="alert" class="text-center text-sm text-slate-700">
              No pudimos cargar los testimonios en este momento.
              <button type="button" (click)="loadTestimonials()" class="ml-1 font-bold text-brand-action underline cursor-pointer">Reintentar</button>
            </p>
          }
        }

        <!-- Carrusel enmarcado: controles debajo (anterior, indicadores, siguiente, pausa) -->
        <div
          class="relative px-2 sm:px-8"
          (mouseenter)="pauseAutoPlay()"
          (mouseleave)="resumeAutoPlay()"
          (focusin)="pauseAutoPlay()"
          (focusout)="resumeAutoPlay()"
        >
          

          <!-- Contenedor con Deslizamiento por Páginas Completas (Zero Cortes, 100% Centrado) -->
          <div
            class="overflow-hidden py-2"
            (touchstart)="onTouchStart($event)"
            (touchmove)="onTouchMove($event)"
            (touchend)="onTouchEnd()"
          >
            <div
              class="flex transition-transform duration-500 ease-in-out"
              [style.transform]="'translateX(-' + (currentPage() * 100) + '%)'"
            >
              @for (page of pagedTestimonials(); track $index; let pIdx = $index) {
                <div class="w-full shrink-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 px-1">
                  @for (item of page; track item.id) {
                    <div
                      (mouseenter)="pauseAutoPlay()"
                      (mouseleave)="resumeAutoPlay()"
                      class="bg-[#F4F6FB] rounded-sm p-6 border border-brand-navy/15 shadow-card-soft hover:shadow-card-elevated hover:-translate-y-1 transition-all duration-300 min-h-[380px] sm:min-h-[390px] flex flex-col justify-between"
                    >
                      
                      <!-- Encabezado de Tarjeta con Etiqueta Cálida Humana -->
                      <div class="space-y-3">
                        <div class="flex items-center justify-between border-b border-brand-navy/10 pb-2.5">
                          <span class="font-sans text-xs font-bold text-brand-navy uppercase tracking-wider truncate">
                            {{ item.detalle || ('Egresado Promoción ' + (item.id)) }}
                          </span>
                          <div class="text-brand-gold text-2xl font-serif font-black leading-none">“</div>
                        </div>

                        <!-- Cita Testimonial en Cursiva -->
                        <div class="min-h-[140px] max-h-[160px] overflow-hidden text-slate-700 leading-relaxed font-sans italic text-sm">
                          <p class="italic line-clamp-5">“{{ item.texto }}”</p>
                        </div>

                        <button
                          type="button"
                          (click)="openModal(item)"
                          class="font-sans text-xs font-bold text-brand-action hover:text-brand-navy flex items-center space-x-1 uppercase transition-colors cursor-pointer pt-1"
                        >
                          <span>Leer completo</span>
                          <app-icon name="arrow-right" size="13"></app-icon>
                        </button>
                      </div>

                      <!-- Autor Institucional con Fotografía Real y Rostro Visible -->
                      <div class="pt-3 border-t border-brand-navy/10 flex items-center space-x-3.5">
                        <div class="w-14 h-14 rounded-sm border border-brand-navy/20 shadow-xs overflow-hidden bg-slate-200 shrink-0">
                          <img
                            [src]="item.fotoUrl"
                            [alt]="item.nombre"
                            class="w-full h-full object-cover object-[center_15%] pointer-events-none"
                            loading="lazy"
                          />
                        </div>
                        <div class="min-w-0">
                          <div class="font-serif font-bold text-sm text-brand-navy truncate">{{ item.nombre }}</div>
                          <div class="text-xs font-sans text-brand-action font-bold uppercase truncate">{{ item.profesion }}</div>
                          <div class="text-xs font-sans text-slate-500 uppercase font-medium truncate">{{ item.detalle }}</div>
                        </div>
                      </div>

                    </div>
                  }
                </div>
              }
            </div>
          </div>


        </div>

        <!-- Controles: anterior, indicadores, siguiente y pausa (el giro automático solo corre si el sistema permite animaciones) -->
        @if (totalPages() > 1) {
          <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button type="button" (click)="prev()" aria-label="Página anterior de testimonios"
              class="grid h-11 w-11 place-items-center rounded-full border border-brand-navy/25 bg-white text-brand-navy hover:bg-brand-navy hover:text-white cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-brand-action">
              <app-icon name="arrow-right" [size]="18" className="rotate-180"></app-icon>
            </button>
            <div class="flex items-center space-x-2.5">
              @for (page of pagedTestimonials(); track $index; let idx = $index) {
                <button
                  type="button"
                  (click)="goToPage(idx)"
                  [class]="currentPage() === idx ? 'w-8 bg-brand-action' : 'w-2.5 bg-slate-300 hover:bg-slate-400'"
                  class="h-2.5 rounded-full transition-all duration-300 cursor-pointer"
                  [attr.aria-label]="'Ir a página de testimonios ' + (idx + 1)"
                  [attr.aria-current]="currentPage() === idx ? 'true' : null"
                ></button>
              }
            </div>
            <button type="button" (click)="next()" aria-label="Página siguiente de testimonios"
              class="grid h-11 w-11 place-items-center rounded-full border border-brand-navy/25 bg-white text-brand-navy hover:bg-brand-navy hover:text-white cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-brand-action">
              <app-icon name="arrow-right" [size]="18"></app-icon>
            </button>
            @if (autoPlayAvailable()) {
              <button type="button" (click)="toggleAutoPlay()" [attr.aria-pressed]="userPaused()"
                class="min-h-11 rounded-full border border-brand-navy/25 bg-white px-4 text-sm font-semibold text-brand-navy hover:bg-brand-fog cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-action">
                {{ userPaused() ? 'Reanudar giro' : 'Pausar giro' }}
              </button>
            }
          </div>
        }

      </div>

      <!-- MODAL CENTRADO ACCESIBLE PARA LECTURA COMPLETA -->
      @if (selectedTestimonial(); as modalItem) {
        <div
          class="fixed inset-0 z-50 bg-brand-navy/70 flex items-center justify-center p-4 overflow-y-auto animate-modalFadeIn"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-testimonio-nombre"
          (click)="closeModal()"
        >
          <div
            class="bg-white rounded-sm border border-brand-navy/25 max-w-xl w-full p-6 sm:p-8 space-y-6 shadow-card-elevated relative my-8"
            (click)="$event.stopPropagation()"
          >
            <!-- Cabecera del Modal -->
            <div class="flex items-start justify-between border-b border-brand-navy/15 pb-4">
              <div class="flex items-center space-x-4">
                <div class="w-16 h-16 rounded-sm border border-brand-navy/20 shadow-xs overflow-hidden bg-slate-100 shrink-0">
                  <img
                    [src]="modalItem.fotoUrl"
                    [alt]="modalItem.nombre"
                    class="w-full h-full object-cover object-[center_15%]"
                  />
                </div>
                <div>
                  <h3 id="modal-testimonio-nombre" class="font-serif text-lg font-bold text-brand-navy">
                    {{ modalItem.nombre }}
                  </h3>
                  <div class="font-sans text-xs font-bold text-brand-action uppercase">
                    {{ modalItem.profesion }}
                  </div>
                  <div class="font-sans text-xs text-slate-500 uppercase font-medium">
                    {{ modalItem.detalle }}
                  </div>
                </div>
              </div>

              <button
                type="button"
                (click)="closeModal()"
                class="p-1 rounded-sm text-slate-400 hover:text-brand-navy transition-colors cursor-pointer"
                aria-label="Cerrar testimonio"
              >
                <app-icon name="close" size="22"></app-icon>
              </button>
            </div>

            <!-- Cita Completa -->
            <div class="space-y-3 font-sans text-slate-700 text-sm sm:text-base leading-relaxed italic border-l-2 border-brand-gold pl-4 py-1">
              “{{ modalItem.texto }}”
            </div>

            <!-- Pie del Modal -->
            <div class="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-sans">
              <span class="font-semibold text-brand-navy">{{ brand.identity.shortName }}</span>
              <button
                type="button"
                (click)="closeModal()"
                class="px-5 py-2 bg-brand-action hover:bg-brand-navy text-white rounded-sm font-bold uppercase text-xs transition cursor-pointer"
              >
                Cerrar
              </button>
            </div>

          </div>
        </div>
      }

    </section>
  `
})
export class TestimonialsComponent implements OnInit, OnDestroy {
  private api = inject(PortalApiService);
  readonly brand = BRAND;

  testimonials = signal<TestimonialModel[]>([]);
  selectedTestimonial = signal<TestimonialModel | null>(null);

  currentPage = signal<number>(0);
  visibleCards = signal<number>(3);

  // Agrupamiento dinámico por páginas completas
  pagedTestimonials = computed(() => {
    const list = this.testimonials();
    const size = this.visibleCards();
    if (!list || list.length === 0) return [];
    const pages: TestimonialModel[][] = [];
    for (let i = 0; i < list.length; i += size) {
      pages.push(list.slice(i, i + size));
    }
    return pages;
  });

  totalPages = computed(() => this.pagedTestimonials().length);

  private autoPlayTimer: any = null;
  private isPaused = false;
  /** Falso cuando el sistema pide movimiento reducido: no hay giro automático ni botón de pausa. */
  readonly autoPlayAvailable = signal<boolean>(false);
  readonly userPaused = signal<boolean>(false);

  private touchStartX = 0;
  private touchEndX = 0;

  @HostListener('window:resize')
  onResize() {
    this.updateVisibleCards();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && this.selectedTestimonial()) {
      this.closeModal();
    }
  }

  ngOnInit() {
    this.loadTestimonials();
    this.updateVisibleCards();
    this.startAutoPlay();
  }

  ngOnDestroy() {
    this.stopAutoPlay();
  }

  readonly status = signal<'loading' | 'ready' | 'error'>('loading');

  loadTestimonials() {
    this.status.set('loading');
    this.api.fetchRandomTestimonials(6).subscribe({
      next: data => {
        if (data && data.length > 0) {
          this.testimonials.set(data);
          this.updateVisibleCards();
          this.status.set('ready');
        } else {
          this.status.set('error');
        }
      },
      error: () => this.status.set('error')
    });
  }

  openModal(item: TestimonialModel) {
    this.selectedTestimonial.set(item);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
    }
  }

  closeModal() {
    this.selectedTestimonial.set(null);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  }

  private updateVisibleCards() {
    if (typeof window === 'undefined') return;
    const width = window.innerWidth;
    if (width >= 1024) {
      this.visibleCards.set(3);
    } else if (width >= 640) {
      this.visibleCards.set(2);
    } else {
      this.visibleCards.set(1);
    }

    if (this.currentPage() >= this.totalPages() && this.totalPages() > 0) {
      this.currentPage.set(this.totalPages() - 1);
    }
  }

  private startAutoPlay() {
    this.stopAutoPlay();
    // Sin timers en servidor ni con movimiento reducido.
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.autoPlayAvailable.set(false);
      return;
    }
    this.autoPlayAvailable.set(true);
    this.autoPlayTimer = setInterval(() => {
      if (!this.isPaused && !this.userPaused() && !this.selectedTestimonial() && this.totalPages() > 1) {
        this.next();
      }
    }, 7000);
  }

  private stopAutoPlay() {
    if (this.autoPlayTimer) {
      clearInterval(this.autoPlayTimer);
      this.autoPlayTimer = null;
    }
  }

  toggleAutoPlay() {
    this.userPaused.update(v => !v);
  }

  pauseAutoPlay() {
    this.isPaused = true;
  }

  resumeAutoPlay() {
    this.isPaused = false;
  }

  next() {
    const total = this.totalPages();
    if (total <= 1) return;
    this.currentPage.update(p => (p + 1) % total);
  }

  prev() {
    const total = this.totalPages();
    if (total <= 1) return;
    this.currentPage.update(p => (p <= 0 ? total - 1 : p - 1));
  }

  goToPage(page: number) {
    this.currentPage.set(page);
  }

  onTouchStart(e: TouchEvent) {
    this.pauseAutoPlay();
    this.touchStartX = e.touches[0].clientX;
    this.touchEndX = this.touchStartX; // un toque simple no debe contar como deslizamiento
  }

  onTouchMove(e: TouchEvent) {
    this.touchEndX = e.touches[0].clientX;
  }

  onTouchEnd() {
    this.resumeAutoPlay();
    const deltaX = this.touchStartX - this.touchEndX;
    if (Math.abs(deltaX) > 40) {
      if (deltaX > 0) {
        this.next();
      } else {
        this.prev();
      }
    }
  }
}
