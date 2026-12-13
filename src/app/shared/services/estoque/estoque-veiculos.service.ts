import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Subscription, catchError, expand, filter, forkJoin, map, of, reduce, switchMap, takeUntil, throwError } from 'rxjs';

import { EmpresaFilterService } from '../empresa-filter.service';
import { ApiService } from '../api.service';
import { AuthService } from '../../../auth/services/auth.service';
import type { SelecaoEmLote } from '../../components/multi-select-filter/pessoa_filter';
import { EstoqueVeiculoApiItem, EstoqueVeiculoFiltros, EstoqueVeiculosOpcoes, EstoqueVeiculosResumo } from '../../models/estoque/estoque.models';
import { catalogoLegado, chaveMarcaModelo, parMarcaModelo, resumirVeiculosLegado } from './resumo-veiculos-legado';

export function formatarMarcaModelo(marca: string | null | undefined, modelo: string | null | undefined): string {
  return [marca, modelo].filter(Boolean).join(' / ') || 'Não informado';
}

const formatoDataHora = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
});
const formatoDataLocal = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC',
});

@Injectable({ providedIn: 'root' })
export class EstoqueVeiculosService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly tenantAtual$ = toObservable(this.auth.tenantAtual);
  readonly empresaFilter = inject(EmpresaFilterService);

  readonly busca = signal('');
  readonly situacao = signal('');
  readonly disponibilidade = signal('');
  readonly saldo = signal<EstoqueVeiculoFiltros['saldo']>(undefined);
  private readonly paresSelecionados = signal(new Map<string, string>());
  private readonly catalogo = signal<EstoqueVeiculosOpcoes | null>(null);
  readonly erroCatalogo = signal(false);
  readonly situacoes = computed(() => this.catalogo()?.situacoes ?? []);
  readonly disponibilidades = computed(() => this.catalogo()?.disponibilidades ?? []);
  readonly opcoesMarcaModelo = computed(() => {
    const opcoes = new Map<string, string>();
    for (const { marca, modelo } of this.catalogo()?.marca_modelos ?? []) {
      opcoes.set(chaveMarcaModelo(marca, modelo), formatarMarcaModelo(marca, modelo));
    }
    for (const [chave, nome] of this.paresSelecionados()) {
      if (!opcoes.has(chave)) opcoes.set(chave, nome);
    }
    return [...opcoes].map(([chave, nome], id) => ({ chave, nome, id }));
  });
  readonly marcaModelosSelecionados = computed(() => new Set(
    this.opcoesMarcaModelo().filter(opcao => this.paresSelecionados().has(opcao.chave)).map(opcao => opcao.id),
  ));
  readonly ano = signal<number | null>(null);
  readonly reservado = signal('');
  readonly consignado = signal('');
  readonly pagina = signal(1);
  readonly limite = signal(50);
  readonly carregando = signal(false);
  readonly carregandoResumo = signal(false);
  readonly erro = signal<string | null>(null);
  readonly erroResumo = signal<string | null>(null);

  private readonly _dados = signal<EstoqueVeiculoApiItem[]>([]);
  private readonly _total = signal(0);
  private readonly _resumo = signal<EstoqueVeiculosResumo | null>(null);
  private requisicao?: Subscription;
  private requisicaoCatalogo?: Subscription;
  private aplicados: EstoqueVeiculoFiltros = {};
  private tenantId: number | undefined;
  private estoqueLegado: EstoqueVeiculoApiItem[] | null = null;
  private legadoFiltrado: EstoqueVeiculoApiItem[] = [];

  readonly dados = this._dados.asReadonly();
  readonly total = this._total.asReadonly();
  readonly resumo = this._resumo.asReadonly();
  readonly paginas = computed(() => Math.max(1, Math.ceil(this._total() / this.limite())));
  readonly ultimaAtualizacaoFormatada = computed(() => this.formatarAtualizacao(this._resumo(), 'ultima'));
  readonly proximaAtualizacaoFormatada = computed(() => this.formatarAtualizacao(this._resumo(), 'proxima'));

  constructor() {
    effect(() => {
      const logado = this.auth.logado();
      this.empresaFilter.selecionadas();
      this.empresaFilter.todasSelecionadas();
      const tenantId = this.auth.tenantAtual()?.id;
      if (!logado) {
        this.requisicao?.unsubscribe();
        this.requisicaoCatalogo?.unsubscribe();
        this.catalogo.set(null);
        this.estoqueLegado = null;
        this.legadoFiltrado = [];
        this.aplicados = {};
        this.tenantId = undefined;
        this.paresSelecionados.set(new Map());
        return;
      }
      untracked(() => {
        if (this.tenantId !== tenantId) {
          this.tenantId = tenantId;
          this.aplicados = {};
          this.paresSelecionados.set(new Map());
          this.situacao.set('');
          this.disponibilidade.set('');
        }
        this.pagina.set(1);
        const empresas = this.filtrosEmpresa();
        this.aplicados = { ...this.aplicados, ...empresas };
        this.carregarCatalogo(empresas);
      });
    });
  }

  private filtrosEmpresa() {
    const todas = this.empresaFilter.todasSelecionadas();
    const selecionadas = [...this.empresaFilter.selecionadas()].sort((a, b) => a - b);
    return { id_empresa: todas ? undefined : selecionadas, sem_empresas: !todas && selecionadas.length === 0 };
  }

  private carregarCatalogo(empresas: ReturnType<EstoqueVeiculosService['filtrosEmpresa']>): void {
    this.requisicaoCatalogo?.unsubscribe();
    this.requisicao?.unsubscribe();
    this.estoqueLegado = null;
    this.legadoFiltrado = [];
    this.catalogo.set(null);
    this.erroCatalogo.set(false);
    this._dados.set([]);
    this._total.set(0);
    this._resumo.set(null);
    this.carregando.set(true);
    this.carregandoResumo.set(true);
    this.requisicaoCatalogo = this.api.getEstoqueVeiculosOpcoes(empresas).pipe(
      catchError(erro => erro.status === 404 ? of(null) : throwError(() => erro)),
      switchMap(catalogo => Array.isArray(catalogo?.marca_modelos)
        ? of({ catalogo, linhas: null })
        : this.listarTodas(empresas).pipe(map(linhas => ({ catalogo: catalogoLegado(linhas), linhas })))),
    ).subscribe({
      next: ({ catalogo, linhas }) => {
        this.catalogo.set(catalogo);
        this.estoqueLegado = linhas;
        this.carregar();
      },
      error: () => {
        this.erroCatalogo.set(true);
        this.carregar();
      },
    });
  }

  alternarMarcaModelo(id: number): void {
    const opcao = this.opcoesMarcaModelo()[id];
    if (!opcao) return;
    const selecao = new Map(this.paresSelecionados());
    if (selecao.has(opcao.chave)) selecao.delete(opcao.chave);
    else selecao.set(opcao.chave, opcao.nome);
    this.paresSelecionados.set(selecao);
  }

  selecionarMarcasModelos({ ids, marcar }: SelecaoEmLote): void {
    const opcoes = this.opcoesMarcaModelo();
    const selecao = new Map(this.paresSelecionados());
    for (const id of ids) {
      const opcao = opcoes[id];
      if (!opcao) continue;
      if (marcar) selecao.set(opcao.chave, opcao.nome);
      else selecao.delete(opcao.chave);
    }
    this.paresSelecionados.set(selecao);
  }

  formatarDataHora(valor: string | null | undefined): string {
    if (!valor) return '—';
    const iso = valor.replace(' ', 'T');
    const temFuso = /(?:Z|[+-]\d{2}:\d{2})$/i.test(iso);
    const data = new Date(temFuso ? iso : iso + 'Z');
    return Number.isNaN(data.getTime()) ? '—' : (temFuso ? formatoDataHora : formatoDataLocal).format(data);
  }

  formatarAtualizacao(resumo: EstoqueVeiculosResumo | null, campo: 'ultima' | 'proxima'): string {
    const atualizacoes = resumo?.atualizacoes;
    return this.formatarDataHora(atualizacoes?.pipeline_execucao_id ? atualizacoes[campo] : null);
  }

  private filtros(): EstoqueVeiculoFiltros {
    const ano = this.ano();
    const reservado = this.reservado();
    const consignado = this.consignado();
    return {
      ...this.filtrosEmpresa(),
      saldo: this.saldo(),
      busca: this.busca().trim() || undefined,
      situacao: this.situacao() || undefined,
      disponibilidade: this.disponibilidade() || undefined,
      marca_modelos: this.opcoesMarcaModelo().length === this.paresSelecionados().size
        ? [] : [...this.paresSelecionados().keys()],
      ano: ano ?? undefined,
      reservado: reservado === '' ? undefined : reservado === 'true',
      consignado: consignado === '' ? undefined : consignado === 'true',
    };
  }

  private carregar(): void {
    const filtros = { ...this.aplicados, pagina: this.pagina(), limite: this.limite() };
    this.requisicao?.unsubscribe();
    this._dados.set([]);
    this._total.set(0);
    this._resumo.set(null);
    this.carregando.set(true);
    this.carregandoResumo.set(true);
    this.erro.set(null);
    this.erroResumo.set(null);

    if (this.estoqueLegado !== null) {
      this.carregarLegado(this.estoqueLegado);
      return;
    }

    const requisicaoPagina = this.api.getEstoqueVeiculos(filtros).subscribe({
      next: pagina => {
        this._dados.set(pagina.data);
        this._total.set(pagina.total);
        this.carregando.set(false);
      },
      error: err => {
        console.error('Erro ao carregar listagem do estoque de veículos:', err);
        this.erro.set('Não foi possível carregar o estoque de veículos. Tente novamente.');
        this.carregando.set(false);
      },
    });

    const requisicaoResumo = this.api.getEstoqueVeiculosResumo(filtros).pipe(
      switchMap(resumo => Array.isArray(resumo.por_marca_modelo) ? of(resumo) : this.listarTodas(filtros).pipe(
        map(linhas => ({ ...resumo, por_marca_modelo: resumirVeiculosLegado(linhas).por_marca_modelo })),
      )),
    ).subscribe({
      next: resumo => {
        this._resumo.set(resumo);
        this.carregandoResumo.set(false);
      },
      error: err => {
        console.error('Erro ao carregar resumo do estoque de veículos:', err);
        this.erroResumo.set('Não foi possível carregar os indicadores e gráficos do estoque de veículos.');
        this.carregandoResumo.set(false);
      },
    });

    this.requisicao = new Subscription();
    this.requisicao.add(requisicaoPagina);
    this.requisicao.add(requisicaoResumo);
  }

  private listarTodas(filtros: EstoqueVeiculoFiltros) {
    const pagina = (numero: number) => this.api.getEstoqueVeiculos({ ...filtros, limite: 200, pagina: numero });
    return pagina(1).pipe(
      expand(resposta => resposta.pagina < resposta.paginas ? pagina(resposta.pagina + 1) : EMPTY, 1),
      reduce((linhas, resposta) => {
        linhas.push(...resposta.data);
        return linhas;
      }, [] as EstoqueVeiculoApiItem[]),
    );
  }

  private carregarLegado(catalogo: EstoqueVeiculoApiItem[]): void {
    const { marca_modelos, ...filtros } = this.aplicados;
    const temFiltroServidor = Object.entries(filtros).some(([campo, valor]) =>
      campo !== 'id_empresa' && campo !== 'sem_empresas' && valor != null);
    const registros = temFiltroServidor ? this.listarTodas(filtros) : of(catalogo);
    const selecionados = new Set(marca_modelos);
    this.requisicao = registros.subscribe({
      next: linhas => {
        this.legadoFiltrado = selecionados.size ? linhas.filter(v => {
          const { marca, modelo } = parMarcaModelo(v);
          return selecionados.has(chaveMarcaModelo(marca, modelo));
        }) : linhas;
        this._total.set(this.legadoFiltrado.length);
        this._resumo.set(resumirVeiculosLegado(this.legadoFiltrado));
        this.mostrarPaginaLegado();
        this.carregando.set(false);
        this.carregandoResumo.set(false);
      },
      error: () => {
        this.legadoFiltrado = [];
        this.erro.set('Não foi possível carregar o estoque de veículos. Tente novamente.');
        this.carregando.set(false);
        this.carregandoResumo.set(false);
      },
    });
  }

  private mostrarPaginaLegado(): void {
    const inicio = (this.pagina() - 1) * this.limite();
    this._dados.set(this.legadoFiltrado.slice(inicio, inicio + this.limite()));
  }

  aplicarFiltros(): void {
    if (this.carregando()) return;
    this.aplicados = this.filtros();
    this.pagina.set(1);
    this.carregar();
  }

  dadosParaExportar() {
    if (this.estoqueLegado !== null) return of({ dados: this.legadoFiltrado, resumo: this._resumo() });
    const filtros = this.aplicados;
    const tenantId = this.auth.tenantAtual()?.id;
    return forkJoin({
      dados: this.listarTodas(filtros),
      resumo: this.api.getEstoqueVeiculosResumo(filtros).pipe(catchError(() => of(null))),
    }).pipe(
      map(({ dados, resumo }) => ({
        dados,
        resumo: !resumo ? resumirVeiculosLegado(dados) : {
          ...resumo,
          por_marca_modelo: resumo.por_marca_modelo ?? resumirVeiculosLegado(dados).por_marca_modelo,
        },
      })),
      takeUntil(this.tenantAtual$.pipe(filter(tenant => tenant?.id !== tenantId))),
    );
  }

  alterarLimite(limite: number): void {
    if (this.carregando() || ![50, 100, 200].includes(limite)) return;
    this.limite.set(limite);
    this.pagina.set(1);
    if (this.estoqueLegado !== null) this.mostrarPaginaLegado();
    else this.carregar();
  }

  paginaAnterior(): void {
    if (this.pagina() <= 1) return;
    this.pagina.update(valor => valor - 1);
    if (this.estoqueLegado !== null) this.mostrarPaginaLegado();
    else this.carregar();
  }

  proximaPagina(): void {
    if (this.pagina() >= this.paginas()) return;
    this.pagina.update(valor => valor + 1);
    if (this.estoqueLegado !== null) this.mostrarPaginaLegado();
    else this.carregar();
  }
}
