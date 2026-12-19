# Sound

This document tells how the code makes the sounds, puts them in their places and plays the music. The repository has no sound file.

## From the city to the ears

~~~mermaid
flowchart LR
  CITY["Things in the city"] -->|8 nearest| VOICE["Voice: motor or steps"]
  VOICE --> WALL["Wall: low-pass filter"]
  WALL --> PLACE["Place: around the head"]
  SKY["Sky: rain, wind, thunder"] --> OUT["Output"]
  PLAYER["Player: sword, steps, ride"] --> OUT
  PLACE --> OUT
  OUT --> ECHO["Echo of the street"]
  OUT --> LIMIT["Limiter"]
  ECHO --> EAR["Loudspeaker"]
  LIMIT --> EAR
  MUSIC["Music"] --> EAR
~~~

| File | Content |
| --- | --- |
| `src/sound.ts` | The output, square waves and noise with one bit. |
| `src/feel.ts` | The sounds of the player: sword, hits, steps and landings. |
| `src/space.ts` | The sounds of the city, with their places. |
| `src/score.ts` | The notes of the music. |
| `src/music.ts` | The player of the music. |

## Places

The ears are at the head of the player and look where the camera looks. Thirty times a second, the picture gives a list of all things that can sound.

1. The eight nearest things in 70 m get a voice. All others are silent, so the cost has a limit.
2. A motor hums, and its pitch grows with the speed. Feet, hoofs and the train make a short noise after each number of metres.
3. The distance changes the pitch. A car that comes near sounds higher, and one that goes away sounds lower.
4. A ray goes from the ears to the thing. If a wall is between them, the filter keeps only the dull part of the sound.
5. The place of the thing sets the loudness and the direction. On a phone, the browser uses a simple model of the head, because the full one costs too much.

Four more rays measure how near the walls are. Walls on all sides make a strong echo, and an open place makes none.

## Air

- The weather sets the loudness of rain and wind.
- Thunder comes after the flash. It needs 3 s for 1 km, as in nature.
- Birds sing by day and crickets at night. They are silent in rain and snow.
- A lost piece within 45 m gives two high notes. The player can thus find it by ear.

## Music

| Moment | Piece |
| --- | --- |
| Walk by day | Minuet in G, Christian Petzold, 1725 |
| Walk at night | Gymnopédie No. 1, Erik Satie, 1888 |
| Ride | William Tell overture, Gioachino Rossini, 1829 |
| Chess | Prelude in C major, Johann Sebastian Bach, 1722 |

`src/score.ts` has the notes as text. The word `F#4:2` is a note with a length of two ticks, and `-` is silence. A bar with a wrong length is an error, so a test finds a missing note.

A new moment must stay for 2 s before its piece starts. After each piece, the city has 20 s to 40 s without music.

## Off

The key M stops the output, and the browser then does no work for sound. The key N stops only the music. A page in the background is silent.
