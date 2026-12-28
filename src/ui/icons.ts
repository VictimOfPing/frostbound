const PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  sound: '<path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
  muted: '<path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4"/>',
  undo: '<path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10H9"/>',
  restart: '<path d="M19 12a7 7 0 1 1-2.2-5.1M19 3v4.5h-4.5"/>',
  hint: '<path d="M9 18h6M10 21h4M8.5 14.5a6 6 0 1 1 7 0L15 16H9z"/>',
  lock: '<path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z"/>',
  star: '<path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z"/>',
} as const;

export type IconName = keyof typeof PATHS;

export const icon = (name: IconName, className = '') =>
  `<svg viewBox="0 0 24 24" class="${className}" aria-hidden="true">${PATHS[name]}</svg>`;

/** Three stars, with the earned ones filled in. */
export const starRow = (earned: number) =>
  [1, 2, 3].map((n) => icon('star', n <= earned ? 'on' : '')).join('');
