import type { Tornado } from './types';

/** Where the foot of the tornado is, in metres from the middle of the meadow. It wanders to and fro ahead, always outside where people walk. */
export function tornadoAt(seconds: number, settings: Tornado): { x: number; z: number } {
  if (settings.at) return { x: settings.at[0], z: settings.at[1] };
  const turn = (seconds / settings.turnSeconds) * Math.PI * 2;
  const way = ((settings.sweep * (0.75 * Math.sin(turn) + 0.25 * Math.sin(turn * 2.3 + 1))) * Math.PI) / 180;
  const distance = settings.near + (settings.far - settings.near) * (0.5 + 0.5 * Math.sin(turn * 0.7 + 2));
  return { x: Math.sin(way) * distance, z: -Math.cos(way) * distance };
}

/** How far the middle of the funnel hangs to the side at a height from 0, the foot, to 1, the cloud. In parts of its whole height. */
export function funnelBend(height: number, seconds: number): { x: number; z: number } {
  const free = Math.sin(height * Math.PI * 0.5);
  return {
    x: free * (0.16 * Math.sin(seconds * 0.23) + 0.05 * Math.sin(height * 5 - seconds * 0.9)),
    z: free * (0.1 * Math.cos(seconds * 0.19) + 0.05 * Math.cos(height * 4.2 - seconds * 0.8)),
  };
}

/** How wide it is there, in metres from its middle. */
export function funnelWidth(height: number, settings: Tornado): number {
  return settings.foot + (settings.top - settings.foot) * (0.25 * height + 0.75 * height ** 3.2);
}
