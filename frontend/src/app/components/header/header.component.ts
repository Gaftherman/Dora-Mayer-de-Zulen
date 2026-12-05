import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { OutlineIconComponent } from '../icon/outline-icon.component';
import {
  BRAND,
  applyBrandTheme,
  brandHeaderBadge,
  brandTelHref,
  brandWhatsappUrl,
  brandYearsActive
} from '../../config/brand.config';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, OutlineIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Topbar Institucional Sobrio -->
    <div class="bg-brand-navy text-white/90 text-xs py-2 px-3 sm:px-4 border-b border-white/10 relative z-50">
      <div class="max-w-7xl mx-auto flex justify-between items-center text-xs sm:text-xs">
        
        <!-- Contacto Rápido -->
        <div class="flex items-center space-x-3 sm:space-x-4 text-white/95">
          <a
            [href]="telHref"
            class="hover:text-brand-gold transition-colors flex items-center space-x-1.5 focus:outline-hidden focus:ring-1 focus:ring-brand-gold"
          >
            <app-icon name="phone" size="13" className="text-brand-gold shrink-0"></app-icon>
            <span class="hidden sm:inline font-medium">{{ brand.contact.phoneDisplay }}</span>
            <span class="sm:hidden font-mono text-xs">{{ brand.contact.phoneDisplay }}</span>
          </a>

          <span class="text-white/20 hidden xs:inline">|</span>

          <a
            [href]="waHref"
            target="_blank"
            rel="noopener noreferrer"
            class="hover:text-brand-gold transition-colors flex items-center space-x-1.5 font-medium focus:outline-hidden focus:ring-1 focus:ring-brand-gold"
          >
            <app-icon name="whatsapp" size="13" className="text-brand-gold shrink-0"></app-icon>
            <span>{{ brand.contact.whatsappDisplay }}</span>
          </a>

          <span class="text-white/20 hidden lg:inline">|</span>

          <span class="hidden lg:inline-flex items-center text-white/80 space-x-1.5 font-normal">
            <app-icon name="map-pin" size="13" className="text-brand-gold shrink-0"></app-icon>
            <span class="truncate">{{ brand.contact.addressShort }}</span>
          </span>
        </div>

        <!-- Lado Derecho: Emblema Histórico Dinámico y Redes -->
        <div class="flex items-center space-x-3 text-xs sm:text-xs">
          <div class="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/10 text-brand-gold font-bold text-xs tracking-wider uppercase border border-white/15">
            {{ badgeText() }}
          </div>
          <a href="/familia" class="hidden sm:inline text-white/80 hover:text-white underline-offset-2 hover:underline transition-colors focus:outline-hidden focus:ring-1 focus:ring-brand-gold">Portal de Familias</a>
          <a href="/secretaria" class="hidden sm:inline text-white/80 hover:text-white underline-offset-2 hover:underline transition-colors focus:outline-hidden focus:ring-1 focus:ring-brand-gold">Secretaría</a>
          <a
            [href]="brand.contact.facebookUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="text-white/80 hover:text-white transition-colors flex items-center space-x-1 focus:outline-hidden"
            title="Facebook Oficial"
          >
            <app-icon name="facebook" size="14" className="text-brand-gold shrink-0"></app-icon>
            <span class="hidden md:inline font-medium">{{ brand.contact.facebookHandle }}</span>
          </a>
        </div>

      </div>
    </div>

    <!-- Navegación Principal Pegajosa (Sticky) -->
    <header
      class="sticky top-0 z-40 transition-all duration-300 ease-in-out"
      [class]="isScrolled()
        ? 'bg-white shadow-card-soft border-b border-brand-navy/15 py-1.5'
        : 'bg-white border-b border-brand-navy/10 py-3'"
    >
      <div
        class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sm:gap-4 transition-all duration-300"
        [class]="isScrolled() ? 'h-16 sm:h-18' : 'h-20 sm:h-24'"
      >
        
        <!-- Logotipo Institucional y Escudo Ampliado -->
        <a href="#" class="flex items-center gap-2.5 sm:gap-3.5 group min-w-0 focus:outline-hidden">
          <img
            [src]="brand.identity.crestUrl"
            [alt]="brand.identity.crestAlt"
            class="object-contain drop-shadow-sm group-hover:scale-105 transition-all duration-300 shrink-0"
            [class]="isScrolled() ? 'w-10 h-10 sm:w-14 sm:h-14' : 'w-11 h-11 sm:w-16 sm:h-16 xl:w-18 xl:h-18'"
          />
          <div class="min-w-0">
            <div class="font-serif font-bold text-[15px] sm:text-xl xl:text-2xl text-brand-navy tracking-tight leading-tight">
              {{ brand.identity.shortName }}
            </div>
            <div class="text-xs sm:text-sm text-slate-600 font-sans tracking-wide leading-snug mt-0.5">
              {{ brand.header.tagline }}
            </div>
          </div>
        </a>

        <!-- Menú de Navegación Desktop con Scrollspy -->
        <nav class="hidden xl:flex items-center space-x-6 text-[15px] xl:text-base font-sans font-semibold text-slate-700">
          <a
            href="#propuesta"
            (click)="scrollTo('#propuesta', $event)"
            [class.text-brand-action]="activeSection() === 'propuesta'"
            [class.border-brand-action]="activeSection() === 'propuesta'"
            class="hover:text-brand-action transition py-1 border-b-2 border-transparent"
          >
            Propuesta
          </a>
          <a
            href="#niveles"
            (click)="scrollTo('#niveles', $event)"
            [class.text-brand-action]="activeSection() === 'niveles'"
            [class.border-brand-action]="activeSection() === 'niveles'"
            class="hover:text-brand-action transition py-1 border-b-2 border-transparent"
          >
            Niveles
          </a>
          <a
            href="#historia"
            (click)="scrollTo('#historia', $event)"
            [class.text-brand-action]="activeSection() === 'historia'"
            [class.border-brand-action]="activeSection() === 'historia'"
            class="hover:text-brand-action transition py-1 border-b-2 border-transparent"
          >
            Historia
          </a>
          <a
            href="#testimonios"
            (click)="scrollTo('#testimonios', $event)"
            [class.text-brand-action]="activeSection() === 'testimonios'"
            [class.border-brand-action]="activeSection() === 'testimonios'"
            class="hover:text-brand-action transition py-1 border-b-2 border-transparent"
          >
            Voces
          </a>
          <a
            href="#eventos"
            (click)="scrollTo('#eventos', $event)"
            [class.text-brand-action]="activeSection() === 'eventos'"
            [class.border-brand-action]="activeSection() === 'eventos'"
            class="hover:text-brand-action transition py-1 border-b-2 border-transparent"
          >
            Noticias
          </a>
          <a
            href="#contacto"
            (click)="scrollTo('#contacto', $event)"
            [class.text-brand-action]="activeSection() === 'contacto'"
            [class.border-brand-action]="activeSection() === 'contacto'"
            class="hover:text-brand-action transition py-1 border-b-2 border-transparent"
          >
            Contacto
          </a>
        </nav>

        <!-- CTAs y Botón Hamburguesa -->
        <div class="flex items-center space-x-3 shrink-0">
          <a
            href="#matricula"
            (click)="scrollTo('#matricula', $event)"
            class="hidden sm:inline-flex px-5 py-2.5 sm:px-6 sm:py-3 rounded-sm bg-brand-action hover:bg-mayer-royal-600 text-white text-xs sm:text-sm font-sans font-bold uppercase tracking-wider shadow-xs hover:shadow-card-soft transition-all items-center space-x-2 focus:outline-hidden focus:ring-2 focus:ring-brand-action/40"
          >
            <span>Admisión {{ currentAdmissionCycle() }}</span>
            <app-icon name="arrow-right" size="14" className="text-brand-gold"></app-icon>
          </a>

          <!-- Botón Menú Móvil Accesible (Min 40x40px) -->
          <button
            type="button"
            (click)="toggleMobileMenu()"
            class="xl:hidden w-11 h-11 flex items-center justify-center rounded-sm border border-brand-navy/20 bg-slate-50 text-brand-navy hover:bg-slate-100 active:bg-slate-200 transition focus:outline-hidden"
            [attr.aria-expanded]="isMobileMenuOpen()"
            aria-label="Abrir menú de navegación"
          >
            <app-icon [name]="isMobileMenuOpen() ? 'close' : 'menu'" size="20"></app-icon>
          </button>
        </div>
      </div>

      <!-- Menú Desplegable Móvil con Transición Suave -->
      @if (isMobileMenuOpen()) {
        <div class="xl:hidden bg-white border-b border-brand-navy/15 px-4 py-4 space-y-2 shadow-lg animate-modal-in">
          <a
            (click)="navigateAndClose('#matricula', $event)"
            href="#matricula"
            class="p-3 rounded-sm bg-brand-action text-white font-sans text-sm font-bold uppercase tracking-wider flex items-center justify-between"
          >
            <span>Admisión {{ currentAdmissionCycle() }}</span>
            <app-icon name="arrow-right" size="14" className="text-brand-gold"></app-icon>
          </a>
          <a
            (click)="navigateAndClose('#propuesta', $event)"
            href="#propuesta"
            class="p-3 rounded-sm border border-slate-200 font-sans text-sm font-semibold text-[#1E2A4A] hover:bg-[#F4F6FB] flex items-center justify-between"
          >
            <span>Propuesta Educativa</span>
            <app-icon name="arrow-right" size="14" className="text-brand-action"></app-icon>
          </a>
          <a
            (click)="navigateAndClose('#niveles', $event)"
            href="#niveles"
            class="p-3 rounded-sm border border-slate-200 font-sans text-sm font-semibold text-[#1E2A4A] hover:bg-[#F4F6FB] flex items-center justify-between"
          >
            <span>Niveles Educativos</span>
            <app-icon name="arrow-right" size="14" className="text-brand-action"></app-icon>
          </a>
          <a
            (click)="navigateAndClose('#historia', $event)"
            href="#historia"
            class="p-3 rounded-sm border border-slate-200 font-sans text-sm font-semibold text-[#1E2A4A] hover:bg-[#F4F6FB] flex items-center justify-between"
          >
            <span>Historia y Legado</span>
            <app-icon name="arrow-right" size="14" className="text-brand-action"></app-icon>
          </a>
          <a
            (click)="navigateAndClose('#testimonios', $event)"
            href="#testimonios"
            class="p-3 rounded-sm border border-slate-200 font-sans text-sm font-semibold text-[#1E2A4A] hover:bg-[#F4F6FB] flex items-center justify-between"
          >
            <span>Voces de Egresados</span>
            <app-icon name="arrow-right" size="14" className="text-brand-action"></app-icon>
          </a>
          <a
            (click)="navigateAndClose('#eventos', $event)"
            href="#eventos"
            class="p-3 rounded-sm border border-slate-200 font-sans text-sm font-semibold text-[#1E2A4A] hover:bg-[#F4F6FB] flex items-center justify-between"
          >
            <span>Noticias y Comunicados</span>
            <app-icon name="arrow-right" size="14" className="text-brand-action"></app-icon>
          </a>
          <a
            (click)="navigateAndClose('#contacto', $event)"
            href="#contacto"
            class="p-3 rounded-sm border border-slate-200 font-sans text-sm font-semibold text-[#1E2A4A] hover:bg-[#F4F6FB] flex items-center justify-between"
          >
            <span>Contacto y Visitas</span>
            <app-icon name="arrow-right" size="14" className="text-brand-action"></app-icon>
          </a>
          <a
            href="/familia"
            class="p-3 rounded-sm border border-slate-200 font-sans text-sm font-semibold text-[#1E2A4A] hover:bg-[#F4F6FB] flex items-center justify-between"
          >
            <span>Portal de Familias</span>
            <app-icon name="arrow-right" size="14" className="text-brand-action"></app-icon>
          </a>
          <a
            href="/secretaria"
            class="p-3 rounded-sm border border-slate-200 font-sans text-sm font-semibold text-[#1E2A4A] hover:bg-[#F4F6FB] flex items-center justify-between"
          >
            <span>Acceso Secretaría</span>
            <app-icon name="arrow-right" size="14" className="text-brand-action"></app-icon>
          </a>
        </div>
      }
    </header>
  `
})
export class HeaderComponent {
  readonly brand = BRAND;
  readonly telHref = brandTelHref();
  readonly waHref = brandWhatsappUrl();

  constructor() {
    // Publica la paleta de la instalación como variables CSS (también durante el SSG).
    applyBrandTheme(inject(DOCUMENT));
  }

  isMobileMenuOpen = signal<boolean>(false);
  isScrolled = signal<boolean>(false);
  activeSection = signal<string>('matricula');

  // Años desde la fundación configurada en la marca
  yearsActive = computed(() => brandYearsActive());
  badgeText = computed(() => brandHeaderBadge());

  // Ciclo escolar correspondiente
  currentAdmissionCycle = computed(() => {
    const now = new Date();
    const year = now.getFullYear();
    // Si estamos a mitad de año hacia adelante, ofrecer el año siguiente
    return now.getMonth() >= 6 ? year + 1 : year;
  });

  @HostListener('window:scroll')
  onWindowScroll() {
    this.isScrolled.set(window.scrollY > 25);
    this.detectActiveSection();
  }

  toggleMobileMenu() {
    this.isMobileMenuOpen.update(v => !v);
  }

  closeMenu() {
    this.isMobileMenuOpen.set(false);
  }

  /**
   * Desplaza hasta la sección respetando la altura de la cabecera (scroll-padding-top en styles.css).
   * Las secciones diferidas (@defer) cambian de altura al aparecer, así que al terminar se reajusta una vez.
   */
  scrollTo(targetId: string, event?: Event) {
    event?.preventDefault();
    const element = document.querySelector<HTMLElement>(targetId);
    if (!element) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const go = (behavior: ScrollBehavior) => element.scrollIntoView({ behavior, block: 'start' });
    go(smooth ? 'smooth' : 'auto');
    const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const settle = () => {
      if (Math.abs(element.getBoundingClientRect().top - padding) > 12) go('auto');
    };
    if ('onscrollend' in window) {
      window.addEventListener('scrollend', settle, { once: true });
    } else {
      setTimeout(settle, 900);
    }
  }

  navigateAndClose(targetId: string, event: Event) {
    event.preventDefault();
    this.closeMenu();
    // Esperar a que el menú se quite del DOM: su altura desplaza el contenido y falsearía la medida.
    setTimeout(() => this.scrollTo(targetId), 60);
  }

  private detectActiveSection() {
    const sections = ['matricula', 'propuesta', 'niveles', 'historia', 'testimonios', 'eventos', 'contacto'];
    const scrollPosition = window.scrollY + 120;

    for (const sectionId of sections) {
      const el = document.getElementById(sectionId);
      if (el) {
        const top = el.offsetTop;
        const height = el.offsetHeight;
        if (scrollPosition >= top && scrollPosition < top + height) {
          this.activeSection.set(sectionId);
          break;
        }
      }
    }
  }
}
