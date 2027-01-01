import { assets, preload, run } from 'clay';
import feathers from './world/data/feathers.json';
import sky from './world/data/sky.json';
import './world/menu';
import './world/touch';

const note = document.getElementById('note');

/** The address holds the number of the scene, so any scene can be kept, shared and opened again. */
function openScene(number: number): void {
  const address = new URL(location.href);
  address.searchParams.set('scene', String(number));
  // Each scene has an hour and weather of its own.
  address.searchParams.delete('weather');
  address.searchParams.delete('time');
  address.searchParams.delete('level');
  location.assign(address);
}
/** A level plays in a scene of its own choosing. */
function openLevel(name: string): void {
  const address = new URL(location.href);
  address.search = '';
  address.searchParams.set('level', name);
  location.assign(address);
}
const anyScene = () => 1 + Math.floor(Math.random() * 999999);

const inSky = new URLSearchParams(location.search).get('level') === 'sky';
const inLevel = new URLSearchParams(location.search).get('level') === 'feathers';
if (inSky) document.body.classList.add('level', 'sky');
else if (inLevel) {
  // The files of the meadow read the number of the scene from here.
  const address = new URL(location.href);
  address.searchParams.set('scene', String(feathers.scene));
  address.searchParams.delete('time');
  address.searchParams.delete('weather');
  history.replaceState(null, '', address);
  document.body.classList.add('level');
} else if (!new URLSearchParams(location.search).has('scene')) {
  const address = new URL(location.href);
  address.searchParams.set('scene', String(anyScene()));
  history.replaceState(null, '', address);
}
document.getElementById('new-scene')?.addEventListener('click', () => openScene(anyScene()));
document.getElementById('original')?.addEventListener('click', () => openScene(0));
document.getElementById('open-feathers')?.addEventListener('click', () => openLevel('feathers'));
document.getElementById('open-sky')?.addEventListener('click', () => openLevel('sky'));
addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === 'KeyN') openScene(anyScene());
  if (event.code === 'KeyO') openScene(0);
  if (event.code === 'KeyL') openLevel('feathers');
  if (event.code === 'KeyK') openLevel('sky');
});

/** The page in public/effects: which effects the meadow has, and what is still to do. It is only loaded once somebody opens it. */
const plans = document.getElementById('plans') as HTMLDialogElement;
function openPlans(): void {
  if (plans.open) return;
  if (!plans.querySelector('iframe')) {
    const page = document.createElement('iframe');
    page.src = 'effects/index.html#todo';
    page.title = 'Effects and to-do list';
    // Escape closes it from inside the page as well.
    page.addEventListener('load', () => page.contentWindow?.addEventListener('keydown', (event) => event.key === 'Escape' && plans.close()));
    plans.prepend(page);
  }
  plans.showModal();
}
document.getElementById('open-plans')?.addEventListener('click', openPlans);
plans.querySelector('button')?.addEventListener('click', () => plans.close());
// A click beside it closes it, and its keys do not reach the meadow.
plans.addEventListener('click', (event) => event.target === plans && plans.close());
plans.addEventListener('keydown', (event) => event.stopPropagation());
addEventListener('keydown', (event) => {
  if (event.code === 'KeyI' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) openPlans();
});

/** A list on the page, and a key for the next entry. What is picked goes into the address, so it can be shared too. */
function offer(name: string, key: string, kinds: { kind: string; name: string }[], now: () => string, turnTo: (kind: string) => void): void {
  const list = document.getElementById(name) as HTMLSelectElement;
  for (const { kind, name: label } of kinds) list.add(new Option(label, kind));
  list.value = now();
  const turn = (kind: string) => {
    turnTo(kind);
    list.value = kind;
    const address = new URL(location.href);
    address.searchParams.set(name, kind);
    history.replaceState(null, '', address);
  };
  list.addEventListener('change', () => {
    turn(list.value);
    // Give the keys back to walking.
    list.blur();
  });
  addEventListener('keydown', (event) => {
    if (event.code !== key || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const at = kinds.findIndex(({ kind }) => kind === now());
    turn(kinds[(at + 1) % kinds.length].kind);
  });
}

/** The level in the sky brings a world of its own, so nothing of the meadow is built for it. */
async function startSky(): Promise<void> {
  if (note) note.textContent = 'The cat is waking up…';
  const name = document.getElementById('name');
  if (name) name.textContent = sky.name;
  await preload([
    'assets/audio/wind.wav', 'assets/textures/field/rock.png', 'assets/textures/field/clouds.png',
    ...['pop', 'power', 'piano-low', 'piano-mid'].map((sound) => `feathers/${sound}.wav`),
  ]);
  const { drawSky, restartSky, updateSky } = await import('./world/sky');
  document.getElementById('restart')?.addEventListener('click', restartSky);
  run({ update: updateSky, lateUpdate: drawSky });
  note?.remove();
}

try {
  if (inSky) await startSky();
  else await startMeadow();
} catch (error) {
  console.error(error);
  if (note) note.textContent = 'The meadow could not start. It needs a browser with WebGL 2.';
}

async function startMeadow(): Promise<void> {
  // Clay loads a game's files and bakes its models before the game starts. Here that is done by hand.
  await preload([
    ...['rocks', 'scree'].map((name) => `assets/models/${name}.glb`),
    ...['wind', 'birds', 'awaken'].map((name) => `assets/audio/${name}.wav`),
    ...['clouds', 'cover', 'leaves', 'life', 'rock', 'rockface'].map((name) => `assets/textures/field/${name}.png`),
    ...['sky', 'tile', 'tile_normal'].map((name) => `assets/textures/graybox/${name}.png`),
    'weather/rain.wav', 'weather/thunder.wav', 'weather/crickets.wav',
    ...(inLevel ? ['punch', 'burst', 'howl', 'take', 'slash', 'rail', 'pop', 'power', 'piano-low', 'piano-mid', 'piano-high'].map((name) => `feathers/${name}.wav`) : []),
  ]);
  const { default: bakeArena } = await import('./game/models/arena');
  assets.provide('assets/models/arena.glb', await bakeArena());

  // Phones get the author's lighter version.
  const { settings } = await import('./game/src/settings');
  settings.rich = !matchMedia('(pointer: coarse)').matches;

  const { seed, title } = await import('./game/src/field/scenery');
  const name = document.getElementById('name');
  if (name) name.textContent = inLevel ? feathers.name : seed === 0 ? title : `${title}, scene ${seed}`;

  const game = await import('./game/main');
  const { furnish, updateWorld } = await import('./world');
  await furnish(!inLevel);

  if (inLevel) {
    const { restartLevel, updateLevel } = await import('./world/feathers');
    document.getElementById('restart')?.addEventListener('click', (event) => {
      restartLevel();
      // Give the keys back to walking.
      (event.currentTarget as HTMLElement).blur();
    });
    restartLevel();
    run({
      update(dt) {
        updateWorld(dt);
        updateLevel(dt);
      },
      lateUpdate: game.lateUpdate,
    });
    note?.remove();
  } else {
    const time = await import('./world/daytime');
    offer('time', 'KeyT', time.hourKinds, time.hourNow, time.turnHour);
    const weather = await import('./world/weather');
    offer('weather', 'KeyC', weather.weatherKinds, weather.weatherNow, weather.turnWeather);
    const { saveLayout } = await import('./world/layout');
    document.getElementById('save-layout')?.addEventListener('click', saveLayout);
    addEventListener('keydown', (event) => {
      if (event.code === 'KeyX' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) saveLayout();
    });

    run({
      update(dt) {
        game.update(dt);
        updateWorld(dt);
      },
      lateUpdate: game.lateUpdate,
    });
    note?.remove();
  }
}
