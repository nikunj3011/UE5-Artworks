/**
 * Things that never seem to come closer. Beyond `starts` metres one sees them as they are. From there on they shrink exactly as fast as nearness would make them grow,
 * so they look the same size, and have the same shape, as they had from that distance.
 *
 * Gives how large such a thing has to be drawn against its own size, for an eye that is `far` metres from its middle.
 */
export function seemsFar(far: number, starts: number): number {
  return starts <= 0 ? 1 : Math.max(0.004, Math.min(1, far / starts));
}
