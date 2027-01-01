import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { afterNextRender, Component, computed, ElementRef, inject, Injector, input, output, signal, viewChild } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ColDef } from 'ag-grid-community';
import { environment } from '../../../environments/environment';
import { DataTableComponent } from '../../shared/components/data-table/data-table';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';
import { categoriasNota, colunaAcoes, correspondeBusca, RegraFornecedor } from './notas-rpa-cadastro';
import { NotasRpaFornecedorComponent, PessoaFornecedor } from './notas-rpa-fornecedor';
import { NotasRpaPlanilhaComponent } from './notas-rpa-planilha';

type Tipo = 'produtos' | 'contas';
type Aba = 'catalogo' | Tipo;
type Vinculo = {
  id?: number;
  cnpj: string;
  codigo_empresa?: number;
  codigo_produto: string;
  referencia?: string;
  conta_contabil?: string;
  conta_resultado?: string | null;
  comprador_responsavel?: string | null;
  ativo: boolean | number;
};
type ItemTabela = Vinculo & {
  referencia_fornecedor?: string;
  nome_fornecedor?: string | null;
  descricao?: string | null;
  tipo_nota?: keyof typeof categoriasNota | null;
  categoria?: string | null;
  grupo?: string | null;
  nome_unidade?: string | null;
};
type GrupoFornecedor = { cnpj: string; nome: string | null; itens: ItemTabela[] };
type UnidadeSances = { codigo: number | null; nome: string };
const SEM_UNIDADE: UnidadeSances = { codigo: null, nome: 'Sem unidade identificada' };

function unidadeDoVinculo(item: ItemTabela): UnidadeSances {
  if (item.codigo_empresa === undefined) return SEM_UNIDADE;
  return { codigo: item.codigo_empresa, nome: item.nome_unidade || `Empresa ${item.codigo_empresa}` };
}

@Component({
  selector: 'app-notas-rpa-vinculos',
  imports: [CommonModule, FormsModule, DataTableComponent, NotasRpaFornecedorComponent, NotasRpaPlanilhaComponent],
  template: `
    <nav aria-label="Vínculos da nota">
      <button type="button" [attr.aria-pressed]="tipo() === 'catalogo'" (click)="selecionar('catalogo')">Catálogo de produtos</button>
      <button type="button" [attr.aria-pressed]="tipo() === 'produtos'" (click)="selecionar('produtos')">Produtos por referência</button>
      <button type="button" [attr.aria-pressed]="tipo() === 'contas'" (click)="selecionar('contas')">Contas por produto</button>
      @if (podeEditar()) {
        <button type="button" class="principal" [disabled]="carregando() || salvando() || editando()"
                (click)="novo(tipo() === 'contas' ? 'contas' : 'produtos')">
          {{ tipo() === 'contas' ? 'Nova conta por produto' : 'Novo vínculo de produto' }}
        </button>
      }
    </nav>
    @if (podeEditar() && !editando()) {
      <app-notas-rpa-planilha (importado)="aposImportacao()" />
    }
    @if (erro()) { <p role="alert">{{ erro() }}</p> }
    @if (aviso()) { <p role="status">{{ aviso() }}</p> }
    @if (produtoSalvo(); as produto) {
      <button type="button" (click)="vincularConta(produto)">Configurar conta da peça {{ produto.codigo_produto }}</button>
    }
    @if (podeEditar() && editando()) {
      <form #cadastro="ngForm" (ngSubmit)="salvar(cadastro)" aria-labelledby="titulo-vinculo">
        <h3 #tituloForm id="titulo-vinculo" tabindex="-1">
          {{ tipo() === 'produtos' ? (vinculo.id ? 'Editar vínculo de produto' : 'Vincular produto') : 'Configurar conta por produto' }}
        </h3>
        <p>{{ tipo() === 'produtos'
          ? 'Associe a referência que chega no XML ao código da peça no Sances.'
          : 'Defina as contas para esta combinação de fornecedor e peça.' }}</p>
        <div class="campos">
          <label>Unidade Sances
            <select name="empresa" [(ngModel)]="vinculo.codigo_empresa" [disabled]="fixarUnidade" required>
              <option [ngValue]="undefined" disabled>Selecione a unidade</option>
              @for (unidade of unidadesCadastro(); track unidade.codigo) {
                <option [ngValue]="unidade.codigo">{{ unidade.codigo }} · {{ unidade.nome }}</option>
              }
            </select>
          </label>
          <app-notas-rpa-fornecedor [documento]="vinculo.cnpj" [nome]="fornecedorDoVinculo ?? ''"
                                    [bloqueado]="fixarFornecedor || salvando()" (escolhido)="selecionarFornecedor($event)" />
          @if (tipo() === 'produtos') {
            <label>Referência do fornecedor no XML
              <input name="referencia" [(ngModel)]="vinculo.referencia" maxlength="80" required placeholder="Ex. 414400">
            </label>
          }
          <label>Código da peça no Sances
            <input name="produto" [(ngModel)]="vinculo.codigo_produto" maxlength="60" required
                   [readOnly]="fixarProduto" placeholder="Ex. 22983">
          </label>
          @if (tipo() === 'produtos') {
            <label>Comprador responsável
              <input name="comprador" [(ngModel)]="vinculo.comprador_responsavel" maxlength="120">
            </label>
          } @else {
            <label>Conta contábil
              <input name="conta" [(ngModel)]="vinculo.conta_contabil" maxlength="60" required placeholder="Ex. 3.2.1.01.07">
            </label>
            <label>Conta de resultado
              <input name="resultado" [(ngModel)]="vinculo.conta_resultado" maxlength="60">
            </label>
          }
        </div>
        <div class="acoes-form">
          <label class="ativo"><input name="ativo" type="checkbox" [(ngModel)]="vinculo.ativo"> Vínculo ativo</label>
          <button type="button" [disabled]="salvando()" (click)="fecharFormulario()">Cancelar</button>
          <button type="submit" class="principal" [disabled]="cadastro.invalid || !vinculo.cnpj || !vinculo.codigo_empresa || salvando()">
            {{ salvando() ? 'Salvando…' : 'Salvar vínculo' }}
          </button>
        </div>
      </form>
    }
    <div class="filtros" role="group" aria-label="Filtros de vínculos">
      <label class="busca">Buscar vínculos
        <input type="search" [ngModel]="busca()" (ngModelChange)="busca.set($event); fornecedorAberto.set(undefined)"
               placeholder="Fornecedor, peça, categoria, grupo ou conta">
      </label>
      <label>Unidade
        <select [ngModel]="filtroUnidade()" (ngModelChange)="filtroUnidade.set($event)">
          <option value="">Todas</option>
          @for (unidade of opcoesUnidades(); track unidade.codigo) {
            <option [value]="chaveUnidade(unidade)">{{ unidade.nome }}{{ unidade.codigo === null ? '' : ' · ' + unidade.codigo }}</option>
          }
        </select>
      </label>
      <label>Situação
        <select [ngModel]="situacao()" (ngModelChange)="situacao.set($event)">
          <option value="">Todas</option><option value="ativo">Ativo</option><option value="inativo">Inativo</option>
        </select>
      </label>
      @if (tipo() === 'catalogo') {
        <label>Tipo de nota
          <select [ngModel]="categoria()" (ngModelChange)="categoria.set($event)">
            <option value="">Todos</option><option value="sem_tipo">Sem regra de fornecedor</option>
            @for (item of categorias | keyvalue; track item.key) { <option [value]="item.key">{{ item.value }}</option> }
          </select>
        </label>
        <label>Conta contábil
          <select [ngModel]="conta()" (ngModelChange)="conta.set($event)">
            <option value="">Todas</option><option value="com">Com conta ativa</option><option value="sem">Sem conta ativa</option>
          </select>
        </label>
      }
      @if (busca() || situacao() || categoria() || conta() || filtroUnidade()) {
        <button type="button" (click)="limparFiltros()">Limpar filtros</button>
      }
    </div>
    @if (carregando()) {
      <p role="status">Carregando vínculos…</p>
    } @else {
      <p class="contagem" role="status">{{ filtrados().length }} de {{ registros().length }} vínculos</p>
      @for (unidade of gruposPorUnidade(); track unidade.codigo) {
      <details class="unidade" [open]="gruposPorUnidade().length === 1">
        <summary>
          <strong>{{ unidade.nome }}{{ unidade.codigo === null ? '' : ' · ' + unidade.codigo }}</strong>
          <small>{{ unidade.fornecedores.length }} {{ unidade.fornecedores.length === 1 ? 'fornecedor' : 'fornecedores' }}</small>
        </summary>
        @for (grupo of unidade.fornecedores; track grupo.cnpj) {
        @let expandido = grupoExpandido(unidade.fornecedores) === grupo.cnpj;
        @let painel = 'rpa-fornecedor-' + chaveUnidade(unidade) + '-' + grupo.cnpj;
        <section class="grupo" [attr.aria-label]="grupo.nome || grupo.cnpj">
          <header>
            <button type="button" class="fornecedor" [attr.aria-expanded]="expandido"
                    [attr.aria-controls]="painel" (click)="fornecedorAberto.set(expandido ? null : grupo.cnpj)">
              <span aria-hidden="true">{{ expandido ? '▾' : '▸' }}</span>
              <span><strong>{{ grupo.nome || grupo.cnpj }}</strong>@if (grupo.nome) { <small>{{ grupo.cnpj }}</small> }</span>
              <small>{{ grupo.itens.length }} {{ grupo.itens.length === 1 ? 'vínculo' : 'vínculos' }}</small>
            </button>
            @if (podeEditar() && expandido) {
              <button type="button" [disabled]="salvando() || editando()"
                      (click)="novo(tipo() === 'contas' ? 'contas' : 'produtos', grupo.cnpj, unidade.codigo ?? undefined)">
                {{ tipo() === 'contas' ? 'Adicionar conta' : 'Vincular produto' }}
              </button>
            }
          </header>
          <div class="grade-fornecedor" [id]="painel" [hidden]="!expandido">
            @if (expandido) {
              <app-data-table [dados]="grupo.itens" [colunas]="colunas()" [mostrarToolbar]="false"
                              [tamanhoPagina]="20" [altura]="Math.min(425, 105 + grupo.itens.length * 44)" />
            }
          </div>
        </section>
        }
      </details>
      } @empty {
        <p>{{ registros().length ? 'Nenhum vínculo corresponde aos filtros.' : 'Nenhum vínculo cadastrado.' }}</p>
      }
    }
  `,
  styles: [`
    nav, .filtros, .acoes-form { display: flex; flex-wrap: wrap; gap: 10px; align-items: end; margin-bottom: 14px; }
    nav .principal { margin-inline-start: auto; }
    form { padding: 16px; margin: 12px 0 18px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface, var(--card)); }
    h3, form p { margin: 0 0 10px; }
    .campos { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 215px), 1fr)); gap: 12px; }
    label { display: grid; gap: 5px; }
    .acoes-form { justify-content: end; align-items: center; margin: 14px 0 0; }
    .ativo { display: flex; align-items: center; margin-inline-end: auto; }
    input, select, button { padding: 8px 10px; border: 1px solid var(--border); border-radius: 7px; background: var(--card); color: inherit; font: inherit; }
    button { cursor: pointer; }
    button[aria-pressed="true"], .principal { border-color: var(--accent); font-weight: 600; }
    input[readonly] { background: var(--tint-2, var(--card)); }
    button:disabled { opacity: .5; cursor: default; }
    [role="alert"] { color: var(--neg); }
    .busca { flex: 1 1 260px; }
    .contagem { color: var(--muted); margin: 6px 0 12px; font-size: .9rem; }
    .unidade { margin: 0 0 12px; border: 1px solid var(--border); border-radius: 10px; padding: 0 10px; }
    .unidade summary { padding: 10px 2px; cursor: pointer; }
    .unidade summary small { color: var(--muted); margin-inline-start: 8px; }
    .grupo { margin: 0 0 9px; border: 1px solid var(--border); border-radius: 9px; }
    .grupo header { display: flex; align-items: center; gap: 8px; padding-inline-end: 8px; }
    .fornecedor { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; text-align: left; border: 0; }
    .fornecedor span:nth-child(2) { flex: 1; overflow-wrap: anywhere; }
    .fornecedor small { color: var(--muted); }
    .fornecedor span small { display: block; }
    .grade-fornecedor { padding: 0 8px 8px; }
  `],
})
export class NotasRpaVinculosComponent {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly tituloForm = viewChild<ElementRef<HTMLElement>>('tituloForm');
  private readonly base = `${environment.apiUrl}/api/notas/vinculos`;
  private requisicao = 0;
  readonly podeEditar = input.required<boolean>();
  readonly importado = output<void>();
  readonly fornecedores = input<RegraFornecedor[]>([]);
  readonly fornecedorInicial = input<RegraFornecedor | null>(null);
  readonly tipo = signal<Aba>('catalogo');
  readonly registros = signal<ItemTabela[]>([]);
  readonly unidadesCadastro = signal<UnidadeSances[]>([]);
  readonly categorias = categoriasNota;
  readonly Math = Math;
  readonly busca = signal('');
  readonly filtroUnidade = signal('');
  readonly fornecedorAberto = signal<string | null | undefined>(undefined);
  readonly situacao = signal('');
  readonly categoria = signal('');
  readonly conta = signal('');
  readonly erro = signal('');
  readonly aviso = signal('');
  readonly salvando = signal(false);
  readonly carregando = signal(false);
  readonly editando = signal(false);
  readonly produtoSalvo = signal<Vinculo | null>(null);
  vinculo: Vinculo = { cnpj: '', codigo_produto: '', ativo: true };
  fixarFornecedor = false;
  fixarProduto = false;
  fixarUnidade = false;
  private pessoaSelecionada: PessoaFornecedor | null = null;

  readonly filtrados = computed(() => this.registros().filter(item =>
    (!this.situacao() || !!item.ativo === (this.situacao() === 'ativo')) &&
    (!this.categoria() || (item.tipo_nota ?? 'sem_tipo') === this.categoria()) &&
    (!this.conta() || !!item.conta_contabil === (this.conta() === 'com')) &&
    (!this.filtroUnidade() || this.chaveUnidade(unidadeDoVinculo(item)) === this.filtroUnidade()) &&
    correspondeBusca(this.busca(), [item.cnpj, item.nome_fornecedor, item.codigo_produto, item.referencia,
      item.referencia_fornecedor, item.descricao, item.categoria, item.grupo, item.conta_contabil,
      item.conta_resultado, item.comprador_responsavel]),
  ));

  readonly opcoesUnidades = computed(() => [...new Map(this.registros().map(item =>
    [item.codigo_empresa ?? null, unidadeDoVinculo(item)] as const,
  )).values()].sort((a, b) => (a.codigo ?? Infinity) - (b.codigo ?? Infinity)));

  readonly gruposPorUnidade = computed(() => {
    const unidades = new Map<number | null, Map<string, GrupoFornecedor>>();
    for (const item of this.filtrados()) {
      const codigo = item.codigo_empresa ?? null;
      const fornecedores = unidades.get(codigo) ?? new Map<string, GrupoFornecedor>();
      unidades.set(codigo, fornecedores);
      const fornecedor = fornecedores.get(item.cnpj);
      if (fornecedor) fornecedor.itens.push(item);
      else fornecedores.set(item.cnpj, { cnpj: item.cnpj, nome: item.nome_fornecedor ?? null, itens: [item] });
    }
    return this.opcoesUnidades().flatMap(unidade => {
      const fornecedores = unidades.get(unidade.codigo);
      if (!fornecedores) return [];
      return [{ ...unidade, fornecedores: [...fornecedores.values()].sort(
        (a, b) => (a.nome ?? a.cnpj).localeCompare(b.nome ?? b.cnpj, 'pt-BR'),
      ) }];
    });
  });

  grupoExpandido(grupos: GrupoFornecedor[]) {
    const selecionado = this.fornecedorAberto();
    if (selecionado === null) return null;
    if (grupos.some(grupo => grupo.cnpj === selecionado)) return selecionado;
    return grupos.length === 1 ? grupos[0].cnpj : null;
  }

  chaveUnidade(unidade: UnidadeSances) { return String(unidade.codigo ?? 'sem-unidade'); }

  readonly colunas = computed<ColDef<ItemTabela>[]>(() => {
    const comuns: ColDef<ItemTabela>[] = [
      { field: 'cnpj', headerName: 'CPF/CNPJ do fornecedor', width: 170 },
      { field: 'nome_fornecedor', headerName: 'Fornecedor', width: 225 },
      { field: 'codigo_produto', headerName: 'Código da peça', width: 130 },
      { field: 'descricao', headerName: 'Descrição da peça', width: 240 },
      { field: 'categoria', headerName: 'Categoria', width: 155 },
      { field: 'grupo', headerName: 'Grupo', width: 155 },
    ];
    const categoria: ColDef<ItemTabela> = {
      headerName: 'Tipo de nota', width: 140, filter: 'agTextColumnFilter',
      valueGetter: ({ data }) => data?.tipo_nota ? categoriasNota[data.tipo_nota] : null,
    };
    const ativo: ColDef<ItemTabela> = {
      headerName: 'Situação', width: 115, filter: 'agTextColumnFilter',
      valueGetter: ({ data }) => data?.ativo ? 'Ativo' : 'Inativo',
    };
    const produto: ColDef<ItemTabela>[] = [
      { field: 'referencia_fornecedor', headerName: 'Referência no XML', width: 145 },
      { field: 'comprador_responsavel', headerName: 'Comprador responsável', width: 165 },
    ];
    const contas: ColDef<ItemTabela>[] = [
      { field: 'conta_contabil', headerName: 'Conta contábil', width: 140 },
      { field: 'conta_resultado', headerName: 'Conta de resultado', width: 155 },
    ];
    const aba = this.tipo();
    let colunas = [...comuns, ...(aba === 'produtos' ? produto : contas), ativo];
    if (aba === 'catalogo') {
      colunas = [...comuns, ...produto, ...contas, categoria, ativo];
    }
    if (!this.podeEditar()) return colunas;
    return [...colunas, colunaAcoes<ItemTabela>(
      aba === 'catalogo' ? [
        { texto: 'Editar produto', executar: item => this.editarProduto(item) },
        { texto: 'Configurar conta', executar: item => this.vincularConta(item) },
      ] : [{ texto: 'Editar', executar: item => this.abrirFormulario(item) }],
    )];
  });

  ngOnInit() {
    if (this.podeEditar()) {
      this.http.get<UnidadeSances[]>(`${this.base}/unidades`).subscribe({
        next: unidades => {
          this.unidadesCadastro.set(unidades);
          if (this.editando() && !this.vinculo.codigo_empresa) this.vinculo.codigo_empresa = this.unidadePadrao();
        },
        error: erro => this.erro.set(mensagemErroApi(erro, 'Falha ao carregar as unidades do Sances.')),
      });
    }
    const fornecedor = this.fornecedorInicial();
    if (fornecedor && this.podeEditar()) {
      this.novo('produtos', fornecedor.cnpj);
    } else {
      this.carregar('catalogo');
    }
  }

  get fornecedorDoVinculo() {
    const documento = this.vinculo.cnpj;
    return this.pessoaSelecionada?.nome ?? this.registros().find(item => item.cnpj === documento)?.nome_fornecedor
      ?? this.fornecedores().find(item => item.cnpj === documento)?.nome;
  }

  selecionarFornecedor(pessoa: PessoaFornecedor | null) {
    this.pessoaSelecionada = pessoa;
    this.vinculo.cnpj = pessoa?.documento ?? '';
  }

  limparFiltros() {
    this.busca.set('');
    this.situacao.set('');
    this.categoria.set('');
    this.conta.set('');
    this.filtroUnidade.set('');
    this.fornecedorAberto.set(undefined);
  }

  aposImportacao() {
    this.importado.emit();
    this.produtoSalvo.set(null);
    this.aviso.set('');
    this.limparFiltros();
    this.carregar(this.tipo());
  }

  selecionar(tipo: Aba) {
    if (this.salvando() || this.tipo() === tipo) return;
    this.tipo.set(tipo);
    this.fecharFormulario();
    this.produtoSalvo.set(null);
    this.aviso.set('');
    this.limparFiltros();
    this.carregar(tipo);
  }

  novo(tipo: Tipo, cnpj = '', codigoEmpresa?: number) {
    this.selecionar(tipo);
    if (cnpj) this.fornecedorAberto.set(cnpj);
    this.abrirFormulario({ cnpj, codigo_produto: '', codigo_empresa: codigoEmpresa ?? this.unidadePadrao(), ativo: true },
      !!cnpj, false, codigoEmpresa !== undefined);
  }

  private unidadePadrao(): number | undefined {
    const unidades = this.unidadesCadastro();
    return unidades.find(unidade => unidade.codigo === 4)?.codigo ?? (unidades.length === 1 ? unidades[0].codigo ?? undefined : undefined);
  }

  private editarProduto(item: ItemTabela) {
    this.selecionar('produtos');
    this.fornecedorAberto.set(item.cnpj);
    this.abrirFormulario({
      id: item.id, cnpj: item.cnpj, codigo_produto: item.codigo_produto, codigo_empresa: item.codigo_empresa,
      referencia: item.referencia_fornecedor,
      comprador_responsavel: item.comprador_responsavel, ativo: item.ativo,
    });
  }

  vincularConta(produto: Vinculo) {
    if (this.salvando()) return;
    this.tipo.set('contas');
    this.fecharFormulario();
    this.produtoSalvo.set(null);
    this.aviso.set('');
    this.limparFiltros();
    this.fornecedorAberto.set(produto.cnpj);
    this.carregar('contas', registros => {
      const existente = registros.find(item => item.codigo_empresa === produto.codigo_empresa &&
        item.cnpj === produto.cnpj && item.codigo_produto === produto.codigo_produto);
      this.abrirFormulario(existente ?? {
        cnpj: produto.cnpj, codigo_produto: produto.codigo_produto, codigo_empresa: produto.codigo_empresa, ativo: true,
      }, true, true, true);
    });
  }

  fecharFormulario() {
    this.editando.set(false);
  }

  private abrirFormulario(item: Vinculo, fixarFornecedor = false, fixarProduto = false, fixarUnidade = false) {
    if (this.salvando()) return;
    this.vinculo = { ...item, ativo: !!item.ativo };
    this.pessoaSelecionada = null;
    this.fixarFornecedor = fixarFornecedor;
    this.fixarProduto = fixarProduto;
    this.fixarUnidade = fixarUnidade || !!item.id;
    this.produtoSalvo.set(null);
    this.editando.set(true);
    afterNextRender(() => this.tituloForm()?.nativeElement.focus(), { injector: this.injector });
  }

  private carregar(tipo: Aba, aoCarregar?: (registros: ItemTabela[]) => void) {
    const requisicao = ++this.requisicao;
    this.erro.set('');
    this.registros.set([]);
    this.carregando.set(true);
    this.http.get<ItemTabela[]>(`${this.base}/${tipo}`).subscribe({
      next: registros => {
        if (requisicao !== this.requisicao) return;
        const fornecedores = new Map(this.fornecedores().map(item => [item.cnpj, item.nome]));
        this.registros.set(registros.map(item => ({
          ...item, nome_fornecedor: item.nome_fornecedor ?? fornecedores.get(item.cnpj),
          referencia_fornecedor: item.referencia_fornecedor ?? item.referencia,
        })));
        this.carregando.set(false);
        aoCarregar?.(registros);
      },
      error: erro => {
        if (requisicao !== this.requisicao) return;
        this.carregando.set(false);
        this.erro.set(mensagemErroApi(erro, 'Falha ao carregar vínculos.'));
      },
    });
  }

  salvar(form: NgForm) {
    const tipo = this.tipo();
    if (this.salvando() || form.invalid || !this.vinculo.cnpj || !this.vinculo.codigo_empresa || tipo === 'catalogo') return;
    const { id, ...vinculo } = this.vinculo;
    vinculo.cnpj = vinculo.cnpj.replace(/[./\s-]/g, '');
    if (!/^(?:\d{11}|\d{14})$/.test(vinculo.cnpj)) {
      this.erro.set('Selecione um CPF ou CNPJ do cadastro de Pessoas.');
      return;
    }
    vinculo.codigo_produto = vinculo.codigo_produto.trim();
    if (tipo === 'produtos') vinculo.comprador_responsavel = vinculo.comprador_responsavel?.trim() || null;
    if (tipo === 'contas') vinculo.conta_resultado = vinculo.conta_resultado?.trim() || null;
    this.salvando.set(true);
    this.erro.set('');
    this.aviso.set('');
    const url = `${this.base}/${tipo}`;
    const operacao = id ? this.http.put<Vinculo>(`${url}/${id}`, vinculo) : this.http.post<Vinculo>(url, vinculo);
    operacao.subscribe({
      next: salvo => {
        this.salvando.set(false);
        this.fecharFormulario();
        if (tipo === 'produtos') this.produtoSalvo.set(salvo);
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
