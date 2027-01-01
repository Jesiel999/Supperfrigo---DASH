import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DashboardHelpComponent } from '../../shared/components/dashboard-help/dashboard-help';
import { DonutChartComponent } from '../../shared/components/donut-chart/donut-chart';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card';
import { LineChartComponent } from '../../shared/components/line-chart/line-chart';
import { SerieLinha } from '../../shared/models/graficos.models';
import { PessoasApi, erroGp } from './base';
import { AuthService } from '../../auth/services/auth.service';

type Eixo = 'empresa' | 'departamento' | 'categoria';
type Campo = Eixo | 'unidade' | 'centro_custo';
type Medida = 'total' | 'pessoas' | 'media' | 'clt' | 'proventos' | 'encargos' | 'beneficios' | 'outros' | 'extras';
type Visao = 'colaboradores' | 'rubricas' | 'conferencia';
type Filtros = Record<Campo | 'colaborador' | 'tipo' | 'inicio' | 'fim', string>;
type Opcoes = Record<Campo, string[]> & {
  competencias: { mes: string; tipos: string[] }[];
  individual: boolean; colaboradores?: { chave: string; nome: string }[];
};
type Valores = Record<Medida, number | null> & {
  total: number; projetado: number | null; repeticoes: number; valor_repetido: number | null; sem_codigo: number; sem_depto: number; meses: number;
};
type Mudanca = { diferenca: number | null; percentual: number | null };
type Contribuicao = Mudanca & { nome: string; atual: number; anterior: number };
type Periodo = 'mes' | 'mes_anterior' | 'ano_anterior' | 'periodo' | 'anterior' | 'ytd' | 'ytd_anterior';
interface Painel {
  periodos: Partial<Record<Periodo, Valores>>;
  intervalos: Record<Periodo, [string, string]>;
  comparacoes: Record<'periodo' | 'mensal' | 'previa' | 'anual' | 'ytd', Record<Medida, Mudanca>>;
  evolucao: { mes: string; valores: Valores | null }[];
  rankings: Record<Eixo, { nome: string; total: number; media: number; pessoas: number; participacao: number | null; extras: number | null }[]>;
  mudancas: Record<Eixo, Contribuicao[]>;
  minimo: number;
}
interface Item {
  nome: string; empresa: string; departamento: string; cargo: string; chave: string; salario: number | null;
  salario_base: number | null; variavel: number; encargos: number; beneficios: number; extras: number; total: number;
  rubrica: string; categoria: string; competencia: string; tipo: string; lancamentos: number;
  execucao_id: number; linha: number; repeticao_de: number;
}
interface Lista { itens: Item[]; quantidade: number; pagina: number }
interface Consulta { titulo: string; visao: Visao; filtros: Partial<Filtros> & { grupo?: string }; pagina: number }
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percentual = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cores = ['accent', 'info', 'chart-teal', 'chart-orange', 'chart-pink', 'chart-indigo',
  'chart-lime', 'chart-magenta', 'neg', 'pos', 'purple'];
const inicial = (): Filtros => ({ tipo: 'Realizado', empresa: '', departamento: '', colaborador: '',
  categoria: '', unidade: '', centro_custo: '', inicio: '', fim: '' });

@Component({
  selector: 'app-folha', templateUrl: './folha.html', styleUrl: './folha.scss',
  imports: [FormsModule, DashboardHelpComponent, KpiCardComponent, LineChartComponent, DonutChartComponent],
})
export class FolhaComponent {
  private readonly api = inject(PessoasApi);
  private readonly auth = inject(AuthService);
  readonly restrito = computed(() => !!this.auth.usuario()?.empresas?.length);
  readonly maisFiltros = signal(false);
  private readonly destroy = inject(DestroyRef);
  private readonly modal = viewChild.required<ElementRef<HTMLDialogElement>>('modal');
  private requisicao?: Subscription;
  private listagem?: Subscription;
  readonly opcoes = signal<Opcoes | null>(null);
  readonly painel = signal<Painel | null>(null);
  readonly erro = signal('');
  readonly erroLista = signal('');
  readonly lista = signal<Lista | null>(null);
  readonly modo = signal<'custos' | 'quadro' | 'media' | 'extras'>('custos');
  readonly historico: Filtros[] = [];
  readonly pilha: Consulta[] = [];
  filtros = inicial();
  consulta: Consulta = { titulo: '', visao: 'rubricas', filtros: {}, pagina: 1 };
  readonly limite = 12;
  readonly campos = [
    ['empresa', 'Empresa'], ['departamento', 'Departamento'], ['unidade', 'Unidade'],
    ['centro_custo', 'Centro de custo'], ['categoria', 'Categoria da rubrica'],
  ] as const;
  readonly eixos = [['empresa', 'Empresas'], ['departamento', 'Departamentos'], ['categoria', 'Categorias']] as const;
  readonly comparativos = [
    ['mensal', 'Mês anterior', 'mes', 'mes_anterior'],
    ['anual', 'Mesmo mês do ano anterior', 'mes', 'ano_anterior'],
    ['ytd', 'Acumulado do ano', 'ytd', 'ytd_anterior'],
    ['periodo', 'Intervalo anterior de igual duração', 'periodo', 'anterior'],
  ] as const;
  readonly indicadores = [
    ['total', 'Custo da folha', '💰', 'warning', 'Proventos, encargos, benefícios, serviços PJ e diárias.'],
    ['proventos', 'Proventos', '🧾', 'info', 'Valores brutos, incluindo variáveis, horas extras, férias, 13º e TRCT bruto.'],
    ['encargos', 'Encargos patronais', '🏢', 'success', 'FGTS e guias rescisórias com multa identificadas na origem.'],
    ['beneficios', 'Benefícios', '💳', 'info', 'Vale-alimentação e vale-transporte.'],
    ['pessoas', 'Colaboradores', '👥', 'info', 'Nomes distintos com lançamento, incluindo prestadores. O quadro CLT usa a rubrica Salário CLT.'],
    ['media', 'Custo médio', '👤', 'success', 'Custo da competência dividido pelas pessoas com lançamento no recorte.'],
    ['extras', 'Horas extras', '⏰', 'warning', 'Valor em folha com DSR. A quantidade de horas e a parcela contida nas variáveis não estão discriminadas.'],
  ] as const;
  readonly ajuda = [...this.indicadores.map(([, titulo,,, descricao]) => ({ titulo, descricao })),
    { titulo: 'Variação mensal', descricao: 'Diferença sobre o valor do mês anterior. Sem base ou com base zero, a taxa fica indisponível.' },
    { titulo: 'Departamento', descricao: 'Área corporativa, departamento do contrato ou setor de referência da composição salarial. Serviços sem correspondência ficam sem classificação.' },
    { titulo: 'Cenários', descricao: 'O tipo vem de cada lançamento. Projeções são estimativas. Não há provisões contábeis nem descontos discriminados na Fato.' }];
  readonly faixas = computed(() => (this.painel()?.rankings.categoria ?? []).map((x, i) => ({
    label: x.nome, percentual: Number((x.participacao ?? 0).toFixed(2)), cor: 'var(--' + cores[i % cores.length] + ')',
  })));
  readonly series = computed<SerieLinha[]>(() => {
    const definicoes: Record<string, [Medida, string][]> = {
      custos: [['total', 'Custo total'], ['proventos', 'Proventos'], ['encargos', 'Encargos'], ['beneficios', 'Benefícios']],
      quadro: [['pessoas', 'Pessoas com custo'], ['clt', 'Com salário CLT']],
      media: [['media', 'Custo médio']], extras: [['extras', 'Horas extras com DSR']],
    };
    return definicoes[this.modo()].map(([id, label], i) => ({
      id, label, cor: 'var(--' + cores[i] + ')', formatador: this.modo() === 'quadro' ? 'number' : 'currency',
      pontos: (this.painel()?.evolucao ?? []).map(p => ({ data: this.mes(p.mes), valor: p.valores?.[id] ?? null })),
    }));
  });
  readonly brl = (v?: number | null) => v == null ? '—' : moeda.format(v);
  readonly pct = (v?: number | null) => v == null ? '—' : percentual.format(v) + '%';
  readonly delta = (v?: number | null) => v == null ? 'Sem base' : (v > 0 ? '▲ ' : v < 0 ? '▼ ' : '') + this.pct(v);
  readonly mes = (s: string) => s.slice(5, 7) + '/' + s.slice(0, 4);
  readonly intervalo = ([a, b]: [string, string]) => a === b ? this.mes(a) : this.mes(a) + ' – ' + this.mes(b);
  readonly destaques = (linhas: Contribuicao[]) => [linhas.find(x => (x.diferenca ?? 0) > 0),
    linhas.find(x => (x.diferenca ?? 0) < 0)].filter(x => x !== undefined);

  constructor() { this.iniciar(); }

  iniciar() {
    this.erro.set('');
    this.api.get<Opcoes>('/folha/filtros').pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: o => { this.opcoes.set(o); this.limpar(); }, error: e => this.erro.set(erroGp(e)),
    });
  }

  limpar() {
    const meses = this.opcoes()!.competencias;
    this.historico.length = 0;
    const fim = meses.filter(x => x.tipos.length === 1 && x.tipos[0] === 'Realizado').at(-1) ?? meses.at(-1);
    if (!fim) return;
    this.filtros = { ...inicial(), inicio: fim.mes.slice(0, 4) + '-01', fim: fim.mes,
      tipo: fim.tipos.includes('Realizado') ? 'Realizado' : 'Projetado' };
    this.modo.set('custos');
    this.carregar();
  }

  get mistos() {
    return this.opcoes()!.competencias.filter(x => x.tipos.length > 1 && x.mes.slice(0,4) === this.filtros.fim.slice(0,4));
  }

  get ativos() {
    return [...this.campos.map(([k]) => this.filtros[k]), this.filtros.colaborador].filter(Boolean).length;
  }

  alterar(novos: Partial<Filtros>) {
    this.historico.push(this.filtros);
    this.filtros = { ...this.filtros, ...novos };
    this.carregar();
  }

  filtrar(campo: Campo, valor: string) { this.alterar({ [campo]: valor }); }

  pessoa(item: Item) {
    this.abrir(item.nome, 'rubricas', { ...this.consulta.filtros, colaborador: item.chave });
  }

  limparDetalhe() {
    this.listagem?.unsubscribe();
    this.lista.set(null);
    this.pilha.length = 0;
  }

  voltar() {
    this.filtros = this.historico.pop()!;
    this.carregar();
  }

  private parametros(extra: Consulta['filtros'] = {}) {
    return Object.fromEntries(Object.entries({ ...this.filtros, ...extra }).filter(([, v]) => !!v));
  }

  carregar() {
    this.requisicao?.unsubscribe();
    this.erro.set('');
    this.painel.set(null);
    const { inicio, fim } = this.filtros;
    if (!inicio || !fim || inicio > fim) { this.erro.set('Selecione um intervalo válido.'); return; }
    this.requisicao = this.api.get<Painel>('/folha/painel', this.parametros()).pipe(takeUntilDestroyed(this.destroy))
      .subscribe({ next: dados => this.painel.set(dados), error: e => this.erro.set(erroGp(e)) });
  }

  ponto(i: number | null) {
    const m = i == null ? null : this.painel()?.evolucao[i]?.mes;
    if (m) this.abrir('Rubricas de ' + this.mes(m), 'rubricas', { inicio: m, fim: m });
  }

  indicador(k: Medida, titulo: string) {
    const extra: Consulta['filtros'] = { inicio: this.filtros.fim };
    if (['proventos', 'encargos', 'beneficios'].includes(k)) extra.grupo = k;
    if (k === 'extras') extra.categoria = 'Horas extras';
    this.abrir(titulo, k === 'pessoas' && this.opcoes()?.individual ? 'colaboradores' : 'rubricas', extra);
  }

  abrir(titulo: string, visao: Visao = 'rubricas', filtros: Consulta['filtros'] = {}) {
    const modal = this.modal().nativeElement;
    if (modal.open) this.pilha.push(this.consulta);
    else { this.pilha.length = 0; modal.showModal(); }
    this.consulta = { titulo, visao, filtros, pagina: 1 };
    this.paginar(1);
  }

  anterior() {
    this.consulta = this.pilha.pop()!;
    this.paginar(this.consulta.pagina);
  }

  paginar(pagina: number) {
    this.consulta.pagina = pagina;
    this.listagem?.unsubscribe();
    this.lista.set(null);
    this.erroLista.set('');
    this.listagem = this.api.get<Lista>('/folha/detalhes', { ...this.parametros(this.consulta.filtros),
      visao: this.consulta.visao, limite: this.limite, pagina }).pipe(takeUntilDestroyed(this.destroy))
      .subscribe({ next: dados => this.lista.set(dados), error: e => this.erroLista.set(erroGp(e)) });
  }
}
