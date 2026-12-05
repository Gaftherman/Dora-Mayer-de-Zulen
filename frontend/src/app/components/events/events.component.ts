import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { finalize } from 'rxjs';
import { OutlineIconComponent } from '../icon/outline-icon.component';
import { PortalApiService } from '../../services/portal-api.service';
import { EventModel } from '../../models/portal.models';
import { BRAND } from '../../config/brand.config';

@Component({
  selector: 'app-events',
  standalone: true,
  imports: [CommonModule, OutlineIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="eventos" class="py-20 bg-[#F4F6FB] border-b border-brand-navy/15">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        
        <!-- Header de Sección -->
        <div class="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 pb-6 border-b border-brand-navy/15">
          <div class="space-y-2 max-w-2xl">
            <div class="inline-flex items-center space-x-2 bg-white text-brand-navy font-sans text-xs uppercase px-3.5 py-1.5 font-bold tracking-wider rounded-full border border-brand-navy/15 shadow-2xs">
              <span class="w-2 h-2 rounded-full bg-brand-gold shrink-0"></span>
              <span>Boletín y publicaciones oficiales</span>
            </div>
            <h2 class="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-brand-navy tracking-tight">
              Comunicados, Eventos y Noticias
            </h2>
            <p class="font-sans text-sm text-slate-600 leading-relaxed font-normal">
              Información oficial, archivo histórico anual y circulares emitidas por la Dirección y Secretaría de la I.E.P. Dora Mayer de Zulen, sincronizadas con nuestros canales oficiales.
            </p>
          </div>

          <!-- Controles de Vista: Cuadrícula vs Lista -->
          <div class="flex items-center gap-2 bg-white p-1 rounded-md border border-slate-200 shadow-2xs self-start md:self-auto">
            <button
              type="button"
              (click)="setViewMode('grid')"
              [class]="viewMode() === 'grid' ? 'bg-brand-navy text-white shadow-xs' : 'text-slate-600 hover:text-brand-navy hover:bg-slate-50'"
              class="px-3 py-1.5 rounded text-xs font-bold font-sans uppercase flex items-center gap-1.5 transition-all cursor-pointer"
              title="Vista en tarjetas y carrusel"
            >
              <app-icon name="sparkles" [size]="14"></app-icon>
              <span>Carrusel</span>
            </button>
            <button
              type="button"
              (click)="setViewMode('list')"
              [class]="viewMode() === 'list' ? 'bg-brand-navy text-white shadow-xs' : 'text-slate-600 hover:text-brand-navy hover:bg-slate-50'"
              class="px-3 py-1.5 rounded text-xs font-bold font-sans uppercase flex items-center gap-1.5 transition-all cursor-pointer"
              title="Vista en formato de lista cronológica"
            >
              <app-icon name="clipboard-list" [size]="14"></app-icon>
              <span>Lista Anual</span>
            </button>
          </div>
        </div>

        <!-- Barra de Filtros: Categorías y Años Históricos -->
        <div class="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white/70 p-4 rounded-lg border border-slate-200">
          <!-- Filtro de Tipo / Categoría -->
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">Tipo:</span>
            <button
              type="button"
              (click)="setFilter('TODOS')"
              [class]="selectedFilter() === 'TODOS' ? 'bg-brand-action text-white shadow-xs' : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'"
              class="px-3 py-1 text-xs uppercase font-bold rounded transition-all cursor-pointer"
            >
              Todos
            </button>
            <button
              type="button"
              (click)="setFilter('COMUNICADO')"
              [class]="selectedFilter() === 'COMUNICADO' ? 'bg-brand-action text-white shadow-xs' : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'"
              class="px-3 py-1 text-xs uppercase font-bold rounded transition-all cursor-pointer"
            >
              Comunicados
            </button>
            <button
              type="button"
              (click)="setFilter('EVENTO')"
              [class]="selectedFilter() === 'EVENTO' ? 'bg-brand-action text-white shadow-xs' : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'"
              class="px-3 py-1 text-xs uppercase font-bold rounded transition-all cursor-pointer"
            >
              Eventos
            </button>
          </div>

          <!-- Filtro por Años (Histórico) -->
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">Año:</span>
            <button
              type="button"
              (click)="setYear(null)"
              [class]="selectedYear() === null ? 'bg-brand-navy text-white shadow-xs' : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'"
              class="px-3 py-1 text-xs font-bold rounded transition-all cursor-pointer"
            >
              Todos
            </button>
            @for (y of availableYears(); track y) {
              <button
                type="button"
                (click)="setYear(y)"
                [class]="selectedYear() === y ? 'bg-brand-navy text-white shadow-xs' : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'"
                class="px-3 py-1 text-xs font-bold rounded transition-all cursor-pointer"
              >
                {{ y }}
              </button>
            }
          </div>
        </div>

        @if (status() === 'loading') {
          <!-- Espacio reservado; el esqueleto aparece solo si la carga supera 200 ms -->
          <div class="min-h-[18rem] px-2 sm:px-8" role="status" aria-live="polite">
            <span class="sr-only">Cargando publicaciones…</span>
            @if (slow()) {
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" aria-hidden="true">
                @for (n of [1, 2, 3]; track n) {
                  <div class="h-72 rounded-lg bg-slate-200 animate-pulse motion-reduce:animate-none"></div>
                }
              </div>
            }
          </div>
        } @else if (status() === 'error') {
          <div role="alert" class="min-h-[10rem] p-8 text-center bg-white border border-slate-300 rounded-lg">
            <p class="font-serif text-lg text-slate-800">No pudimos cargar las publicaciones.</p>
            <p class="mt-1 text-sm text-slate-600">Esto no significa que no existan publicaciones. Inténtelo nuevamente.</p>
            <button type="button" (click)="loadEvents()"
              class="mt-4 px-4 py-2 rounded-sm bg-brand-action text-white text-xs font-bold uppercase cursor-pointer">
              Reintentar
            </button>
          </div>
        }

        <!-- Contenedor con Transición Suave entre Vistas y Filtros -->
        <div
          [class.hidden]="status() !== 'ready'"
          class="transition-all duration-300 ease-in-out"
          [class.opacity-60]="isTransitioning()"
          [class.scale-[0.995]]="isTransitioning()"
        >

          <!-- ======================= VISTA CARRUSEL / CARDS ======================= -->
          @if (viewMode() === 'grid' && filteredEvents().length === 0) {
            <div class="p-8 text-center bg-white border border-slate-300 rounded-lg">
              <p class="font-serif text-lg text-slate-800">No hay publicaciones para este filtro.</p>
              <button type="button" (click)="resetFilters()"
                class="mt-4 px-4 py-2 rounded-sm bg-brand-action text-white text-xs sm:text-sm font-bold uppercase cursor-pointer">
                Ver todas las publicaciones
              </button>
            </div>
          }
          @if (viewMode() === 'grid') {
            <div
              class="relative px-2 sm:px-8 animate-fade-in"
              (mouseenter)="onMouseEnter()"
              (mouseleave)="onMouseLeave()"
              (focusin)="onMouseEnter()"
              (focusout)="onMouseLeave()"
            >
              
              <!-- Botón Anterior Flotante Ergonómico '<' -->
              @if (totalPages() > 1) {
                <button
                  type="button"
                  (click)="prev()"
                  aria-label="Página anterior de comunicados"
                  class="absolute -left-2 sm:-left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white hover:bg-brand-navy text-brand-navy hover:text-white border border-brand-navy/25 shadow-md hover:shadow-lg flex items-center justify-center font-bold text-lg cursor-pointer transition-all duration-300 focus:outline-hidden focus:ring-2 focus:ring-brand-action"
                >
                  <span class="font-mono text-xl sm:text-2xl leading-none select-none">&lt;</span>
                </button>
              }

              <!-- Contenedor Deslizable de Páginas Completas (Zero Cortes, 100% Centrado) -->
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
                  @for (page of pagedEvents(); track $index; let pIdx = $index) {
                    <div class="w-full shrink-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 px-1">
                      @for (evento of page; track evento.id; let i = $index) {
                        <!-- TARJETA 100% CLICKEABLE -->
                        <div
                          (click)="openModal(evento)"
                          (keydown.enter)="openModal(evento)"
                          tabindex="0"
                          role="button"
                          [attr.aria-label]="'Abrir comunicado: ' + evento.titulo"
                          class="bg-white rounded-md border border-brand-navy/15 shadow-card-soft hover:shadow-card-elevated hover:border-brand-action/50 hover:-translate-y-1 transition-all duration-300 motion-reduce:transition-none motion-reduce:hover:translate-y-0 flex flex-col justify-between overflow-hidden cursor-pointer group focus:outline-none focus:ring-2 focus:ring-brand-action"
                        >
                          <!-- Banner Fotográfico con Rotación Suave Multi-Imagen (Slide Horizontal + Crossfade) -->
                          <div class="relative h-48 sm:h-52 overflow-hidden border-b border-brand-navy/10 bg-slate-900">
                            <!-- Solo la primera imagen: el resto se descarga al abrir el detalle -->
                            @if (!isLoaded(getEventImages(evento)[0])) {
                              <div class="absolute inset-0 img-skeleton motion-reduce:animate-none" aria-hidden="true"></div>
                            }
                            <img
                              [src]="getEventImages(evento)[0]"
                              [alt]="evento.titulo"
                              (load)="markLoaded(getEventImages(evento)[0])"
                              (error)="onImgError($event); markLoaded(getEventImages(evento)[0])"
                              class="absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-300 motion-reduce:transition-none"
                              [class.opacity-0]="!isLoaded(getEventImages(evento)[0])"
                              loading="lazy"
                              decoding="async"
                            />
                            <div class="absolute top-2 left-2 z-20 bg-brand-navy text-white font-sans text-xs font-bold uppercase px-2.5 py-0.5 rounded-xs border border-white/20">
                              {{ formatFecha(evento.fecha) }}
                            </div>
                            @if (evento.destacado) {
                              <div class="absolute top-2 right-2 z-20 bg-brand-gold text-slate-950 font-sans text-xs font-bold uppercase px-2 py-0.5 rounded-xs shadow-xs flex items-center space-x-1">
                                <app-icon name="sparkles" size="12"></app-icon>
                                <span>Destacado</span>
                              </div>
                            }
                            <!-- Indicador de Galería si tiene más de 1 imagen -->
                            @if (getEventImages(evento).length > 1) {
                              <div class="absolute bottom-2 right-2 z-20 flex items-center gap-1 bg-black/60 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                                <app-icon name="sparkles" [size]="10"></app-icon>
                                <span>{{ getEventImages(evento).length }} fotos</span>
                              </div>
                            }
                          </div>

                          <!-- Cuerpo de Noticia -->
                          <div class="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
                            <div class="space-y-2.5">
                              <div class="flex items-center justify-between gap-2">
                                <span
                                  [class]="getBadgeClass(evento.tipo)"
                                  class="inline-block px-2.5 py-0.5 text-xs font-sans font-bold uppercase tracking-wider rounded-xs"
                                >
                                  {{ evento.tipo }}
                                </span>
                                @if (evento.facebookPermalink) {
                                  <a
                                    [href]="evento.facebookPermalink"
                                    (click)="$event.stopPropagation()"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="inline-flex items-center gap-1 text-xs text-brand-action font-semibold bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded border border-blue-100 transition-colors"
                                    title="Ver en Facebook"
                                  >
                                    <app-icon name="facebook" [size]="12"></app-icon>
                                    <span>FB Oficial</span>
                                  </a>
                                }
                                @if (evento.syncedAt) {
                                  <span class="text-xs text-slate-600">Sincronizado {{ evento.syncedAt | date: 'dd/MM/yyyy HH:mm' }}</span>
                                }
                              </div>

                              <h3 class="font-serif text-base sm:text-lg font-bold text-brand-navy group-hover:text-brand-action leading-snug line-clamp-2 transition-colors">
                                {{ evento.titulo }}
                              </h3>

                              <p class="text-xs text-slate-600 leading-relaxed font-sans line-clamp-3 font-normal">
                                {{ evento.resumen }}
                              </p>
                            </div>

                            <div class="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                              <span class="font-sans text-xs text-slate-500 uppercase font-semibold tracking-wider">
                                Año {{ eventYear(evento) }}
                              </span>
                              <span
                                class="font-sans text-xs font-bold text-brand-action group-hover:text-brand-navy flex items-center space-x-1 transition uppercase"
                              >
                                <span>Leer más</span>
                                <app-icon name="arrow-right" size="13" className="group-hover:translate-x-0.5 transition-transform"></app-icon>
                              </span>
                            </div>
                          </div>

                        </div>
                      }
                    </div>
                  }
                </div>
              </div>

              <!-- Botón Siguiente Flotante Ergonómico '>' -->
              @if (totalPages() > 1) {
                <button
                  type="button"
                  (click)="next()"
                  aria-label="Página siguiente de comunicados"
                  class="absolute -right-2 sm:-right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white hover:bg-brand-navy text-brand-navy hover:text-white border border-brand-navy/25 shadow-md hover:shadow-lg flex items-center justify-center font-bold text-lg cursor-pointer transition-all duration-300 focus:outline-hidden focus:ring-2 focus:ring-brand-action"
                >
                  <span class="font-mono text-xl sm:text-2xl leading-none select-none">&gt;</span>
                </button>
              }

            </div>

            <!-- Indicadores de Navegación Dinámicos (1 dot por página) -->
            @if (totalPages() > 1) {
              <div class="flex items-center justify-center space-x-2 pt-4">
                @for (p of pagedEvents(); track $index; let pIdx = $index) {
                  <button
                    type="button"
                    (click)="goToPage(pIdx)"
                    [class]="currentPage() === pIdx ? 'w-8 bg-brand-action' : 'w-2.5 bg-slate-300 hover:bg-slate-400'"
                    class="h-2 rounded-full transition-all duration-300 cursor-pointer"
                    [attr.aria-label]="'Ir a página ' + (pIdx + 1)"
                  ></button>
                }
              </div>
            }
          }

          <!-- ======================= VISTA LISTA ANUAL HISTÓRICA ======================= -->
          @if (viewMode() === 'list') {
            <div class="bg-white rounded-lg border border-slate-200 divide-y divide-slate-100 shadow-sm overflow-hidden animate-fade-in">
              @for (evento of filteredEvents(); track evento.id) {
                <!-- FILA DE LISTA 100% CLICKEABLE -->
                <div
                  (click)="openModal(evento)"
                  (keydown.enter)="openModal(evento)"
                  tabindex="0"
                  role="button"
                  [attr.aria-label]="'Abrir comunicado: ' + evento.titulo"
                  class="p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 hover:bg-[#F4F6FB]/80 transition-colors cursor-pointer group focus:outline-none focus:bg-[#F4F6FB]"
                >
                  
                  <!-- Bloque de Fecha y Año Destacado -->
                  <div class="flex items-center gap-4 shrink-0">
                    <div class="w-16 h-16 rounded-lg bg-brand-navy group-hover:bg-brand-action text-white flex flex-col items-center justify-center text-center shadow-xs transition-colors">
                      <span class="text-xs uppercase tracking-wider font-semibold opacity-80">{{ getMonthFromDate(evento.fecha) }}</span>
                      <span class="font-serif text-xl font-bold leading-none">{{ getDayFromDate(evento.fecha) }}</span>
                      <span class="text-xs font-bold text-brand-gold mt-0.5">{{ eventYear(evento) }}</span>
                    </div>

                    @if (getEventImages(evento)[0]) {
                      <div class="relative w-16 h-16 rounded-md overflow-hidden border border-slate-200 hidden md:block shrink-0">
                        @if (!isLoaded(getEventImages(evento)[0])) {
                          <div class="absolute inset-0 img-skeleton motion-reduce:animate-none" aria-hidden="true"></div>
                        }
                        <img
                          [src]="getEventImages(evento)[0]"
                          [alt]="evento.titulo"
                          (load)="markLoaded(getEventImages(evento)[0])"
                          (error)="onImgError($event); markLoaded(getEventImages(evento)[0])"
                          class="absolute inset-0 w-full h-full object-cover"
                          [class.opacity-0]="!isLoaded(getEventImages(evento)[0])"
                          loading="lazy"
                          decoding="async"
                        />
                      </div>
                    }
                  </div>

                  <!-- Detalle y Título -->
                  <div class="flex-1 space-y-1.5 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span
                        [class]="getBadgeClass(evento.tipo)"
                        class="inline-block px-2 py-0.5 text-xs font-sans font-bold uppercase tracking-wider rounded-xs"
                      >
                        {{ evento.tipo }}
                      </span>
                      @if (evento.destacado) {
                        <span class="inline-flex items-center gap-1 bg-brand-gold/30 text-slate-900 border border-brand-gold/60 px-2 py-0.5 text-xs font-bold rounded-xs">
                          <app-icon name="sparkles" [size]="10"></app-icon>
                          <span>Destacado</span>
                        </span>
                      }
                      @if (evento.facebookPermalink) {
                        <a
                          [href]="evento.facebookPermalink"
                          (click)="$event.stopPropagation()"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex items-center gap-1 text-xs text-brand-action font-semibold bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded border border-blue-100 transition-colors"
                        >
                          <app-icon name="facebook" [size]="12"></app-icon>
                          <span>Facebook Oficial</span>
                        </a>
                      }
                      @if (getEventImages(evento).length > 1) {
                        <span class="text-xs text-slate-500 font-medium">
                          ({{ getEventImages(evento).length }} fotos)
                        </span>
                      }
                    </div>

                    <h3 class="font-serif text-base sm:text-lg font-bold text-brand-navy group-hover:text-brand-action truncate transition-colors">
                      {{ evento.titulo }}
                    </h3>

                    <p class="text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed">
                      {{ evento.resumen }}
                    </p>
                  </div>

                  <!-- Botones de Acción -->
                  <div class="flex items-center gap-2.5 shrink-0 self-end sm:self-center w-full sm:w-auto justify-end">
                    @if (evento.facebookPermalink) {
                      <a
                        [href]="evento.facebookPermalink"
                        (click)="$event.stopPropagation()"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="w-10 h-10 inline-flex items-center justify-center text-brand-action hover:text-brand-navy hover:bg-blue-50 rounded-md border border-blue-200 shadow-2xs transition-all shrink-0 cursor-pointer"
                        title="Ver publicación oficial en Facebook"
                      >
                        <app-icon name="facebook" [size]="18" className="flex items-center justify-center"></app-icon>
                      </a>
                    }
                    <span
                      class="px-4 py-2.5 bg-brand-action group-hover:bg-brand-navy text-white rounded-md font-sans font-bold uppercase text-xs transition flex items-center gap-1.5 shadow-2xs"
                    >
                      <span>Leer completo</span>
                      <app-icon name="arrow-right" [size]="13"></app-icon>
                    </span>
                  </div>

                </div>
              } @empty {
                <div class="p-12 text-center text-slate-500">
                  <p class="font-serif text-lg text-slate-700">No se encontraron publicaciones en la base de datos para este filtro.</p>
                  <button
                    type="button"
                    (click)="resetFilters()"
                    class="mt-3 text-xs font-bold text-brand-action uppercase underline cursor-pointer"
                  >
                    Restablecer filtros
                  </button>
                </div>
              }
            </div>
          }

        </div>

      </div>

      <!-- ======================= MODAL DE LECTURA COMPLETA ======================= -->
      @if (selectedEvent(); as modalItem) {
        <div
          class="fixed inset-0 z-50 bg-brand-navy/60 flex items-center justify-center p-4 overflow-y-auto animate-modalFadeIn"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-event-title"
          (click)="closeModal()"
        >
          <div
            class="bg-white rounded-lg border-2 border-brand-navy max-w-2xl w-full p-6 sm:p-8 space-y-6 shadow-2xl relative my-8 max-h-[88vh] overflow-y-auto"
            (click)="$event.stopPropagation()"
          >
            <!-- Cabecera del Modal -->
            <div class="flex items-start justify-between border-b border-brand-navy/15 pb-4">
              <div class="space-y-1.5 pr-4">
                <div class="flex items-center space-x-2 flex-wrap">
                  <span
                    [class]="getBadgeClass(modalItem.tipo)"
                    class="inline-block px-2.5 py-0.5 text-xs font-sans font-bold uppercase tracking-wider rounded-xs"
                  >
                    {{ modalItem.tipo }}
                  </span>
                  <span class="text-xs text-slate-600 font-sans font-bold flex items-center gap-1">
                    <app-icon name="calendar" [size]="14" className="text-brand-action"></app-icon>
                    {{ formatFullDate(modalItem.fecha) }}
                  </span>
                  @if (modalItem.facebookPermalink) {
                    <span class="inline-flex items-center gap-1 text-xs text-brand-action font-semibold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      <app-icon name="facebook" [size]="12"></app-icon>
                      Facebook Oficial
                    </span>
                  }
                </div>
                <h3 id="modal-event-title" class="font-serif text-xl sm:text-2xl font-bold text-brand-navy leading-snug">
                  {{ modalItem.titulo }}
                </h3>
              </div>

              <button
                type="button"
                (click)="closeModal()"
                class="p-1 rounded text-slate-400 hover:text-brand-navy hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                aria-label="Cerrar comunicado"
              >
                <app-icon name="close" size="22"></app-icon>
              </button>
            </div>

            <!-- Galería Multi-imagen del Modal -->
            @if (getModalImages(modalItem).length > 0) {
              <div class="relative rounded-lg overflow-hidden border border-brand-navy/15 bg-slate-900 group">
                <div
                  (click)="openLightbox(modalItem, modalImageIndex())"
                  (keydown.enter)="openLightbox(modalItem, modalImageIndex())"
                  (keydown.space)="openLightbox(modalItem, modalImageIndex()); $event.preventDefault()"
                  role="button"
                  tabindex="0"
                  [attr.aria-label]="'Ampliar foto ' + (modalImageIndex() + 1) + ' de ' + getModalImages(modalItem).length"
                  class="relative h-64 sm:h-80 w-full overflow-hidden flex items-center justify-center cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-inset focus:ring-white"
                  title="Clic para ampliar imagen"
                >
                  <!-- Solo se monta la foto seleccionada; skeleton hasta load/error -->
                  @if (!isLoaded(modalSrc(modalItem))) {
                    <div class="absolute inset-0 img-skeleton motion-reduce:animate-none" aria-hidden="true"></div>
                  }
                  <img
                    [src]="modalSrc(modalItem)"
                    [alt]="modalItem.titulo + ' foto ' + (modalImageIndex() + 1) + ' de ' + getModalImages(modalItem).length"
                    (load)="markLoaded(modalSrc(modalItem))"
                    (error)="onImgError($event); markLoaded(modalSrc(modalItem))"
                    class="absolute inset-0 w-full h-full object-cover transition-opacity duration-300 motion-reduce:transition-none"
                    [class.opacity-0]="!isLoaded(modalSrc(modalItem))"
                    decoding="async"
                  />

                  <!-- Badge flotante de indicación de zoom -->
                  <div class="absolute top-2.5 right-2.5 z-10 px-2.5 py-1 bg-black/60 hover:bg-black/80 text-white rounded-full text-xs font-sans font-medium flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <app-icon name="sparkles" [size]="12" className="text-brand-gold"></app-icon>
                    <span>Clic para ampliar</span>
                  </div>
                </div>

                @if (getModalImages(modalItem).length > 1) {
                  <!-- Flechas Navegación Imagen -->
                  <button
                    type="button"
                    (click)="prevModalImage(modalItem); $event.stopPropagation()"
                    class="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Foto anterior"
                  >
                    <app-icon name="arrow-left" [size]="16"></app-icon>
                  </button>
                  <button
                    type="button"
                    (click)="nextModalImage(modalItem); $event.stopPropagation()"
                    class="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Foto siguiente"
                  >
                    <app-icon name="arrow-right" [size]="16"></app-icon>
                  </button>

                  <!-- Miniaturas o dots -->
                  <div
                    role="group"
                    aria-label="Seleccionar foto del comunicado"
                    class="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-black/55 px-2.5 py-1 rounded-full"
                  >
                    @for (img of getModalImages(modalItem); track img; let idx = $index) {
                      <button
                        type="button"
                        (click)="modalImageIndex.set(idx); $event.stopPropagation()"
                        [class]="modalImageIndex() === idx ? 'w-5 bg-brand-gold' : 'w-1.5 bg-white/70 hover:bg-white'"
                        class="h-1.5 rounded-full transition-all motion-reduce:transition-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-white"
                        [attr.aria-label]="'Ver foto ' + (idx + 1) + ' de ' + getModalImages(modalItem).length"
                        [attr.aria-current]="modalImageIndex() === idx ? 'true' : null"
                      ></button>
                    }
                  </div>
                  <span class="sr-only" aria-live="polite">Foto {{ modalImageIndex() + 1 }} de {{ getModalImages(modalItem).length }}</span>
                }
              </div>
            }

            <!-- Resumen Destacado -->
            <div class="p-4 bg-[#F4F6FB] rounded-lg border-l-4 border-brand-action text-xs sm:text-sm font-sans font-semibold text-brand-navy">
              {{ modalItem.resumen }}
            </div>

            <!-- Contenido Completo del Comunicado -->
            <div class="space-y-3 font-sans text-slate-700 text-xs sm:text-sm leading-relaxed whitespace-pre-line">
              {{ modalItem.contenido }}
            </div>

            <!-- Pie del Modal con Enlace a Facebook y Botón Cerrar -->
            <div class="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 font-sans">
              @if (modalItem.facebookPermalink) {
                <a
                  [href]="modalItem.facebookPermalink"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 border border-brand-action text-brand-action hover:bg-blue-50 rounded font-bold text-xs transition"
                >
                  <app-icon name="facebook" [size]="14"></app-icon>
                  <span>Ver publicación original en Facebook</span>
                  <app-icon name="external-link" [size]="12"></app-icon>
                </a>
              } @else {
                <span class="font-semibold text-brand-navy">{{ brand.identity.shortName }} · {{ brand.identity.city }}</span>
              }

              <button
                type="button"
                (click)="closeModal()"
                class="w-full sm:w-auto px-5 py-2.5 bg-brand-action hover:bg-brand-navy text-white rounded font-bold uppercase text-xs transition cursor-pointer"
              >
                Cerrar Comunicado
              </button>
            </div>

          </div>
        </div>
      }

      <!-- ======================= LIGHTBOX DE IMAGEN AMPLIADA (ZOOM) ======================= -->
      @if (lightboxData(); as lb) {
        <div
          class="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/92 animate-fade-in"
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
              <div class="flex items-center gap-2.5 max-w-[85%] bg-slate-950/85 px-4 py-2 rounded-xl border border-white/15 shadow-2xl">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-gold text-slate-950 text-xs font-bold uppercase tracking-wider shrink-0 shadow-xs">
                  <app-icon name="sparkles" [size]="10"></app-icon>
                  Foto Oficial
                </span>
                <span class="font-bold text-white text-xs sm:text-sm truncate font-serif">
                  {{ lb.title }}
                </span>
                @if (lb.images.length > 1) {
                  <span class="text-white/70 text-xs shrink-0 font-medium font-sans">· {{ lb.index + 1 }}/{{ lb.images.length }}</span>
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
                 [class.min-h-[40vh]]="!isLoaded(lb.images[lb.index])" [class.w-full]="!isLoaded(lb.images[lb.index])">
              @if (!isLoaded(lb.images[lb.index])) {
                <div class="absolute inset-0 img-skeleton motion-reduce:animate-none" aria-hidden="true"></div>
              }
              <img
                [src]="lb.images[lb.index]"
                [alt]="lb.title + ' foto ' + (lb.index + 1) + ' de ' + lb.images.length"
                (load)="markLoaded(lb.images[lb.index])"
                (error)="onImgError($event); markLoaded(lb.images[lb.index])"
                class="max-h-[80vh] max-w-full w-auto object-contain rounded-xl animate-scale-up"
                [class.opacity-0]="!isLoaded(lb.images[lb.index])"
              />

              <!-- Flechas de navegación en Lightbox -->
              @if (lb.images.length > 1) {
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
            @if (lb.images.length > 1) {
              <div role="group" aria-label="Seleccionar foto ampliada" class="flex items-center gap-2 pt-3">
                @for (img of lb.images; track img; let i = $index) {
                  <button
                    type="button"
                    (click)="setLightboxIndex(i)"
                    [class]="lb.index === i ? 'w-6 bg-brand-gold' : 'w-2 bg-white/50 hover:bg-white'"
                    class="h-2 rounded-full transition-all motion-reduce:transition-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-white"
                    [attr.aria-label]="'Ir a foto ' + (i + 1) + ' de ' + lb.images.length"
                    [attr.aria-current]="lb.index === i ? 'true' : null"
                  ></button>
                }
              </div>
            }
          </div>
        </div>
      }

    </section>
  `,
  styles: [`
    @keyframes viewFadeIn {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes scaleUp {
      from { transform: scale(0.92); opacity: 0; }
      to { transform: scale(1); opacity: 1; }
    }
    .animate-fade-in {
      animation: viewFadeIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    .animate-scale-up {
      animation: scaleUp 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    @media (prefers-reduced-motion: reduce) {
      .animate-fade-in, .animate-scale-up { animation: none; }
    }
  `]
})
export class EventsComponent implements OnInit, OnDestroy {
  private api = inject(PortalApiService);
  private platformId = inject(PLATFORM_ID);
  readonly brand = BRAND;

  events = signal<EventModel[]>([]);
  status = signal<'loading' | 'ready' | 'error'>('loading');
  slow = signal<boolean>(false);
  selectedFilter = signal<string>('TODOS');
  selectedYear = signal<number | null>(null);
  availableYears = signal<number[]>([]);
  viewMode = signal<'grid' | 'list'>('grid');

  selectedEvent = signal<EventModel | null>(null);
  modalImageIndex = signal<number>(0);
  lightboxData = signal<{ title: string; images: string[]; index: number } | null>(null);

  itemsPerPage = signal<number>(3);
  currentPage = signal<number>(0);
  isTransitioning = signal<boolean>(false);

  // Tick para rotación periódica multi-imagen en tarjetas
  cardImageTick = signal<number>(0);

  filteredEvents = computed(() => {
    let list = this.events();
    const filter = this.selectedFilter();
    const year = this.selectedYear();

    if (filter !== 'TODOS') {
      list = list.filter(e => e.tipo === filter);
    }
    if (year !== null) {
      list = list.filter(e => this.eventYear(e) === year);
    }
    return list;
  });

  pagedEvents = computed(() => {
    const list = this.filteredEvents();
    const size = this.itemsPerPage();
    const pages: EventModel[][] = [];
    for (let i = 0; i < list.length; i += size) {
      pages.push(list.slice(i, i + size));
    }
    return pages;
  });

  totalPages = computed(() => Math.max(1, this.pagedEvents().length));

  private autoPlayTimer: any = null;
  private imageRotationTimer: any = null;
  private isPaused = false;

  private touchStartX = 0;
  private touchEndX = 0;

  @HostListener('window:resize')
  onResize() {
    this.updateVisibleCards();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    if (this.lightboxData()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.closeLightbox();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.prevLightboxImage();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        this.nextLightboxImage();
      }
      return;
    }
    if (event.key === 'Escape' && this.selectedEvent()) {
      this.closeModal();
    }
  }

  ngOnInit() {
    this.loadYears();
    this.loadEvents();
    this.updateVisibleCards();
    // Sin timers ni rotaciones durante el render en servidor (SSG/SSR).
    if (isPlatformBrowser(this.platformId)) {
      this.startAutoPlay();
    }
  }

  ngOnDestroy() {
    this.stopAutoPlay();
    this.stopMultiImageRotation();
  }

  private startMultiImageRotation() {
    this.stopMultiImageRotation();
    this.imageRotationTimer = setInterval(() => {
      if (!this.isPaused && !this.selectedEvent()) {
        this.cardImageTick.update(t => t + 1);
      }
    }, 3800);
  }

  private stopMultiImageRotation() {
    if (this.imageRotationTimer) {
      clearInterval(this.imageRotationTimer);
      this.imageRotationTimer = null;
    }
  }

  private loadYears() {
    this.api.getEventYears().subscribe({
      next: (years) => {
        if (years && years.length > 0) {
          this.availableYears.set(years);
        }
      },
      error: () => {}
    });
  }

  /** Carga única; tipo y año se filtran en cliente (sin carreras de respuestas). */
  loadEvents() {
    this.status.set('loading');
    this.slow.set(false);
    const slowTimer = isPlatformBrowser(this.platformId) ? setTimeout(() => this.slow.set(true), 200) : null;
    this.api.fetchEvents(undefined, undefined, true).pipe(
      finalize(() => { if (slowTimer) clearTimeout(slowTimer); })
    ).subscribe({
      next: data => {
        const list = data || [];
        this.events.set(list);
        this.status.set('ready');
        // Si /events/years no respondió, derivar los años de los propios eventos.
        if (this.availableYears().length === 0) {
          const years = Array.from(new Set(list.map(e => this.eventYear(e)).filter(y => y > 0)));
          this.availableYears.set(years.sort((a, b) => b - a));
        }
        this.updateVisibleCards();
      },
      error: () => {
        this.events.set([]);
        this.status.set('error');
      }
    });
  }

  setFilter(filter: string) {
    this.triggerTransition();
    this.selectedFilter.set(filter);
    this.currentPage.set(0);
  }

  setYear(year: number | null) {
    this.triggerTransition();
    this.selectedYear.set(year);
    this.currentPage.set(0);
  }

  setViewMode(mode: 'grid' | 'list') {
    this.triggerTransition();
    this.viewMode.set(mode);
    if (mode === 'grid') {
      this.currentPage.set(0);
    }
  }

  private triggerTransition() {
    this.isTransitioning.set(true);
    setTimeout(() => {
      this.isTransitioning.set(false);
    }, 180);
  }

  resetFilters() {
    this.triggerTransition();
    this.selectedFilter.set('TODOS');
    this.selectedYear.set(null);
    this.currentPage.set(0);
  }

  openModal(item: EventModel) {
    this.modalImageIndex.set(0);
    this.selectedEvent.set(item);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
    }
  }

  closeModal() {
    this.selectedEvent.set(null);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  }

  /** Miniaturas para las tarjetas: los derivados de medios usan 480 px; la ampliación conserva 1280 px. */
  getEventImages(evento: EventModel): string[] {
    return this.getFullImages(evento).map(src => src.replace(/photo-1280\.webp$/, 'photo-480.webp'));
  }

  private getFullImages(evento: EventModel): string[] {
    if (evento.imagenes && evento.imagenes.length > 0) {
      return evento.imagenes;
    }
    return evento.imagenUrl ? [evento.imagenUrl] : ['/images/posts/inicio_clases.jpg'];
  }

  getCardImageClass(evento: EventModel, imgIdx: number): string {
    const images = this.getEventImages(evento);
    if (images.length <= 1) {
      return 'opacity-100 translate-x-0 z-10 transition-all duration-700 ease-in-out';
    }
    const active = this.cardImageTick() % images.length;
    if (imgIdx === active) {
      return 'opacity-100 translate-x-0 z-10 transition-all duration-700 ease-in-out';
    }
    const prev = (active - 1 + images.length) % images.length;
    if (imgIdx === prev) {
      return 'opacity-0 -translate-x-full z-0 transition-all duration-700 ease-in-out';
    }
    return 'opacity-0 translate-x-full z-0 transition-all duration-700 ease-in-out';
  }

  getCardActiveImage(evento: EventModel): string {
    const images = this.getEventImages(evento);
    if (images.length === 1) return images[0];
    const idx = this.cardImageTick() % images.length;
    return images[idx] || images[0];
  }

  getModalImages(item: EventModel): string[] {
    return this.getFullImages(item);
  }

  /** Foto actualmente seleccionada en el modal (única que se monta en el DOM). */
  modalSrc(item: EventModel): string {
    const images = this.getModalImages(item);
    return images[Math.min(this.modalImageIndex(), Math.max(0, images.length - 1))] ?? '';
  }

  /** Fotos cuyo load/error ya ocurrió; hasta entonces se muestra un skeleton. */
  private loadedSrcs = signal<ReadonlySet<string>>(new Set());

  isLoaded(src: string | undefined): boolean {
    return !src || this.loadedSrcs().has(src);
  }

  markLoaded(src: string | undefined): void {
    if (src && !this.loadedSrcs().has(src)) {
      this.loadedSrcs.update(set => new Set(set).add(src));
    }
  }

  nextModalImage(item: EventModel) {
    const images = this.getModalImages(item);
    if (images.length > 1) {
      const next = (this.modalImageIndex() + 1) % images.length;
      this.modalImageIndex.set(next);
    }
  }

  prevModalImage(item: EventModel) {
    const images = this.getModalImages(item);
    if (images.length > 1) {
      const prev = (this.modalImageIndex() - 1 + images.length) % images.length;
      this.modalImageIndex.set(prev);
    }
  }

  openLightbox(item: EventModel, initialIndex: number = 0) {
    const images = this.getModalImages(item);
    this.lightboxData.set({
      title: item.titulo,
      images: images.length > 0 ? images : [item.imagenUrl || '/images/posts/inicio_clases.jpg'],
      index: Math.min(initialIndex, Math.max(0, images.length - 1))
    });
  }

  closeLightbox() {
    this.lightboxData.set(null);
  }

  prevLightboxImage() {
    const lb = this.lightboxData();
    if (!lb || lb.images.length <= 1) return;
    const newIndex = (lb.index - 1 + lb.images.length) % lb.images.length;
    this.lightboxData.set({ ...lb, index: newIndex });
  }

  nextLightboxImage() {
    const lb = this.lightboxData();
    if (!lb || lb.images.length <= 1) return;
    const newIndex = (lb.index + 1) % lb.images.length;
    this.lightboxData.set({ ...lb, index: newIndex });
  }

  setLightboxIndex(idx: number) {
    const lb = this.lightboxData();
    if (!lb) return;
    this.lightboxData.set({ ...lb, index: idx });
  }

  onImgError(event: Event) {
    const target = event.target as HTMLImageElement;
    if (target && !target.src.includes('placeholder_evento.svg')) {
      target.src = '/images/placeholder_evento.svg';
    }
  }

  formatFecha(fechaStr: string): string {
    if (!fechaStr) return '';
    try {
      const parts = fechaStr.split('-');
      if (parts.length === 3) {
        const year = parts[0];
        const month = parts[1];
        const day = parts[2];
        const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic'];
        const mIdx = parseInt(month, 10) - 1;
        return `${day} ${months[mIdx] || ''} ${year}`;
      }
    } catch (e) {}
    return fechaStr;
  }

  formatFullDate(fechaStr: string): string {
    if (!fechaStr) return '';
    try {
      const parts = fechaStr.split('-');
      if (parts.length === 3) {
        const year = parts[0];
        const monthNum = parseInt(parts[1], 10);
        const day = parseInt(parts[2], 10);
        const months = [
          'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
          'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'
        ];
        const monthName = months[monthNum - 1] || '';
        return `${day} de ${monthName} de ${year}`;
      }
    } catch (e) {}
    return fechaStr;
  }

  getDayFromDate(fechaStr: string): string {
    if (!fechaStr) return '01';
    const parts = fechaStr.split('-');
    return parts.length >= 3 ? parts[2] : '01';
  }

  getMonthFromDate(fechaStr: string): string {
    if (!fechaStr) return 'ENE';
    const parts = fechaStr.split('-');
    if (parts.length >= 2) {
      const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SET', 'OCT', 'NOV', 'DIC'];
      const mIdx = parseInt(parts[1], 10) - 1;
      return months[mIdx] || 'ENE';
    }
    return 'ENE';
  }

  getYearFromDate(fechaStr: string): number {
    const y = parseInt((fechaStr || '').split('-')[0], 10);
    return Number.isFinite(y) ? y : 0;
  }

  eventYear(e: EventModel): number {
    return Number(e.anio) || this.getYearFromDate(e.fecha);
  }

  getBadgeClass(tipo: string): string {
    if (tipo === 'COMUNICADO') {
      return 'bg-brand-navy/10 text-brand-navy border border-brand-navy/20';
    }
    return 'bg-brand-action/10 text-brand-action border border-brand-action/20';
  }

  private updateVisibleCards() {
    if (typeof window === 'undefined') return;
    const width = window.innerWidth;
    if (width >= 1024) {
      this.itemsPerPage.set(3);
    } else if (width >= 640) {
      this.itemsPerPage.set(2);
    } else {
      this.itemsPerPage.set(1);
    }

    if (this.currentPage() >= this.totalPages()) {
      this.currentPage.set(Math.max(0, this.totalPages() - 1));
    }
  }

  private startAutoPlay() {
    this.stopAutoPlay();
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    this.autoPlayTimer = setInterval(() => {
      if (!this.isPaused && !this.selectedEvent() && this.totalPages() > 1 && this.viewMode() === 'grid') {
        this.next();
      }
    }, 6000);
  }

  private stopAutoPlay() {
    if (this.autoPlayTimer) {
      clearInterval(this.autoPlayTimer);
      this.autoPlayTimer = null;
    }
  }

  onMouseEnter() {
    this.isPaused = true;
  }

  onMouseLeave() {
    this.isPaused = false;
  }

  next() {
    if (this.totalPages() <= 1) return;
    const nextIdx = (this.currentPage() + 1) % this.totalPages();
    this.currentPage.set(nextIdx);
  }

  prev() {
    if (this.totalPages() <= 1) return;
    const prevIdx = (this.currentPage() - 1 + this.totalPages()) % this.totalPages();
    this.currentPage.set(prevIdx);
  }

  goToPage(page: number) {
    if (page >= 0 && page < this.totalPages()) {
      this.currentPage.set(page);
    }
  }

  onTouchStart(e: TouchEvent) {
    this.isPaused = true;
    this.touchStartX = e.touches[0].clientX;
  }

  onTouchMove(e: TouchEvent) {
    this.touchEndX = e.touches[0].clientX;
  }

  onTouchEnd() {
    this.isPaused = false;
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
