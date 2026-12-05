import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HeaderComponent } from './components/header/header.component';
import { HeroComponent } from './components/hero/hero.component';
import { CountersComponent } from './components/counters/counters.component';
import { LevelsComponent } from './components/levels/levels.component';
import { HistoryComponent } from './components/history/history.component';
import { TestimonialsComponent } from './components/testimonials/testimonials.component';
import { EventsComponent } from './components/events/events.component';
import { ContactFooterComponent } from './components/contact-footer/contact-footer.component';
import { WhatsappWidgetComponent } from './components/whatsapp-widget/whatsapp-widget.component';
import { LatestAnnouncementModalComponent } from './components/latest-announcement-modal/latest-announcement-modal.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    HeaderComponent,
    HeroComponent,
    CountersComponent,
    LevelsComponent,
    HistoryComponent,
    TestimonialsComponent,
    EventsComponent,
    ContactFooterComponent,
    WhatsappWidgetComponent,
    LatestAnnouncementModalComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen flex flex-col font-sans selection:bg-[#254EB6] selection:text-white bg-white">
      
      <!-- Encabezado Fijo Sobrio y Ejecutivo -->
      <app-header></app-header>

      <main class="flex-grow">
        <!-- Hero Section Crítica (Carga Inmediata) -->
        <app-hero></app-hero>

        <!-- Contacto esencial en HTML estático (visible sin JS y en SSG) -->
        <section aria-label="Contacto esencial" class="bg-[#F8FAFC] border-b border-[#0F296B]/10">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-xs font-sans text-[#0F296B]">
            <span class="font-semibold">I.E.P. “Dora Mayer de Zulen” · Desde 1957 · Rímac</span>
            <a href="tel:+5114815770" class="underline underline-offset-2">(01) 481 5770</a>
            <a href="https://wa.me/51966057981" rel="noopener noreferrer" class="underline underline-offset-2">WhatsApp 966 057 981</a>
            <a href="mailto:secretaria@doramayerdezulen.edu.pe" class="underline underline-offset-2">secretaria&#64;doramayerdezulen.edu.pe</a>
            <span>Calle Ricardo Bentín 749, Urb. Ventura Rossi, Rímac</span>
            <a href="/familia" class="underline underline-offset-2">Familias</a>
            <a href="/secretaria" class="underline underline-offset-2">Secretaría</a>
            <a href="#libro-reclamaciones" class="underline underline-offset-2 font-semibold">Libro de Reclamaciones</a>
          </div>
        </section>

        <!-- Último comunicado en flujo normal: se consulta al llegar al viewport -->
        @defer (on viewport) {
          <app-latest-announcement-modal></app-latest-announcement-modal>
        } @placeholder {
          <div id="comunicado" class="min-h-[8.5rem] bg-white border-b border-[#0F296B]/10 px-4 py-6" aria-label="Último comunicado oficial">
            <div class="max-w-7xl mx-auto h-24 rounded-sm bg-slate-100 animate-pulse"></div>
          </div>
        }

        <!-- Secciones diferidas por viewport; cada placeholder conserva id, altura y texto clave (SSG) -->
        @defer (on viewport) {
          <!-- Fusión Estudio, Trabajo, Amistad + Indicadores Institucionales -->
          <app-counters></app-counters>
        } @placeholder {
          <div id="propuesta" class="h-40 bg-slate-50 animate-pulse"></div>
        }

        @defer (on viewport) {
          <!-- Niveles Educativos (Inicial, Primaria, Secundaria) con Modal Centrado -->
          <app-levels></app-levels>
        } @placeholder {
          <div id="niveles" class="min-h-80 bg-white px-4 py-12">
            <div class="max-w-7xl mx-auto">
              <h2 class="font-serif text-2xl font-bold text-[#0F296B]">Niveles educativos</h2>
              <ul class="mt-3 text-sm text-slate-700 space-y-1">
                <li><strong>Inicial</strong> · 3, 4 y 5 años</li>
                <li><strong>Primaria</strong> · 1° a 6° grado</li>
                <li><strong>Secundaria</strong> · 1° a 5° año</li>
              </ul>
            </div>
          </div>
        }

        @defer (on viewport) {
          <!-- Historia, Fundadores y Línea de Tiempo -->
          <app-history></app-history>
        } @placeholder {
          <div id="historia" class="h-80 bg-[#F4F6FB] animate-pulse"></div>
        }

        @defer (on viewport) {
          <!-- Voces de la Familia Mayerina (Testimonios) -->
          <app-testimonials></app-testimonials>
        } @placeholder {
          <div id="testimonios" class="h-60 bg-white animate-pulse"></div>
        }

        @defer (on viewport) {
          <!-- Comunicados y Eventos Oficiales -->
          <app-events></app-events>
        } @placeholder {
          <div id="eventos" class="h-60 bg-[#F4F6FB] animate-pulse"></div>
        }

        <!-- Atención por WhatsApp en flujo normal (antes flotante) -->
        @defer (on viewport) {
          <app-whatsapp-widget></app-whatsapp-widget>
        } @placeholder {
          <div id="atencion-whatsapp" class="min-h-[28rem] bg-[#F8FAFC]"></div>
        }

        @defer (on viewport) {
          <!-- Contacto, Ubicación y Libro de Reclamaciones Indecopi -->
          <app-contact-footer></app-contact-footer>
        } @placeholder {
          <!-- Mismos ids que el footer real: el enlace #libro-reclamaciones funciona antes de cargar -->
          <div id="contacto" class="min-h-80 bg-white px-4 py-12">
            <div id="libro-reclamaciones" class="max-w-7xl mx-auto text-sm text-slate-700 space-y-1">
              <h2 class="font-serif text-2xl font-bold text-[#0F296B]">Contacto y Libro de Reclamaciones</h2>
              <p>Calle Ricardo Bentín 749, Urb. Ventura Rossi, Rímac, Lima · (01) 4815770 · WhatsApp +51 966 057 981</p>
              <p>secretaria&#64;doramayerdezulen.edu.pe · doramayer1957&#64;gmail.com</p>
              <p>Libro de Reclamaciones Virtual: se abre automáticamente al cargar esta sección.</p>
            </div>
          </div>
        }
      </main>

    </div>
  `
})
export class AppComponent {}
