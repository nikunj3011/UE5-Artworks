import { Audio, MathUtils } from "three";
import { assets, audio } from "clay";
import { reveal } from "./reveal";
import { listener } from "./view";

/** The hollow wind of the graybox gives way to birdsong. All of it is made by tools/make_audio.py. */
const wind = new Audio(listener).setBuffer(assets.audio("assets/audio/wind.wav")).setLoop(true).setVolume(0.10);
const birds = new Audio(listener).setBuffer(assets.audio("assets/audio/birds.wav")).setLoop(true).setVolume(0);
const awaken = assets.audio("assets/audio/awaken.wav");
wind.play();
birds.play();

/** How much the weather leaves of the birds, and how much it adds to the wind. */
export const heard = { birds: 1, wind: 0 };
export function toggleSound(): void { audio.muted = !audio.muted; }
export function updateSound(): void {
    if (reveal.began) { audio.playOneShot(awaken, 0.85); }
    wind.setVolume(MathUtils.lerp(0.10, 0.035, reveal.day) + heard.wind);
    birds.setVolume(0.34 * MathUtils.smoothstep(reveal.day, 0.45, 1) * heard.birds);
}
