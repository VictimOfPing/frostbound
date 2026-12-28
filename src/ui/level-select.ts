import type { LevelInfo } from '../core/levels.ts';
import type { Progress } from '../core/progress.ts';
import { icon, starRow } from './icons.ts';

const CHAPTERS = ['Rock', 'Cracked ice', 'One-way tiles', 'Sliding blocks'];
const PER_CHAPTER = 5;

/** Rebuilds the level grid from the saved progress. */
export function renderLevelSelect(
  root: HTMLElement,
  levels: readonly LevelInfo[],
  progress: Progress,
  onPick: (index: number) => void,
): void {
  const next = progress.nextLevel(levels.length);
  const sections = CHAPTERS.map((title, chapter) => {
    const section = document.createElement('section');
    section.className = 'chapter';
    const heading = document.createElement('h3');
    heading.textContent = title;
    const list = document.createElement('ol');

    const first = chapter * PER_CHAPTER;
    levels.slice(first, first + PER_CHAPTER).forEach((level, offset) => {
      const index = first + offset;
      const stars = progress.get(index)?.stars ?? 0;
      const unlocked = progress.isUnlocked(index);
      const button = document.createElement('button');
      button.className = 'level';
      button.classList.toggle('next', index === next && stars === 0);
      button.disabled = !unlocked;
      button.setAttribute(
        'aria-label',
        `Level ${index + 1}, ${level.name}, ${unlocked ? `${stars} of 3 stars` : 'locked'}`,
      );
      button.innerHTML =
        `<b>${index + 1}</b><span class="name">${level.name}</span>` +
        `<span class="stars">${unlocked ? starRow(stars) : icon('lock')}</span>`;
      button.addEventListener('click', () => onPick(index));
      const item = document.createElement('li');
      item.append(button);
      list.append(item);
    });
    section.append(heading, list);
    return section;
  });
  root.replaceChildren(...sections);
}
