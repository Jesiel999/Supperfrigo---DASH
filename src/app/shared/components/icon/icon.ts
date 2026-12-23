import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

// Mantém os identificadores do catálogo e dos indicadores já publicados pelas rotas.
const paths: Record<string, string> = {
  home: 'M3 10 12 3l9 7v10H15v-7H9v7H3z',
  menu: 'M3 6h18M3 12h18M3 18h18',
  close: 'M6 6l12 12M6 18 18 6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  right: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  logout: 'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  star: 'm12 2 3.1 6.4 7 1-5 4.9 1.2 7L12 18l-6.3 3.3 1.2-7-5-4.9 7-1Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  moon: 'M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z',
  display: 'M3 4h18v13H3Zm9 13v3m-4 0h8',
  eye: 'M2 12Q12-4 22 12 12 28 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  hidden: 'M3 3l18 18M9 5q7-2 13 7l-3 4M6 6l-4 6q6 9 14 6M10 10a3 3 0 0 0 4 4',
  refresh: 'M4 9a8.5 8.5 0 0 1 14-3l3 3m0-6v6h-6m5 6a8.5 8.5 0 0 1-14 3l-3-3m0 6v-6h6',
  bell: 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 20q2 3 4 0M12 2v1',
  activity: 'M2 12h5l3-9 4 18 3-9h5',
  external: 'M14 4h6v6m0-6L10 14m0-9H4v15h15v-6',
  grid: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  '👤': 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2c0-6 16-6 16 0v2',
  '👥': 'M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 20v-1c0-6 14-6 14 0v1M17 4q6 3 0 7m1 4q4 1 4 5',
  '🔐': 'M5 10h14v11H5Zm3 0V7a4 4 0 0 1 8 0v3m-4 5v2',
  '📅': 'M3 5h18v16H3Zm0 5h18M7 3v4m10-4v4M7 14h1m4 0h1m-6 3h1',
  '⏰': 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2',
  '🎫': 'M2 5h20v4a3 3 0 0 0 0 6v4H2v-4a3 3 0 0 0 0-6Zm14 0v2m0 4v2m0 4v2',
  '🏢': 'M3 21h18M5 21V3h11v18m0-12h4v12M9 7h3m-3 4h3m-3 4h3m-3 6v-3h3v3',
  '📈': 'M3 18 10 11l4 4 7-9m-7 0h7v7',
  '📊': 'M4 20V10h4v10Zm6 0V4h4v16Zm6 0v-7h4v7Z',
  '📄': 'M5 3h9l5 5v13H5Zm9 0v6h5M9 13h6m-6 4h5',
  '💳': 'M2 5h20v14H2Zm0 5h20M6 15h3',
  '💰': 'M3 5h18v14H3Zm12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-9 0h.1m11.8 0h.1',
  '💸': 'M4 13v7h16v-7M12 16V3M7 8l5-5 5 5',
  '📥': 'M4 13v7h16v-7M12 3v13m-5-5 5 5 5-5',
  '🧾': 'M5 21V3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2Zm4-12h6m-6 5h6',
  '🧮': 'M5 2h14v20H5ZM8 6h8v3H8Zm0 7h.1m4 0h.1m4 0h.1M8 17h.1m4 0h.1m4 0h.1',
  '📞': 'M3 4h5l2 5-3 2q2 4 6 6l2-3 5 2v5C11 22 2 13 3 4Z',
  '💧': 'M12 2Q5 11 5 14a7 7 0 0 0 14 0q0-3-7-12ZM9 14q0 3 3 3',
  '🌊': 'M3 7q3-3 6 0t6 0 6 0M3 12q3-3 6 0t6 0 6 0M3 17q3-3 6 0t6 0 6 0',
  '🏷️': 'M3 3h9l10 10-9 9L3 12ZM8 8h.1',
  '📦': 'M3 7l9-5 9 5v10l-9 5-9-5Zm0 0 9 5 9-5M12 12v10M8 5l9 5',
  '🚗': 'M3 18v-7l3-6h12l3 6v7ZM3 11h18M6 14h2m8 0h2M5 18v2m14-2v2',
  '🚚': 'M3 17V5h12v12H9m6-9h4l3 5v4h-2M8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  '🧭': 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM7 17l3-7 7-3-3 7Z',
  '🎯': 'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 9-9m-3 0v3h3',
  '🌱': 'M12 21v-7C5 14 3 10 3 5c6 0 9 4 9 9Zm0 3q0-9 9-9 0 9-9 9',
  '📶': 'M4 19v-1m5 1v-5m5 5v-9m5 9V5',
  '🗂️': 'M3 19V5h7l2 3h9v11ZM3 11h18',
  '⚠️': 'M12 3 2 21h20ZM12 10v4m0 3v.1',
  '🔧': 'M21 7a6 6 0 0 1-7 7l-7 7-4-4 7-7a6 6 0 0 1 7-7l-4 4 4 4Z',
  '✅': 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 12l3 3 5-6',
  '🏦': 'M2 9l10-6 10 6ZM5 12v6m5-6v6m4-6v6m5-6v6M3 21h18',
  '🏁': 'M5 21V3q4-2 8 0t7 0v11q-3 2-7 0t-8 0',
};

const aliases: Record<string, string> = {
  '🔑': '🔐', '🔒': '🔐', '💻': 'display', '📑': '📄', '📋': '📄', '🗒️': '📄',
  '🔩': '📦', '🔁': 'refresh', '🧑‍💼': '👤', '💵': '💰', '📤': '💸', '🙋': '👥',
  '⏱️': '⏰', '⏳': '⏰', '🚨': '⚠️', '🛠️': '🔧', '🏭': '🏢', '🔎': 'search',
};

@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path [attr.d]="path()" [attr.fill]="filled() ? 'currentColor' : 'none'" />
  </svg>`,
  styles: [`
    :host { display: inline-flex; flex: none; width: 1em; height: 1em; }
    svg { width: 100%; height: 100%; }
  `],
})
export class IconComponent {
  readonly name = input.required<string>();
  readonly filled = input(false);
  protected readonly path = computed(() => paths[aliases[this.name()] ?? this.name()] ?? paths['grid']);
}
