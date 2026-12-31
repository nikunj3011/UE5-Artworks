/**
 * The shapes of the data files. Lengths are metres, angles degrees, times seconds and colours #RRGGBB.
 * Nothing in this folder may use three.js or the browser, so that it can be rewritten line by line for another engine.
 */
export interface Rule {
  /** A fixed spot, x and z. Leave it out to have a new spot picked in every scene. */
  at?: [number, number];
  /** Where a picked spot may be: on the bare ground in the middle, on the grass around it, or, for those who walk, along the edge between them. */
  where?: 'clearing' | 'grass' | 'edge';
  count?: number;
  /** For `grass`: how far from the middle, nearest and farthest. */
  near?: number;
  far?: number;
  /** Which way it faces, counter-clockwise from above. Left out, a picked spot turns any way. */
  turn?: number;
}

export interface Place {
  x: number;
  y: number;
  z: number;
  /** Degrees. */
  turn: number;
}

export interface Campfire {
  on: boolean;
  place: Rule;
  size: number;
  flame: { height: number; width: number; speed: number; colors: string[] };
  sparks: { count: number; rise: number; spread: number; seconds: number; size: number };
  light: { color: string; strength: number; reach: number; flicker: number };
}

export interface Model {
  /** A file in public/models. */
  file: string;
  /** How high it stands. The file's own size does not matter. */
  height: number;
  place: Rule;
  /** Degrees to turn the file so that it faces the right way. */
  facing?: number;
  /** How far to lift it, or below 0 to sink it into the ground. */
  lift?: number;
  /** Nobody can walk closer to its middle than this. Left out, it is taken from the model's width; 0 lets people through. */
  solid?: number;
  /** The animation to play, by name. Left out, the first one in the file. */
  play?: string;
  /** `painted` shades it like the meadow, `own` keeps the file's materials. */
  look?: 'painted' | 'own';
}

/**
 * Smoke from a chimney. `at`: its mouth, in metres from the foot of the prop, before that is turned. `count` puffs are in the air at once, each for so many `seconds`.
 * `rise`: how high they get, `drift`: how far a breeze carries them, `size`: how wide they are at first and at last, all in metres. `strength`: how thick it is, 0 to 1.
 */
export interface Smoke {
  at: [number, number, number];
  count: number;
  seconds: number;
  rise: number;
  drift: number;
  size: [number, number];
  color: string;
  strength: number;
}

/** A building or a tree of a level. It stands at a fixed spot, `place.at`, and `turn` says where its front looks. */
export interface Prop extends Model {
  /** From this height on, in metres, it gets narrower up to its top, as under a roof. Left out, its sides go straight up. */
  eaves?: number;
  /** A part of the file that turns about its own middle like a wheel seen from the front: its name, and how many seconds a turn takes. `gusts`: how unevenly, 0 to 1. */
  turns?: { part: string; seconds: number; gusts: number };
  smoke?: Smoke;
}

/** One kind of weather. Every number may be mixed freely with the others. */
export interface Weather {
  /** What the page calls it. */
  name: string;
  /** How often a new scene opens with it, against the others. */
  chance: number;
  /** How far clouds close the sky, 0 to 1. */
  clouds: number;
  /** What the light is multiplied by under the clouds. */
  light: string;
  /** The colour of the horizon and of fog. */
  air: string;
  /** The dark and the pale parts of the clouds. */
  roof: [string, string];
  /** Per metre: 0.006 is haze, 0.026 hides what is 60 metres off. */
  fog: number;
  /** Against the meadow's own breeze, which is 1. */
  wind: number;
  rain: number;
  snow: number;
  leaves: number;
  /** How wet the ground gets and how much snow comes to lie, 0 to 1. */
  wet: number;
  lying: number;
  /** Lightning, strikes a minute. */
  strikes: number;
  tornado: number;
  rainbow: number;
}

/** `near`, `far`: metres from the middle. `sweep`: degrees to either side. `foot`, `top`: metres from its middle to its side. */
export interface Tornado {
  /** A fixed spot, x and z. Without it, the tornado wanders. */
  at?: [number, number];
  near: number; far: number; sweep: number; turnSeconds: number; height: number; foot: number; top: number; spin: number; colors: string[]; debris: number;
  /** The colour of the dust at its foot. */
  dust?: string;
}

export interface WeatherSettings {
  /** How long the sky takes to change, and the ground to get wet, dry, white and green again. */
  change: { seconds: number; wetSeconds: number; drySeconds: number; snowSeconds: number; meltSeconds: number };
  types: Record<string, Weather>;
  rain: { count: number; speed: number; length: number; width: number; color: string; strength: number; splashes: number };
  snow: { count: number; speed: number; size: number; sway: number; color: string };
  leaves: { count: number; speed: number; size: number; colors: string[] };
  /** `spread`: degrees to either side. `sheet`: how many of the strikes only light the clouds, 0 to 1. */
  lightning: { near: number; far: number; spread: number; height: number; sheet: number; flash: number; color: string };
  tornado: Tornado;
  /** Degrees: which way (to the right of ahead), radius, height of its middle, and breadth. */
  rainbow: { way: number; size: number; middle: number; width: number; strength: number };
  sound: { rain: number; wind: number; thunder: number };
}

/** The light at one hour. Colours here are linear light, red, green and blue, and may go above 1. */
export interface Hour {
  /** 0 to 24. The table runs on past midnight, so 27 is three in the morning. */
  hour: number;
  /** Which way the sun or moon stands: x right, y up, z back. Any length. */
  toward: [number, number, number];
  /** How strong its disc and its light are, how dark shadows are, how many stars there are, and whether it is the moon: 0 to 1. */
  disc: number;
  shadow: number;
  stars: number;
  moon: number;
  /** How much stronger fires look than by day. */
  fire: number;
  /** How light it is altogether, 1 by day. */
  level: number;
  /** Light and shade on everything, the haze, and the mist on the horizon. */
  tint: [number, number, number];
  shade: [number, number, number];
  haze: [number, number, number];
  mist: [number, number, number];
  /** The sky overhead and lower down. */
  zenith: [number, number, number];
  middle: [number, number, number];
  /** What clouds and the like are multiplied by, and what glows toward the sun are. */
  day: [number, number, number];
  beam: [number, number, number];
  discColor: [number, number, number];
}

export interface DaytimeSettings {
  /** Seconds from one time of day to another, and how long a day lasts when time passes by itself. */
  change: { seconds: number; minutesForWholeDay: number };
  /** `hour` null lets time pass. `chance`: how often a new scene opens with it, against the others. */
  kinds: Record<string, { name: string; hour: number | null; chance: number }>;
  hours: Hour[];
  /** `low` and `high`: metres above the ground. */
  fireflies: { count: number; size: number; color: string; low: number; high: number };
  sound: { crickets: number };
}

/** Where it lies is worked out in game/src/field/pond.ts, because the ground has to make room for it. */
export interface PondSettings {
  on: boolean;
  /** The least and the most, in metres. With no room for the least there is no pond. */
  radius: [number, number];
  depth: number;
  colors: { shallow: string; deep: string; ice: string };
  /** 1 is a light ripple, 0 a mirror. */
  waves: number;
  lilies: number;
  lotuses: number;
  reeds: number;
}

/** An animal or a person. Its file needs the movements named here. */
export interface Character {
  name: string;
  file: string;
  height: number;
  /** How much room it needs, from its middle. */
  width: number;
  /** Where it spends its time. */
  home: Rule;
  /** What it does when it stands still, and for how long, least and most. */
  rests: { clip: string; seconds: [number, number] }[];
  /** `speed` is how fast it goes, `stride` how fast the movement in the file would carry it at its own pace. */
  walk: { clip: string; speed: number; stride: number };
  run?: { clip: string; speed: number; stride: number };
  /** Runs away from whoever comes closer than this. */
  shy?: number;
  /** Turns to whoever comes this close, with a movement. */
  greets?: { within: number; clip: string; seconds: number };
  /** The movement for sitting by the fire at night. */
  sits?: string;
  /** What it says: `day`, `evening`, `night`, `fire`, `rain`, `snow` or `storm`. */
  says?: Record<string, string[]>;
}

/** Something floating to jump on: the middle of its top, and how far it is to its rim. With `bounce` it throws whoever steps on it that many metres up. With `float` it takes the weight off them, and they hang that many metres above it. */
export interface Platform {
  x: number;
  y: number;
  z: number;
  r: number;
  bounce?: number;
  float?: number;
}

export interface Song {
  /** How many beats it lasts before it begins again. */
  beats: number;
  notes: [beat: number, name: string, strength: number][];
}

/** One part of the feather level. The numbers run to these over `change` seconds. */
export interface FeatherStage {
  kind: 'fall' | 'wind' | 'gather' | 'whirl' | 'after';
  /** How long it lasts. null: until something happens. */
  seconds: number | null;
  change: number;
  /** How many of all the feathers are about, 0 to 1. */
  amount: number;
  /** Metres a second, and how much the air tumbles. */
  wind: number;
  wild: number;
  /** How strongly the tornado draws them in, 0 to 1. It grows along with this. */
  pull: number;
  /** How much colour is taken out of the picture, 0 to 1. */
  mute: number;
  /** One of the level's own kinds of weather, and a time of day if that changes. */
  weather: string;
  hour?: string;
}

export interface FeatherLevel {
  name: string;
  /** The number of the scene it plays in, and the time of day it begins at. */
  scene: number;
  hour: string;
  /** Where the visitor stands at first, x and z, turned to the left and looking up by so many degrees. */
  start: { at: [number, number]; turn: number; tilt: number };
  stages: FeatherStage[];
  /** The one stage there is while the tornado is switched off. */
  quiet: FeatherStage;
  feathers: {
    /** Whether there are any at all. */
    on: boolean;
    /** How many there are at most, and on phones. */
    count: number; fewer: number;
    /** Shortest and longest. `down` is the share of small fluffy ones. */
    length: [number, number]; down: number;
    /** How fast they fall in still air, slowest and quickest, and how fast they swing to and fro. */
    fall: [number, number]; sway: number;
    /** Which way the wind blows, x and z; how much of it comes in gusts, 0 to 1; how high it carries them; how far from the middle there are any. */
    way: [number, number]; gusts: number; ceiling: number; room: number;
    /** Their colours, and how many there are of each against the others. Any number of them. */
    shades: { color: string; share: number }[];
    /** The gleam on the dark ones, and the light at their edges. */
    sheen: string; edge: string;
  };
  tornado: Tornado & {
    /** Whether it comes. Without it the level stays calm. */
    on: boolean;
    at: [number, number];
    /** How fast feathers fly round and up in it, metres a second. */
    speed: number; lift: number;
    /** Nobody gets closer to its middle than this. From `sight` on the visitor feels it: a headwind of up to `against` metres a second, and a shake. */
    solid: number; sight: number; against: number; shake: number;
  };
  punch: {
    /** How close to the middle of the tornado one has to be. */
    reach: number;
    /** Seconds: drawing back, striking, holding, reaching on into the tornado with an open hand, and taking the arm back. */
    windUp: number; strike: number; hold: number; reachOut: number; back: number;
    /** Metres a second given to the feathers by a hit on the tornado, and by a punch in the air. */
    blast: number; gust: number;
    /** How far they carry, in metres: the hit to all sides, the punch in the air ahead and to its sides. At that distance about a third is left. */
    blastArea: number; gustLong: number; gustWide: number;
    /** Length of the arm in metres, with the sleeve that goes on behind the elbow. */
    arm: number;
  };
  katana: {
    /** Where it stands in the ground, x and z, which way it faces and how far it leans, in degrees, and how deep it is sunk in. */
    at: [number, number]; turn: number; lean: number; sunk: number; length: number;
    /** How close one has to be to pick it up. */
    near: number;
    /** How many slashes the tornado takes, and how much thinner each one makes it, 0 to 1. */
    slashes: number; thinner: number;
    /** Seconds: raising it, cutting, holding, and coming back up. */
    windUp: number; strike: number; hold: number; back: number;
    /** A slash sends a blade of air ahead: how far, how fast, and how far to each side it cuts, in metres. */
    range: number; speed: number; wide: number; color: string;
    /** Metres a second given to the feathers by the last slash, and by those before it. */
    blast: number; nick: number;
  };
  /**
   * How the view shakes. `seconds`: how long a jolt lasts. `strength`: how far it turns the head, in radians. Then how strong each jolt is, about 0 to 1.5:
   * a punch, a slash, a slash that wounds the tornado, and the blow that ends it. `lean`: how far the head goes along with a slash.
   * `buzz`: how hard the katana vibrates when it is picked up, and for how long.
   */
  shake: { seconds: number; strength: number; punch: number; slash: number; nick: number; last: number; lean: number; buzz: number; buzzSeconds: number };
  /** Slow motion when the tornado is hit and when it is removed: for how long, and how fast time runs in it, 1 as usual. In the second half it picks up again. */
  slow: Record<'hit' | 'last', { seconds: number; speed: number }>;
  /** What a hit on the tornado does to the lens, and for how long: how far it zooms in, 0 to 1, how far it tilts, in radians, how much it blurs and how much brighter it glows. */
  lens: { seconds: number; zoom: number; tilt: number; blur: number; bloom: number };
  /**
   * The burst of light on a dark picture when the tornado is hit and when it is removed: the two colours, and how much of the scene shows through, 0 to 1.
   * It comes once and fades once. Quick flicker can harm people with epilepsy.
   */
  burst: { light: string; dark: string; scene: number } & Record<'hit' | 'last', { seconds: number; fade: number }>;
  /** `height`: how high one jumps, in metres. `gravity`: metres a second, each second. `glow`: the colour of the platforms that throw one up, and `floatGlow` of those one floats above.
   * `bob`: how far one goes up and down while floating, in metres to either side, and `bobSeconds`: how long once up and down takes. */
  jump: { height: number; gravity: number; glow: string; floatGlow: string; bob: number; bobSeconds: number; platforms: Platform[] };
  /**
   * Slimes that hop toward the visitor. `wait`: seconds until the first, `every`: between two, which shrinks until so many as `seconds` says are destroyed, `most`: at once.
   * `size`: height, smallest and largest. `hop`: how high, `speed`: metres a second, `pause`: seconds between hops, shortest and longest.
   * `touch`: how hard one knocks the visitor back. `from`: the places they come out of the ground, x and z, one after the other.
   */
  slimes: {
    on: boolean; wait: number; every: number; seconds: number; most: number; size: [number, number]; hop: number; speed: number; pause: [number, number]; touch: number;
    colors: string[]; from: [number, number][];
  };
  /**
   * Orbs that enchant the blade. `at`: x, height and z. `near`: how close one has to come, `seconds`: how long it lasts, `again`: when the orb is back.
   * `force` and `up`: how fast slimes are blown away and into the air, in metres a second. `wider`: how much larger the blade of air is.
   * `holes`: the black holes that circle the blade meanwhile: how many, how large and how far from it, in metres, and how fast, in radians a second.
   * `tiny`: how many tiny ones there are round the field at the blade, and `rim` round its edge on the ground, each with their size in metres.
   * `field`: their gravity. Slimes within `reach` metres are drawn in at up to `pull` metres a second and led round at up to `swirl`, but no closer than `keep`.
   * With `swallows` on, there is no such limit: closer than `swallow` metres they are drawn into the blade and destroyed, which takes `swallowSeconds`.
   * `strength`: how clearly the field is seen.
   */
  power: { at: [number, number, number][]; near: number; seconds: number; again: number; force: number; up: number; wider: number; color: string; holes: { count: number; size: number; away: number; speed: number; glow: string; tiny: number; tinySize: number; rim: number; rimSize: number }; field: { reach: number; pull: number; swirl: number; keep: number; swallows: boolean; swallow: number; swallowSeconds: number; strength: number } };
  /** Buildings and trees. */
  props: Prop[];
  /**
   * Things that never seem to come closer: from `starts` metres on they look just as they did from there. `at`: their middle, x, height and z. `radius`: in metres, seen from farther off.
   * `glow`: the light around the black hole.
   */
  illusions: { glow: string; things: { kind: 'hole' | 'stone'; at: [number, number, number]; radius: number; starts: number }[] };
  /**
   * Cubes that throw back whoever comes near, from any side. `near`: how close the middle of the body may come to theirs, in metres. `push`: how fast one is thrown,
   * and `lift`: how much of it goes up when one comes from the side, in metres a second. `at`: the middle of each, x, height and z.
   */
  cubes: { size: number; near: number; push: number; lift: number; color: string; glow: string; at: [number, number, number][] };
  /**
   * Holding E in the air: for how many seconds, how fast one sinks at first and at the end, in metres a second, how fast the keys carry one, on top of walking,
   * and how quickly that follows them. `lean`: how far the view tilts to the side one flies to, `wider`: how much it widens. `wind`: how much louder the wind is.
   * `wake`: how hard the feathers behind are blown about.
   */
  fly: { seconds: number; sink: [number, number]; speed: number; turn: number; lean: number; wider: number; wind: number; wake: number };
  /**
   * Railings to jump onto and ride along. `speed`: metres a second, `fastest`: never more than this, `slope`: how much it changes downhill and uphill,
   * `boost`: how much a dash adds. `catch`: how close to a rail one has to come down, in metres.
   * `reach`: how close beside or below a rail Space takes one up to it, seen from above, and `highest`: from how far below. `hop`: how high one jumps off it.
   * `keep`: how much of the speed is left after a second in the air, 0 to 1. `lean`: how far the view tilts in bends.
   * `lines`: each rail as the points it runs through: x, height and z.
   */
  rails: {
    speed: number; fastest: number; slope: number; boost: number; catch: number; reach: number; highest: number; hop: number; keep: number; lean: number;
    color: string; glow: string; lines: [number, number, number][][];
  };
  /**
   * `speed`: metres a second, for `seconds`, then gone over `fade` seconds. `inAir`: how many before one has to land.
   * `rest`: seconds until the next one, on the ground and in the air. `wider`: how much the view widens, and `blur` how much it blurs.
   * `wake`: how hard it blows the feathers ahead aside.
   */
  dash: { speed: number; seconds: number; fade: number; inAir: number; rest: number; restInAir: number; wider: number; blur: number; wake: number };
  /** Groups of grass in other colours: how much of the meadow they cover, 0 to 1, how wide one is, in metres, and the colours. */
  grass: { share: number; size: number; colors: string[] };
  /** Soft piano music. Every note runs outward from the visitor as a ripple, and the feathers that listen to that pitch hop and light up. */
  piano: {
    /** `wait`: beats of silence before a song. `volume`: 0 to 1. */
    beatsPerMinute: number; wait: number; volume: number;
    /** How far the ripple goes, in metres, and how fast, in metres a second; how high the feathers hop, 1 for a little and 0 for not at all; the colour they light up in, how brightly, and how long it takes to fade. */
    reach: number; speed: number; hop: number; glow: string; shine: number; shineSeconds: number;
    /** How loud it is in each part of the level, 0 to 1. */
    loud: Record<FeatherStage['kind'], number>;
    /** What plays until the tornado is gone, and after that. A note is its beat, its name and how hard it is struck, 0 to 1. */
    before: Song; after: Song;
  };
  weather: Record<string, Weather>;
  sound: { punch: number; burst: number; howl: number; take: number; slash: number; rail: number; pop: number; power: number };
  /** `{left}` in `slash` stands for how many slashes are still to come. */
  words: { jump: string; rail: string; power: string; score: string; find: string; take: string; go: string; slash: string; punch: string; after: string };
  /** What is said instead on touch screens, which have buttons and no keys. */
  wordsOnTouch: Partial<FeatherLevel['words']>;
  /** What the button for the hand is called there: with the empty hand, before the katana and with it. */
  strikeButton: { punch: string; take: string; slash: string };
}
