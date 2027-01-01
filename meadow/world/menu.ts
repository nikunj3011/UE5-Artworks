import { audio, input, pause } from 'clay';
import { rest } from './touch';

/**
 * The menu, which is the bar with a few things more. The meadow stands still and silent while it is open.
 * Escape opens and closes it, and on touch screens the button does.
 */
const menu = document.getElementById('menu') as HTMLButtonElement;
const bar = document.getElementById('bar') as HTMLElement;
const sound = document.getElementById('sound') as HTMLElement;
const plans = document.getElementById('plans') as HTMLDialogElement;

function tellSound(): void {
  sound.textContent = audio.muted ? 'off' : 'on';
}
function turnSound(): void {
  audio.muted = !audio.muted;
  tellSound();
}

export function openMenu(on: boolean): void {
  if (pause.on === on) return;
  pause.on = on;
  document.body.classList.toggle('paused', on);
  menu.setAttribute('aria-expanded', String(on));
  if (on) {
    // Whatever was held on the screen is let go.
    rest();
    tellSound();
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', 'Menu, the game is paused');
    document.getElementById('continue')?.focus();
  } else {
    bar.removeAttribute('role');
    bar.removeAttribute('aria-label');
    // Give the keys back to walking.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
}

menu.addEventListener('click', () => openMenu(!pause.on));
document.getElementById('open-menu')?.addEventListener('click', () => openMenu(true));
document.getElementById('shade')?.addEventListener('click', () => openMenu(false));
document.getElementById('turn-sound')?.addEventListener('click', turnSound);
document.getElementById('replay')?.addEventListener('click', () => {
  // It does what Space does.
  input.keyboard.hold('Space', true);
  input.keyboard.hold('Space', false);
});
for (const id of ['continue', 'replay', 'restart']) document.getElementById(id)?.addEventListener('click', () => openMenu(false));

// In the open menu these keys press buttons and turn lists, as on any page. The meadow must not take them.
bar.addEventListener('keydown', (event) => {
  if (pause.on && /^(Space|Arrow|Page)/.test(event.code)) event.stopPropagation();
});
addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || plans.open) return;
  if (event.code === 'Escape') openMenu(!pause.on);
  // The meadow hears no keys while it stands still.
  if (event.code === 'KeyM' && pause.on) turnSound();
});
