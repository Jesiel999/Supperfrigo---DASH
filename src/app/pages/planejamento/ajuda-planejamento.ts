import { Component } from '@angular/core';

@Component({
  selector: 'app-ajuda-planejamento',
  template: `
    <button type="button" class="help-btn" title="Ajuda do Planejamento"
      aria-label="Ajuda do Planejamento" (click)="ajuda.showModal()">?</button>

    <dialog #ajuda aria-labelledby="titulo-ajuda-planejamento" (click)="$event.target === ajuda && ajuda.close()">
      <div class="conteudo">
        <header>
          <h2 class="modal-title" id="titulo-ajuda-planejamento">Como cadastrar o planejamento</h2>
          <button class="fechar" type="button" aria-label="Fechar ajuda" autofocus (click)="ajuda.close()">×</button>
        </header>
        <ol>
          <li><strong>Planejamento anual</strong><p>Em Novo planejamento, escolha a unidade e o exercício e dê um nome ao ciclo.</p></li>
          <li><strong>Consolidado</strong><p>Abra uma empresa para ver os registros das suas filiais e áreas. Abra um grupo para consultar todas as empresas e suas unidades no mesmo exercício. Use Abrir planejamento de origem para editar os registros da unidade, se tiver permissão.</p></li>
          <li><strong>Retrospectiva e SWOT</strong><p>Registre os resultados do ciclo anterior e os fatores internos e externos que afetam as prioridades.</p></li>
          <li><strong>Metas</strong><p>Em Objetivos, clique em Nova meta. Escolha Percentual ou Tempo e defina o critério, como “No mínimo 85%” ou “Abaixo de 1 h”. Em Meta × Realizado, registre o resultado na frequência escolhida. O trimestre e o ano usam a média simples dos lançamentos disponíveis. Cada limite pode ser revisado separadamente.</p></li>
          <li><strong>Objetivos e KPIs</strong><p>Crie os objetivos e cadastre indicadores para acompanhar o resultado medido ou o avanço das ações vinculadas.</p></li>
          <li><strong>5W2H</strong><p>Cadastre a ação no objetivo. Em “Como será feito?”, numere os passos para criar etapas no Kanban.</p>
            <pre>1- Levantar os requisitos
2- Validar com a equipe</pre>
          </li>
          <li><strong>Kanban</strong><p>Use o ano e o trimestre do prazo para localizar o cartão. Abra os detalhes para marcar as etapas como concluídas.</p></li>
        </ol>
        <footer><button class="entendi" type="button" (click)="ajuda.close()">Entendi</button></footer>
      </div>
    </dialog>
  `,
  styles: [`
    :host { display: inline-flex; }
    button { font: inherit; cursor: pointer; }
    .help-btn, .fechar {
      display: grid; place-items: center; width: 34px; height: 34px; flex-shrink: 0;
      border-radius: 50%; border: 1px solid var(--border-strong);
      color: var(--text); background: var(--tint-1); font-weight: 700;
    }
    .help-btn:hover, .fechar:hover { background: var(--tint-3); }
    dialog {
      width: min(570px, calc(100% - 28px)); max-height: 88dvh; box-sizing: border-box;
      position: fixed; inset: 0; margin: auto; padding: 0; border-radius: 16px;
      border: 1px solid var(--border); background: var(--modal-bg); color: var(--text);
      box-shadow: 0 22px 60px var(--shadow-color);
    }
    dialog::backdrop { background: var(--backdrop); backdrop-filter: blur(8px); }
    header, footer { display: flex; align-items: center; gap: 16px; padding: 16px 20px; }
    header { justify-content: space-between; border-bottom: 1px solid var(--border); }
    ol { margin: 0; padding: 16px 22px 16px 42px; display: grid; gap: 12px; }
    p { margin: 4px 0 0; color: var(--muted); line-height: 1.45; }
    pre { margin: 8px 0 0; padding: 8px 12px; background: var(--tint-1); border-radius: 8px; white-space: pre-wrap; }
    footer { justify-content: flex-end; border-top: 1px solid var(--border); }
    .entendi {
      padding: 8px 14px; border: 0; border-radius: 8px;
      background: var(--accent); color: var(--accent-contrast); font-weight: 700;
    }
    .entendi:hover { background: var(--accent-hover); }
  `],
})
export class AjudaPlanejamentoComponent {}
