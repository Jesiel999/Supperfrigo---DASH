import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../auth/services/auth.service';
import { erroGp, GP_STYLES, PessoaGp, PessoasApi } from './base';

interface Transicao { id: number; origem: string; destino: string; email_origem: string; email_destino: string;
  compromissos: number; acoes: number; status_email: string; evidencia_email: string; justificativa: string; criado_em: string; }

@Component({
  selector: 'app-transicao-pessoas', imports: [CommonModule, FormsModule], styles: [GP_STYLES],
  template: `
    <main class="page">
      <header class="cabecalho"><div><h1>Transição de colaborador</h1><p>Transfira responsabilidades e acompanhe o redirecionamento do e-mail.</p></div></header>
      @if (erro()) { <p class="erro" role="alert">{{ erro() }}</p> }
      @if (aviso()) { <p class="ok" role="status">{{ aviso() }}</p> }
      @if (gerencia) {
        <section class="cartao"><h2>Nova transição</h2>
          <p class="muted">O sucessor recebe os compromissos de trabalho futuros e as ações em aberto compartilhadas. O link de assinatura da agenda de origem é revogado.</p>
          <form (ngSubmit)="transferir()" class="grade">
            <label>Colaborador de origem<select name="origem" [(ngModel)]="origem" required>
              <option [ngValue]="null">Selecione</option>@for (p of pessoas(); track p.id) { <option [ngValue]="p.id">{{p.nome}}</option> }
            </select></label>
            <label>Sucessor<select name="destino" [(ngModel)]="destino" required>
              <option [ngValue]="null">Selecione</option>@for (p of ativos(); track p.id) { <option [ngValue]="p.id">{{p.nome}}</option> }
            </select></label>
            <label>Motivo da transição<textarea name="motivo" [(ngModel)]="motivo" maxlength="2000" required></textarea></label>
            <div class="acoes"><button class="primario" [disabled]="ocupado()">Transferir responsabilidades</button></div>
          </form>
        </section>
      }
      <section class="cartao"><h2>Histórico da agenda e do e-mail</h2>
        <div class="tabela"><table><thead><tr><th>Origem</th><th>Sucessor</th><th>Transferidos</th><th>E-mail</th><th></th></tr></thead>
          <tbody>@for (item of registros(); track item.id) {
            <tr><td>{{item.origem}}<br>{{item.email_origem}}</td><td>{{item.destino}}<br>{{item.email_destino}}</td>
              <td>{{item.compromissos}} compromisso(s) · {{item.acoes}} ação(ões)</td>
              <td>{{item.status_email === 'pendente_ti' ? 'Pendente da TI' : 'Concluído'}}<br>{{item.evidencia_email}}</td>
              <td>@if (gerencia && item.status_email === 'pendente_ti') { <button (click)="selecionar(item)">Registrar conclusão</button> }</td></tr>
          } @empty { <tr><td colspan="5">Nenhuma transição registrada.</td></tr> }</tbody>
        </table></div>
        @if (selecionada; as item) {
          <form (ngSubmit)="concluir(item)" class="divisor">
            <h3>Redirecionamento na Locaweb</h3>
            <p class="muted">No Webmail, abra Configurações → Filtros e Regras. Após configurar e testar o encaminhamento de {{item.email_origem}} para {{item.email_destino}}, registre a evidência.</p>
            <label>Evidência da TI ou número do chamado<input name="evidencia" [(ngModel)]="evidencia" maxlength="2000" required></label>
            <div class="acoes"><button class="primario" [disabled]="ocupado()">Confirmar conclusão</button><button type="button" (click)="selecionada=null">Fechar</button></div>
          </form>
        }
      </section>
    </main>
  `,
})
export class TransicaoPessoasComponent {
  private readonly api = inject(PessoasApi);
  readonly gerencia = inject(AuthService).temPermissao('gp_transicao', 'editar');
  readonly pessoas = signal<PessoaGp[]>([]);
  readonly registros = signal<Transicao[]>([]);
  readonly erro = signal('');
  readonly aviso = signal('');
  readonly ocupado = signal(false);
  origem: number | null = null;
  destino: number | null = null;
  motivo = '';
  selecionada: Transicao | null = null;
  evidencia = '';

  constructor() {
    this.carregar();
    if (this.gerencia) this.api.get<PessoaGp[]>('/usuarios', { inativos: true }).subscribe({ next: p => this.pessoas.set(p), error: e => this.erro.set(erroGp(e)) });
  }
  ativos() { return this.pessoas().filter(p => p.ativo && p.id !== this.origem); }
  carregar() { this.api.get<Transicao[]>('/transicoes').subscribe({ next: t => this.registros.set(t), error: e => this.erro.set(erroGp(e)) }); }
  selecionar(item: Transicao) { this.selecionada = item; this.evidencia = ''; }
  transferir() {
    if (this.ocupado() || !this.origem || !this.destino || this.motivo.trim().length < 3) return;
    if (!window.confirm('Confirmar a transferência das responsabilidades de trabalho para o sucessor?')) return;
    this.ocupado.set(true); this.erro.set(''); this.aviso.set('');
    this.api.post<{compromissos: number; acoes: number}>('/transicoes', { origem_id: this.origem, destino_id: this.destino, justificativa: this.motivo }).subscribe({
      next: r => { this.ocupado.set(false); this.aviso.set(`${r.compromissos} compromisso(s) e ${r.acoes} ação(ões) transferidos. Caixa postal pendente da TI.`);
        this.origem = this.destino = null; this.motivo = ''; this.carregar(); },
      error: e => { this.ocupado.set(false); this.erro.set(erroGp(e)); },
    });
  }
  concluir(item: Transicao) {
    if (this.ocupado() || this.evidencia.trim().length < 3) return;
    this.ocupado.set(true); this.erro.set('');
    this.api.post(`/transicoes/${item.id}/concluir-email`, { evidencia: this.evidencia }).subscribe({
      next: () => { this.ocupado.set(false); this.selecionada = null; this.aviso.set('Conclusão do redirecionamento registrada.'); this.carregar(); },
      error: e => { this.ocupado.set(false); this.erro.set(erroGp(e)); },
    });
  }
}
