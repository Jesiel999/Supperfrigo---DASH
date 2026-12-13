import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, input, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { prepararImagemPlanejamento } from './imagem-planejamento';

interface RegistroAcao {
  historico_id: number;
  autor: string;
  texto: string;
  criado_em: string;
  imagem: string | null;
}

@Component({
  selector: 'app-historico-acao',
  imports: [CommonModule, FormsModule],
  template: `
    <details #painel (toggle)="aoAlternar()">
      <summary>Histórico da ação</summary>
      @if (carregando()) { <p role="status">Carregando registros…</p> }
      @else if (!registros().length) { <p>Nenhuma atualização registrada.</p> }
      @for (registro of registros(); track registro.historico_id) {
        <article class="registro">
          <header><strong>{{ registro.autor }}</strong><time>{{ registro.criado_em | date:'dd/MM/yyyy HH:mm' }}</time></header>
          @if (registro.texto) { <p>{{ registro.texto }}</p> }
          @if (registro.imagem; as anexo) {
            <button class="miniatura" type="button" aria-label="Ampliar imagem anexada"
              (click)="abrirImagem(anexo, 'Imagem anexada ao registro')">
              <img [src]="anexo" alt="Imagem anexada ao registro">
            </button>
          }
        </article>
      }
      @if (erro()) { <p class="erro" role="alert">{{ erro() }}</p> }
      @if (editavel()) {
        <form (ngSubmit)="salvar()" (paste)="colarNoFormulario($event)">
          <label>Atualização
            <textarea #comentario name="atualizacao" maxlength="4000" [(ngModel)]="texto"
              [disabled]="salvando()" placeholder="Descreva o avanço ou cole uma captura de tela"></textarea>
          </label>
          @if (imagem(); as previa) {
            <div class="previa">
              <button class="miniatura" type="button" aria-label="Ampliar prévia da imagem"
                (click)="abrirImagem(previa, 'Prévia da imagem a enviar')">
                <img [src]="previa" alt="Prévia da imagem a enviar">
              </button>
              <button type="button" [disabled]="salvando()" (click)="removerImagem()">Remover imagem</button>
            </div>
          }
          <footer>
            <label class="arquivo">Anexar imagem
              <input type="file" accept="image/png,image/jpeg,image/webp" [disabled]="salvando()" (change)="escolherImagem($event)">
            </label>
            <button class="registrar" [disabled]="salvando() || preparando() || (!texto.trim() && !imagem())">Registrar atualização</button>
          </footer>
        </form>
      }
    </details>
    <dialog #visualizador aria-label="Imagem ampliada" (click)="fecharAoClicarFora($event)" (close)="limparVisualizacao()">
      <div class="visualizacao">
        <button type="button" autofocus (click)="fecharImagem()">Fechar</button>
        @if (imagemAmpliada(); as selecionada) { <img [src]="selecionada.src" [alt]="selecionada.alt"> }
      </div>
    </dialog>
  `,
  styles: [`
    :host{display:block;margin-top:12px;color:var(--text)}
    details{border-top:1px solid var(--border);padding-top:10px}
    summary{cursor:pointer;font-weight:650;color:var(--text)}
    p,time{color:var(--text-secondary,var(--muted));margin-block:6px;font-size:13px}
    .registro,form{margin-top:10px;padding:12px;border:1px solid var(--border);border-radius:10px;background:var(--surface)}
    header,footer,.previa{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap}
    .registro p{white-space:pre-wrap;overflow-wrap:anywhere;color:var(--text)}
    img{display:block;max-width:100%;max-height:270px;object-fit:contain;border-radius:8px}
    textarea{display:block;width:100%;min-height:78px;margin:6px 0 9px;padding:9px;border:1px solid var(--border);border-radius:8px;background:var(--card);color:var(--text);font:inherit;resize:vertical}
    button,.arquivo{border:1px solid var(--border);border-radius:8px;background:var(--card);color:var(--text);cursor:pointer;padding:6px 9px;font:inherit}
    .arquivo{display:inline-flex;align-items:center;position:relative;overflow:hidden}
    .arquivo input{position:absolute;opacity:0;inset:0;width:100%;cursor:pointer}
    .arquivo:focus-within{outline:2px solid var(--accent)}
    .registrar{background:var(--accent);color:var(--accent-contrast)}
    button:disabled{cursor:default;opacity:.55}
    .previa{margin-bottom:9px}.previa img{max-height:150px}
    .miniatura{display:block;max-width:100%;border:0;background:transparent;padding:0;cursor:zoom-in}
    .miniatura:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
    dialog{position:fixed;inset:0;margin:auto;max-width:calc(100vw - 24px);max-height:calc(100dvh - 24px);padding:0;border:1px solid var(--border);border-radius:12px;background:var(--surface);color:var(--text);overflow:auto}
    dialog::backdrop{background:rgba(0,0,0,.75)}
    .visualizacao{display:grid;justify-items:center;gap:10px;padding:12px}
    .visualizacao button{justify-self:end}
    .visualizacao img{max-width:min(90vw,1200px);max-height:calc(100dvh - 100px);width:auto;height:auto}
    .erro{color:var(--neg,#f43f5e)}
  `],
})
export class HistoricoAcaoComponent {
  readonly acaoId = input.required<number>();
  readonly editavel = input(false);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly painel = viewChild.required<ElementRef<HTMLDetailsElement>>('painel');
  private readonly visualizador = viewChild.required<ElementRef<HTMLDialogElement>>('visualizador');
  private readonly comentario = viewChild<ElementRef<HTMLTextAreaElement>>('comentario');
  private preparo = 0;
  private leitura = 0;
  readonly registros = signal<RegistroAcao[]>([]);
  readonly imagem = signal<string | null>(null);
  readonly imagemAmpliada = signal<{ src: string; alt: string } | null>(null);
  readonly erro = signal('');
  readonly carregando = signal(false);
  readonly preparando = signal(false);
  readonly salvando = signal(false);
  texto = '';

  private get url(): string { return `${environment.apiUrl}/planejamento/actions/${this.acaoId()}/history`; }

  abrirComentario(): void {
    this.painel().nativeElement.open = true;
    this.comentario()?.nativeElement.focus();
  }

  abrirImagem(src: string, alt: string): void {
    const dialog = this.visualizador().nativeElement;
    this.imagemAmpliada.set({ src, alt });
    if (!dialog.open) dialog.showModal();
  }

  fecharImagem(): void {
    this.visualizador().nativeElement.close();
  }

  fecharAoClicarFora(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.fecharImagem();
  }

  limparVisualizacao(): void {
    if (!this.visualizador().nativeElement.open) this.imagemAmpliada.set(null);
  }

  colarNoFormulario(evento: ClipboardEvent): void {
    this.colarImagem(evento);
  }

  colarImagem(evento: ClipboardEvent): boolean {
    if (!this.editavel() || this.salvando() || evento.defaultPrevented) return false;
    const arquivo = Array.from(evento.clipboardData?.items ?? [])
      .find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile();
    if (!arquivo) return false;
    evento.preventDefault();
    evento.stopPropagation();
    if (!this.texto.trim()) this.texto = (evento.clipboardData?.getData('text/plain') ?? '').slice(0, 4000);
    void this.prepararImagem(arquivo);
    return true;
  }

  escolherImagem(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (arquivo) void this.prepararImagem(arquivo);
  }

  removerImagem(): void {
    ++this.preparo;
    this.preparando.set(false);
    this.imagem.set(null);
  }

  aoAlternar(): void {
    if (this.painel().nativeElement.open) this.carregar();
  }

  private carregar(): void {
    const leitura = ++this.leitura;
    this.carregando.set(true);
    this.http.get<RegistroAcao[]>(this.url).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => { if (leitura === this.leitura) this.carregando.set(false); }),
    ).subscribe({
      next: registros => { if (leitura === this.leitura) this.registros.set(registros); },
      error: (erro: HttpErrorResponse) => {
        if (leitura === this.leitura) this.mostrarErro(erro, 'Não foi possível carregar o histórico.');
      },
    });
  }

  salvar(): void {
    const texto = this.texto.trim();
    const imagem = this.imagem()?.split(',', 2)[1] ?? '';
    if (!this.editavel() || this.salvando() || this.preparando() || (!texto && !imagem)) return;
    this.erro.set('');
    this.salvando.set(true);
    this.http.post(this.url, { texto, imagem }).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.salvando.set(false)),
    ).subscribe({
      next: () => { this.texto = ''; this.removerImagem(); this.carregar(); },
      error: (erro: HttpErrorResponse) => this.mostrarErro(erro, 'Não foi possível registrar a atualização.'),
    });
  }

  private async prepararImagem(arquivo: Blob): Promise<void> {
    const preparo = ++this.preparo;
    this.erro.set('');
    this.preparando.set(true);
    try {
      const imagem = await prepararImagemPlanejamento(arquivo);
      const previa = await new Promise<string>((resolve, reject) => {
        const leitor = new FileReader();
        leitor.onload = () => resolve(String(leitor.result));
        leitor.onerror = () => reject(leitor.error);
        leitor.readAsDataURL(imagem);
      });
      if (preparo === this.preparo && !this.destroyRef.destroyed) this.imagem.set(previa);
    } catch {
      if (preparo === this.preparo) this.erro.set('Use uma imagem JPG, PNG ou WebP de até 12 MB.');
    } finally {
      if (preparo === this.preparo) this.preparando.set(false);
    }
  }

  private mostrarErro(erro: HttpErrorResponse, mensagem: string): void {
    this.erro.set(typeof erro.error?.detail === 'string' ? erro.error.detail : mensagem);
  }
}
