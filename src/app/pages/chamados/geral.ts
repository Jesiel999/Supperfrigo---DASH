import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CellClassParams, ColDef } from 'ag-grid-community';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DataTableComponent } from '../../shared/components/data-table/data-table';
import { colTexto } from '../../shared/components/data-table/table-helpers';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card';
import { FiltroOpcao, MultiSelectFilterComponent } from '../../shared/components/multi-select-filter/pessoa_filter';

const FILTROS = [
  { chave: 'responsavel', nome: 'Responsável', icone: '👤' },
  { chave: 'empresa_responsavel', nome: 'Empresa responsável', icone: '🏢' },
  { chave: 'departamento', nome: 'Departamento', icone: '🗂️' },
  { chave: 'solicitante', nome: 'Solicitante', icone: '🙋' },
  { chave: 'empresa_solicitante', nome: 'Empresa solicitante', icone: '🏢' },
  { chave: 'etiqueta1', nome: 'Etiqueta 1', icone: '🏷️' },
] as const;
type Filtro = typeof FILTROS[number]['chave'];

const PRIORIDADES = [
  { id: 1, chave: 'urgente', nome: 'Urgente' },
  { id: 2, chave: 'alto', nome: 'Alto' },
  { id: 3, chave: 'medio', nome: 'Médio' },
  { id: 4, chave: 'baixo', nome: 'Baixo' },
  { id: 5, chave: 'normal', nome: 'Normal' },
] as const;
type Prioridade = typeof PRIORIDADES[number]['chave'];

interface Chamado {
  codigo: number;
  titulo: string | null;
  situacao: number | null;
  departamento: string | null;
  assunto: string | null;
  tipo_demanda: string | null;
  responsavel: string | null;
  empresa_responsavel: string | null;
  solicitante: string | null;
  empresa_solicitante: string | null;
  etiqueta1: Prioridade | null;
  aberto: string | null;
  prazo: string | null;
  fonte_prazo: 'regra' | 'regra_ti' | null;
  atendido: string | null;
  atrasado: boolean;
  primeira_resposta_segundos: number | null;
  resolucao_segundos: number | null;
  sla_horas: number | null;
}

interface DistribuicaoChamados {
  nome: string;
  quantidade: number;
}

interface Painel {
  total: number;
  total_disponivel: number;
  itens: Chamado[];
  opcoes: Record<Exclude<Filtro, 'etiqueta1'>, FiltroOpcao<string | number>[]>;
  indicadores: {
    total_abertos: number;
    pendentes: number;
    atrasados: number;
    media_primeira_resposta_segundos: number | null;
    media_resolucao_segundos: number | null;
    percentual_dentro_prazo: number | null;
    taxa_recorrencia: number | null;
    recorrentes: number;
    media_satisfacao: number | null;
    avaliacoes: number;
    melhorias_abertas: number;
    melhorias_concluidas: number;
    por_tipo: DistribuicaoChamados[];
    por_prioridade: DistribuicaoChamados[];
    por_servico: DistribuicaoChamados[];
  };
}

const DATA = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
});
const PERCENTUAL = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const SITUACOES: Record<number, string> = {
  1: 'Novo', 2: 'Concluído', 3: 'Resolvido', 4: 'Em andamento',
  5: 'Aguardando solicitante', 6: 'Aguardando responsável',
};

function filtrosVazios(): Record<Filtro, Set<string | number>> {
  return {
    responsavel: new Set(), empresa_responsavel: new Set(), departamento: new Set(),
    solicitante: new Set(), empresa_solicitante: new Set(), etiqueta1: new Set(),
  };
}

@Component({
  selector: 'app-chamados-geral',
  imports: [DataTableComponent, KpiCardComponent, MultiSelectFilterComponent],
  templateUrl: './geral.html',
  styleUrl: './geral.scss',
})
export class ChamadosGeralComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly buscaAlterada = new Subject<string>();
  private consulta?: Subscription;
  private periodo = { inicio: '', fim: '' };
  private busca = '';
  private filtrosColunas = '';
  private readonly tabela = viewChild(DataTableComponent);
  readonly filtros = FILTROS;
  readonly painel = signal<Painel | null>(null);
  readonly carregando = signal(false);
  readonly erro = signal('');
  readonly pagina = signal(1);
  readonly tamanho = 25;
  readonly buscaEmEdicao = signal('');
  readonly selecionados = signal(filtrosVazios());
  inicio = '';
  fim = '';

  readonly distribuicoes = computed(() => {
    const indicadores = this.painel()?.indicadores;
    return [
      { titulo: 'Chamados por tipo', itens: indicadores?.por_tipo ?? [] },
      { titulo: 'Chamados por prioridade', itens: indicadores?.por_prioridade ?? [] },
      { titulo: 'Chamados por serviço', itens: indicadores?.por_servico ?? [] },
    ].map(grupo => ({ ...grupo, total: grupo.itens.reduce((total, item) => total + item.quantidade, 0) }));
  });

  readonly ajuda = [
    { icone: '📥', titulo: 'Volume e pendências',
      descricao: 'O período seleciona os chamados pela data de abertura. Pendentes são os chamados novos, em andamento ou aguardando atendimento ou retorno.' },
    { icone: '🏷️', titulo: 'Tipo, prioridade e serviço',
      descricao: 'O serviço usa o assunto cadastrado no Sults. No ranking de serviços, os dez mais demandados aparecem individualmente.' },
    { icone: '⏱️', titulo: 'Primeira resposta e resolução',
      descricao: 'As médias usam o tempo corrido entre a abertura e a primeira resposta ou resolução registrada. Quando falta a data de resolução, usa-se a data de conclusão.' },
    { icone: '✅', titulo: 'Cumprimento de SLA',
      descricao: 'Considera os chamados resolvidos ou concluídos com prazo calculado. O prazo parte da abertura e usa assunto e prioridade, ou tipo de solicitação e prioridade na TI. A jornada é de segunda a sexta das 08h às 12h e das 13h30 às 18h, e aos sábados das 08h às 12h.' },
    { icone: '⚠️', titulo: 'Chamados atrasados',
      descricao: 'Inclui chamados pendentes com prazo vencido e chamados atendidos após o prazo. Sem uma regra aplicável, o chamado fica sem prazo de resolução no painel.' },
    { icone: '🔁', titulo: 'Taxa de recorrência',
      descricao: 'Mede as ocorrências após a primeira para a mesma unidade, departamento e serviço entre os chamados identificados no recorte. Indica possíveis repetições por categoria.' },
    { icone: '⭐', titulo: 'Satisfação dos usuários',
      descricao: 'Média das notas efetivamente registradas no Sults. Chamados sem avaliação ficam fora da média.' },
    { icone: '🛠️', titulo: 'Melhorias abertas e concluídas',
      descricao: 'Conta os chamados identificados como Melhoria no período de abertura e informa quantos deles já estão concluídos.' },
  ];

  readonly colunas: ColDef<Chamado>[] = [
    colTexto<Chamado>('codigo', 'Código', { width: 126 }),
    colTexto<Chamado>('titulo', 'Chamado', { minWidth: 250, flex: 1, tooltipField: 'titulo' }),
    this.colunaFormatada('aberto', 'Aberto em', 146, valor => this.data(valor)),
    colTexto<Chamado>('departamento', 'Departamento', { minWidth: 145 }),
    colTexto<Chamado>('assunto', 'Assunto', { minWidth: 160 }),
    colTexto<Chamado>('tipo_demanda', 'Tipo de demanda', { minWidth: 160 }),
    colTexto<Chamado>('solicitante', 'Solicitante', { minWidth: 138 }),
    colTexto<Chamado>('empresa_solicitante', 'Empresa solicitante', { minWidth: 166 }),
    colTexto<Chamado>('responsavel', 'Responsável', { minWidth: 138 }),
    colTexto<Chamado>('empresa_responsavel', 'Empresa responsável', { minWidth: 175 }),
    this.colunaFormatada('etiqueta1', 'Etiqueta 1', 112,
      valor => PRIORIDADES.find(prioridade => prioridade.chave === valor)?.nome ?? '—'),
    this.colunaFormatada('primeira_resposta_segundos', 'Primeira resposta', 158, valor => this.duracao(valor)),
    this.colunaFormatada('resolucao_segundos', 'Tempo de resolução', 168, valor => this.duracao(valor)),
    this.colunaFormatada('sla_horas', 'SLA de resolução', 164,
      valor => this.duracao(valor === null || valor === undefined ? null : valor * 3600)),
    this.colunaFormatada('prazo', 'Vencimento do SLA', 169, valor => this.data(valor)),
    this.colunaFormatada('fonte_prazo', 'Origem do prazo', 142,
      valor => valor === 'regra_ti' ? 'Tipo e prioridade (TI)' : valor === 'regra' ? 'Assunto e prioridade' : '—'),
    this.colunaFormatada('situacao', 'Situação', 168, valor => valor ? SITUACOES[valor] ?? '—' : '—'),
    this.colunaFormatada('atendido', 'Atendido em', 146, valor => this.data(valor)),
    {
      ...this.colunaFormatada('atrasado', 'Atraso', 106, valor => valor ? 'Atrasado' : '—'),
      cellStyle: (p: CellClassParams<Chamado>) => p.value ? { color: 'var(--accent)', fontWeight: '600' } : null,
    },
  ].map(coluna => ({ ...coluna, filter: 'agTextColumnFilter', sortable: false }));

  private colunaFormatada<K extends keyof Chamado>(
    campo: K, titulo: string, width: number, formatar: (valor: Chamado[K]) => string,
  ): ColDef<Chamado> {
    return colTexto<Chamado>(campo, titulo, {
      width,
      valueFormatter: p => formatar(p.value),
      filterValueGetter: p => {
        if (!p.data) return null;
        const valor = formatar(p.data[campo]);
        return valor === '—' ? null : valor;
      },
    });
  }

  ngOnInit() {
    this.buscaAlterada.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(busca => {
      if (busca === this.busca) return;
      this.busca = busca;
      this.carregar(1);
    });
    this.carregar(1);
  }

  opcoes(campo: Filtro): FiltroOpcao<string | number>[] {
    return campo === 'etiqueta1' ? opcoesPrioridade : this.painel()?.opcoes[campo] ?? [];
  }

  alternar(campo: Filtro, id: string | number) {
    const ids = new Set(this.selecionados()[campo]);
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    this.definirSelecao(campo, ids);
  }

  alternarTodas(campo: Filtro) {
    const opcoes = this.opcoes(campo);
    const selecionados = this.selecionados()[campo];
    const todas = opcoes.every(opcao => selecionados.has(opcao.id));
    this.definirSelecao(campo, new Set(todas ? [] : opcoes.map(opcao => opcao.id)));
  }

  private definirSelecao(campo: Filtro, ids: Set<string | number>) {
    this.selecionados.update(filtros => ({ ...filtros, [campo]: ids }));
    this.carregar(1);
  }

  aplicarPeriodo() {
    if (this.inicio && this.fim && this.inicio > this.fim) {
      this.erro.set('A data inicial deve ser anterior ou igual à data final.');
      return;
    }
    this.periodo = { inicio: this.inicio, fim: this.fim };
    this.carregar(1);
  }

  buscar(valor: string) {
    this.buscaEmEdicao.set(valor);
    this.buscaAlterada.next(valor.trim());
  }

  filtrarColunas(filtros: Record<string, unknown>) {
    const serializado = Object.keys(filtros).length ? JSON.stringify(filtros) : '';
    if (this.filtrosColunas === serializado) return;
    this.filtrosColunas = serializado;
    this.carregar(1);
  }

  limpar() {
    this.filtrosColunas = '';
    this.tabela()?.limparFiltrosColunas();
    this.inicio = '';
    this.fim = '';
    this.periodo = { inicio: '', fim: '' };
    this.selecionados.set(filtrosVazios());
    this.busca = '';
    this.buscaEmEdicao.set('');
    this.buscaAlterada.next('');
    this.carregar(1);
  }

  carregar(pagina: number) {
    this.consulta?.unsubscribe();
    this.erro.set('');
    this.carregando.set(true);
    let params = new HttpParams().set('pagina', pagina).set('tamanho', this.tamanho);
    for (const { chave } of FILTROS) {
      for (const id of this.selecionados()[chave]) {
        const valor = chave === 'etiqueta1' ? PRIORIDADES.find(prioridade => prioridade.id === id)?.chave : id;
        if (valor !== undefined) params = params.append(chave, valor);
      }
    }
    for (const [campo, valor] of Object.entries({ ...this.periodo, busca: this.busca, filtros_tabela: this.filtrosColunas })) {
      if (valor) params = params.set(campo, valor);
    }
    this.consulta = this.http.get<Painel>(`${environment.apiUrl}/api/chamados/geral`, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: painel => {
          this.painel.set(painel);
          this.pagina.set(pagina);
          this.carregando.set(false);
        },
        error: erro => {
          this.erro.set(typeof erro.error?.detail === 'string'
            ? erro.error.detail : 'Não foi possível carregar os chamados.');
          this.carregando.set(false);
        },
      });
  }

  data(valor: string | null): string {
    return valor ? DATA.format(new Date(valor)) : '—';
  }

  duracao(segundos: number | null): string {
    if (segundos == null) return '—';
    if (segundos < 60) return segundos > 0 ? 'Menos de 1 min' : '0 min';
    const minutos = Math.round(segundos / 60);
    const horas = Math.floor(minutos / 60);
    return horas ? `${horas} h ${minutos % 60} min` : `${minutos} min`;
  }

  percentual(valor: number | null): string {
    return valor == null ? '—' : `${PERCENTUAL.format(valor)}%`;
  }

  nota(valor: number | null): string {
    return valor == null ? '—' : PERCENTUAL.format(valor);
  }

  fimDaPagina(total: number): number {
    return Math.min(this.pagina() * this.tamanho, total);
  }
}

const opcoesPrioridade: FiltroOpcao[] = PRIORIDADES.map(({ id, nome }) => ({ id, nome }));
