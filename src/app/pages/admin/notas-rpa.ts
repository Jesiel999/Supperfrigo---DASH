import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ColDef } from 'ag-grid-community';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../auth/services/auth.service';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';
import { DataTableComponent } from '../../shared/components/data-table/data-table';
import { NotasRpaVinculosComponent } from './notas-rpa-vinculos';
import { NotasRpaFornecedorComponent, PessoaFornecedor } from './notas-rpa-fornecedor';
import { categoriasNota, colunaAcoes, correspondeBusca, RegraFornecedor as Regra } from './notas-rpa-cadastro';

type Execucao = {
  run_id: string; robo: string; status: string; resultado: string | null; started_at: string;
  duration_ms: number | null; last_stage: string | null; warnings: number | null; errors: number | null;
  pages_read: number | null; notes_analyzed: number | null;
};
type Evento = {
  event_id: string; occurred_at: string; level: string; event_name: string; message: string | null;
  component: string | null; duration_ms: number | null; payload: Record<string, unknown>;
  chamado?: { id: number; status: string; codigo_sults: string | null } | null;
};
const etapas: Record<string, string> = {
  execucao: 'Execução', regras: 'Regras', navegacao: 'Navegação no Sances', manifesto: 'Leitura do Manifesto',
  paginacao: 'Paginação', importacao: 'Menu de importação', selecao_tipo: 'Seleção do tipo de nota',
  retomada_rascunho: 'Verificação de rascunho aberto',
  gravacao: 'Gravação no Sances',
  abertura_rascunho: 'Abertura do rascunho', data_entrada: 'Data de entrada', abertura_produtos: 'Abertura de Produtos',
  vinculos: 'Vínculos do Coruja', leitura_produtos: 'Leitura dos produtos', xml: 'Leitura do XML',
  validacao_produtos: 'Validação dos produtos', edicao_produto: 'Edição do item', conta_contabil: 'Conta contábil',
  conferencia_produtos: 'Conferência dos códigos', conferencia_rascunho: 'Conferência final do rascunho',
  dados_pagamento: 'Leitura dos dados de pagamento', pagamento: 'Condição e parcelas do pagamento',
};
const resultados: Record<string, string> = {
  erro: 'Erro', revisao_entrada: 'Revisão da entrada', rascunho_preenchido: 'Rascunho preenchido',
  nota_gravada: 'Nota gravada',
  nota_gravada_com_aviso: 'Nota gravada com aviso',
  simulacao_chamados: 'Simulação de chamados',
  tipo_selecionado: 'Tipo selecionado', tipo_indisponivel: 'Tipo indisponível',
  manifesto_vazio: 'Consulta sem notas no Manifesto',
  sem_nota_elegivel: 'Sem nota elegível', interrompida: 'Interrompida',
  bloqueada_por_alerta_dms: 'Bloqueada por alerta do Sances',
};
const niveis: Record<string, string> = { INFO: 'Informação', WARN: 'Aviso', ERROR: 'Erro' };
const situacoesChamado: Record<string, string> = {
  pendente: 'Na fila', enviando: 'Enviando', enviado: 'Confirmado pelo Sults',
  rejeitado: 'Rejeitado pelo Sults', incerto: 'Envio em conferência',
};
const nomesEventos: Record<string, string> = {
  run_started: 'Execução iniciada', run_finished: 'Execução encerrada', run_error: 'Falha na execução',
  stage_started: 'Etapa iniciada', stage_finished: 'Etapa concluída', stage_failed: 'Falha na etapa',
  note_analyzed: 'Nota analisada', manifest_read: 'Página do Manifesto lida', rules_loaded: 'Regras carregadas',
  manifest_page_changed: 'Página do Manifesto alterada', manifest_pagination_finished: 'Paginação do Manifesto concluída',
  import_tab_opened: 'Rascunho aberto', entry_filled: 'Rascunho preenchido', type_selected: 'Tipo selecionado',
  entry_resumed: 'Rascunho retomado',
  entry_saved: 'Nota gravada no Sances',
  entry_saved_warning: 'Aviso após gravação da nota',
  loop_waiting: 'Aguardando novas notas no Manifesto',
  entry_review_required: 'Entrada encaminhada para revisão', entry_xml_unavailable: 'XML indisponível',
  entry_xml_reused: 'XML local reaproveitado',
  products_filled: 'Produtos conferidos',
  product_links_checked: 'Vínculos conferidos e itens pendentes identificados',
  product_option_selected: 'Vínculo do produto confirmado no editor',
  product_selection_retry: 'Nova tentativa de vincular o produto',
  product_confirmed: 'Código do produto confirmado',
  type_option_unavailable: 'Opção de tipo indisponível', dms_error_cataloged: 'Alerta do Sances',
};

@Component({
  selector: 'app-notas-rpa',
  imports: [CommonModule, FormsModule, NotasRpaVinculosComponent, NotasRpaFornecedorComponent, DataTableComponent],
  template: `
    <header>
      <h1>Notas Fiscais e RPAs</h1>
      <nav aria-label="Notas Fiscais e RPAs">
        <button type="button" [attr.aria-pressed]="aba() === 'regras'" (click)="trocarAba('regras')">Regras</button>
        <button type="button" [attr.aria-pressed]="aba() === 'vinculos'" (click)="trocarAba('vinculos')">Vínculos de entrada</button>
        <button type="button" [attr.aria-pressed]="aba() === 'logs'" (click)="trocarAba('logs')">Logs dos RPAs</button>
      </nav>
    </header>
    @if (erro()) { <p class="erro" role="alert">{{ erro() }}</p> }
    @if (aviso()) { <p role="status">{{ aviso() }}</p> }
    @if (aba() === 'regras') {
      <section>
        <div class="titulo">
          <h2>Tipo de nota por fornecedor</h2>
          @if (podeEditar() && !editandoRegra()) {
            <button type="button" (click)="limpar(); editandoRegra.set(true)">Nova regra</button>
          }
        </div>
        @if (podeEditar() && editandoRegra()) {
          <form #cadastro="ngForm" (ngSubmit)="salvar()">
            <app-notas-rpa-fornecedor [documento]="regra.cnpj" [nome]="regra.nome" [bloqueado]="salvando()"
                                      (escolhido)="selecionarFornecedor($event)" />
            <label>Tipo de nota<select name="categoria" [(ngModel)]="regra.categoria" required>
              <option [ngValue]="null" disabled>Selecione</option>
              @for (tipo of categorias | keyvalue; track tipo.key) {
                <option [value]="tipo.key">{{ tipo.value }}</option>
              }
            </select></label>
            <label class="ativo"><input type="checkbox" name="ativo" [(ngModel)]="regra.ativo"> Regra ativa</label>
            <button type="submit" [disabled]="cadastro.invalid || !regra.cnpj || salvando()">{{ regra.id ? 'Salvar alteração' : 'Cadastrar regra' }}</button>
            <button type="button" [disabled]="salvando()" (click)="limpar(); editandoRegra.set(false)">Cancelar</button>
          </form>
        }
        <div class="filtros-eventos" role="group" aria-label="Filtros de regras">
          <label>Tipo de nota<select [ngModel]="filtroCategoria()" (ngModelChange)="filtroCategoria.set($event)">
            <option value="">Todos</option>
            @for (tipo of categorias | keyvalue; track tipo.key) { <option [value]="tipo.key">{{ tipo.value }}</option> }
          </select></label>
          <label>Situação<select [ngModel]="filtroSituacao()" (ngModelChange)="filtroSituacao.set($event)">
            <option value="">Todas</option><option value="ativa">Ativa</option><option value="inativa">Inativa</option>
          </select></label>
          @if (filtroCategoria() || filtroSituacao() || buscaRegras()) {
            <button type="button" (click)="filtroCategoria.set(''); filtroSituacao.set(''); buscaRegras.set('')">Limpar filtros</button>
          }
        </div>
        <app-data-table [dados]="regrasFiltradas()" [colunas]="colunasRegras()" [totalDisponivel]="regras().length"
                        [buscaControlada]="true" [textoBusca]="buscaRegras()" (buscaAlterada)="buscaRegras.set($event)"
                        [tamanhoPagina]="20" [altura]="400" rotulo="regras" />
      </section>
    } @else if (aba() === 'vinculos') {
      <section><app-notas-rpa-vinculos [podeEditar]="podeEditar()" [fornecedores]="regras()"
                                     [fornecedorInicial]="fornecedorVinculo()" (importado)="carregarRegras()" /></section>
    } @else {
      <section>
        <div class="titulo"><h2>Execuções recentes</h2><button type="button" (click)="atualizarLogs()">Atualizar</button></div>
        <div class="tabela"><table>
          <thead><tr><th>Início</th><th>Robô</th><th>Resultado</th><th>Última etapa</th><th>Duração</th><th></th></tr></thead>
          <tbody>
            @for (execucao of execucoes(); track execucao.run_id) {
              <tr><td>{{ execucao.started_at | date:'dd/MM/yyyy HH:mm' }}</td><td>{{ execucao.robo }}</td>
                <td>{{ resultado(execucao) }}</td><td>{{ nomeEtapa(execucao.last_stage) }}</td>
                <td>{{ duracao(execucao.duration_ms) }}</td>
                <td><button type="button" [attr.aria-pressed]="selecionada() === execucao.run_id" (click)="abrirEventos(execucao.run_id)">Ver eventos</button></td></tr>
            } @empty { <tr><td colspan="6">Nenhuma execução registrada.</td></tr> }
          </tbody>
        </table></div>
        @if (selecionada()) {
          <h3>Eventos da execução</h3>
          <p class="execucao-id"><code>{{ selecionada() }}</code></p>
          @if (execucaoSelecionada(); as atual) {
            @if (atual.notes_analyzed != null) {
              <p>{{ atual.notes_analyzed }} notas analisadas · {{ atual.pages_read }} páginas ·
                {{ atual.warnings }} avisos · {{ atual.errors }} erros</p>
            }
          }
          <div class="filtros-eventos">
            <label>Nível<select aria-label="Nível" [ngModel]="nivel()" (ngModelChange)="nivel.set($event); abrirEventos(selecionada())">
              <option value="">Todos os níveis</option>
              @for (item of niveis | keyvalue; track item.key) {
                <option [value]="item.key">{{ item.value }}</option>
              }
            </select></label>
            <label>Etapa<select aria-label="Etapa" [ngModel]="componente()" (ngModelChange)="componente.set($event); abrirEventos(selecionada())">
              <option value="">Todas as etapas</option>
              @for (item of etapas | keyvalue; track item.key) {
                <option [value]="item.key">{{ item.value }}</option>
              }
            </select></label>
          </div>
          @if (carregandoEventos()) { <p role="status">Carregando eventos…</p> }
          @for (evento of eventos(); track evento.event_id) {
            <details>
              <summary><time>{{ evento.occurred_at | date:'dd/MM/yyyy HH:mm:ss' }}</time>
                <strong [class.aviso-log]="evento.level === 'WARN'" [class.erro]="evento.level === 'ERROR'">{{ niveis[evento.level] || evento.level }}</strong>
                {{ nomeEvento(evento.event_name) }}
                @if (catalogoEvento(evento); as erro) { · <strong>{{ erro.codigo }}</strong> }
                @if (evento.chamado; as chamado) { · Protocolo #{{ chamado.id }} }
                @if (evento.component) { · {{ nomeEtapa(evento.component) }} }
                @if (evento.payload['item_index']) { · Item {{ evento.payload['item_index'] }} de {{ evento.payload['items'] }} }
                @if (evento.duration_ms != null) { · {{ duracao(evento.duration_ms) }} }
                @if (evento.message) { <span class="mensagem-evento">{{ evento.message }}</span> }
              </summary>
              @if (catalogoEvento(evento); as erro) {
                <p><strong>{{ erro.titulo }}</strong> · {{ erro.orientacao }}</p>
              }
              @if (evento.chamado; as chamado) {
                <p>Protocolo Coruja #{{ chamado.id }} · {{ situacaoChamado(chamado.status) }}
                  @if (chamado.codigo_sults) { · Sults #{{ chamado.codigo_sults }} }
                </p>
              }
              <pre>{{ evento.payload | json }}</pre>
            </details>
          } @empty {
            @if (!carregandoEventos()) { <p>Nenhum evento encontrado para os filtros selecionados.</p> }
          }
          @if (paginaEventos() || temProxima()) {
            <div class="filtros-eventos" aria-label="Páginas de eventos">
              <button type="button" [disabled]="!paginaEventos() || carregandoEventos()" (click)="abrirEventos(selecionada(), paginaEventos() - 1)">Anterior</button>
              <span>Página {{ paginaEventos() + 1 }}</span>
              <button type="button" [disabled]="!temProxima() || carregandoEventos()" (click)="abrirEventos(selecionada(), paginaEventos() + 1)">Próxima</button>
            </div>
          }
        }
      </section>
    }
  `,
  styles: [`
    :host { display: block; padding: 24px; color: var(--text); }
    header, .titulo, nav, form { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
    header, .titulo { justify-content: space-between; }
    section { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 16px; }
    h1, h2 { margin: 0 0 12px; }
    form { align-items: end; margin-bottom: 16px; }
    label { display: grid; gap: 4px; }
    .ativo { display: flex; align-items: center; align-self: center; }
    input, select, button { padding: 8px 10px; border: 1px solid var(--border); border-radius: 7px; background: var(--card); color: inherit; font: inherit; }
    button { cursor: pointer; }
    button[aria-pressed="true"], button[type="submit"] { border-color: var(--accent); }
    button:disabled { opacity: .5; cursor: default; }
    .tabela { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; }
    th, td, details { padding: 9px; border-bottom: 1px solid var(--border); text-align: left; }
    .erro { color: var(--neg); }
    summary { cursor: pointer; }
    time { margin-right: 8px; }
    .filtros-eventos { display:flex; flex-wrap:wrap; align-items:end; gap:12px; margin:12px 0; }
    .aviso-log { color:var(--warning, #b86b00); }
    .mensagem-evento { display:block; margin:4px 0 0 16px; overflow-wrap:anywhere; }
    .execucao-id { overflow-wrap:anywhere; font-size:.85rem; }
    pre { white-space: pre-wrap; overflow-wrap: anywhere; }
  `],
})
export class NotasRpaComponent {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly base = `${environment.apiUrl}/api/notas`;
  readonly categorias = categoriasNota;
  readonly niveis = niveis;
  readonly etapas = etapas;
  readonly aba = signal<'regras' | 'vinculos' | 'logs'>('regras');
  readonly regras = signal<Regra[]>([]);
  readonly filtroCategoria = signal('');
  readonly filtroSituacao = signal('');
  readonly buscaRegras = signal('');
  readonly editandoRegra = signal(false);
  readonly fornecedorVinculo = signal<Regra | null>(null);
  readonly regrasFiltradas = computed(() => this.regras().filter(item =>
    (!this.filtroCategoria() || item.categoria === this.filtroCategoria()) &&
    (!this.filtroSituacao() || !!item.ativo === (this.filtroSituacao() === 'ativa')) &&
    correspondeBusca(this.buscaRegras(), [item.nome, item.cnpj, categoriasNota[item.categoria]]),
  ));
  readonly colunasRegras = computed<ColDef<Regra>[]>(() => {
    const colunas: ColDef<Regra>[] = [
      { field: 'nome', headerName: 'Fornecedor', flex: 1, minWidth: 150 },
      { field: 'cnpj', headerName: 'CPF/CNPJ', width: 150 },
      { headerName: 'Cadastro de Pessoas', width: 155, valueGetter: ({ data }) => data?.pessoa_id ? 'Vinculado' : 'Não localizado' },
      { headerName: 'Tipo de nota', width: 145, valueGetter: ({ data }) => data && categoriasNota[data.categoria] },
      { headerName: 'Situação', width: 105, valueGetter: ({ data }) => data?.ativo ? 'Ativa' : 'Inativa' },
    ];
    if (!this.podeEditar()) return colunas;
    return [...colunas, colunaAcoes<Regra>([
      { texto: 'Editar', executar: item => this.editar(item) },
      { texto: 'Vincular produto', executar: item => this.vincularProduto(item) },
    ])];
  });
  readonly execucoes = signal<Execucao[]>([]);
  readonly eventos = signal<Evento[]>([]);
  readonly selecionada = signal('');
  readonly execucaoSelecionada = computed(() => this.execucoes().find(item => item.run_id === this.selecionada()));
  readonly nivel = signal('');
  readonly componente = signal('');
  readonly paginaEventos = signal(0);
  readonly temProxima = signal(false);
  readonly carregandoEventos = signal(false);
  private requisicaoEventos = 0;
  readonly erro = signal('');
  readonly aviso = signal('');
  readonly salvando = signal(false);
  regra: Omit<Regra, 'categoria'> & { categoria: Regra['categoria'] | null } = { nome: '', cnpj: '', categoria: null, ativo: true };

  constructor() { this.carregarRegras(); }
  podeEditar() { return this.auth.temPermissao('notas_rpa', 'editar'); }

  carregarRegras() {
    this.http.get<Regra[]>(`${this.base}/regras`).subscribe({
      next: regras => this.regras.set(regras),
      error: erro => this.erro.set(mensagemErroApi(erro, 'Falha ao carregar as regras.')),
    });
  }

  trocarAba(aba: 'regras' | 'vinculos' | 'logs') {
    if (this.salvando()) return;
    this.erro.set('');
    this.aviso.set('');
    if (aba !== 'vinculos') this.fornecedorVinculo.set(null);
    this.aba.set(aba);
    if (aba === 'logs') this.atualizarLogs();
    else if (aba === 'regras') this.carregarRegras();
  }

  editar(item: Regra) {
    if (this.salvando()) return;
    this.regra = { ...item, ativo: !!item.ativo };
    this.editandoRegra.set(true);
  }

  vincularProduto(item: Regra) {
    if (this.salvando()) return;
    this.fornecedorVinculo.set(item);
    this.trocarAba('vinculos');
  }
  selecionarFornecedor(pessoa: PessoaFornecedor | null) {
    this.regra = { ...this.regra, nome: pessoa?.nome ?? '', cnpj: pessoa?.documento ?? '', pessoa_id: pessoa?.id };
  }

  limpar() { this.regra = { nome: '', cnpj: '', categoria: null, ativo: true }; }

  resultado(execucao: Execucao) {
    if (execucao.status === 'running') return 'Em execução';
    return resultados[execucao.resultado ?? ''] ?? execucao.resultado ?? 'Finalizada';
  }

  nomeEtapa(etapa: string | null) { return etapa ? etapas[etapa] ?? etapa : '—'; }
  nomeEvento(evento: string) { return nomesEventos[evento] ?? evento; }
  situacaoChamado(status: string) { return situacoesChamado[status] ?? status; }

  catalogoEvento(evento: Evento) {
    return evento.payload['erro_catalogado'] as { codigo: string; titulo: string; orientacao: string } | undefined;
  }

  duracao(ms: number | null) {
    if (ms == null) return '—';
    if (ms < 1000) return `${ms} ms`;
    if (ms < 60000) return `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;
    return `${Math.floor(ms / 60000)} min ${Math.floor(ms / 1000) % 60} s`;
  }

  salvar() {
    if (this.salvando() || !this.regra.categoria || !this.regra.cnpj) return;
    const { id, cnpj, categoria, ativo } = this.regra;
    const regra = { cnpj, categoria, ativo };
    this.erro.set('');
    this.aviso.set('');
    this.salvando.set(true);
    const requisicao = id ? this.http.put(`${this.base}/regras/${id}`, regra) : this.http.post(`${this.base}/regras`, regra);
    requisicao.subscribe({
      next: () => {
        this.salvando.set(false);
        this.limpar();
        this.editandoRegra.set(false);
        this.aviso.set('Regra salva.');
        this.carregarRegras();
      },
      error: erro => {
        this.salvando.set(false);
        this.erro.set(mensagemErroApi(erro, 'Falha ao salvar a regra.'));
      },
    });
  }

  atualizarLogs() {
    this.erro.set('');
    this.http.get<Execucao[]>(`${this.base}/observabilidade/execucoes`).subscribe({
      next: execucoes => this.execucoes.set(execucoes),
      error: erro => this.erro.set(mensagemErroApi(erro, 'Falha ao carregar as execuções.')),
    });
    if (this.selecionada()) this.abrirEventos(this.selecionada(), this.paginaEventos());
  }

  abrirEventos(runId: string, pagina = 0) {
    if (runId !== this.selecionada()) {
      this.nivel.set('');
      this.componente.set('');
    }
    const requisicao = ++this.requisicaoEventos;
    const porPagina = 100;
    const params: Record<string, string | number> = { run_id: runId, limite: porPagina + 1, offset: pagina * porPagina };
    if (this.nivel()) params['nivel'] = this.nivel();
    if (this.componente()) params['componente'] = this.componente();
    this.selecionada.set(runId);
    this.paginaEventos.set(pagina);
    this.carregandoEventos.set(true);
    this.erro.set('');
    this.eventos.set([]);
    this.http.get<Evento[]>(`${this.base}/observabilidade/eventos`, { params }).subscribe({
      next: eventos => {
        if (requisicao !== this.requisicaoEventos) return;
        this.temProxima.set(eventos.length > porPagina);
        this.eventos.set(eventos.slice(0, porPagina));
        this.carregandoEventos.set(false);
      },
      error: erro => {
        if (requisicao !== this.requisicaoEventos) return;
        this.temProxima.set(false);
        this.carregandoEventos.set(false);
        this.erro.set(mensagemErroApi(erro, 'Falha ao carregar os eventos.'));
      },
    });
  }
}
