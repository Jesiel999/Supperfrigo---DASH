import { Component } from '@angular/core';
import { ShellComponent as ShellBase } from './shell';

@Component({
  selector: 'app-shell-sem-filtro',
  imports: [ShellBase],
  template: `<app-shell [comFiltro]="false" />`,
})
export class ShellComponent {}
