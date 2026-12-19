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
  CLOCK["Sky: hour and weather"] --> SCENE
  CLOCK --> LAMPS["Lamp map: light of lamps and headlamps, from above"]
  SCENE --> LIGHT["Ink pass: paint times light"]
  LAMPS --> LIGHT
  LIGHT --> AIR["Ink pass: snow, water, mirror image, fog"]
  AIR --> LINES["Ink pass: lines at edges"]
  LINES --> DITHER["Ink pass: tone to dots or strokes"]
  DITHER --> SKY["Ink pass: sky, rain and star of a hit"]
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

The scene pass writes the paint, the light and one trace for each pixel. The trace has the normal, the pattern number and the distance. The ink pass reads only these values.

1. It multiplies the paint by the light, and adds the light of the lamps.
2. It adds snow, water, mirror images and fog.
3. It puts a line where the pattern, the normal or the distance changes between two pixels. The line is black in the light and white in the dark.
4. It puts a second line pixel around a figure that stands far in front of its background.
5. It compares the tone with a grid of dots. Walls that face one way get strokes, and walls that face the other way get strokes in the other direction.
6. It draws the sky and the rain.
7. It exchanges black and white inside the star of a hit.

The grid of dots turns with the camera, so that the patterns stay on the walls.

## Light, weather and the 1-bit rule

The light is real, and the picture has only black and white pixels. The code calculates each effect as a tone. The ink pass then changes the tone to dots, strokes and lines. No effect writes a pixel after the dots.

A visit starts at 10:26 with a clear sky. This is the picture that the owner approved.

| Effect | Method | Location |
| --- | --- | --- |
| Sun and moon | One light with shadows. It follows the hour on the arc of New York in spring. | `src/sky.ts`, `src/picture.ts` |
| Light from the sky and the ground | One light with two tones, which the hour and the clouds change. | `src/picture.ts` |
| Lamps, windows and headlamps | A map of 512 by 512 pixels, seen from above, adds the pools of light. Lamps and windows also shine by themselves. | `src/lamps.ts`, `src/surface.ts` |
| Materials | Marble, metal and water have a highlight from the GGX formula, with a roughness for each pattern. | `src/surface.ts` |
| Mirror images | Water and wet streets follow a ray through the trace in 20 steps. Where the ray finds nothing, the sky shows. | `src/atmosphere.ts` |
| Rain, snow, fog and storm | The street becomes wet or white, and becomes dry again later. The wind moves leaves and rain. | `src/sky.ts`, `src/atmosphere.ts` |

- **A day has 12 minutes.** The player can also set the hour and the weather in "Options".
- **The weather changes by itself.** The first 150 seconds are clear. Bad weather then takes turns with a clear sky.
- **Lightning is rare.** There are 7 seconds or more between two flashes. With the setting for less motion, the page shows no flash.

A mirror image can show only what is in the picture. A thing behind the camera or behind a wall thus has no mirror image. Light does not go from one wall to a different wall.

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
