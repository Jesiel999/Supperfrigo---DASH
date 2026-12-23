import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { GP_STYLES, PessoasApi, erroGp } from './base';

interface Acao { titulo: string; tipo: string; prazo: string | null; status: string; evidencia: string; }
interface Area { nome: string; diagnostico: string; meta: string; indicador: string; valor_atual: number | null; valor_meta: number | null; peso: number; acoes: Acao[]; }
interface Pdi { ciclo: string; objetivo: string; inicio: string | null; fim: string | null; status: string; areas: Area[]; checkpoints: { data: string; realizado_em: string | null; feedback: string; proximos_passos: string }[]; }
interface Registro { id: number; titulo: string; colaborador: string; email?: string; versao: number; progresso: number; dados: Pdi; }

@Component({
  selector: 'app-pdi-detail', imports: [CommonModule, RouterLink],
  styles: [GP_STYLES + `
    .hero{display:flex;justify-content:space-between;gap:24px;align-items:flex-end;border-bottom:1px solid var(--border);padding-bottom:20px}
    .hero h1{margin-top:6px}.eyebrow{color:var(--muted);font-size:13px}.progresso{text-align:right;color:var(--muted)}.progresso strong{display:block;font-size:42px;line-height:1;color:var(--accent)}
    .hero > div { min-width: 0; overflow-wrap: anywhere; }
    .tabs { display: flex; gap: 0 20px; flex-wrap: wrap; border-bottom: 1px solid var(--border); }
    .tabs button { flex: none; border: 0; border-radius: 0; background: transparent; padding: 12px 2px; color: var(--muted); }
    .tabs button.ativo { color: var(--accent); border-bottom: 3px solid var(--accent); font-weight: 600; }
    .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.kpi{border-left:4px solid var(--accent);padding:14px 16px;box-shadow:0 6px 18px #0000000b}.kpi strong{display:block;font-size:25px}.kpi:nth-child(2){border-color:#b57600}.kpi:nth-child(3){border-color:#65727e}.kpi:nth-child(4){border-color:#168c82}
    .trilha{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px}.estacao{text-align:center}.circulo{margin:auto;border:7px solid #e5eaed;border-radius:50%;width:58px;height:58px;display:grid;place-items:center;font-size:12px}.circulo.concluida{border-color:var(--accent)}
    .area{display:grid;gap:12px}.area-head{display:flex;align-items:center;gap:10px;cursor:pointer}.area-head strong{flex:1}.barra{height:8px;background:#e8edef;border-radius:8px;overflow:hidden}.barra i{display:block;height:100%;background:var(--accent)}
    .badge { display: inline-block; background: var(--tint-2); color: var(--text-strong); border-radius: 15px; padding: 4px 10px; font-size: 12px; }
    .vazio{padding:24px;text-align:center}
    @media(max-width:800px){.hero{align-items:flex-start;flex-direction:column}.progresso{text-align:left}.kpis{grid-template-columns:repeat(2,1fr)}}
  `],
  template: `
    <main class="page">
      @if (erro()) { <p class="erro" role="alert">{{erro()}}</p> }
      @if (item(); as p) {
        <a routerLink="/gestao-pessoas/pdi" class="muted">← Voltar para PDI</a>
        <section class="hero"><div><div class="eyebrow">Plano de Desenvolvimento Individual · Ciclo {{p.dados.ciclo}}</div><h1>{{p.colaborador}}</h1><div>{{p.titulo}}</div><p class="muted">Início em {{p.dados.inicio || 'não definido'}} · Status: <span class="badge">{{rotular(p.dados.status)}}</span></p></div><div class="progresso"><strong>{{p.progresso}}%</strong> progresso geral do PDI</div></section>
        <nav class="tabs"><button [class.ativo]="aba()==='visao'" (click)="aba.set('visao')">Visão geral</button><button [class.ativo]="aba()==='trilha'" (click)="aba.set('trilha')">Trilha</button><button [class.ativo]="aba()==='indicadores'" (click)="aba.set('indicadores')">Indicadores</button><button [class.ativo]="aba()==='avaliacoes'" (click)="aba.set('avaliacoes')">Avaliações</button><button [class.ativo]="aba()==='detalhes'" (click)="aba.set('detalhes')">Detalhes</button></nav>
        @if (aba()==='visao' || aba()==='trilha') {
          <section class="kpis"><div class="cartao kpi"><strong>{{concluidas()}}</strong>áreas concluídas</div><div class="cartao kpi"><strong>{{andamento()}}</strong>áreas em andamento</div><div class="cartao kpi"><strong>{{naoIniciadas()}}</strong>áreas não iniciadas</div><div class="cartao kpi"><strong>{{diasCheckpoint()}}</strong> dias<br>até o próximo checkpoint</div></section>
          <section class="cartao"><div class="cabecalho"><div><h2>Trilha de desenvolvimento</h2><p class="muted">Diagnóstico, meta e ações de cada área.</p></div><span class="badge">Pesos: 100%</span></div><div class="trilha">@for (a of p.dados.areas; track $index) { <div class="estacao"><div class="circulo" [class.concluida]="progressoArea(a)===100">{{progressoArea(a)}}%</div><small>{{a.nome}}</small></div> }</div></section>
          <section class="cartao"><h2>Áreas de desenvolvimento</h2>@for (a of p.dados.areas; track $index) { <article class="cartao area"><div class="area-head" (click)="alternar($index)"><span>{{aberta()===$index?'⌄':'›'}}</span><strong>{{a.nome}}</strong><span class="badge">{{rotular(statusArea(a))}}</span><span>{{progressoArea(a)}}%</span></div><div class="barra"><i [style.width.%]="progressoArea(a)"></i></div>@if (aberta()===$index) { <div class="grade"><div><b>Diagnóstico</b><p class="detalhe">{{a.diagnostico || 'Não informado'}}</p></div><div><b>Meta</b><p class="detalhe">{{a.meta || 'Não informado'}}</p></div><div><b>Ações</b><p>{{a.acoes.length}} ação(ões) · {{a.indicador || 'Sem indicador'}}</p></div></div> }</article> }</section>
          <section class="cartao"><h2>Próximo checkpoint</h2><p>{{proximoCheckpoint(p)}}</p></section>
        }
        @if (aba()==='indicadores') { <section class="cartao"><h2>Indicadores</h2>@for (a of p.dados.areas; track $index) { <p><b>{{a.nome}}</b>: {{a.valor_atual ?? '—'}} / {{a.valor_meta ?? '—'}} · {{a.indicador || 'Sem indicador'}}</p> }</section> }
        @if (aba()==='avaliacoes') { <section class="cartao"><h2>Avaliações</h2><p class="vazio">As avaliações de competências serão exibidas nesta área.</p></section> }
        @if (aba()==='detalhes') { <section class="cartao"><h2>Detalhes do plano</h2><p><b>Objetivo:</b> {{p.dados.objetivo || 'Não informado'}}</p><p><b>Período:</b> {{p.dados.inicio || '—'}} até {{p.dados.fim || '—'}}</p><h3>Histórico do colaborador</h3><p class="muted">O histórico de alterações permanece disponível na edição do plano.</p></section> }
      } @else if (!erro()) { <p class="vazio">Carregando PDI...</p> }
    </main>`
})
export class PdiDetailComponent {
  private api = inject(PessoasApi); private route = inject(ActivatedRoute);
  item = signal<Registro | null>(null); erro = signal(''); aba = signal('visao'); aberta = signal(0);
  constructor(){ const id = Number(this.route.snapshot.paramMap.get('id')); this.api.get<Registro>(`/desenvolvimento/pdi/${id}`).subscribe({next:p=>this.item.set(p),error:e=>this.erro.set(erroGp(e))}); }
  alternar(i:number){this.aberta.set(this.aberta()===i?-1:i)}
  progressoArea(a:Area){const v=a.acoes.filter(x=>x.status!=='cancelada');return v.length?Math.round(v.filter(x=>x.status==='concluida').length/v.length*100):0}
  statusArea(a:Area){const p=this.progressoArea(a);return p===100?'concluída':p?'em andamento':'não iniciada'}
  concluidas(){return this.item()?.dados.areas.filter(a=>this.progressoArea(a)===100).length||0}
  andamento(){return this.item()?.dados.areas.filter(a=>{const p=this.progressoArea(a);return p>0&&p<100}).length||0}
  naoIniciadas(){return this.item()?.dados.areas.filter(a=>this.progressoArea(a)===0).length||0}
  diasCheckpoint(){const d=this.item()?.dados.checkpoints.find(c=>!c.realizado_em)?.data;if(!d)return '—';return Math.max(0,Math.ceil((new Date(d).getTime()-Date.now())/86400000))}
  proximoCheckpoint(p:Registro){const c=p.dados.checkpoints.find(x=>!x.realizado_em);return c?`${c.data} (estimado)`:'Nenhum checkpoint pendente.'}
  rotular(v:string){return v.replaceAll('_',' ')}
}
