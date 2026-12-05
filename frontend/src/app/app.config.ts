import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideClientHydration } from '@angular/platform-browser';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter([
      { path: '', pathMatch: 'full', loadComponent: () => import('./public-home.component').then(m => m.PublicHomeComponent) },
      { path: 'privacidad/arco', loadComponent: () => import('./arco-request.component').then(m => m.ArcoRequestComponent) },
  { path: 'familia', loadComponent: () => import('./portal/family.component').then(m => m.FamilyComponent) },
      { path: 'secretaria', loadComponent: () => import('./portal/staff.component').then(m => m.StaffComponent) },
      { path: 'editor', loadComponent: () => import('./editor/school-editor.component').then(m => m.SchoolEditorComponent) },
      { path: '**', redirectTo: '' }
    ]),
    provideClientHydration(),
    provideHttpClient(withFetch())
  ]
};
