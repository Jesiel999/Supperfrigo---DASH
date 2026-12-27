import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AuthService } from '../../auth/services/auth.service';
import { ApiService } from '../../shared/services/api.service';
import { EmpresaFilterService } from '../../shared/services/empresa-filter.service';
import { IconComponent } from '../../shared/components/icon/icon';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card';
import { LineChartComponent } from '../../shared/components/line-chart/line-chart';
import { SerieLinha } from '../../shared/models/graficos.models';
import { GrupoComercial, Negociacao, PaginaComercial, PainelComercial, ParametrosComerciais } from '../../shared/models/comercial.models';

function padrao() {
  const fim = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
  return { inicio:fim.slice(0,8)+'01', fim, data:'negociado', situacao:'', operacao:'', orcamento:'',
    aguardando_liberacao:'', vendedor:'', codigo_empresa:'' };
}
const moeda = new Intl.NumberFormat('pt-BR',{style:'currency', currency:'BRL'});
const numero = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1});
const buscaVazia = () => ({codigo_negociacao:'',cliente:'',placa:'',chassi:'',operacao_veiculo:''});
type Ordem = 'total'|'vendas'|'compras'|'conversao';
type Evento = 'criadas'|'finalizadas'|'canceladas';

@Component({
  selector:'app-negociacoes',
  imports:[FormsModule, IconComponent, KpiCardComponent, LineChartComponent],
  templateUrl:'./negociacoes.html', styleUrl:'./negociacoes.scss',
})
export class NegociacoesComponent {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  readonly empresas = inject(EmpresaFilterService);
  private dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private tabela = viewChild.required<ElementRef<HTMLElement>>('tabela');
  private pedido?: Subscription;
  private arquivo?: Subscription;
  readonly situacoes = ['','Aberta','Cancelada','Fechada','Consignada','Pedido'];
  readonly cores = ['','info','neg','pos','accent','warn'];
  readonly operacoes:Record<string,string> = {compra:'Compra', venda:'Venda', consignacao:'Consignação',
    compra_e_venda:'Compra e venda', troca:'Troca'};
  readonly tipos = Object.keys(this.operacoes);
  readonly cards = [
    ['total','Negociações','grid','info'],['fechadas','Fechadas','📈','success'],
    ['abertas','Em aberto','⏰','warning'],['conversao','Conversão','activity','info'],
    ['vendas','Volume de vendas','📈','success'],['compras','Volume de compras','🏢','info'],
    ['veiculos','Veículos negociados','🚗','info'],['liberacao','Aguardando liberação','bell','warning'],
  ] as const;
  readonly alertas = [['liberacao','Aguardando liberação'],['antigas','Abertas há mais de 30 dias'],
    ['pedidos','Pedidos em aberto'],['canceladas','Canceladas']] as const;
  readonly eventos = [['criadas','Criadas','accent'],['finalizadas','Finalizadas','pos'],['canceladas','Canceladas','neg']] as const;
  readonly ordens = [['total','Negociações'],['vendas','Vendas'],['compras','Compras'],['conversao','Conversão']] as const;
  readonly colunas = [['codigo_negociacao','Código'],['empresa','Empresa'],['data_negociacao','Negociação'],
    ['data_finalizacao','Finalização'],['nome_cliente','Cliente'],['nome_vendedor','Vendedor'],
    ['operacao','Operação'],['situacao_codigo','Situação']] as const;
  readonly status:Record<string,string> = {CONCLUIDO:'Sincronizado',EM_EXECUCAO:'Sincronizando',ERRO:'Falha na carga',
    PARCIAL:'Carga parcial',SEM_EXECUCAO:'Sem sincronização'};
  readonly painel = signal<PainelComercial|null>(null);
  readonly pagina = signal<PaginaComercial|null>(null);
  readonly detalhe = signal<Negociacao|null>(null);
  readonly erro = signal('');
  readonly erroLista = signal('');
  readonly erroDetalhe = signal('');
  readonly erroForm = signal('');
  readonly exportando = signal(false);
  readonly avancado = signal(false);
  readonly aplicado = signal(padrao());
  form = {...this.aplicado()};
  readonly agrupamento = signal('dia');
  readonly ponto = signal<number|null>(null);
  readonly ordem = signal<Ordem>('vendas');
  readonly crescente = signal(false);
  readonly itens = signal(false);
  readonly numero = signal(1);
  readonly limite = signal(20);
  readonly ordenar = signal('data_negociacao');
  readonly direcao = signal('desc');
  readonly foco = signal<ParametrosComerciais>({});
  readonly rotulo = signal('');
  readonly pesquisa = signal(buscaVazia());
  busca = buscaVazia();
  private revisao = signal(0);
  readonly parametros = computed(() => {
    this.auth.tenantAtual();
    this.revisao();
    const {inicio,fim,data,vendedor,...campos} = this.aplicado();
    const p:ParametrosComerciais = {[data+'_desde']:inicio,[data+'_ate']:fim};
    for(const [k,v] of Object.entries(campos)) if(v) p[k]=v;
    if(vendedor) {
      const [tenant,codigo] = vendedor.split(':');
      p['tenant_id']=tenant;
      if(codigo==='null') p['sem_vendedor']=true;
      else p['codigo_vendedor']=codigo;
    }
    const ids = this.empresas.codigosSelecionados();
    if(ids.length) p['id_empresa']=ids;
    else if(!this.empresas.todasSelecionadas() && this.empresas.empresasVisiveis().length) p['sem_empresas']=true;
    return p;
  });
  readonly paramsLista = computed(() => {
    const p:ParametrosComerciais = {...this.parametros(), ...this.foco(), pagina:this.numero(),limite:this.limite(),
      ordenar_por:this.ordenar(),direcao:this.direcao()};
    for(const [k,v] of Object.entries(this.pesquisa())) if(v) p[k]=v;
    return p;
  });
  readonly serie = computed<SerieLinha[]>(() => this.eventos.map(([id,label,cor])=>({
    id,label,cor:'var(--'+cor+')',formatador:'number',pontos:(this.painel()?.evolucao??[]).map(p=>({data:p.inicio,valor:p[id]}))
  })));
  readonly vendedores = computed(() => {
    const k=this.ordem(), dir=this.crescente()?1:-1;
    return [...(this.painel()?.vendedores??[])].sort((a,b) => {
      const x=a[k], y=b[k];
      return x==null || y==null ? Number(x==null)-Number(y==null) : (x-y)*dir;
    });
  });
  readonly situacao = computed(() => this.situacoes.slice(1).map((nome,i) => ({
    nome,id:i+1,dados:this.painel()?.situacoes.find(g=>g.codigo===i+1)
  })));
  readonly ativos = computed(()=>{
    const {situacao,operacao,orcamento,aguardando_liberacao,vendedor,codigo_empresa}=this.aplicado();
    return [this.situacoes[+situacao],this.operacoes[operacao],orcamento && (orcamento==='true'?'Orçamento':'Negociação'),
      aguardando_liberacao && (aguardando_liberacao==='true'?'Aguarda liberação':'Sem pendência de liberação'),
      vendedor && this.nomeVendedor(vendedor), codigo_empresa && 'Empresa '+codigo_empresa].filter(Boolean);
  });

  constructor() {
    effect(cancelar => {
      const params = {...this.parametros(),agrupamento:this.agrupamento()};
      this.painel.set(null); this.erro.set(''); this.ponto.set(null);
      const sub=this.api.getPainelComercial(params).subscribe({
        next:d=>this.painel.set(d),error:e=>this.erro.set(this.mensagem(e.status))
      });
      cancelar(()=>sub.unsubscribe());
    });
    effect(cancelar => {
      const params = this.paramsLista();
      this.pagina.set(null); this.erroLista.set('');
      this.fechar();
      const sub=this.api.getNegociacoes(params,this.itens()).subscribe({
        next:d=>this.pagina.set(d),error:e=>this.erroLista.set(this.mensagem(e.status))
      });
      cancelar(()=>{sub.unsubscribe();this.pedido?.unsubscribe();this.arquivo?.unsubscribe();this.exportando.set(false)});
    });
  }
  mensagem(status:number) {
    return status===403?'Sem permissão para esta consulta.':status===422?'Verifique os filtros informados.':'Não foi possível carregar os dados.';
  }
  valor(v?:number|null) { return v==null?'—':numero.format(v) }
  dinheiro(v?:number|null) { return v==null?'—':moeda.format(v) }
  pct(v?:number|null) { return v==null?'—':this.valor(v)+'%' }
  parte(v?:number|null) { const total=this.painel()?.atual['total']; return this.pct(total && v!=null?100*v/total:null) }
  data(v?:string|null,hora=false) { return v?v.slice(0,10).split('-').reverse().join('/')+(hora?' '+v.slice(11,16):''):'—' }
  sim(v:boolean|null) {return v==null?'—':v?'Sim':'Não'}
  formatar(k:string,v?:number|null) {
    return ['compras','vendas'].includes(k)?this.dinheiro(v):k==='conversao'?this.pct(v):this.valor(v);
  }
  nome(g:GrupoComercial,empresa=false) {
    return g.codigo==null?'Sem vendedor':g.nome || (empresa?'Empresa ':'Vendedor ')+g.codigo;
  }
  nomeVendedor(chave:string) {
    const g=this.painel()?.vendedores.find(v=>this.chave(v)===chave);
    return g?this.nome(g):chave.endsWith(':null')?'Sem vendedor':'Vendedor '+chave.split(':')[1];
  }
  chave(g:GrupoComercial) {return g.tenant_id+':'+g.codigo}
  filhos(n:Negociacao) {return Array.isArray(n.veiculos)?n.veiculos:[]}
  aplicar() {
    if(!this.form.inicio || !this.form.fim || this.form.inicio>this.form.fim) {
      this.erroForm.set('Informe um período válido.');return;
    }
    this.erroForm.set('');this.aplicado.set({...this.form});this.resetLista(false);
  }
  limpar() {this.form=padrao();this.aplicar()}
  atualizar() {this.revisao.update(v=>v+1)}
  resetLista(itens:boolean) {
    this.busca=buscaVazia();this.pesquisa.set({...this.busca});this.numero.set(1);
    this.itens.set(itens);this.rotulo.set('');this.foco.set({});
    this.ordenar.set(this.aplicado().data==='negociado'?'data_negociacao':'data_finalizacao');this.direcao.set('desc');
  }
  listar(rotulo='',params:ParametrosComerciais={},itens=false) {
    this.resetLista(itens);this.rotulo.set(rotulo);this.foco.set(params);
    this.tabela().nativeElement.scrollIntoView({block:'start'});
  }
  kpi(k:string) {
    if(k==='veiculos') this.listar('',{},true);
    else if(k==='abertas'||k==='fechadas') this.listar(k==='abertas'?'Abertas':'Fechadas',{situacao:k==='abertas'?1:3});
    else if(k==='liberacao') this.listar('Aguardando liberação',{alerta:k});
    else if(k==='conversao') this.listar('Fechadas e canceladas',{elegiveis:true});
    else this.listar();
  }
  evento(id:Evento,label:string) {
    const p=this.painel()?.evolucao[this.ponto()??0];
    if(p) this.listar(label+' · '+this.data(p.inicio)+' – '+this.data(p.fim),{evento:id,evento_inicio:p.inicio,evento_fim:p.fim});
  }
  grupo(g:GrupoComercial,empresa=false) {
    this.listar(this.nome(g,empresa),{tenant_id:g.tenant_id!,...(empresa?{codigo_empresa:g.codigo!}:
      g.codigo==null?{sem_vendedor:true}:{codigo_vendedor:g.codigo})});
  }
  pesquisar() {this.numero.set(1);this.pesquisa.set({...this.busca})}
  ordenarLista(k:string) {
    this.direcao.set(this.ordenar()===k && this.direcao()==='desc'?'asc':'desc');this.ordenar.set(k);this.numero.set(1);
  }
  abrir(n:Negociacao) {
    this.pedido?.unsubscribe();this.detalhe.set(null);this.erroDetalhe.set('');
    this.dialog()?.nativeElement.showModal();
    this.pedido=this.api.getNegociacao(n).subscribe({next:d=>this.detalhe.set(d),error:e=>this.erroDetalhe.set(this.mensagem(e.status))});
  }
  fechar() {this.pedido?.unsubscribe();this.detalhe.set(null);this.dialog()?.nativeElement.close()}
  exportar() {
    this.exportando.set(true);
    this.arquivo=this.api.exportarNegociacoes(this.paramsLista()).subscribe({
      next:blob=>{
        const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='negociacoes-'+this.aplicado().fim+'.csv';
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);this.exportando.set(false);
      },
      error:()=>{this.exportando.set(false);this.erroLista.set('Falha ao exportar as negociações.')}
    });
  }
}
