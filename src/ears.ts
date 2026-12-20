// What the player hears in the city: the things around the hero, and the music that fits the moment.
import type { Mount, Place } from './city';
import { on } from './flags';
import type { Game } from './game';
import { PIECES } from './pieces';
import type { Thing } from './space';

/** How another player sounds, on foot or on a ride. */
const GUEST: Record<Mount | 'feet', Thing['kind']> = { feet: 'feet', horse: 'hoofs', bike: 'bike' };

/** Everything in the city that makes a noise. */
function noises({ link, streets }: Game, train: Place): Thing[] {
  const walks = (key: string, walkers: { at: Place }[]): Thing[] => walkers.map(({ at }, i) => ({ key: key + i, kind: 'feet', at }));
  return [
    { key: 'train', kind: 'train', at: train },
    ...streets.cars.map(({ at }, i): Thing => ({ key: `car${i}`, kind: 'car', at })),
    ...link.guests.seen.map((at): Thing => ({ key: `guest${at.id}${at.mount}`, kind: GUEST[at.mount ?? 'feet'], at })),
    ...walks('citizen', streets.citizens),
    ...walks('pawn', streets.standing),
  ];
}

/** Gives the ears of the player all that sounds for a moment of dt seconds, and chooses the music. Only the music goes on in the photo mode. */
export function hear(game: Game, train: Place, dt: number, night: boolean): void {
  const { feel: { music, sound, space }, hero, pieces, sky, city, eye } = game;
  if (!sound.on) return;
  const things = eye.photo || !on('space') ? [] : noises(game, train);
  const lost = PIECES.filter((_, i) => on('pieces') && !eye.photo && !pieces.found.has(i));
  const ear = { x: hero.x, y: hero.y + 1.7, z: hero.z };
  space.step(dt, ear, eye.yaw, things, lost, sky, (from, way, limit) => city.walls.castRay(from, way, limit));
  const walk = night ? 'night' : 'day';
  music.step(game.playing ? 'chess' : game.ride ? 'ride' : walk, dt);
}
