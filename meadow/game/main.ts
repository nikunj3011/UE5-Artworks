import { input } from "clay";
import { updateDaylight } from "./src/field/daylight";
import { updateField } from "./src/field";
import { updateMagic } from "./src/fx/magic";
import { drawScreen } from "./src/fx/screen";
import { updateArena } from "./src/graybox/arena";
import { updateSweep } from "./src/graybox/sweep";
import { restart, reveal, updateReveal } from "./src/reveal";
import { toggleSound, updateSound } from "./src/sound";
import { camera, toFirstView, updateView, walker } from "./src/view";

export function update(dt: number): void {
    if (input.keyboard.justPressed("Space")) { restart(); toFirstView(); }
    if (input.keyboard.justPressed("KeyM")) { toggleSound(); }
    updateReveal(dt);
    updateSweep(dt);
}

export function lateUpdate(dt: number): void {
    updateView(dt);
    updateArena();
    updateDaylight(camera.position, reveal.day, dt);
    updateField(camera, walker, dt);
    updateMagic(dt);
    updateSound();
    drawScreen(camera, reveal.day, dt);
}
