# Untitled

A 3D city on a chessboard that you can explore in a browser. The picture uses only black and white pixels, in the style of the desktop games of 1988. Tear the paper to go in.

- Walk, or ride a horse or a dirt bike over the ramps.
- Take the eight black pawns that walk on the streets.
- Walk to the chess square and play white. The pieces walk and fight for their squares.
- Meet other players. A world holds 100 guests, and nobody needs an account.

## Run

You need Node 26. The relay for other players also needs Go 1.26.

1. Install the packages: `npm install`
2. Start the page: `npm run dev`
3. Start the relay in a second terminal: `npm run relay`
4. Open `http://localhost:5180/`

The game also works without the relay. You are then alone in the city.

Use `npm test` to do all tests. Use `npm run build` to make the production files.

## Controls

| Keys | Touch | Action |
| --- | --- | --- |
| W, A, S, D | Stick | Walk or steer |
| Shift | Stick at its end | Run, or gallop |
| Space | Round button | Swing the sword, or jump on a ride |
| E | Button | Ride, get off, or play chess |
| Drag, wheel | Drag | Look around, zoom |
| Click | Tap | Go there, attack a pawn, or ride |
| I, P | Menu | Isometric view, large pixels |

Add `?at=x,y,angle` to the address to start at a different place. The units are tiles and degrees.

## Size

- The download is about 0.4 MB with compression. There are no image or model files: the code makes the city.
- The picture has about 900 rows at most, and whole-number steps make it larger. A 4K screen thus costs about the same as a small screen.
- Small parts of a building exist only near the player.

## Files

| File | Content |
| --- | --- |
| `src/city.ts` | Map, ground height, walkable tiles and paths |
| `src/kit.ts` | Solids with ink data, packed into small vertices |
| `src/props.ts`, `src/buildings.ts`, `src/places.ts` | Builders for everything that stands in the city |
| `src/cityMesh.ts`, `src/builder.worker.ts` | Chunks of the city, made away from the page |
| `src/surface.ts`, `src/ink.ts` | Surface patterns, and the 1-bit picture with outlines and sky |
| `src/signs.ts`, `src/texts.ts` | Letters for signs, and their texts |
| `src/figures.ts`, `src/actors.ts`, `src/mounts.ts` | Chess pieces, traffic, horses and bikes |
| `src/game.ts`, `src/ride.ts` | Player, camera, sword and rides |
| `src/chess.ts`, `src/match.ts` | Rules and opponent, and the figures on the giant board |
| `src/net.ts`, `server/` | Other players, and the relay that connects them |
| `src/sheet.ts`, `src/Paper.tsx` | The paper that tears |
| `src/picture.ts`, `src/main.tsx` | Scene, menu and dialogs |

## Relay

The relay uses WebTransport datagrams. Each player sends 10 bytes, 20 times a second. The relay sends one picture of the world back to each player at the same rate.

The relay makes a certificate for this computer when it starts. This certificate is good for 14 days, so restart the relay before that time.

To use a relay on a public server:

1. Get a certificate for the name of the server.
2. Start the relay with `-addr :4433`, `-cert` and `-key` for the certificate files, and `-origin` for the address of the page.
3. Set `VITE_RELAY` to the address of the relay, for example `https://relay.example:4433`, and build the page.

## Credits

- The city plan comes from an example city of [amilich/isometric-city](https://github.com/amilich/isometric-city) (MIT licence).
- The typeface is [ChiKareGo2](https://www.pentacom.jp/pentacom/bitfontmaker2/gallery/?id=3780) by Giles Booth (Creative Commons Attribution).
- The code has the MIT licence. Refer to `LICENSE`.
