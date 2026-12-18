import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';

type Tipo = 'produtos' | 'contas';
type Vinculo = {
  id?: number;
  cnpj: string;
  codigo_produto: string;
  referencia?: string;
  conta_contabil?: string;
  ativo: boolean | number;
};

@Component({
  selector: 'app-notas-rpa-vinculos',
  imports: [CommonModule, FormsModule],
  template: `
    <nav aria-label="Vínculos da nota">
      <button type="button" [attr.aria-pressed]="tipo() === 'produtos'" (click)="selecionar('produtos')">Produtos por referência</button>
      <button type="button" [attr.aria-pressed]="tipo() === 'contas'" (click)="selecionar('contas')">Contas por produto</button>
    </nav>
    <h2>{{ tipo() === 'produtos' ? 'Produto Sances por referência do fornecedor' : 'Conta de despesa por fornecedor e produto' }}</h2>
    @if (erro()) { <p role="alert">{{ erro() }}</p> }
    @if (aviso()) { <p role="status">{{ aviso() }}</p> }
    @if (podeEditar()) {
      <form #cadastro="ngForm" (ngSubmit)="salvar(cadastro)">
        <label>CNPJ do fornecedor<input name="cnpj" [(ngModel)]="vinculo.cnpj" maxlength="18" required></label>
        @if (tipo() === 'produtos') {
          <label>Referência no XML<input name="referencia" [(ngModel)]="vinculo.referencia" maxlength="80" required></label>
        }
        <label>Código do produto Sances<input name="produto" [(ngModel)]="vinculo.codigo_produto" maxlength="60" required></label>
        @if (tipo() === 'contas') {
          <label>Código da conta contábil<input name="conta" [(ngModel)]="vinculo.conta_contabil" maxlength="60" required></label>
        }
        <label class="ativo"><input name="ativo" type="checkbox" [(ngModel)]="vinculo.ativo"> Ativo</label>
        <button type="submit" [disabled]="cadastro.invalid || salvando()">{{ vinculo.id ? 'Salvar alteração' : 'Cadastrar vínculo' }}</button>
        @if (vinculo.id) { <button type="button" (click)="vinculo = vazio()">Cancelar</button> }
      </form>
    }
    <div class="tabela"><table>
      <thead><tr><th>CNPJ</th><th>Produto Sances</th><th>{{ tipo() === 'produtos' ? 'Referência no XML' : 'Conta contábil' }}</th><th>Situação</th><th></th></tr></thead>
      <tbody>
        @for (item of registros(); track item.id) {
          <tr><td>{{ item.cnpj }}</td><td>{{ item.codigo_produto }}</td><td>{{ item.referencia ?? item.conta_contabil }}</td>
            <td>{{ item.ativo ? 'Ativo' : 'Inativo' }}</td>
            <td>@if (podeEditar()) { <button type="button" (click)="editar(item)">Editar</button> }</td></tr>
        } @empty { <tr><td colspan="5">Nenhum vínculo cadastrado.</td></tr> }
      </tbody>
    </table></div>
  `,
  styles: [`
    nav, form { display: flex; flex-wrap: wrap; gap: 10px; align-items: end; margin-bottom: 16px; }
    label { display: grid; gap: 4px; }
    .ativo { display: flex; align-self: center; }
    input, button { padding: 8px 10px; border: 1px solid var(--border); border-radius: 7px; background: var(--card); color: inherit; font: inherit; }
    button { cursor: pointer; }
    button[aria-pressed="true"], button[type="submit"] { border-color: var(--accent); }
    button:disabled { opacity: .5; cursor: default; }
    .tabela { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 9px; border-bottom: 1px solid var(--border); text-align: left; }
    [role="alert"] { color: var(--neg); }
  `],
})
export class NotasRpaVinculosComponent {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/notas/vinculos`;
  readonly podeEditar = input.required<boolean>();
  readonly tipo = signal<Tipo>('produtos');
  readonly registros = signal<Vinculo[]>([]);
  readonly erro = signal('');
  readonly aviso = signal('');
  readonly salvando = signal(false);
  vinculo = this.vazio();

  constructor() { this.selecionar('produtos'); }

  vazio(): Vinculo { return { cnpj: '', codigo_produto: '', ativo: true }; }

  selecionar(tipo: Tipo) {
    if (this.salvando()) return;
    this.tipo.set(tipo);
    this.vinculo = this.vazio();
    this.registros.set([]);
    this.erro.set('');
    this.aviso.set('');
    this.carregar(tipo);
  }

  private carregar(tipo: Tipo) {
    this.http.get<Vinculo[]>(`${this.base}/${tipo}`).subscribe({
      next: registros => { if (this.tipo() === tipo) this.registros.set(registros); },
      error: erro => { if (this.tipo() === tipo) this.erro.set(mensagemErroApi(erro, 'Falha ao carregar vínculos.')); },
    });
  }

  editar(item: Vinculo) { this.vinculo = { ...item, ativo: !!item.ativo }; }

  salvar(form: NgForm) {
    if (this.salvando() || form.invalid) return;
    const tipo = this.tipo();
    const { id, ...vinculo } = this.vinculo;
    this.salvando.set(true);
    this.erro.set('');
    this.aviso.set('');
    const url = `${this.base}/${tipo}`;
    const operacao = id ? this.http.put(`${url}/${id}`, vinculo) : this.http.post(url, vinculo);
    operacao.subscribe({
      next: () => {
        this.salvando.set(false);
        this.vinculo = this.vazio();
        form.resetForm(this.vinculo);
        this.aviso.set('Vínculo salvo.');
        this.carregar(tipo);
      },
      error: erro => {
        this.salvando.set(false);
        this.erro.set(mensagemErroApi(erro, 'Falha ao salvar vínculo.'));
      },
    });
  }
}
