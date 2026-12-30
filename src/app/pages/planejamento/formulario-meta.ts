import { HttpClient } from '@angular/common/http';
import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';
import { CriterioMeta, FrequenciaMeta } from './metas';

type Medida = 'total' | '%' | 'h' | 'min';

@Component({
  selector: 'app-formulario-meta',
  imports: [FormsModule],
  template: `
    <form #form="ngForm" ngNativeValidate (ngSubmit)="form.valid && salvar()">
      <header>
        <h2>Nova meta</h2>
        <button type="button" aria-label="Fechar cadastro de meta" (click)="fechar.emit()">×</button>
      </header>
      <div class="campos">
        <label class="nome">Nome da meta
          <input name="targetname" [(ngModel)]="nome" placeholder="Nome da meta" required minlength="2" maxlength="160">
        </label>
        <label>Medida
          <select name="medida" [ngModel]="medida" (ngModelChange)="selecionarMedida($event)">
            <option value="total">Total acumulado</option>
            <option value="%">Percentual (%)</option>
            <option value="h">Tempo em horas (h)</option>
            <option value="min">Tempo em minutos (min)</option>
          </select>
        </label>
        <label>Tipo
          <select name="targettype" [(ngModel)]="tipo">
            <option value="receita" [disabled]="medida !== 'total'">Receita</option>
            <option value="operacional">Operacional</option>
            <option value="outro">Outra</option>
          </select>
        </label>
      </div>
      @if (medida === 'total') {
        <p>Distribua a meta anual entre os quatro trimestres. Para percentuais ou tempos, escolha a medida acima.</p>
        <div class="campos">
          <label>Unidade
            <input name="targetunit" [(ngModel)]="unidade" (change)="verificarUnidade()" placeholder="R$, unidades" maxlength="40" required>
          </label>
          <label>Meta anual
            <input name="targetyear" type="number" step="0.01" [(ngModel)]="anual" required>
          </label>
          <button type="button" (click)="distribuir()" [disabled]="anual == null">Dividir entre Q1 e Q4</button>
        </div>
        <div class="campos">
          @for (valor of trimestres; track $index) {
            <label>Q{{ $index + 1 }}
              <input [name]="'q'+($index+1)" type="number" step="0.01" [(ngModel)]="trimestres[$index]" required>
            </label>
          }
        </div>
      } @else {
        <div class="campos">
          <label>Critério de cumprimento
            <select name="criterio" [(ngModel)]="criterio">
              <option value="minimo">No mínimo (≥)</option>
              <option value="abaixo_de">Abaixo de (&lt;)</option>
              <option value="maximo">No máximo (≤)</option>
              <option value="acima_de">Acima de (&gt;)</option>
              <option value="igual">Igual a (=)</option>
            </select>
          </label>
          <label>Lançamento do realizado
            <select name="periodicidade" [(ngModel)]="frequencia">
              <option value="mensal">Mensal</option>
              <option value="trimestral">Trimestral</option>
              <option value="anual">Anual</option>
            </select>
          </label>
          <label>{{ separar ? 'Meta anual' : 'Meta por período' }} ({{ medida }})
            <input name="targetyear" type="number" step="0.0001" [min]="minimo" [max]="maximo"
              [(ngModel)]="anual" [placeholder]="medida === '%' ? '85' : medida === 'h' ? '1' : '60'" required>
          </label>
        </div>
        <label class="opcao">
          <input type="checkbox" name="separar" [(ngModel)]="separar" (ngModelChange)="mensal = trimestral = anual">
          Definir valores diferentes para mês, trimestre e ano
        </label>
        @if (separar) {
          <div class="campos">
            <label>Meta de cada mês ({{ medida }})
              <input name="mensal" type="number" step="0.0001" [min]="minimo" [max]="maximo" [(ngModel)]="mensal" required>
            </label>
            <label>Meta de cada trimestre ({{ medida }})
              <input name="trimestral" type="number" step="0.0001" [min]="minimo" [max]="maximo" [(ngModel)]="trimestral" required>
            </label>
          </div>
        } @else {
          <p>O mesmo valor vale para cada mês, cada trimestre e o ano inteiro.</p>
        }
        <p>
          @if (frequencia === 'mensal') { O trimestre e o ano usam a média dos meses preenchidos. }
          @if (frequencia === 'trimestral') { O ano usa a média dos trimestres preenchidos. }
          @if (frequencia === 'anual') { O resultado será registrado uma vez por ano. }
          @if (medida === 'h') { Informe horas decimais. Por exemplo, 0,5 h equivale a 30 minutos. }
        </p>
      }
      @if (erro()) { <p role="alert">{{ erro() }}</p> }
      <footer><button class="primary" [disabled]="salvando()">Salvar meta</button></footer>
    </form>
  `,
  styles: [`
    form { display: grid; gap: 14px; margin: 18px 0; padding: 20px; border: 1px solid var(--plan-line);
      background: var(--plan-card); border-radius: 14px; }
    header, footer, .campos, .opcao { display: flex; align-items: center; gap: 12px; }
    header { justify-content: space-between; }
    h2, p { margin: 0; }
    h2 { font-size: 19px; }
    footer { justify-content: flex-end; }
    p, label { color: var(--plan-muted); font-size: 13px; }
    .campos { flex-wrap: wrap; align-items: end; }
    .campos label { display: grid; gap: 5px; flex: 1 1 155px; min-width: 0; font-weight: 600; }
    .campos .nome { flex: 2 1 260px; }
    input, select, button { font: inherit; color: var(--plan-text); background: var(--plan-surface);
      border: 1px solid var(--plan-line); border-radius: 8px; padding: 9px 11px; min-width: 0; min-height: 42px; }
    .opcao input { margin: 0; width: 17px; min-height: 17px; accent-color: var(--plan-accent); }
    button { cursor: pointer; font-weight: 600; }
    button:disabled { opacity: .55; cursor: default; }
    header button { font-size: 20px; padding: 0; width: 38px; min-height: 38px; }
    .primary { background: var(--plan-accent); color: var(--accent-contrast); padding-inline: 18px; }
    [role=alert] { color: var(--plan-negative); }
  `],
})
export class FormularioMetaComponent {
  readonly planoId = input.required<number>();
  readonly fechar = output<void>();
  readonly salva = output<void>();
  private readonly http = inject(HttpClient);
  readonly salvando = signal(false);
  readonly erro = signal('');
  nome = '';
  tipo = 'receita';
  medida: Medida = 'total';
  unidade = 'R$';
  criterio: CriterioMeta = 'minimo';
  frequencia: FrequenciaMeta = 'mensal';
  separar = false;
  anual: number | null = null;
  mensal: number | null = null;
  trimestral: number | null = null;
  trimestres = [0, 0, 0, 0];

  get minimo() { return this.criterio === 'abaixo_de' ? 0.0001 : 0; }
  get maximo() { return this.medida === '%' ? (this.criterio === 'acima_de' ? 99.9999 : 100) : null; }

  selecionarMedida(medida: Medida): void {
    this.medida = medida;
    this.erro.set('');
    if (medida !== 'total' && this.tipo === 'receita') this.tipo = 'operacional';
    this.criterio = medida === '%' ? 'minimo' : 'abaixo_de';
    this.anual = this.trimestral = this.mensal = null;
    this.trimestres = [0, 0, 0, 0];
  }

  verificarUnidade(): void {
    const unidade = this.unidade.trim().toLowerCase();
    if (unidade === '%' || unidade === 'h' || unidade === 'min') {
      this.selecionarMedida(unidade);
      this.unidade = 'R$';
    }
  }

  distribuir(): void {
    if (this.anual == null) return;
    const centavos = Math.round(this.anual * 100);
    const parte = Math.trunc(centavos / 4);
    this.trimestres = [parte, parte, parte, centavos - 3 * parte].map(valor => valor / 100);
  }

  salvar(): void {
    if (this.salvando() || this.anual == null) return;
    const valores = this.medida === 'total'
      ? { unidade: this.unidade.trim(), trimestres: this.trimestres }
      : { unidade: this.medida, criterio: this.criterio, periodicidade: this.frequencia,
          ...(this.separar ? { valor_mensal: this.mensal, trimestres: Array(4).fill(this.trimestral) } : {}) };
    this.erro.set('');
    this.salvando.set(true);
    this.http.post(`${environment.apiUrl}/planejamento/plans/${this.planoId()}/targets`, {
      nome: this.nome.trim(), tipo: this.tipo, valor_anual: this.anual, ...valores,
    }).pipe(finalize(() => this.salvando.set(false))).subscribe({
      next: () => this.salva.emit(),
      error: erro => this.erro.set(mensagemErroApi(erro, 'Não foi possível salvar a meta.')),
    });
  }
}
