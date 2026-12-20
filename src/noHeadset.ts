// Takes the place of the part of three that draws for headsets. This game has no such mode, and the part is heavy.
// `vite.config.ts` puts this file there. The fields are those that the renderer reads.

/** A headset that is never there. */
export default class NoHeadset {
  /** Asked before each picture: draw for a headset? */
  readonly isPresenting = false;
  /** The renderer turns this off and on again around its own work. */
  enabled = false;

  /** A headset could show the room behind the picture. */
  getEnvironmentBlendMode(): undefined {}
}
