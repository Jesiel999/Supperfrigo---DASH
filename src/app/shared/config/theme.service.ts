import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

export type PreferenciaTema = 'claro' | 'escuro' | 'sistema';

const CHAVE = 'app-tema';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  private readonly mql = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

  /** O que o usuário escolheu: claro, escuro ou "sistema" (segue o dispositivo). */
  readonly preferencia = signal<PreferenciaTema>(this._lerPreferencia());
  private readonly sistemaEscuro = signal<boolean>(this.mql?.matches ?? true);

  /** Tema realmente aplicado. */
  readonly tema = computed<'claro' | 'escuro'>(() => {
    const p = this.preferencia();
    if (p === 'sistema') return this.sistemaEscuro() ? 'escuro' : 'claro';
    return p;
  });

  constructor() {
    this.mql?.addEventListener('change', e => this.sistemaEscuro.set(e.matches));
    this._aplicar(this.tema());                 // síncrono: nenhum quadro com variáveis indefinidas
    effect(() => this._aplicar(this.tema()));   // e a cada troca
  }

  definir(p: PreferenciaTema): void {
    const html = this.doc.documentElement;
    html.classList.add('tema-transicao');
    this.preferencia.set(p);
    try { localStorage.setItem(CHAVE, p); } catch { /* storage indisponível: vale só nesta sessão */ }
    setTimeout(() => html.classList.remove('tema-transicao'), 300);
  }

  alternar(): void {
    this.definir(this.tema() === 'escuro' ? 'claro' : 'escuro');
  }

  private _aplicar(tema: 'claro' | 'escuro'): void {
    const claro = tema === 'claro';
    this.doc.documentElement.setAttribute('data-theme', claro ? 'light' : 'dark');
    this.doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', claro ? '#efe2ca' : '#090e17');
  }

  private _lerPreferencia(): PreferenciaTema {
    try {
      const v = localStorage.getItem(CHAVE);
      if (v === 'claro' || v === 'escuro' || v === 'sistema') return v;
    } catch { /* ignore */ }
    return 'escuro'; // padrão = comportamento atual do sistema
  }
}