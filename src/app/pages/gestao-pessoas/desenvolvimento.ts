import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../auth/services/auth.service';
import { ColaboradorGp, diaSaoPaulo, erroGp, GP_STYLES, PessoasApi } from './base';

interface AcaoPdi { titulo: string; tipo: string; prazo: string | null; status: string; evidencia: string; }
interface Area { nome: string; diagnostico: string; meta: string; indicador: string; valor_atual: number | null; valor_meta: number | null; peso: number; acoes: AcaoPdi[]; }
interface Checkpoint { data: string; realizado_em: string | null; feedback: string; proximos_passos: string; }
interface Pdi { ciclo: string; objetivo: string; inicio: string | null; fim: string | null; status: string; areas: Area[]; checkpoints: Checkpoint[]; }
interface Dho { categoria: string; objetivo: string; descricao: string; prazo: string | null; status: string; compartilhado: boolean; }
interface Registro { id?: number; usuario_id: number | null; titulo: string; dados: Pdi | Dho; versao: number; colaborador?: string; progresso?: number; }
interface RegistroHistorico { id: number; autor: string; registrado_em: string; anterior: {titulo: string; dados: Pdi | Dho}; novo: {titulo: string; dados: Pdi | Dho}; }

@Component({
  selector: 'app-desenvolvimento-pessoas', imports: [CommonModule, FormsModule, RouterLink], styles: [GP_STYLES],
  template: `
    <main class="page">
      <header class="cabecalho"><div><h1>{{ ehPdi ? 'Plano de Desenvolvimento Individual' : 'Desenvolvimento Humano e Organizacional' }}</h1>
        <p>{{ ehPdi ? 'Planos, metas e acompanhamento por colaborador.' : 'Treinamentos, feedback e ações de desenvolvimento.' }}</p></div>
        @if (ehPdi || gerencia) { <button class="primario" (click)="novo()">{{ ehPdi ? 'Novo PDI' : 'Nova ação de DHO' }}</button> }
      </header>
      @if (erro()) { <p class="erro" role="alert">{{ erro() }}</p> }
      @if (aviso()) { <p class="ok" role="status">{{ aviso() }}</p> }
      <section class="cartao"><div class="tabela"><table>
        <thead><tr><th>Título</th><th>Colaborador</th><th>Situação</th>@if (ehPdi) { <th>Progresso</th> }<th></th></tr></thead>
        <tbody>@for (item of registros(); track item.id) {
          <tr><td>{{item.titulo}}</td><td>{{item.colaborador}}</td><td>{{ rotular(item.dados.status) }}</td>
            @if (ehPdi) { <td>{{ item.progresso }}%</td> }
            <td>@if (ehPdi && item.id) { <a class="botao" [routerLink]="['/gestao-pessoas/pdi', item.id]">Abrir</a> } @else { <button (click)="abrir(item)">Abrir</button> }</td></tr>
        } @empty { <tr><td colspan="5">Nenhum registro disponível.</td></tr> }</tbody>
      </table></div></section>

      @if (atual; as item) {
        <section class="cartao"><div class="cabecalho"><h2>{{ item.id ? item.titulo : 'Cadastro' }}</h2><button (click)="atual=null">Fechar</button></div>
          <form (ngSubmit)="salvar(item)">
            <fieldset [disabled]="!editavel(item) || ocupado()" style="border:0;padding:0;display:grid;gap:14px">
              <div class="grade"><label>Título<input name="titulo" [(ngModel)]="item.titulo" required></label>
                @if (gerencia && !item.id) { <label>Colaborador<select name="colaborador" [(ngModel)]="item.usuario_id" required>
                  <option [ngValue]="null">Selecione</option>
                  @for (p of colaboradores(); track p.colaborador_id) { @if (p.usuario_id) { <option [ngValue]="p.usuario_id">{{ p.nome }}</option> } }
                </select></label> }
                <label>Situação<select name="status" [(ngModel)]="item.dados.status">
                  @for (status of situacoes(); track status) { <option [value]="status">{{ rotular(status) }}</option> }
                </select></label>
                <label>Objetivo<textarea name="objetivo" [(ngModel)]="item.dados.objetivo"></textarea></label>
              </div>
              @if (pdi(item); as plano) {
                <div class="grade">
                  <label>Ciclo<input name="ciclo" [(ngModel)]="plano.ciclo" maxlength="20" required></label>
                  <label>Início<input name="inicio" type="date" [(ngModel)]="plano.inicio"></label>
                  <label>Fim<input name="fim" type="date" [(ngModel)]="plano.fim"></label>
                </div>
                <div class="divisor"><div class="cabecalho"><h3>Áreas de desenvolvimento</h3><button type="button" (click)="adicionarArea(plano)">Adicionar área</button></div>
                  @for (area of plano.areas; track $index; let i = $index) {
                    <div class="cartao"><div class="grade">
                      <label>Área<input [name]="'area'+i" [(ngModel)]="area.nome" required></label>
                      <label>Diagnóstico<textarea [name]="'diagnostico'+i" [(ngModel)]="area.diagnostico"></textarea></label>
                      <label>Meta<textarea [name]="'meta'+i" [(ngModel)]="area.meta"></textarea></label>
                      <label>Indicador<input [name]="'indicador'+i" [(ngModel)]="area.indicador"></label>
                      <label>Valor atual<input [name]="'atual'+i" type="number" [(ngModel)]="area.valor_atual"></label>
                      <label>Valor-meta<input [name]="'vlMeta'+i" type="number" [(ngModel)]="area.valor_meta"></label>
                      <label>Peso (%)<input [name]="'peso'+i" type="number" min="0" max="100" [(ngModel)]="area.peso"></label>
                    </div><div class="acoes"><button type="button" (click)="adicionarAcao(area)">Adicionar ação</button>
                    <button type="button" (click)="plano.areas.splice(i,1)">Remover área</button></div>
                    @for (acao of area.acoes; track $index; let j = $index) {
                      <div class="grade divisor">
                        <label>Ação<input [name]="'acao'+i+'-'+j" [(ngModel)]="acao.titulo" required></label>
                        <label>Tipo<select [name]="'tp'+i+'-'+j" [(ngModel)]="acao.tipo">
                          @for (tipoAcao of tiposAcao; track tipoAcao) { <option [value]="tipoAcao">{{ rotular(tipoAcao) }}</option> }
                        </select></label>
                        <label>Prazo<input [name]="'prazo'+i+'-'+j" type="date" [(ngModel)]="acao.prazo"></label>
                        <label>Andamento<select [name]="'andamento'+i+'-'+j" [(ngModel)]="acao.status">
                          @for (e of statusAcao; track e) { <option [value]="e">{{ rotular(e) }}</option> }
                        </select></label>
                        <label>Evidência<textarea [name]="'evidencia'+i+'-'+j" [(ngModel)]="acao.evidencia"></textarea></label>
                        <button type="button" (click)="area.acoes.splice(j,1)">Remover ação</button>
                      </div>
                    }</div>
                  }
                </div>
                <div class="divisor"><div class="cabecalho"><h3>Checkpoints</h3><button type="button" (click)="adicionarCheckpoint(plano)">Adicionar checkpoint</button></div>
                  @for (check of plano.checkpoints; track $index; let i = $index) {
                    <div class="grade">
                      <label>Data prevista<input [name]="'prevista'+i" type="date" [(ngModel)]="check.data" required></label>
                      <label>Realizado em<input [name]="'realizado'+i" type="date" [(ngModel)]="check.realizado_em"></label>
                      <label>Feedback<textarea [name]="'feedback'+i" [(ngModel)]="check.feedback"></textarea></label>
                      <label>Próximos passos<textarea [name]="'passos'+i" [(ngModel)]="check.proximos_passos"></textarea></label>
                      <button type="button" (click)="plano.checkpoints.splice(i,1)">Remover checkpoint</button>
                    </div>
                  }
                </div>
              }
              @if (dho(item); as acao) {
                <div class="grade"><label>Categoria<select name="categoria" [(ngModel)]="acao.categoria">
                  @for (categoria of categorias; track categoria) { <option [value]="categoria">{{ rotular(categoria) }}</option> }
                </select></label>
                <label>Prazo<input name="prazo" type="date" [(ngModel)]="acao.prazo"></label>
                <label>Descrição e acompanhamento<textarea name="descricao" [(ngModel)]="acao.descricao"></textarea></label>
                <label class="check"><input name="compartilhar" type="checkbox" [(ngModel)]="acao.compartilhado"> Compartilhar com o colaborador</label></div>
              }
              @if (editavel(item)) { <button class="primario" [disabled]="ocupado()">Salvar</button> }
            </fieldset>
          </form>
          @if (item.id && (ehPdi || gerencia)) { <div class="divisor"><h3>Histórico de alterações</h3>
            @for (evento of historico(); track evento.id) {
              <details><summary>{{ evento.registrado_em | date:'dd/MM/yyyy HH:mm' }} · {{ evento.autor }} · {{ rotular(evento.anterior.dados.status) }} → {{ rotular(evento.novo.dados.status) }}</summary>
                <p class="detalhe">{{ evento.novo.dados.objetivo }}</p>
              </details>
            } @empty { <p class="muted">Sem alterações registradas.</p> }
          </div> }
        </section>
      }
    </main>
  `,
})
export class DesenvolvimentoPessoasComponent {
  private readonly api = inject(PessoasApi);
  private readonly auth = inject(AuthService);
  readonly tipo: 'pdi' | 'dho' = inject(ActivatedRoute).snapshot.data['tipo'];
  readonly ehPdi = this.tipo === 'pdi';
  readonly gerencia = this.auth.temPermissao(this.ehPdi ? 'gp_pdi' : 'gp_dho', 'editar');
  readonly categorias = ['treinamento', 'feedback', 'onboarding', 'competencia', 'desenvolvimento'];
  readonly tiposAcao = ['curso', 'mentoria', 'projeto', 'leitura', 'experiencia', 'feedback', 'outro'];
  readonly statusAcao = ['nao_iniciada', 'em_andamento', 'concluida', 'cancelada'];
  readonly registros = signal<Registro[]>([]);
  readonly colaboradores = signal<ColaboradorGp[]>([]);
  readonly historico = signal<RegistroHistorico[]>([]);
  readonly erro = signal('');
  readonly aviso = signal('');
  readonly ocupado = signal(false);
  atual: Registro | null = null;
  private readonly rota = `/desenvolvimento/${this.tipo}`;

  constructor() {
    this.carregar();
    if (this.gerencia) this.api.colaboradores().subscribe({ next: p => this.colaboradores.set(p), error: e => this.erro.set(erroGp(e)) });
  }
  rotular(valor: string) { return valor.replaceAll('_', ' '); }
  pdi(item: Registro) { return this.ehPdi ? item.dados as Pdi : null; }
  dho(item: Registro) { return this.ehPdi ? null : item.dados as Dho; }
  situacoes() {
    if (!this.ehPdi) return ['planejado', 'em_andamento', 'concluido', 'cancelado'];
    return this.gerencia ? ['rascunho', 'aguardando_aprovacao', 'em_andamento', 'concluido', 'cancelado'] : ['rascunho', 'aguardando_aprovacao'];
  }
  editavel(item: Registro) {
    const salvo = this.registros().find(r => r.id === item.id);
    return this.gerencia || (this.ehPdi && item.usuario_id === this.auth.usuario()?.id && (!item.id || salvo?.dados.status === 'rascunho'));
  }
  carregar() { this.api.get<Registro[]>(this.rota).subscribe({ next: p => this.registros.set(p), error: e => this.erro.set(erroGp(e)) }); }
  novo() {
    this.historico.set([]); this.erro.set(''); this.aviso.set('');
    this.atual = { titulo: '', usuario_id: this.gerencia ? null : this.auth.usuario()?.id ?? null, versao: 0,
      dados: this.ehPdi ? { ciclo: diaSaoPaulo().slice(0, 4), objetivo: '', inicio: null, fim: null, areas: [], checkpoints: [], status: 'rascunho' }
        : { categoria: 'treinamento', objetivo: '', descricao: '', prazo: null, status: 'planejado', compartilhado: false } };
  }
  abrir(r: Registro) {
    this.atual = structuredClone(r); this.erro.set(''); this.historico.set([]);
    this.api.get<RegistroHistorico[]>(`${this.rota}/${r.id}/historico`).subscribe({ next: h => { if (this.atual?.id === r.id) this.historico.set(h); }, error: e => this.erro.set(erroGp(e)) });
  }
  adicionarArea(plano: Pdi) { plano.areas.push({ nome: '', diagnostico: '', meta: '', indicador: '', peso: 0, valor_atual: null, valor_meta: null, acoes: [] }); }
  adicionarAcao(area: Area) { area.acoes.push({ titulo: '', tipo: 'curso', prazo: null, status: 'nao_iniciada', evidencia: '' }); }
  adicionarCheckpoint(plano: Pdi) { plano.checkpoints.push({ data: diaSaoPaulo(), realizado_em: null, feedback: '', proximos_passos: '' }); }
  salvar(item: Registro) {
    if (this.ocupado() || !item.usuario_id || !item.titulo.trim()) return;
    this.ocupado.set(true); this.erro.set(''); this.aviso.set('');
    const dados = structuredClone(item.dados);
    if ('areas' in dados) {
      dados.inicio ||= null; dados.fim ||= null;
      for (const area of dados.areas) for (const acao of area.acoes) acao.prazo ||= null;
      for (const marco of dados.checkpoints) marco.realizado_em ||= null;
    } else dados.prazo ||= null;
    const payload = { ...item, dados };
    const op = item.id ? this.api.put(`${this.rota}/${item.id}`, payload) : this.api.post(this.rota, payload);
    op.subscribe({ next: () => { this.ocupado.set(false); this.atual = null; this.aviso.set('Registro salvo.'); this.carregar(); },
      error: e => { this.ocupado.set(false); this.erro.set(erroGp(e)); } });
  }
}
