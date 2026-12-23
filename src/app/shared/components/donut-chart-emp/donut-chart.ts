import { Component, input } from '@angular/core';
import { FaixaAtraso } from '../../models/financeiro/financeiro.models';
import { DonutChartComponent } from '../donut-chart/donut-chart';

@Component({
  selector: 'app-donut-chart-emp',
  imports: [DonutChartComponent],
  template: `<app-donut-chart [faixas]="faixas()" [totalClientes]="totalTitulos()" />`,
})
export class DonutChartEmpComponent {
  readonly faixas = input.required<FaixaAtraso[]>();
  readonly totalTitulos = input<number>(0);
}
