import { ChangeDetectionStrategy, Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { OutlineIconComponent } from '../icon/outline-icon.component';
import { PortalApiService } from '../../services/portal-api.service';
import { ContactSubmission, ReclamoSubmission } from '../../models/portal.models';
import { BRAND, brandMapEmbedUrl, brandMapLink, brandTelHref, brandWazeLink, brandWhatsappUrl } from '../../config/brand.config';

@Component({
  selector: 'app-contact-footer',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, OutlineIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="contacto" class="pt-20 bg-white border-t border-brand-navy/15">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16 pb-20">
        
        <!-- Header de Sección -->
        <div class="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 pb-6 border-b border-brand-navy/15">
          <div class="space-y-2 max-w-2xl">
            <div class="inline-flex items-center space-x-2 bg-white text-brand-navy font-sans text-xs uppercase px-3.5 py-1.5 font-bold tracking-wider border border-brand-navy/15 rounded-full shadow-2xs">
              <span class="w-2 h-2 rounded-full bg-brand-gold shrink-0"></span>
              <span>{{ brand.footer.sectionBadge }}</span>
            </div>
            <h2 class="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-brand-navy tracking-tight">
              {{ brand.footer.sectionTitle }}
            </h2>
            <p class="font-sans text-sm text-slate-600 leading-relaxed font-normal">
              {{ brand.footer.sectionIntro }}
            </p>
          </div>
          <div class="hidden md:flex items-center space-x-2 font-sans text-xs text-slate-500 font-medium">
            <app-icon name="clock" size="15" className="text-brand-action"></app-icon>
            <span>{{ brand.contact.scheduleLabel }}</span>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-12">
          
          <!-- Información y Mapa -->
          <div class="lg:col-span-5 space-y-8">
            <div class="p-6 bg-[#F4F6FB] rounded-sm border border-brand-navy/15 shadow-card-soft space-y-4">
              <h3 class="font-serif text-base font-bold text-brand-navy uppercase tracking-wider border-b border-brand-navy/10 pb-2">
                {{ brand.footer.sedeTitle }}
              </h3>
              
              <div class="flex items-start space-x-3 text-xs text-slate-700">
                <app-icon name="map-pin" size="18" className="text-brand-action shrink-0 mt-0.5"></app-icon>
                <div>
                  <strong class="text-brand-navy block font-bold">Dirección:</strong>
                  {{ brand.contact.address }}
                </div>
              </div>

              <div class="flex items-center space-x-3 text-xs text-slate-700">
                <app-icon name="phone" size="18" className="text-brand-action shrink-0"></app-icon>
                <div>
                  <strong class="text-brand-navy font-bold">Teléfono Fijo:</strong>
                  <a [href]="telHref" class="hover:underline">{{ brand.contact.phoneDisplay }}</a>
                </div>
              </div>

              <div class="flex items-center space-x-3 text-xs text-slate-700">
                <app-icon name="whatsapp" size="18" className="text-brand-action shrink-0"></app-icon>
                <div>
                  <strong class="text-brand-navy font-bold">WhatsApp Admisión:</strong>
                  <a [href]="waHref" target="_blank" rel="noopener noreferrer" class="hover:underline">+{{ brand.contact.whatsappE164 }}</a>
                </div>
              </div>

              <div class="flex items-start space-x-3 text-xs text-slate-700">
                <app-icon name="mail" size="18" className="text-brand-action shrink-0 mt-0.5"></app-icon>
                <div class="space-y-1.5">
                  <strong class="text-brand-navy block font-bold">Correos Oficiales:</strong>
                  @for (mail of brand.contact.emails; track mail) {
                    <a [href]="'mailto:' + mail" class="text-brand-action hover:text-brand-navy font-semibold hover:underline transition-colors flex items-center gap-1.5">
                      <span>{{ mail }}</span>
                    </a>
                  }
                </div>
              </div>
            </div>

            <!-- Mapa siempre visible (se carga al acercarse; conecta con Google Maps) -->
            <div class="rounded-sm border border-brand-navy/15 shadow-card-soft aspect-video bg-slate-100 overflow-hidden relative">
              @if (mapUrl(); as mu) {
                <iframe
                  title="Mapa de ubicación de la I.E.P. Dora Mayer de Zulen, Rímac"
                  [src]="mu"
                  class="w-full h-full border-0"
                  loading="lazy"
                  referrerpolicy="no-referrer-when-downgrade"
                ></iframe>
              }
            </div>

            <!-- Accesos Directos a GPS Móvil (Google Maps y Waze) -->
            <div class="grid grid-cols-2 gap-2 pt-1">
              <a
                [href]="mapLink"
                target="_blank"
                rel="noopener noreferrer"
                class="min-h-11 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-300 rounded text-center text-sm font-bold text-brand-navy flex items-center justify-center gap-1.5 shadow-2xs hover:border-brand-action transition-colors"
                title="Abrir ubicación en Google Maps"
              >
                <app-icon name="map-pin" [size]="14" className="text-brand-action"></app-icon>
                <span>Abrir en Google Maps</span>
              </a>
              <a
                [href]="wazeLink"
                target="_blank"
                rel="noopener noreferrer"
                class="min-h-11 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-300 rounded text-center text-sm font-bold text-brand-navy flex items-center justify-center gap-1.5 shadow-2xs hover:border-brand-action transition-colors"
                title="Cómo llegar con Waze"
              >
                <app-icon name="map-pin" [size]="14" className="text-emerald-600"></app-icon>
                <span>Cómo llegar en Waze</span>
              </a>
            </div>
          </div>

          <!-- Formulario de Contacto Directo -->
          <div class="lg:col-span-7 bg-[#F4F6FB] p-6 sm:p-8 rounded-sm border border-brand-navy/15 shadow-card-soft">
            <div class="border-b border-brand-navy/10 pb-3 mb-6">
              <h3 class="font-serif text-lg font-bold text-brand-navy">Envíanos un Mensaje Directo</h3>
              <p class="text-xs text-slate-500 font-sans">Atención garantizada por secretaría directiva en menos de 24 horas hábiles.</p>
            </div>

            @if (contactSent()) {
              <div class="p-6 bg-white rounded-sm border border-brand-action/30 text-center space-y-3 shadow-card-soft animate-in fade-in">
                <div class="w-12 h-12 rounded-full bg-brand-navy/5 border border-brand-navy/15 flex items-center justify-center mx-auto text-brand-action">
                  <app-icon name="check-circle" size="28"></app-icon>
                </div>
                <div class="font-serif font-bold text-base text-brand-navy">¡Mensaje Recibido con Éxito!</div>
                <div class="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                  Muchas gracias por comunicarte con la I.E.P. Dora Mayer de Zulen. Nuestro personal de secretaría revisará tu consulta y te responderá al correo o celular brindado.
                </div>
                <button
                  type="button"
                  (click)="contactSent.set(false)"
                  class="mt-2 px-5 py-2 rounded-sm bg-brand-action hover:bg-brand-navy text-white text-xs font-bold uppercase transition cursor-pointer"
                >
                  Enviar otro mensaje
                </button>
              </div>
            } @else {
              <form [formGroup]="contactForm" (ngSubmit)="onContactSubmit()" class="space-y-4">
                
                <!-- Honeypot anti-spam -->
                <input type="text" formControlName="website" class="hidden" tabindex="-1" autocomplete="off">

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label for="contact-nombre" class="block text-xs font-bold uppercase text-brand-navy mb-1">Nombre Completo *</label>
                    <input
                      id="contact-nombre"
                      autocomplete="name"
                      type="text"
                      formControlName="nombre"
                      placeholder="Tu nombre y apellido"
                      class="w-full text-xs px-3.5 py-2.5 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:ring-1 focus:ring-brand-action focus:outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label for="contact-celular" class="block text-xs font-bold uppercase text-brand-navy mb-1">Celular *</label>
                    <input
                      id="contact-celular"
                      autocomplete="tel"
                      type="tel"
                      formControlName="celular"
                      placeholder="9XXXXXXXX"
                      class="w-full text-xs px-3.5 py-2.5 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:ring-1 focus:ring-brand-action focus:outline-none transition-all"
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label for="contact-correo" class="block text-xs font-bold uppercase text-brand-navy mb-1">Correo Electrónico *</label>
                    <input
                      id="contact-correo"
                      autocomplete="email"
                      type="email"
                      formControlName="correo"
                      placeholder="tu-correo@gmail.com"
                      class="w-full text-xs px-3.5 py-2.5 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:ring-1 focus:ring-brand-action focus:outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label for="contact-asunto" class="block text-xs font-bold uppercase text-brand-navy mb-1">Asunto *</label>
                    <input
                      id="contact-asunto"
                      type="text"
                      formControlName="asunto"
                      placeholder="Consulta de vacante, pensión, etc."
                      class="w-full text-xs px-3.5 py-2.5 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:ring-1 focus:ring-brand-action focus:outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label for="contact-mensaje" class="block text-xs font-bold uppercase text-brand-navy mb-1">Mensaje *</label>
                  <textarea
                    id="contact-mensaje"
                    rows="4"
                    formControlName="mensaje"
                    placeholder="Escribe tu consulta aquí con total confianza..."
                    class="w-full text-xs p-3.5 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:ring-1 focus:ring-brand-action focus:outline-none transition-all"
                  ></textarea>
                </div>

                <label class="flex items-start space-x-2 text-xs font-sans text-slate-600 cursor-pointer">
                  <input type="checkbox" formControlName="aceptaPoliticaDatos" class="mt-0.5 rounded-xs border-slate-400 text-brand-action">
                  <span>Autorizo el tratamiento de mis datos exclusivamente para responder esta consulta, conforme a la Ley N° 29733 (<a href="/privacidad.html" target="_blank" rel="noopener noreferrer" class="underline font-semibold text-brand-navy">política de privacidad</a>).</span>
                </label>

                @if (contactError(); as cerr) {
                  <div role="alert" class="p-3 bg-slate-50 border border-slate-300 rounded-sm text-xs text-slate-700">{{ cerr }}</div>
                }

                <button
                  type="submit"
                  [disabled]="contactForm.invalid || isSubmittingContact()"
                  class="w-full py-3.5 rounded-sm bg-brand-action hover:bg-brand-navy disabled:bg-slate-200 disabled:text-slate-700 disabled:cursor-not-allowed text-white uppercase font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center justify-center space-x-2"
                >
                  @if (isSubmittingContact()) {
                    <span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Enviando consulta...</span>
                  } @else {
                    <span>Enviar Mensaje a Secretaría</span>
                  }
                </button>
              </form>
            }
          </div>

        </div>

      </div>

      <!-- Cierre de la página: contacto esencial, accesos y datos legales -->
      <div id="libro-reclamaciones" class="bg-brand-navy text-brand-fog">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-10">
          <div class="space-y-3">
            <h3 class="font-serif text-lg font-bold text-white">{{ brand.identity.shortName }}</h3>
            <p class="text-sm leading-relaxed text-white/85">Formando mayerinos en el Rímac desde 1957.<br>{{ brand.contact.address }}</p>
            <p class="flex items-center gap-2 text-sm text-white/85">
              <app-icon name="clock" size="16" className="text-brand-gold"></app-icon>
              <span>{{ brand.contact.scheduleLabel }}</span>
            </p>
          </div>

          <div class="space-y-3">
            <h3 class="font-sans text-sm font-bold uppercase tracking-wider text-brand-gold">Contacto</h3>
            <ul class="space-y-1 text-sm">
              <li><a [href]="telHref" class="flex min-h-11 items-center gap-2 text-white hover:text-brand-gold hover:underline">
                <app-icon name="phone" size="16" className="text-brand-gold"></app-icon>{{ brand.contact.phoneDisplay }}</a></li>
              <li><a [href]="waHref" target="_blank" rel="noopener noreferrer" class="flex min-h-11 items-center gap-2 text-white hover:text-brand-gold hover:underline">
                <app-icon name="whatsapp" size="16" className="text-brand-gold"></app-icon>WhatsApp {{ brand.contact.whatsappDisplay }}</a></li>
              <li><a [href]="'mailto:' + brand.contact.emails[0]" class="flex min-h-11 items-center gap-2 break-all text-white hover:text-brand-gold hover:underline">
                <app-icon name="mail" size="16" className="text-brand-gold"></app-icon>{{ brand.contact.emails[0] }}</a></li>
            </ul>
          </div>

          <div class="space-y-3">
            <h3 class="font-sans text-sm font-bold uppercase tracking-wider text-brand-gold">Accesos</h3>
            <ul class="space-y-1 text-sm">
              <li><a href="/familia" class="flex min-h-11 items-center text-white hover:text-brand-gold hover:underline">Portal de Familias</a></li>
              <li><a href="/secretaria" class="flex min-h-11 items-center text-white hover:text-brand-gold hover:underline">Acceso de Secretaría</a></li>
              <li>
                <button type="button" (click)="openReclamacionesModal.set(true)"
                  class="flex min-h-11 items-center gap-2 text-white hover:text-brand-gold hover:underline cursor-pointer text-left">
                  <app-icon name="book" size="16" className="text-brand-gold"></app-icon>
                  <span>Libro de Reclamaciones Virtual</span>
                </button>
              </li>
              <li><a href="/privacidad.html" class="flex min-h-11 items-center text-white hover:text-brand-gold hover:underline">Tus datos y privacidad</a></li>
            </ul>
          </div>
        </div>
        <div class="border-t border-white/15">
          <p class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 text-xs text-white/80 text-center md:text-left">
            &copy; {{ currentYear }} <strong class="text-white">{{ brand.identity.shortName }}</strong> · {{ brand.footer.copyrightSuffix }} · Conforme a la Ley N° 29733
          </p>
        </div>
      </div>

      <!-- MODAL LIBRO DE RECLAMACIONES (INDECOPI COMPLIANCE D.S. 011-2011-PCM) -->
      @if (openReclamacionesModal()) {
        <div
          class="fixed inset-0 z-50 bg-brand-navy/70 flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-modalFadeIn"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-libro-reclamaciones-title"
          (click)="closeReclamacionesModal()"
        >
          <div
            class="bg-white rounded-sm border border-brand-navy/25 max-w-2xl w-[calc(100vw-1.5rem)] sm:w-full p-4 sm:p-8 space-y-4 sm:space-y-6 shadow-card-elevated relative my-4 sm:my-8 max-h-[88vh] overflow-y-auto"
            (click)="$event.stopPropagation()"
          >
            <!-- Cabecera del Modal -->
            <div class="flex justify-between items-start border-b border-brand-navy/15 pb-4">
              <div>
                <h3 id="modal-libro-reclamaciones-title" class="font-serif text-lg sm:text-xl font-bold text-brand-navy">
                  Libro de Reclamaciones Virtual
                </h3>
                <p class="text-xs text-slate-500 font-sans">
                  I.E.P. Dora Mayer de Zulen · R.U.C. y Registro conforme a D.S. N° 011-2011-PCM (Indecopi)
                </p>
              </div>
              <button
                type="button"
                (click)="closeReclamacionesModal()"
                class="p-1 rounded-sm text-slate-400 hover:text-brand-navy transition-colors cursor-pointer"
                aria-label="Cerrar libro de reclamaciones"
              >
                <app-icon name="close" size="22"></app-icon>
              </button>
            </div>

            <!-- Constancia Formal de Reclamación con Código Indecopi -->
            @if (reclamacionReceipt(); as receipt) {
              <div class="p-6 bg-[#F4F6FB] rounded-sm border border-brand-action/30 space-y-4 text-center shadow-card-soft animate-in fade-in">
                <div class="w-14 h-14 rounded-full bg-brand-navy/5 border border-brand-navy/15 flex items-center justify-center mx-auto text-brand-action">
                  <app-icon name="check-circle" size="32"></app-icon>
                </div>
                <div class="font-serif font-bold text-base text-brand-navy uppercase">
                  Hoja de Reclamación Formal Registrada
                </div>
                <div class="p-3 bg-white rounded-sm border border-brand-navy/15 inline-block mx-auto text-xs font-mono font-bold text-brand-action">
                  Código Oficial: {{ receipt.codigo }}
                </div>
                <p class="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
                  {{ receipt.message }}
                </p>
                <div class="pt-2">
                  <button
                    type="button"
                    (click)="closeReclamacionesModal()"
                    class="px-6 py-2.5 rounded-sm bg-brand-action hover:bg-brand-navy text-white uppercase font-bold text-xs shadow-xs transition cursor-pointer"
                  >
                    Entendido y Cerrar
                  </button>
                </div>
              </div>
            } @else {
              <form [formGroup]="reclamacionesForm" (ngSubmit)="onReclamacionSubmit()" class="space-y-4">
                
                <input type="text" formControlName="website" class="hidden" tabindex="-1" autocomplete="off">

                <div class="text-xs font-serif font-bold text-brand-navy uppercase tracking-wider border-b border-brand-navy/15 pb-1">
                  1. Identificación del Consumidor Reclamante
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label for="rec-nombres" class="block text-xs font-bold uppercase text-slate-700 mb-1">Nombres *</label>
                    <input id="rec-nombres" autocomplete="given-name" type="text" formControlName="reclamanteNombres" class="w-full text-xs px-3 py-2 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:outline-none">
                  </div>
                  <div>
                    <label for="rec-apellidos" class="block text-xs font-bold uppercase text-slate-700 mb-1">Apellidos *</label>
                    <input id="rec-apellidos" autocomplete="family-name" type="text" formControlName="reclamanteApellidos" class="w-full text-xs px-3 py-2 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:outline-none">
                  </div>
                  <div>
                    <label for="rec-doc" class="block text-xs font-bold uppercase text-slate-700 mb-1">DNI / CE *</label>
                    <input id="rec-doc" type="text" formControlName="reclamanteDocumento" class="w-full text-xs px-3 py-2 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:outline-none">
                  </div>
                  <div>
                    <label for="rec-tel" class="block text-xs font-bold uppercase text-slate-700 mb-1">Celular *</label>
                    <input id="rec-tel" autocomplete="tel" type="tel" formControlName="reclamanteTelefono" class="w-full text-xs px-3 py-2 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:outline-none">
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label for="rec-correo" class="block text-xs font-bold uppercase text-slate-700 mb-1">Correo Electrónico *</label>
                    <input id="rec-correo" autocomplete="email" type="email" formControlName="reclamanteCorreo" class="w-full text-xs px-3 py-2 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:outline-none">
                  </div>
                  <div>
                    <label for="rec-alumno" class="block text-xs font-bold uppercase text-slate-700 mb-1">Alumno Afectado (Opcional)</label>
                    <input id="rec-alumno" type="text" formControlName="alumnoAfectado" placeholder="Nombre del estudiante" class="w-full text-xs px-3 py-2 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:outline-none">
                  </div>
                </div>

                <div>
                  <label for="rec-domicilio" class="block text-xs font-bold uppercase text-slate-700 mb-1">Domicilio Legal en el Rímac / Lima *</label>
                  <input id="rec-domicilio" autocomplete="street-address" type="text" formControlName="reclamanteDomicilio" class="w-full text-xs px-3 py-2 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:outline-none">
                </div>

                <div class="text-xs font-serif font-bold text-brand-navy uppercase tracking-wider border-b border-brand-navy/15 pb-1 pt-2">
                  2. Detalle de la Reclamación
                </div>
                
                <div class="grid grid-cols-2 gap-3">
                  <label class="p-3 rounded-sm border border-brand-navy/20 flex items-center space-x-2 text-xs font-bold uppercase cursor-pointer transition-colors" [class]="reclamacionesForm.get('tipoAccion')?.value === 'RECLAMO' ? 'bg-brand-action text-white shadow-xs' : 'bg-slate-50 text-slate-700'">
                    <input type="radio" value="RECLAMO" formControlName="tipoAccion" class="hidden">
                    <span>Reclamo (Disconformidad con el servicio)</span>
                  </label>
                  <label class="p-3 rounded-sm border border-brand-navy/20 flex items-center space-x-2 text-xs font-bold uppercase cursor-pointer transition-colors" [class]="reclamacionesForm.get('tipoAccion')?.value === 'QUEJA' ? 'bg-brand-action text-white shadow-xs' : 'bg-slate-50 text-slate-700'">
                    <input type="radio" value="QUEJA" formControlName="tipoAccion" class="hidden">
                    <span>Queja (Malestar con la atención)</span>
                  </label>
                </div>

                <div>
                  <label for="rec-bien" class="block text-xs font-bold uppercase text-slate-700 mb-1">Descripción del Bien o Servicio *</label>
                  <input id="rec-bien" type="text" formControlName="descripcionBienServicio" class="w-full text-xs px-3 py-2 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:outline-none">
                </div>

                <div>
                  <label for="rec-detalle" class="block text-xs font-bold uppercase text-slate-700 mb-1">Detalle del Reclamo o Queja *</label>
                  <textarea id="rec-detalle" rows="3" formControlName="detalle" placeholder="Explique los hechos ocurridos..." class="w-full text-xs p-3 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:outline-none"></textarea>
                </div>

                <div>
                  <label for="rec-pedido" class="block text-xs font-bold uppercase text-slate-700 mb-1">Pedido Concreto del Reclamante *</label>
                  <textarea id="rec-pedido" rows="2" formControlName="pedido" placeholder="¿Qué solución concreta solicita?" class="w-full text-xs p-3 rounded-sm border border-slate-300 bg-white focus:border-brand-action focus:outline-none"></textarea>
                </div>

                <label class="flex items-start space-x-2 text-xs font-sans text-slate-600 cursor-pointer">
                  <input type="checkbox" formControlName="aceptaPoliticaDatos" class="mt-0.5 rounded-xs border-slate-400 text-brand-action">
                  <span>Declaro ser el titular del reclamo o representante legal y autorizo el tratamiento de mis datos exclusivamente para la resolución de este expediente conforme a la Ley N° 29733 (<a href="/privacidad.html" target="_blank" rel="noopener noreferrer" class="underline font-semibold text-brand-navy">política de privacidad</a>).</span>
                </label>

                @if (reclamoError(); as rerr) {
                  <div role="alert" class="p-3 bg-slate-50 border border-slate-300 rounded-sm text-xs text-slate-700">{{ rerr }}</div>
                }

                <button
                  type="submit"
                  [disabled]="reclamacionesForm.invalid || isSubmittingReclamo()"
                  class="w-full py-3.5 rounded-sm bg-brand-action hover:bg-brand-navy disabled:bg-slate-200 disabled:text-slate-700 disabled:cursor-not-allowed text-white uppercase font-bold text-xs shadow-sm transition cursor-pointer flex items-center justify-center space-x-2"
                >
                  @if (isSubmittingReclamo()) {
                    <span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Registrando en Indecopi...</span>
                  } @else {
                    <span>Registrar Hoja de Reclamación Formal</span>
                  }
                </button>
              </form>
            }

          </div>
        </div>
      }
    </section>
  `
})
export class ContactFooterComponent implements OnInit {
  private fb = inject(FormBuilder);
  private api = inject(PortalApiService);
  private sanitizer = inject(DomSanitizer);

  readonly brand = BRAND;
  readonly telHref = brandTelHref();
  readonly waHref = brandWhatsappUrl();
  readonly mapLink = brandMapLink();
  readonly wazeLink = brandWazeLink();

  mapUrl = signal<SafeResourceUrl | null>(null);

  currentYear = new Date().getFullYear();
  contactSent = signal<boolean>(false);
  isSubmittingContact = signal<boolean>(false);
  contactError = signal<string | null>(null);
  reclamoError = signal<string | null>(null);

  openReclamacionesModal = signal<boolean>(false);
  isSubmittingReclamo = signal<boolean>(false);
  reclamacionReceipt = signal<{ codigo: string; message: string } | null>(null);

  contactForm: FormGroup;
  reclamacionesForm: FormGroup;

  constructor() {
    this.mapUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(brandMapEmbedUrl()));
    this.contactForm = this.fb.group({
      nombre: ['', [Validators.required, Validators.minLength(3)]],
      celular: ['', [Validators.required, Validators.pattern('^[0-9]{9,15}$')]],
      correo: ['', [Validators.required, Validators.email]],
      asunto: ['', [Validators.required, Validators.minLength(3)]],
      mensaje: ['', [Validators.required, Validators.minLength(5)]],
      aceptaPoliticaDatos: [false, Validators.requiredTrue], // Ley 29733: desmarcado por defecto
      website: ['']
    });

    this.reclamacionesForm = this.fb.group({
      reclamanteNombres: ['', [Validators.required, Validators.minLength(2)]],
      reclamanteApellidos: ['', [Validators.required, Validators.minLength(2)]],
      reclamanteDocumento: ['', [Validators.required, Validators.pattern('^[0-9A-Za-z]{8,15}$')]],
      reclamanteTelefono: ['', [Validators.required, Validators.pattern('^[0-9]{9,15}$')]],
      reclamanteCorreo: ['', [Validators.required, Validators.email]],
      reclamanteDomicilio: ['', [Validators.required, Validators.minLength(5)]],
      alumnoAfectado: [''],
      tipoAccion: ['RECLAMO', Validators.required],
      descripcionBienServicio: ['Servicio Educativo Escolar', Validators.required],
      detalle: ['', [Validators.required, Validators.minLength(10)]],
      pedido: ['', [Validators.required, Validators.minLength(5)]],
      aceptaPoliticaDatos: [false, Validators.requiredTrue],
      website: ['']
    });
  }

  ngOnInit() {
    // Enlace estático #libro-reclamaciones (HTML SSG): al cargar el footer, abre el libro.
    this.openFromHash();
  }

  @HostListener('window:hashchange')
  openFromHash() {
    if (typeof location !== 'undefined' && location.hash === '#libro-reclamaciones') {
      this.openReclamacionesModal.set(true);
    }
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && this.openReclamacionesModal()) {
      this.closeReclamacionesModal();
    }
  }

  closeReclamacionesModal() {
    this.openReclamacionesModal.set(false);
    this.reclamacionReceipt.set(null);
  }

  onContactSubmit() {
    if (this.contactForm.invalid) return;
    this.isSubmittingContact.set(true);
    this.contactError.set(null);

    const payload: ContactSubmission = this.contactForm.value;
    this.api.submitContact(payload).subscribe({
      next: () => {
        this.isSubmittingContact.set(false);
        this.contactSent.set(true);
        this.contactForm.reset();
      },
      error: (err: unknown) => {
        // El formulario conserva los datos; no se muestra éxito.
        this.isSubmittingContact.set(false);
        this.contactError.set(err instanceof Error ? err.message : 'No se pudo enviar su consulta.');
      }
    });
  }

  onReclamacionSubmit() {
    if (this.reclamacionesForm.invalid) return;
    this.isSubmittingReclamo.set(true);
    this.reclamoError.set(null);

    const formVal = this.reclamacionesForm.value;
    const payload: ReclamoSubmission = {
      reclamanteNombres: formVal.reclamanteNombres,
      reclamanteApellidos: formVal.reclamanteApellidos,
      reclamanteDocumento: formVal.reclamanteDocumento,
      reclamanteTelefono: formVal.reclamanteTelefono,
      reclamanteCorreo: formVal.reclamanteCorreo,
      reclamanteDomicilio: formVal.reclamanteDomicilio,
      alumnoAfectado: formVal.alumnoAfectado || undefined,
      tipoAccion: formVal.tipoAccion,
      descripcionBienServicio: formVal.descripcionBienServicio,
      detalle: formVal.detalle,
      pedido: formVal.pedido,
      aceptaPoliticaDatos: formVal.aceptaPoliticaDatos === true,
      website: formVal.website
    };

    this.api.submitReclamo(payload).subscribe({
      next: res => {
        this.isSubmittingReclamo.set(false);
        this.reclamacionReceipt.set({
          codigo: res.data.codigoReclamacion,
          message: res.message || 'Su reclamo o queja ha sido registrado. Recibirá respuesta en un plazo no mayor a 15 días hábiles.'
        });
        this.reclamacionesForm.reset({
          tipoAccion: 'RECLAMO',
          descripcionBienServicio: 'Servicio Educativo Escolar',
          aceptaPoliticaDatos: false
        });
      },
      error: (err: unknown) => {
        // Sin código oficial no hay constancia: nunca se inventa uno.
        this.isSubmittingReclamo.set(false);
        this.reclamoError.set(err instanceof Error ? err.message : 'No se pudo registrar el reclamo.');
      }
    });
  }
}
