# Picture

This document describes how the code makes the city, and how it draws the city in black and white.

## From the plan to the screen

~~~mermaid
flowchart TD
  PLAN["City plan: 50 by 50 tiles"] --> ORDER["Order for each chunk of 7 by 7 tiles"]
  ORDER --> BUILD["City threads: make solids and pack them"]
  BUILD --> MESH["Page: chunks in four detail levels"]
  MESH --> CHOOSE{"Are the solids of this level large enough?"}
  CHOOSE -->|yes| SCENE["Scene pass: tone, normal, pattern number, distance"]
  CHOOSE -->|no| HIDE["Not in the picture"]
  MOVE["Players, traffic, smoke, birds"] --> SCENE
  SCENE --> LINES["Ink pass: lines at edges"]
  LINES --> DITHER["Ink pass: tone to dots or strokes"]
  DITHER --> SKY["Ink pass: sky and star of a hit"]
  SKY --> SCREEN["Screen: each picture pixel in whole steps"]
~~~

## The city

- **Code makes all shapes.** A change to one builder changes each building of that type.
- **Separate threads do the slow work.** One to three threads make the chunks near the player first. When the city is ready, one thread stays.
- **One material draws the city.** Each vertex holds the number of its pattern. The graphics processor thus draws a full chunk in one call.
- **A failed chunk does not stop the city.** The page tries a chunk three times. Then it leaves a gap.

| Level | Content | Location |
| --- | --- | --- |
| 0 and 1 | Small solids, for example bolts and window bars | Only near the player |
| 2 and 3 | Medium and large solids | In the full city |

The shader also hides each solid that is smaller than a few picture pixels. A phone hides more of them than a computer.

## The ink pass

The scene pass writes one tone and one trace for each pixel. The trace has the normal, the pattern number and the distance. The ink pass reads only these values.

1. It puts a line where the pattern, the normal or the distance changes between two pixels.
2. It puts a second line pixel around a figure that stands far in front of its background.
3. It compares the tone with a grid of dots. Walls that face one way get strokes, and walls that face the other way get strokes in the other direction.
4. It draws the sky with ruled lines and clouds.
5. It exchanges black and white inside the star of a hit.

The grid of dots turns with the camera, so that the patterns stay on the walls.

## Size of a picture pixel

The picture has about 900 rows. The page divides the height of the window by 900 and takes the nearest whole number. The result is 675 to 1350 rows on a large screen. A whole number keeps the dots clean. The menu also has a mode with about 450 rows.

| Window height in screen pixels | Screen pixels for one picture pixel | Rows |
| --- | --- | --- |
| 1080 | 1 | 1080 |
| 1440 | 2 | 720 |
| 2160 | 2 | 1080 |

## Movement

- Limbs move in 12 steps a second, as in the drawn figures of the period.
- Shadows move 30 times a second, and in whole shadow pixels. Their edges thus stay still.
- The page draws a moving thing only when it is large enough and in view.
