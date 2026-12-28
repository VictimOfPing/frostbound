import { starRow } from './icons.ts';

export interface PanelAction {
  readonly label: string;
  run(): void;
}

export interface PanelContent {
  readonly title: string;
  readonly text: string;
  readonly stars?: number;
  /** The first action is the main one. It gets the focus, so Enter always moves on. */
  readonly actions: readonly PanelAction[];
  /** What Escape does. */
  readonly onEscape: () => void;
}

const find = (id: string) => document.getElementById(id)!;

/** The dialog used for pause, win and lose. */
export class Panel {
  private readonly dialog = find('panel') as HTMLDialogElement;
  private onEscape: () => void = () => {};

  constructor() {
    this.dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.escape();
    });
  }

  /** Escape on a keyboard, or the back gesture on a phone. */
  escape(): void {
    this.close();
    this.onEscape();
  }

  get open(): boolean {
    return this.dialog.open;
  }

  show({ title, text, stars, actions, onEscape }: PanelContent): void {
    this.onEscape = onEscape;
    find('panel-title').textContent = title;
    find('panel-text').textContent = text;

    const row = find('panel-stars');
    row.innerHTML = stars === undefined ? '' : starRow(stars);
    row.toggleAttribute('hidden', stars === undefined);
    row.setAttribute('aria-label', `${stars ?? 0} of 3 stars`);
    row.querySelectorAll('svg').forEach((star, i) => (star.style.animationDelay = `${0.2 + i * 0.18}s`));

    const buttons = actions.map(({ label, run }, i) => {
      const button = document.createElement('button');
      button.textContent = label;
      button.classList.toggle('primary', i === 0);
      button.addEventListener('click', () => {
        this.close();
        run();
      });
      return button;
    });
    find('panel-actions').replaceChildren(...buttons);
    if (!this.dialog.open) this.dialog.showModal();
    buttons[0]?.focus();
  }

  close(): void {
    if (this.dialog.open) this.dialog.close();
  }
}
