import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AppComponent } from './app.component';
import { WebChatComponent } from './portal/web-chat.component';
import { PrivacyPreferencesComponent } from './privacy-preferences.component';

@Component({
  standalone: true,
  imports: [AppComponent, WebChatComponent, PrivacyPreferencesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-root />
    @defer (on viewport) { <app-web-chat /> }
    @placeholder { <div class="min-h-12">Chat con secretaría</div> }
    <app-privacy-preferences />
  `
})
export class PublicHomeComponent {}
