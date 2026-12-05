import { mergeApplicationConfig } from '@angular/core';
import { bootstrapApplication, BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering } from '@angular/platform-server';
import { appConfig } from './app/app.config';
import { ShellComponent } from './app/shell.component';

export default (context: BootstrapContext) => bootstrapApplication(ShellComponent,
  mergeApplicationConfig(appConfig, { providers: [provideServerRendering()] }), context);
