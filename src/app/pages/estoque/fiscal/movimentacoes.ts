import { Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { KeyValuePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AuthService } from '../../../auth/services/auth.service';
import { ApiService } from '../../../shared/services/api.service';
import { EmpresaFilterService } from '../../../shared/services/empresa-filter.service';
import { IconComponent } from '../../../shared/components/icon/icon';
import { KpiCardComponent } from '../../../shared/components/kpi-card/kpi-card';
import { LineChartComponent } from '../../../shared/components/line-chart/line-chart';
import { SerieLinha } from '../../../shared/models/graficos.models';
import { Detalhe, FiltroFiscal, Identificacao, Nota, PaginaEstoque, PaginaFiscal, Resumo } from '../../../shared/models/estoque/movimentacoes';

const hoje = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
function padrao():Record<string,string> {
  const fim=hoje();
  return {inicio:fim.slice(0,8)+'01',fim,data:'operacional',tipo:'Peça',codigo_empresa:'',origem:'',entrada_saida:'',situacao:''};
}
const brl = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const numero = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:4});
const periodo = (d:Date) => d.toISOString().slice(0,10);
const limpar = (o:Record<string,string>) => Object.fromEntries(Object.entries(o).filter(([,v])=>!!v));

@Component({
  selector:'app-movimentacoes', imports:[FormsModule, KeyValuePipe, IconComponent, KpiCardComponent, LineChartComponent],
  templateUrl:'./movimentacoes.html',styleUrl:'./movimentacoes.scss',
})
export class MovimentacoesComponent {
  private api=inject(ApiService);
  private auth=inject(AuthService);
  readonly empresas=inject(EmpresaFilterService);
  private dialog=viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private pedido?:Subscription;
  private arquivo?:Subscription;
  readonly aviso='Detalhamento por peça indisponível — aguardando integração dos itens';
  readonly abas=['Resumo','Entradas e compras','Saídas e vendas','Extrato por peça','Exceções','Giro e reposição','Notas fiscais'];
  readonly atalhos=['Mês atual','Hoje','7 dias','30 dias','90 dias','Mês anterior','Ano','Personalizado'];
  readonly situacoes=['Aprovada','Lançada','Pendente de aprovação','Cancelada','Pendente de cancelamento','Rejeitada',
    'Denegada','Numeração inutilizada','Rejeitada pelo sistema','Gerando XML','Gerando XML de cancelamento','Em trânsito'];
  readonly campos=[['operacao','Operação'],['grupo_cfop','Grupo CFOP (1 a 20)'],['codigo_cfop','CFOP'],
    ['participante','Nome do participante'],['codigo_cliente_fornecedor','Cód. do participante'],
    ['centro_custo','Centro de custo'],['conta_contabil','Conta contábil'],['numero_nota','Número da nota'],
    ['codigo_nota','Código da nota'],['chave','Chave de acesso (44 dígitos)']];
  readonly camposSaldo=[['busca','SKU, EAN ou descrição'],['unidade','Unidade'],['categoria','Categoria'],['grupo','Grupo'],['subgrupo','Subgrupo']];
  readonly cards=[
    ['entradas','Docs. de entrada','Entrada','info','grid'],['valor_entradas','Valor das entradas','Entrada','info','💰'],
    ['saidas','Docs. de saída','Saída','success','grid'],['valor_saidas','Valor das saídas','Saída','success','💰']
  ] as const;
  readonly alertas=[['sem_itens','Sem itens'],['pendentes','Pendentes'],['transito','Em trânsito'],['canceladas','Canceladas'],
    ['sem_grupo','Sem grupo CFOP'],['sem_situacao','Situação desconhecida'],['sem_total','Sem total'],
    ['devolucoes','Devoluções'],['transferencias','Transferências'],['referencias','Com referência']];
  readonly colunas=[['codigo_empresa','Empresa'],['numero_nota','Número'],['origem','Origem'],['codigo_nota','Código'],
    ['data_emissao','Emissão'],['data_entrada_saida','Entrada/saída'],['entrada_saida','Direção'],['situacao','Situação'],
    ['tipo','Tipo'],['participante','Participante'],['operacao','Operação'],['codigo_cfop','CFOP'],['valor_total','Valor total'],
    ['valor_contabil','Contábil'],['linhas_itens','Linhas'],['cobertura_itens','Itens']] as const;
  readonly aba=signal(0);
  readonly saldo=computed(()=>[3,5].includes(this.aba()));
  readonly sku=signal<{tenant_id:number;codigo_produto:number}|null>(null);
  readonly avancado=signal(false);
  readonly resumo=signal<Resumo|null>(null);
  readonly notas=signal<PaginaFiscal|null>(null);
  readonly posicao=signal<PaginaEstoque|null>(null);
  readonly meta=computed(()=>this.resumo()?.cobertura??this.notas()?.cobertura);
  readonly erro=signal('');
  readonly erroDetalhe=signal('');
  readonly detalhe=signal<Detalhe|null>(null);
  readonly exportando=signal(false);
  readonly erroArquivo=signal(false);
  readonly historico=signal<Detalhe[]>([]);
  readonly foco=signal<FiltroFiscal>({});
  readonly rotulo=signal('');
  readonly voltar=signal(0);
  readonly pagina=signal(1);
  readonly limite=20;
  readonly ordem=signal('data_entrada_saida');
  readonly sentido=signal('desc');
  readonly agrupamento=signal('dia');
  readonly medida=signal('valor');
  readonly ponto=signal(0);
  readonly aplicado=signal(padrao());
  readonly produto=signal<Record<string,string>>({});
  readonly revisao=signal(0);
  form=padrao();
  estoque:Record<string,string>={};
  atalho='Mês atual';
  readonly direcao=computed(()=>this.aba()===1?'Entrada':this.aba()===2?'Saída':'');
  readonly escopo=computed(()=>{
    this.auth.tenantAtual();
    const ids=this.empresas.codigosSelecionados();
    const p:FiltroFiscal={};
    if(ids.length) p['id_empresa']=ids;
    else if(!this.empresas.todasSelecionadas() && this.empresas.empresasVisiveis().length) p['sem_empresas']=true;
    return p;
  });
  readonly parametros=computed(()=>{
    const p:FiltroFiscal={...this.escopo(),...limpar(this.aplicado()),...this.foco()};
    if(this.direcao()) p['entrada_saida']=this.direcao();
    return p;
  });
  readonly ativos=computed(()=>{
    const labels:Record<string,string>={tipo:'Tipo',origem:'Origem',entrada_saida:'Direção',situacao:'Situação',
      codigo_empresa:'Empresa',...Object.fromEntries(this.campos)};
    return Object.entries(this.parametros()).filter(([k])=>labels[k]).map(([k,v])=>
      labels[k]+' · '+(k==='chave'?'•••• '+String(v).slice(-4):k==='origem'?this.origem(String(v)):v));
  });
  readonly grafico=computed<SerieLinha[]>(()=>this.cards.filter(([k,,d])=>
    k.startsWith('valor')===(this.medida()==='valor') && (!this.parametros()['entrada_saida']||this.parametros()['entrada_saida']===d)
  ).map(([k,,d])=>({id:k,label:d,cor:d==='Entrada'?'var(--info)':'var(--pos)',
      formatador:k.startsWith('valor')?'currency':'number',
      pontos:(this.resumo()?.evolucao??[]).map(e=>({data:e.periodo,valor:e[k]}))})));
  readonly total=computed(()=>this.notas()?.total??this.posicao()?.total??0);
  readonly paginas=computed(()=>Math.ceil(this.total()/this.limite));
  readonly operacao=computed(()=>this.parametros()['entrada_saida']);

  constructor(){
    effect(cancelar=>{
      this.revisao();
      const aba=this.aba(), fisico=this.saldo(), lista=aba===6;
      const params:FiltroFiscal=fisico?{...this.escopo(),...limpar(this.produto())}:{...this.parametros()};
      if(fisico && this.aplicado()['codigo_empresa']) params['codigo_empresa']=this.aplicado()['codigo_empresa'];
      if(lista || fisico) Object.assign(params,{pagina:this.pagina(),limite:this.limite});
      if(lista) Object.assign(params,{ordenar_por:this.ordem(),direcao:this.sentido()});
      else if(!fisico) params['agrupamento']=this.agrupamento();
      if(aba===4) params['visao']='excecoes';
      this.erro.set('');this.erroArquivo.set(false);this.resumo.set(null);this.notas.set(null);this.posicao.set(null);this.ponto.set(0);
      const produto=this.sku();
      if(fisico && produto) params['tenant_id']=produto.tenant_id;
      const rotaSaldo=produto?'pecas/'+produto.codigo_produto+'/extrato':'pecas';
      const sub=this.api.movimentacoes<Resumo|PaginaFiscal|PaginaEstoque>(fisico?rotaSaldo:lista?'notas':'gerencial',params)
        .subscribe({next:r=>{
          if('atual' in r) this.resumo.set(r);
          else if('cobertura' in r) this.notas.set(r);
          else this.posicao.set(r);
        },error:e=>this.erro.set(e.status===403?'Sem permissão para esta consulta.':e.status===422?
          'Confira o período, os códigos e os demais filtros.':'Não foi possível consultar os dados.')});
      cancelar(()=>{sub.unsubscribe();this.pedido?.unsubscribe();this.arquivo?.unsubscribe();
        this.dialog().nativeElement.close();this.exportando.set(false);});
    });
  }
  atualizar(){this.revisao.update(v=>v+1)}
  dinheiro(v:number|null|undefined){return v==null?'—':brl.format(v)}
  numero(v:number|null|undefined){return v==null?'—':numero.format(v)}
  data(v:unknown,hora=false){return v?String(v).slice(0,10).split('-').reverse().join('/')+(hora?' '+String(v).slice(11,16):''):'—'}
  origem(v:string){return v==='propria'?'Própria':'Terceiro'}
  empresa(id:number){return this.empresas.empresasVisiveis().find(e=>e.codigo===id)?.nome??'Empresa '+id}
  formatar(n:Nota,k:keyof Nota){
    if(k==='valor_total'||k==='valor_contabil')return this.dinheiro(n[k]);
    if(k==='data_emissao'||k==='data_entrada_saida')return this.data(n[k]);
    if(k==='origem')return this.origem(n.origem);
    if(k==='codigo_empresa')return this.empresa(n.codigo_empresa);
    if(k==='cobertura_itens')return 'Indisponível';
    return n[k]??'—';
  }
  datas(v:string){
    this.atalho=v;
    if(v==='Personalizado')return;
    const fim=new Date(hoje()+'T00:00:00Z'), inicio=new Date(fim);
    if(v==='Mês anterior'){fim.setUTCDate(0);inicio.setTime(fim.getTime());inicio.setUTCDate(1)}
    else if(v==='Mês atual')inicio.setUTCDate(1);
    else if(v==='Ano')inicio.setUTCMonth(0,1);
    else if(v!=='Hoje')inicio.setUTCDate(inicio.getUTCDate()-parseInt(v)+1);
    this.form['inicio']=periodo(inicio);this.form['fim']=periodo(fim);
  }
  trocar(i:number){this.aba.set(i);this.pagina.set(1);this.foco.set({});this.rotulo.set('');this.sku.set(null)}
  selecionarPeca(sku:{tenant_id:number;codigo_produto:number}|null){this.pagina.set(1);this.sku.set(sku)}
  negativos(){this.estoque={negativo:'true'};this.produto.set({...this.estoque});this.trocar(3)}
  aplicar(){
    this.trocar(this.aba());
    this.aplicado.set({...this.form});this.produto.set({...this.estoque});
  }
  limpar(){this.atalho='Mês atual';this.form={...padrao(),tipo:''};this.estoque={};this.aplicar()}
  listar(p:FiltroFiscal={},rotulo='Todos os documentos'){
    this.voltar.set(this.aba());
    this.foco.set({...(this.direcao()?{entrada_saida:this.direcao()}:{}),...p});
    this.rotulo.set(rotulo);this.pagina.set(1);this.aba.set(6);
  }
  ordenar(k:string){
    this.sentido.set(this.ordem()===k&&this.sentido()==='desc'?'asc':'desc');this.ordem.set(k);this.pagina.set(1);
  }
  abrir(n:Identificacao,referencia=false){
    this.pedido?.unsubscribe();
    const anterior=this.detalhe();
    if(referencia&&anterior)this.historico.update(v=>[...v,anterior]);
    else this.historico.set([]);
    this.detalhe.set(null);this.erroDetalhe.set('');
    const dialog=this.dialog().nativeElement;
    if(!dialog.open)dialog.showModal();
    this.pedido=this.api.movimentacoes<Detalhe>('notas/'+n.origem+'/'+n.codigo_nota,
      {...this.escopo(),tenant_id:n.tenant_id}).subscribe({next:r=>{this.detalhe.set(r);dialog.scrollTop=0},
      error:()=>this.erroDetalhe.set('Documento indisponível para este acesso.')});
  }
  anterior(){this.detalhe.set(this.historico().at(-1)??null);this.historico.update(v=>v.slice(0,-1));this.erroDetalhe.set('')}
  exportar(){
    this.exportando.set(true);this.erroArquivo.set(false);
    this.arquivo=this.api.exportarNotas({...this.parametros(),ordenar_por:this.ordem(),direcao:this.sentido()}).subscribe({
      next:blob=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='notas-fiscais.csv';a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),1000);this.exportando.set(false)},
      error:()=>{this.erroArquivo.set(true);this.exportando.set(false)}
    });
  }
}
