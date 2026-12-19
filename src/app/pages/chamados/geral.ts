import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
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
  { chave: 'situacao', nome: 'Situação', icone: '📋' },
] as const;

interface ReconhecimentoDeVoz {
  lang: string;
  continuous: boolean;
  onresult: ((evento: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface AberturaChamado {
  protocolo_coruja: number;
  status: 'pendente' | 'enviando' | 'enviado' | 'rejeitado' | 'incerto';
  codigo_sults: string | null;
}

interface OpcaoAbertura {
  id: number;
  nome: string | null;
}

interface OpcoesAbertura {
  departamentos: OpcaoAbertura[];
  assuntos: (OpcaoAbertura & { departamento: number })[];
  solicitantes: OpcaoAbertura[];
  responsaveis: (OpcaoAbertura & { departamento: number })[];
  padrao: { departamento: number | null; assunto: number; solicitante: number; responsavel: number | null };
}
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
  opcoes: Record<Exclude<Filtro, 'etiqueta1' | 'situacao'>, FiltroOpcao<string | number>[]>;
  indicadores: {
    total_abertos?: number;
    pendentes?: number;
    atrasados: number;
    media_primeira_resposta_segundos: number | null;
    media_resolucao_segundos?: number | null;
    percentual_dentro_prazo: number | null;
    com_prazo?: number;
    atendidos_com_prazo?: number;
    por_tipo?: DistribuicaoChamados[];
    por_prioridade?: DistribuicaoChamados[];
    por_servico?: DistribuicaoChamados[];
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
const ORDEM_ALFABETICA = new Intl.Collator('pt-BR', { sensitivity: 'base' });

function filtrosVazios(): Record<Filtro, Set<string | number>> {
  return {
    responsavel: new Set(), empresa_responsavel: new Set(), departamento: new Set(),
    solicitante: new Set(), empresa_solicitante: new Set(), etiqueta1: new Set(), situacao: new Set(),
  };
}

@Component({
  selector: 'app-chamados-geral',
  imports: [FormsModule, DataTableComponent, KpiCardComponent, MultiSelectFilterComponent],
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
<<<<<<< HEAD
  private ordem: { campo: string; direcao: 'asc' | 'desc' } | undefined;
  private readonly opcoesSituacao = Object.entries(SITUACOES)
=======
  private ordemSituacao: 'asc' | 'desc' | '' = '';
  situacaoTabela: number | null = null;
  readonly situacoesTabela = Object.entries(SITUACOES)
>>>>>>> 36d5488dbd1a19183d111cd37efbd106ed97ec4a
    .map(([id, nome]) => ({ id: Number(id), nome }))
    .sort((a, b) => ORDEM_ALFABETICA.compare(a.nome, b.nome));
  private readonly tabela = viewChild(DataTableComponent);
  readonly filtros = FILTROS;
  readonly painel = signal<Painel | null>(null);
  readonly carregando = signal(false);
  readonly erro = signal('');
  readonly gravandoVoz = signal(false);
  readonly enviandoChamado = signal(false);
  readonly erroAbertura = signal('');
  readonly abertura = signal<AberturaChamado | null>(null);
  readonly mensagemChamado = signal('');
  readonly opcoesAbertura = signal<OpcoesAbertura | null>(null);
  readonly carregandoOpcoes = signal(false);
  readonly departamentoChamado = signal<number | null>(null);
  readonly assuntosChamado = computed(() =>
    this.opcoesAbertura()?.assuntos.filter(item => item.departamento === this.departamentoChamado()) ?? [],
  );
  readonly responsaveisChamado = computed(() =>
    this.opcoesAbertura()?.responsaveis.filter(item => item.departamento === this.departamentoChamado()) ?? [],
  );
  assuntoChamado: number | null = null;
  solicitanteChamado: number | null = null;
  responsavelChamado: number | null = null;
  tituloChamado = '';
  private referenciaChamado = '';
  private voz?: ReconhecimentoDeVoz;

  prepararChamado(dialogo: HTMLDialogElement): void {
    if (!this.referenciaChamado) this.referenciaChamado = crypto.randomUUID();
    if (!this.abertura() && !this.opcoesAbertura() && !this.carregandoOpcoes()) this.carregarOpcoesAbertura();
    dialogo.showModal();
  }

  carregarOpcoesAbertura(): void {
    this.carregandoOpcoes.set(true);
    this.erroAbertura.set('');
    this.http.get<OpcoesAbertura>(`${environment.apiUrl}/api/chamados/abertura/audio/opcoes`)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: opcoes => {
          this.opcoesAbertura.set(opcoes);
          this.aplicarPadraoAbertura();
          this.carregandoOpcoes.set(false);
        },
        error: erro => {
          this.erroAbertura.set(typeof erro.error?.detail === 'string'
            ? erro.error.detail : 'Não foi possível carregar os dados importados do Sults.');
          this.carregandoOpcoes.set(false);
        },
      });
  }

  private aplicarPadraoAbertura(): void {
    const opcoes = this.opcoesAbertura();
    if (!opcoes) return;
    const padrao = opcoes.padrao;
    this.departamentoChamado.set(opcoes.departamentos.some(item => item.id === padrao.departamento)
      ? padrao.departamento : null);
    this.assuntoChamado = this.assuntosChamado().some(item => item.id === padrao.assunto) ? padrao.assunto : null;
    this.solicitanteChamado = opcoes.solicitantes.some(item => item.id === padrao.solicitante) ? padrao.solicitante : null;
    this.responsavelChamado = this.responsaveisChamado().some(item => item.id === padrao.responsavel)
      ? padrao.responsavel : null;
  }

  escolherDepartamento(valor: number | null): void {
    this.departamentoChamado.set(valor);
    this.assuntoChamado = null;
    this.responsavelChamado = null;
  }

  novoChamado(): void {
    this.referenciaChamado = crypto.randomUUID();
    this.tituloChamado = '';
    this.mensagemChamado.set('');
    this.abertura.set(null);
    this.erroAbertura.set('');
    this.aplicarPadraoAbertura();
  }

  ditarChamado(): void {
    if (this.gravandoVoz()) {
      this.voz?.stop();
      return;
    }
    const navegador = window as Window & {
      SpeechRecognition?: new () => ReconhecimentoDeVoz;
      webkitSpeechRecognition?: new () => ReconhecimentoDeVoz;
    };
    const Reconhecimento = navegador.SpeechRecognition ?? navegador.webkitSpeechRecognition;
    this.erroAbertura.set('');
    if (!Reconhecimento) {
      this.erroAbertura.set('Este navegador não oferece ditado. Digite o relato no campo de descrição.');
      return;
    }
    const voz = new Reconhecimento();
    this.voz = voz;
    voz.lang = 'pt-BR';
    voz.continuous = true;
    voz.onresult = evento => {
      const trecho = Array.from(evento.results).slice(evento.resultIndex)
        .map(resultado => resultado[0].transcript.trim()).filter(Boolean).join(' ');
      if (trecho) this.mensagemChamado.update(texto => [texto.trim(), trecho].filter(Boolean).join(' ').slice(0, 6000));
    };
    voz.onerror = () => this.erroAbertura.set('Não foi possível transcrever. Confira a permissão do microfone ou digite o relato.');
    voz.onend = () => this.gravandoVoz.set(false);
    try {
      voz.start();
      this.gravandoVoz.set(true);
    } catch {
      this.erroAbertura.set('Não foi possível iniciar o microfone.');
    }
  }

  pararDitado(): void {
    this.voz?.abort();
    this.gravandoVoz.set(false);
  }

  enviarChamado(): void {
    if (this.enviandoChamado() || this.abertura() || this.gravandoVoz()) return;
    const titulo = this.tituloChamado.trim();
    const mensagem = this.mensagemChamado().trim();
    if (titulo.length < 3 || mensagem.length < 3) {
      this.erroAbertura.set('Informe o título e revise a descrição antes de enviar.');
      return;
    }
    if (!this.departamentoChamado() || !this.assuntoChamado || !this.solicitanteChamado) {
      this.erroAbertura.set('Selecione departamento, assunto e solicitante.');
      return;
    }
    this.erroAbertura.set('');
    this.enviandoChamado.set(true);
    this.http.post<AberturaChamado>(`${environment.apiUrl}/api/chamados/abertura/audio`, {
      referencia: this.referenciaChamado, titulo, mensagem, departamento: this.departamentoChamado(),
      assunto: this.assuntoChamado, solicitante: this.solicitanteChamado, responsavel: this.responsavelChamado,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: item => {
        this.abertura.set(item);
        this.enviandoChamado.set(false);
      },
      error: erro => {
        this.erroAbertura.set(typeof erro.error?.detail === 'string' ? erro.error.detail : 'Não foi possível registrar o chamado. Tente novamente.');
        this.enviandoChamado.set(false);
      },
    });
  }

  consultarChamado(): void {
    if (this.enviandoChamado()) return;
    this.enviandoChamado.set(true);
    this.erroAbertura.set('');
    this.http.get<AberturaChamado>(`${environment.apiUrl}/api/chamados/abertura/audio/${this.referenciaChamado}`)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: item => { this.abertura.set(item); this.enviandoChamado.set(false); },
        error: () => {
          this.erroAbertura.set('Não foi possível consultar o envio.');
          this.enviandoChamado.set(false);
        },
      });
  }
  readonly pagina = signal(1);
  readonly tamanho = 25;
  readonly buscaEmEdicao = signal('');
  readonly selecionados = signal(filtrosVazios());
  inicio = '';
  fim = '';

  readonly indicadoresIncompletos = computed(() => {
    const indicadores = this.painel()?.indicadores;
    return !!indicadores && (
      indicadores.total_abertos == null || indicadores.pendentes == null ||
      indicadores.media_resolucao_segundos === undefined ||
      !indicadores.por_tipo || !indicadores.por_prioridade || !indicadores.por_servico
    );
  });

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
      descricao: 'O serviço usa o assunto cadastrado no Sults. Padrão é o rótulo para o tipo STANDARD que o Sults informa. A prioridade e o prazo são exibidos em campos próprios.' },
    { icone: '⏱️', titulo: 'Primeira resposta e resolução',
      descricao: 'A primeira resposta mede da abertura até a primeira resposta registrada. A resolução mede da abertura até a data em que o chamado foi resolvido. Chamados sem data de resolução ficam fora dessa média.' },
    { icone: '✅', titulo: 'Cumprimento de SLA',
      descricao: 'Considera os chamados resolvidos ou concluídos com prazo calculado. O prazo parte da abertura e usa assunto e prioridade, ou tipo de solicitação e prioridade na TI. A jornada é de segunda a sexta das 08h às 12h e das 13h30 às 18h, e aos sábados das 08h às 12h.' },
    { icone: '⚠️', titulo: 'Chamados atrasados',
      descricao: 'Conta chamados ainda em aberto com prazo vencido. Chamados resolvidos e concluídos entram na apuração de cumprimento de SLA quando têm prazo e data de atendimento.' },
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
    {
      ...this.colunaFormatada('situacao', 'Situação', 168, valor => valor ? SITUACOES[valor] ?? '—' : '—'),
      comparator: (a: number | null, b: number | null, _noA: IRowNode<Chamado>, _noB: IRowNode<Chamado>,
        decrescente: boolean) => {
        const nomeA = a === null ? undefined : SITUACOES[a];
        const nomeB = b === null ? undefined : SITUACOES[b];
        if (!nomeA || !nomeB) return (Number(!nomeA) - Number(!nomeB)) * (decrescente ? -1 : 1);
        return ORDEM_ALFABETICA.compare(nomeA, nomeB);
      },
    },
    this.colunaFormatada('atendido', 'Atendido em', 146, valor => this.data(valor)),
    {
      ...this.colunaFormatada('atrasado', 'Atraso', 106, valor => valor ? 'Atrasado' : '—'),
      cellStyle: (p: CellClassParams<Chamado>) => p.value ? { color: 'var(--accent)', fontWeight: '600' } : null,
    },
<<<<<<< HEAD
  ].map(coluna => ({ ...coluna, filter: 'agTextColumnFilter', sortable: true }));
=======
  ].map(coluna => ({ ...coluna, filter: 'agTextColumnFilter', sortable: coluna.field === 'situacao' }));
>>>>>>> 36d5488dbd1a19183d111cd37efbd106ed97ec4a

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
    if (campo === 'etiqueta1') return opcoesPrioridade;
    if (campo === 'situacao') return this.opcoesSituacao;
    return this.painel()?.opcoes[campo] ?? [];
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

<<<<<<< HEAD
  ordenarTabela(ordenacao: { campo: string; direcao: 'asc' | 'desc' }[] | Event): void {
    if (ordenacao instanceof Event) return;
    const ordem = ordenacao[0];
    if (ordem?.campo === this.ordem?.campo && ordem?.direcao === this.ordem?.direcao) return;
    this.ordem = ordem;
=======
  filtrarSituacao(situacao: number | null): void {
    if (situacao === this.situacaoTabela) return;
    this.situacaoTabela = situacao;
    this.carregar(1);
  }

  ordenarTabela(ordenacao: { campo: string; direcao: 'asc' | 'desc' }[]): void {
    const ordem = ordenacao.find(coluna => coluna.campo === 'situacao')?.direcao ?? '';
    if (ordem === this.ordemSituacao) return;
    this.ordemSituacao = ordem;
>>>>>>> 36d5488dbd1a19183d111cd37efbd106ed97ec4a
    this.carregar(1);
  }

  limpar() {
    this.filtrosColunas = '';
    this.situacaoTabela = null;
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
<<<<<<< HEAD
    if (this.ordem) params = params.set('ordenar_por', this.ordem.campo).set('direcao', this.ordem.direcao);
=======
    if (this.situacaoTabela !== null) params = params.set('situacao_tabela', this.situacaoTabela);
    if (this.ordemSituacao) params = params.set('ordem_situacao', this.ordemSituacao);
>>>>>>> 36d5488dbd1a19183d111cd37efbd106ed97ec4a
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

  fimDaPagina(total: number): number {
    return Math.min(this.pagina() * this.tamanho, total);
  }
}

const opcoesPrioridade: FiltroOpcao[] = PRIORIDADES.map(({ id, nome }) => ({ id, nome }));
