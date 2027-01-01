import { HttpClient } from '@angular/common/http';
import { Component, inject, output, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';

type Previa = {
  linhas: {
    linha: number; empresa: number; comprador: string; nome: string; cadastro: string; cnpj: string;
    referencia: string; produto: string; categoria: string; conta: string; resultado: string;
    alteracoes: string[];
  }[];
  erros: { linha: number; mensagem: string }[];
  alteracoes: number;
  plano_disponivel: boolean;
  versao: string | null;
};

@Component({
  selector: 'app-notas-rpa-planilha',
  template: `
    <details>
      <summary>Importar planilha de configuração</summary>
      <p>Use a aba CONFIGURAÇÃO do modelo. Informe a referência do XML como texto, com todos os zeros.
        Em G use entrada_fornecedor. Em O use pecas, uso_consumo, veiculo ou credito_debito.</p>
      <div class="acoes">
        <a href="modelos/configuracao-lancamento-notas.xlsx" download>Baixar modelo Excel</a>
        <label>Arquivo .xlsx <input #seletor type="file" accept=".xlsx" [disabled]="ocupado()"
          (change)="selecionar(seletor.files?.item(0) ?? null)"></label>
        <button type="button" [disabled]="!arquivo || ocupado()" (click)="enviar()">Validar planilha</button>
      </div>
      @if (ocupado()) { <p role="status">Processando a planilha…</p> }
      @if (erro()) { <p role="alert">{{ erro() }}</p> }
      @if (sucesso()) { <p role="status">{{ sucesso() }}</p> }
      @if (previa(); as p) {
        @if (p.erros.length) {
          <p role="alert">{{ p.erros.length }} pendência(s). Corrija o arquivo e valide novamente. Nada foi gravado.</p>
          <ul>@for (e of p.erros; track $index) { <li>Linha {{ e.linha }} — {{ e.mensagem }}</li> }</ul>
        } @else {
          <p role="status">{{ p.linhas.length }} linha(s) conferida(s).
            {{ p.alteracoes ? p.alteracoes + ' alteração(ões) nos cadastros.' : 'Os dados já estão cadastrados.' }}</p>
        }
        @if (!p.plano_disponivel) {
          <p>Plano de contas indisponível para conferir os códigos J e L. Verifique as classificações K e M antes de confirmar.</p>
        }
        @if (p.linhas.length) {
          <div class="rolagem" tabindex="0" aria-label="Prévia da importação">
            <table>
              <thead><tr><th>Linha</th><th>Empresa</th><th>Fornecedor e CNPJ</th><th>Comprador</th>
                <th>Tipo</th><th>Referência</th><th>Produto</th><th>Contábil</th><th>Resultado</th><th>Alterações</th></tr></thead>
              <tbody>
                @for (item of p.linhas; track item.linha) {
                  <tr><td>{{ item.linha }}</td><td>{{ item.empresa }}</td>
                    <td>{{ item.cadastro }}<br>{{ item.cnpj }}
                      @if (item.nome !== item.cadastro) {<br>Na planilha, {{ item.nome }}}
                    </td><td>{{ item.comprador }}</td><td>{{ item.categoria }}</td>
                    <td>{{ item.referencia }}</td><td>{{ item.produto }}</td><td>{{ item.conta }}</td>
                    <td>{{ item.resultado || 'Manter atual' }}</td><td>{{ item.alteracoes.join(' · ') || 'Sem alteração adicional' }}</td></tr>
                }
              </tbody>
            </table>
          </div>
        }
        <div class="acoes">
          <button type="button" (click)="selecionar(null); seletor.value = ''" [disabled]="ocupado()">Cancelar</button>
          @if (!p.erros.length && p.versao && p.alteracoes) {
            <button class="confirmar" type="button" (click)="enviar(p.versao)" [disabled]="ocupado()">Confirmar importação</button>
          }
        </div>
        <p>O tipo e o comprador da regra valem para todo o CNPJ. A conta vale para todas as referências do produto na unidade.
          A importação não lança notas.</p>
      }
    </details>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    details { border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; margin-bottom: 16px; }
    summary, button, a { font-weight: 600; cursor: pointer; }
    a { color: var(--accent); }
    p { margin: 12px 0; font-size: .93rem; }
    .acoes { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; margin-top: 12px; }
    input { display: block; max-width: 100%; }
    label { min-width: 0; }
    button { padding: 8px 12px; color: inherit; background: var(--card); border: 1px solid var(--border); border-radius: 7px; }
    button.confirmar { border-color: var(--accent); }
    button:disabled { opacity: .55; cursor: default; }
    [role=alert], li { color: var(--neg); }
    .rolagem, ul { max-height: 320px; overflow: auto; }
    table { border-collapse: collapse; font-size: .88rem; width: 100%; }
    th, td { padding: 8px; text-align: left; border-bottom: 1px solid var(--border); }
    th { position: sticky; top: 0; background: var(--card); }
    td { min-width: 65px; overflow-wrap: anywhere; }
    td:nth-child(3), td:last-child { min-width: 180px; }
  `],
})
export class NotasRpaPlanilhaComponent {
  private readonly http = inject(HttpClient);
  readonly importado = output<void>();
  readonly ocupado = signal(false);
  readonly previa = signal<Previa | null>(null);
  readonly erro = signal('');
  readonly sucesso = signal('');
  arquivo: File | null = null;

  selecionar(arquivo: File | null) {
    this.arquivo = arquivo;
    this.previa.set(null);
    this.erro.set('');
    this.sucesso.set('');
  }

  enviar(versao?: string) {
    if (!this.arquivo || this.ocupado()) return;
    this.erro.set('');
    this.sucesso.set('');
    if (this.arquivo.size > 5 * 1024 * 1024) {
      this.erro.set('Selecione um arquivo de até 5 MB.');
      return;
    }
    const dados = new FormData();
    dados.append('arquivo', this.arquivo);
    if (versao) dados.append('confirmar', versao);
    this.ocupado.set(true);
    this.http.post<Previa>(`${environment.apiUrl}/api/notas/vinculos/planilha`, dados)
      .pipe(finalize(() => this.ocupado.set(false))).subscribe({
        next: p => {
          if (!versao) { this.previa.set(p); return; }
          this.previa.set(null);
          this.sucesso.set(`Importação concluída. ${p.alteracoes} alteração(ões) nos cadastros.`);
          this.importado.emit();
        },
        error: e => {
          this.previa.set(null);
          this.erro.set(mensagemErroApi(e, 'Não foi possível importar. Valide a planilha novamente.'));
        },
      });
  }
}
