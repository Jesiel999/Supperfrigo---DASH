import { Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { AuthService } from '../../auth/services/auth.service';
import { ApiService } from '../../shared/services/api.service';
import { EmpresaFilterService } from '../../shared/services/empresa-filter.service';
import { ExcelExportService } from '../../shared/services/excel-export.service';
import { IconComponent } from '../../shared/components/icon/icon';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card';
import { LineChartComponent } from '../../shared/components/line-chart/line-chart';
import { AREAS_OFICINA, GrupoOficina, OrdemOficina, PaginaOficina, PainelOficina, ParametrosOficina } from '../../shared/models/oficina.models';
import { alertas, colunas, detalhes, formato, linhas, medidas, secoes, situacoes } from './indicadores';

function padrao(): Record<string, string> {
  const partes = new Intl.DateTimeFormat('sv-SE', { timeZone:'America/Sao_Paulo' }).format(new Date());
  const inicio = new Date(partes + 'T00:00:00Z');
  inicio.setUTCDate(inicio.getUTCDate()-29);
  return { inicio: inicio.toISOString().slice(0,10), fim: partes, cliente:'', placa:'', tipo_os:'',
    atendimento:'', nome_consultor:'', situacao:'', numero_os:'' };
}

@Component({
  selector: 'app-oficina',
  imports: [FormsModule, RouterLink, IconComponent, KpiCardComponent, LineChartComponent],
  templateUrl: './oficina.html', styleUrl: './oficina.scss',
})
export class OficinaComponent {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private excel = inject(ExcelExportService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private filtroEmpresa = inject(EmpresaFilterService);
  private rota = toSignal(this.route.paramMap, {requireSync:true});
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private pedidoDetalhe?: Subscription;
  private pedidoCsv?: Subscription;

  readonly area = computed(() => this.rota().get('area') || 'gerencial');
  readonly areas = AREAS_OFICINA;
  readonly atual = computed(() => this.areas.find(a => a[0] === this.area()));
  readonly rotulo = alertas;
  readonly colunas = computed(() => this.area() === 'ordens'
    ? [colunas[0], ['data_hora_fechamento', 'Fechamento'], ...colunas.slice(1)]
    : colunas);
  readonly detalhes = detalhes;
  readonly formato = formato;
  readonly situacoes = situacoes;
  readonly secoes = secoes;
  readonly medidas = medidas;
  readonly prazos = ['atrasadas','proximas','no_prazo','sem_previsao'];
  readonly cards = computed(() => {
    if (this.area() === 'operacional') return ['pendentes','atrasadas','liberacao','horas_atraso'];
    if (this.area() === 'financeiro') return ['faturamento','ticket','pecas','servicos'];
    return ['total','fechadas','faturamento','atrasadas'];
  });
  readonly financeiros = ['ticket','pecas','servicos','descontos','faturamento'];
  readonly rankingCols = computed(() => this.area() === 'empresas'
    ? ['total','abertas','fechadas',...this.financeiros,'horas_fechamento','pct_atrasadas']
    : ['total','fechadas','canceladas','andamento',...this.financeiros,'horas_fechamento']);
  readonly lista = computed(() => ['ordens','operacional'].includes(this.area()));
  readonly painel = signal<PainelOficina | null>(null);
  readonly pagina = signal<PaginaOficina | null>(null);
  readonly detalhe = signal<OrdemOficina | null>(null);
  readonly erro = signal('');
  readonly erroLista = signal('');
  readonly erroDetalhe = signal('');
  readonly erroForm = signal('');
  readonly exportando = signal(false);
  readonly erroCsv = signal(false);
  readonly avancado = signal(false);
  readonly foco = signal<GrupoOficina | null>(null);
  readonly pessoa = signal<GrupoOficina | null>(null);
  readonly alerta = signal('');
  readonly refData = signal('fechamento');
  readonly ordem = signal('data_hora_fechamento');
  readonly direcao = signal('desc');
  readonly numero = signal(1);
  readonly limite = signal(25);
  readonly ordemGrupo = signal('faturamento');
  readonly ascGrupo = signal(false);
  readonly filtro = signal(padrao());
  form = {...this.filtro()};
  private revisao = signal(0);
  readonly resumoFiltros = computed(() => Object.entries(this.filtro()).filter(([k,v]) =>
    !!v && !['inicio','fim'].includes(k)).length);
  readonly parametros = computed(() => {
    this.revisao();
    this.auth.tenantAtual();
    const p: ParametrosOficina = {};
    for (const [k,v] of Object.entries(this.filtro())) if (v) p[k]=v;
    const ids = this.filtroEmpresa.codigosSelecionados();
    if (ids.length) p['id_empresa']=ids;
    else if (!this.filtroEmpresa.todasSelecionadas() && this.filtroEmpresa.empresasVisiveis().length) p['sem_empresas']=true;
    const foco = this.foco();
    if (foco && foco.codigo != null) {
      p['tenant_id']=foco.tenant_id;
      p['empresa']=foco.codigo;
    }
    return p;
  });
  readonly paramsLista = computed(() => {
    const op = this.area()==='operacional';
    const p: ParametrosOficina = {...this.parametros(), pagina:this.numero(), limite:this.limite(),
      referencia:op?'entrada':this.refData(), ordenar_por:this.ordem(), direcao:this.direcao()};
    if (op || this.alerta()) p['alerta']=op?'pendentes':this.alerta();
    const pessoa=this.pessoa();
    if (!op && pessoa) {
      p['tenant_id']=pessoa.tenant_id;
      if (!p['atendimento']) p['atendimento']='os';
      if (pessoa.codigo==null) p['sem_consultor']=true;
      else p['consultor']=pessoa.codigo;
    }
    return p;
  });
  readonly grupos = computed(() => {
    const d=this.painel(), campo=this.ordemGrupo(), dir=this.ascGrupo()?1:-1;
    const grupos=this.area()==='empresas'?d?.empresas:d?.consultores;
    return [...(grupos ?? [])].sort((a,b) => {
      if (a[campo]==null || b[campo]==null) return Number(a[campo]==null)-Number(b[campo]==null);
      return dir*(Number(a[campo])-Number(b[campo])) || this.nome(a).localeCompare(this.nome(b));
    });
  });
  readonly volumes = computed(() => linhas(this.painel()?.serie??[],['total','fechadas']));
  readonly evolucao = computed(() => {
    const d=this.painel();
    return d ? (d.meses.length > 1 ? d.meses : d.serie) : [];
  });
  readonly receita = computed(() => linhas(this.evolucao(),['faturamento'],true));
  readonly mix = computed(() => linhas(this.evolucao(),['pecas','servicos'],true));
  readonly ticket = computed(() => linhas(this.evolucao(),['ticket'],true));
  readonly avisos = computed(() => {
    const d=this.painel();
    if (!d) return [];
    const l=d.limites;
    const regras: Record<string,string>={
      atrasadas:'Pendentes além da previsão', liberacao:'Pendentes com liberação solicitada',
      antigas:'Pendentes há pelo menos '+l['dias_aberta']+' dias', sem_previsao:'Pendentes sem prazo definido',
      desconto_alto:'A partir de '+l['desconto_pct']+'% de peças e serviços', reabertas:'Pela última reabertura',
      canceladas:'Pela data de cancelamento', pendentes:'Alta de pelo menos '+l['crescimento_pct']+'% nas entradas ainda pendentes',
    };
    return Object.entries(regras).filter(([k]) => k!=='pendentes'||d.crescimento)
      .map(([k,regra])=>({k,regra,n:d.alertas[k],nome:k==='pendentes'?'Aumento de pendências':alertas[k]}));
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      const area=params.get('area');
      if (!this.areas.some(a=>a[0]===area)) {
        void this.router.navigateByUrl('/oficina/gerencial',{replaceUrl:true});
        return;
      }
      if (area==='ordens') this.ordenarPorReferencia();
      else this.limparRecorte();
    });
    effect(limpar => {
      const area=this.area(), filtros=this.parametros();
      this.painel.set(null);
      this.erro.set('');
      if (area==='ordens') return;
      const pedido = this.api.getPainelOficina({...filtros, incluir_grupos:['financeiro','empresas','consultores'].includes(area)})
        .subscribe({next:d=>this.painel.set(d),error:e=>this.erro.set(this.mensagem(e))});
      limpar(() => pedido.unsubscribe());
    });
    effect((limpar) => {
      this.parametros();
      this.area();
      const modal = this.dialog().nativeElement;
      if (modal.open) modal.close();
      this.detalhe.set(null);
      this.numero.set(1);
      this.pedidoCsv?.unsubscribe();
      this.exportando.set(false);
      limpar(()=>{ this.pedidoDetalhe?.unsubscribe(); this.pedidoCsv?.unsubscribe(); });
    });
    effect(limpar => {
      this.pagina.set(null);
      this.erroLista.set('');
      if (!this.lista()) return;
      const pedido=this.api.getOrdensOficina(this.paramsLista()).subscribe({
        next:d=>this.pagina.set(d),error:e=>this.erroLista.set(this.mensagem(e)),
      });
      limpar(()=>pedido.unsubscribe());
    });
  }

  private mensagem(e: {error?:{detail?:unknown}}) {
    return typeof e.error?.detail==='string'?e.error.detail:'Consulta indisponível. Tente atualizar em instantes.';
  }
  aplicar() {
    const f=this.form;
    if (!f['inicio'] || !f['fim'] || f['inicio']>f['fim']) {
      this.erroForm.set('Confira o início e o fim do período.');
      return;
    }
    if ((f['numero_os'] && (!/^\d+$/.test(f['numero_os']) || Number(f['numero_os'])<1)) ||
        (f['tipo_os'] && !/^\d+$/.test(f['tipo_os']))) {
      this.erroForm.set('Informe o número da OS e o código do tipo somente com dígitos.');
      return;
    }
    this.erroForm.set('');
    this.filtro.set({...f});
    this.numero.set(1);
  }
  private ordenarPorReferencia() {
    const fechamento = this.refData() === 'fechamento' && !this.alerta();
    this.ordem.set(this.area() === 'operacional' ? 'prioridade' :
      fechamento ? 'data_hora_fechamento' : 'data_hora_entrada');
    this.direcao.set('desc');
    this.numero.set(1);
  }
  mudarReferencia(referencia: string) {
    this.pedidoCsv?.unsubscribe();
    this.exportando.set(false);
    this.erroCsv.set(false);
    this.refData.set(referencia);
    this.ordenarPorReferencia();
  }
  limparRecorte() {
    this.pessoa.set(null);
    this.alerta.set('');
    this.mudarReferencia('fechamento');
  }
  limpar() {
    this.form=padrao();
    this.limparRecorte();
    this.foco.set(null);
    if (!this.filtroEmpresa.todasSelecionadas()) this.filtroEmpresa.toggleTodas();
    this.aplicar();
  }
  atualizar() { this.revisao.update(v=>v+1); }
  verAlerta(k:string) {
    this.limparRecorte();
    this.alerta.set(k);
    void this.router.navigateByUrl('/oficina/ordens');
  }
  selecionar(g: GrupoOficina, empresa:boolean) {
    this.limparRecorte();
    if (empresa) {
      this.foco.set(g);
      void this.router.navigateByUrl('/oficina/gerencial');
    } else {
      this.pessoa.set(g);
      void this.router.navigateByUrl('/oficina/ordens');
    }
  }
  nome(g: GrupoOficina, empresa=false) {
    return g.nome || (g.codigo==null?'Não identificado':(empresa?'Empresa ':'Consultor ')+g.codigo);
  }
  ordenar(k:string) {
    this.direcao.set(this.ordem()===k && this.direcao()==='asc'?'desc':'asc');
    this.ordem.set(k); this.numero.set(1);
  }
  ordenarGrupo(k:string) {
    this.ascGrupo.set(this.ordemGrupo()===k?!this.ascGrupo():k==='horas_fechamento');
    this.ordemGrupo.set(k);
  }
  nomeEmpresa(os:OrdemOficina) { return os.empresa || 'Empresa '+os.id_empresa; }
  celula(os:OrdemOficina,k:string) {
    if (k==='empresa') return this.nomeEmpresa(os);
    if (k==='veiculo' && !os.veiculo && os.codigo_veiculo!=null) return 'Cód. '+os.codigo_veiculo;
    return formato(k,os[k]);
  }
  abrir(os:OrdemOficina) {
    this.pedidoDetalhe?.unsubscribe();
    this.erroDetalhe.set(''); this.detalhe.set(null);
    this.dialog().nativeElement.showModal();
    this.pedidoDetalhe=this.api.getOrdemOficina(os).subscribe({
      next:r=>this.detalhe.set(r), error:e=>this.erroDetalhe.set(this.mensagem(e)),
    });
  }
  exportar() {
    this.exportando.set(true); this.erroCsv.set(false);
    this.pedidoCsv=this.api.getCsvOficina(this.paramsLista()).subscribe({
      next:blob=>{
        const a=document.createElement('a');
        a.href=URL.createObjectURL(blob); a.download='oficina-'+this.filtro()['fim']+'.csv';
        a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        this.exportando.set(false);
      },
      error:()=>{ this.exportando.set(false); this.erroCsv.set(true); },
    });
  }
  exportarGrupos() {
    const empresa=this.area()==='empresas';
    this.excel.exportar(this.grupos().map(g=>({
      [empresa?'Empresa':'Consultor']:this.nome(g,empresa), Tenant:g.tenant_id, Código:g.codigo,
      ...Object.fromEntries(this.rankingCols().map(k=>[medidas[k][0],g[k]])),
    })),'oficina-'+this.area());
  }
}
