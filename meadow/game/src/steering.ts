import { MathUtils } from "three";
import { KeyboardCode, input } from "clay";

export function held(a: KeyboardCode, b: KeyboardCode): number { return input.keyboard.isDown(a) || input.keyboard.isDown(b) ? 1 : 0; }
/** Which way the visitor wants to go, by the keys or the stick: ahead and to the right, each from -1 to 1. */
export function steering(): { ahead: number; aside: number } {
    const { x, y } = input.stick;
    return {
        ahead: MathUtils.clamp(held("KeyW", "ArrowUp") - held("KeyS", "ArrowDown") + y, -1, 1),
        aside: MathUtils.clamp(held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft") + x, -1, 1),
    };
}
