import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { forkJoin, Subscription } from 'rxjs';

import { EmpresaFilterService } from '../empresa-filter.service';
import { ApiService } from '../api.service';
import { AuthService } from '../../../auth/services/auth.service';
import type { SelecaoEmLote } from '../../components/multi-select-filter/pessoa_filter';
import {
  EstoqueApiItem,
  EstoqueFiltros,
  EstoqueOpcoes,
  EstoqueResumoResponse,
  GrupoFatia,
  ItemEstoque,
  KpiEstoque,
  RankingEstoqueItem,
} from '../../models/estoque/estoque.models';

const PALETA = ['var(--chart-teal)', 'var(--chart-orange)', 'var(--info)', 'var(--purple)', 'var(--pos)', 'var(--warn)', 'var(--chart-indigo)', 'var(--chart-pink)'];
type Classificacao = keyof EstoqueOpcoes;
const opcoesVazias: EstoqueOpcoes = { categorias: [], grupos: [] };

@Injectable({ providedIn: 'root' })
export class EstoqueService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  readonly empresaFilter = inject(EmpresaFilterService);

  readonly busca = signal('');
  readonly status = signal<EstoqueFiltros['status']>(undefined);
  readonly carregando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly erroCatalogo = signal(false);
  readonly pagina = signal(1);
  readonly limite = 50;

  private readonly _rows = signal<ItemEstoque[]>([]);
  private readonly _total = signal(0);
  private readonly _resumo = signal<EstoqueResumoResponse | null>(null);
  private readonly catalogo = signal<EstoqueOpcoes>(opcoesVazias);
  private readonly selecao = signal<EstoqueOpcoes>(opcoesVazias);
  private requisicao?: Subscription;
  private requisicaoCatalogo?: Subscription;
  private tenantId?: number;
  private filtrosAplicados: EstoqueFiltros = {};

  readonly categorias = computed(() => this.opcoesClassificacao('categorias'));
  readonly grupos = computed(() => this.opcoesClassificacao('grupos'));
  readonly categoriasSelecionadas = computed(() => this.idsSelecionados('categorias'));
  readonly gruposSelecionados = computed(() => this.idsSelecionados('grupos'));

  readonly produtosFiltrados = this._rows.asReadonly();
  readonly total = this._total.asReadonly();
  readonly paginas = computed(() => Math.max(1, Math.ceil(this._total() / this.limite)));

  readonly ultimaAtualizacao = computed(() => this._resumo()?.totais.ultima_atualizacao ?? null);
  readonly ultimaAtualizacaoFormatada = computed(() => this.formatarDataHora(this.ultimaAtualizacao()));
  readonly proximaAtualizacaoFormatada = computed(() => this.proximaAtualizacao(this.ultimaAtualizacao()));

  readonly kpis = computed((): KpiEstoque => {
    const t = this._resumo()?.totais;
    return {
      qtdItens: Number(t?.quantidade_total ?? 0),
      produtos: Number(t?.produtos ?? 0),
      valorEstoqueTotal: Number(t?.valor_custo ?? 0),
      produtosComSaldo: Number(t?.produtos_com_saldo ?? 0),
      itensSaldoNegativo: Number(t?.itens_saldo_negativo ?? 0),
    };
  });

  readonly valorPorEmpresa = computed((): RankingEstoqueItem[] => {
    const total = Number(this._resumo()?.totais.valor_custo ?? 0);
    return (this._resumo()?.por_empresa ?? []).map(e => ({
      nome: e.nome,
      valor: Number(e.valor ?? 0),
      percentual: total > 0 ? Number(e.valor ?? 0) / total * 100 : 0,
      diasAtrasoMedio: 0,
    }));
  });

  readonly distribuicaoPorEmpresa = computed((): GrupoFatia[] =>
    this.valorPorEmpresa().slice(0, 8).map((item, i) => ({
      label: item.nome,
      percentual: Math.round(item.percentual),
      cor: PALETA[i % PALETA.length],
    })),
  );

  readonly maioresProdutos = computed((): RankingEstoqueItem[] => {
    const total = Number(this._resumo()?.totais.valor_custo ?? 0);
    return (this._resumo()?.maiores_produtos ?? []).map(item => ({
      nome: item.nome,
      valor: Number(item.valor ?? 0),
      percentual: total > 0 ? Number(item.valor ?? 0) / total * 100 : 0,
      diasAtrasoMedio: 0,
    }));
  });

  readonly porGrupo = computed((): GrupoFatia[] => {
    const grupos = this._resumo()?.por_grupo ?? [];
    const total = grupos.reduce((s, g) => s + Number(g.valor ?? 0), 0);
    return grupos.map((g, i) => ({
      label: g.nome,
      percentual: total > 0 ? Math.round(Number(g.valor ?? 0) / total * 100) : 0,
      cor: PALETA[i % PALETA.length],
    }));
  });

  constructor() {
    effect(() => {
      const logado = this.auth.logado();
      const tenantId = this.auth.tenantAtual()?.id;
      this.empresaFilter.selecionadas();
      this.empresaFilter.todasSelecionadas();
      untracked(() => {
        if (!logado) {
          this.requisicao?.unsubscribe();
          this.requisicaoCatalogo?.unsubscribe();
          this.tenantId = undefined;
          this.catalogo.set(opcoesVazias);
          this.selecao.set(opcoesVazias);
          this.filtrosAplicados = {};
          return;
        }
        if (this.tenantId !== tenantId) {
          this.tenantId = tenantId;
          this.selecao.set(opcoesVazias);
          this.filtrosAplicados = {};
        }
        this.pagina.set(1);
        this.carregarCatalogo();
        this.carregar();
      });
    });
  }

  formatarDataHora(data: string | null | undefined): string {
    if (!data) return '-';
    const dt = new Date(data.replace(' ', 'T'));
    if (Number.isNaN(dt.getTime())) return '-';
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(dt);
  }

  proximaAtualizacao(data: string | null | undefined): string {
    if (!data) return '-';
    const dt = new Date(data.replace(' ', 'T'));
    if (Number.isNaN(dt.getTime())) return '-';
    dt.setMinutes(dt.getMinutes() + 30);
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(dt);
  }

  private filtrosEmpresa() {
    const todas = this.empresaFilter.todasSelecionadas();
    const selecionadas = [...this.empresaFilter.selecionadas()].sort((a, b) => a - b);
    return {
      ...(todas ? {} : { id_empresa: selecionadas }),
      sem_empresas: !todas && selecionadas.length === 0,
    };
  }

  private carregarCatalogo(): void {
    this.requisicaoCatalogo?.unsubscribe();
    this.catalogo.set(opcoesVazias);
    this.erroCatalogo.set(false);
    this.requisicaoCatalogo = this.api.getEstoqueOpcoes(this.filtrosEmpresa()).subscribe({
      next: catalogo => this.catalogo.set(catalogo),
      error: () => this.erroCatalogo.set(true),
    });
  }

  private opcoesClassificacao(campo: Classificacao) {
    return [...new Set([...this.catalogo()[campo], ...this.selecao()[campo]])]
      .map((nome, id) => ({ id, nome }));
  }

  private idsSelecionados(campo: Classificacao): Set<number> {
    const nomes = new Set(this.selecao()[campo]);
    const opcoes = campo === 'categorias' ? this.categorias() : this.grupos();
    return new Set(opcoes.filter(opcao => nomes.has(opcao.nome)).map(opcao => opcao.id));
  }

  alternarClassificacao(campo: Classificacao, id: number): void {
    this.selecionarClassificacoes(campo, { ids: [id], marcar: !this.idsSelecionados(campo).has(id) });
  }

  selecionarClassificacoes(campo: Classificacao, { ids, marcar }: SelecaoEmLote): void {
    const opcoes = campo === 'categorias' ? this.categorias() : this.grupos();
    const nomes = new Set(this.selecao()[campo]);
    for (const id of ids) {
      const opcao = opcoes[id];
      if (!opcao) continue;
      if (marcar) nomes.add(opcao.nome);
      else nomes.delete(opcao.nome);
    }
    this.selecao.update(atual => ({ ...atual, [campo]: [...nomes] }));
  }

  private filtros(): EstoqueFiltros {
    return {
      ...this.filtrosEmpresa(),
      ...this.filtrosAplicados,
      pagina: this.pagina(),
      limite: this.limite,
      ordenar: 'descricao',
      direcao: 'asc',
    };
  }

  carregar(): void {
    const filtros = this.filtros();
    this.requisicao?.unsubscribe();
    this._rows.set([]);
    this._total.set(0);
    this._resumo.set(null);
    this.carregando.set(true);
    this.erro.set(null);

    this.requisicao = forkJoin({
      pagina: this.api.getEstoque(filtros),
      resumo: this.api.getEstoqueResumo(filtros),
    }).subscribe({
      next: ({ pagina, resumo }) => {
        this._rows.set(pagina.data.map(item => this.mapApiItem(item)));
        this._total.set(pagina.total);
        this._resumo.set(resumo);
        this.carregando.set(false);
      },
      error: err => {
        console.error('Erro ao carregar estoque:', err);
        this.erro.set('Não foi possível carregar o estoque. Tente novamente.');
        this.carregando.set(false);
      },
    });
  }

  private mapApiItem(item: EstoqueApiItem): ItemEstoque {
    return {
      id_empresa: Number(item.id_empresa),
      codigo_empresa: Number(item.id_empresa),
      empresa_nome: item.empresa_nome ?? '',
      codigo_produto: Number(item.codigo_produto),
      produto_descricao: item.produto_descricao ?? '',
      categoria: item.categoria ?? '',
      grupo: item.grupo ?? '',
      data_processamento: item.data_processamento ?? '',
      qtd_estoque: Number(item.qtd_estoque ?? 0),
      qtd_reservada: Number(item.qtd_reservada ?? 0),
      custo_medio: item.custo_medio == null ? null : Number(item.custo_medio),
      valor_estoque_custo: Number(item.valor_estoque_custo ?? 0),
      valor_estoque_venda: Number(item.valor_estoque_venda ?? 0),
      status_estoque: item.status_estoque,
      possui_saldo: Number(item.qtd_estoque ?? 0) > 0,
      ultima_atualizacao: String(item.ultima_atualizacao ?? ''),
    };
  }

  setBusca(valor: string): void { this.busca.set(valor); }
  setStatus(valor: string): void {
    this.status.set((valor || undefined) as EstoqueFiltros['status']);
  }

  aplicarFiltros(): void {
    this.filtrosAplicados = {
      ...this.selecao(),
      busca: this.busca().trim() || undefined,
      status: this.status(),
    };
    this.pagina.set(1);
    this.carregar();
  }

  paginaAnterior(): void {
    if (this.pagina() <= 1) return;
    this.pagina.update(p => p - 1);
    this.carregar();
  }

  proximaPagina(): void {
    if (this.pagina() >= this.paginas()) return;
    this.pagina.update(p => p + 1);
    this.carregar();
  }
}
