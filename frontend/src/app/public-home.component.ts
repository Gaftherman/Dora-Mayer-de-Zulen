import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AppComponent } from './app.component';
import { AssistantLauncherComponent } from './components/assistant/assistant-launcher.component';
import { PrivacyPreferencesComponent } from './privacy-preferences.component';

@Component({
  standalone: true,
  imports: [AppComponent, AssistantLauncherComponent, PrivacyPreferencesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-root />
    @defer (on idle) { <app-assistant-launcher /> }
    <app-privacy-preferences />
  `
})
export class PublicHomeComponent {}
