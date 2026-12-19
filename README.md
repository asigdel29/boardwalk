# Untitled

A 3D city on a chessboard that you can explore in a browser. The picture uses only black and white pixels, in the style of the desktop games of 1988. Tear the paper to go in.

- Walk, or ride a horse or a dirt bike over the ramps.
- Take the eight black pawns that walk on the streets.
- Walk to the chess square and play white. The pieces walk and fight for their squares.
- Meet other players. A world holds 40 guests, and nobody needs an account.

## Run

You need Node 26.

1. Install the packages: `npm install`
2. Start the page and the relay: `npm run dev`
3. Open `http://localhost:5180/` in two windows to see two players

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
| M | Help | Sound on or off |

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
| `src/game.ts`, `src/ride.ts` | Player, camera, sword, rides and lessons |
| `src/feel.ts`, `src/sound.ts` | Sound, vibration, shake and the star of a hit |
| `src/chess.ts`, `src/match.ts` | Rules and opponent, and the figures on the giant board |
| `src/net.ts`, `api/world.ts` | Other players, and the relay that connects them |
| `src/report.ts`, `api/error.ts` | Error log |
| `src/visitor.ts`, `src/telemetry.ts`, `api/consent.ts` | Question about cookies, and the recording after a yes |
| `src/main.ts`, `src/sheet.ts`, `src/paper.ts` | Start of the page, and the paper that tears |
| `src/picture.ts`, `src/App.tsx` | Scene, menu and dialogs |

## Relay

The relay is a function on Vercel, at `/api/world`. It uses a WebSocket. Each player sends 10 bytes, 20 times a second. The relay sends one picture of the world back to each player at the same rate. A player who is alone sends and gets only one packet a second.

- **One instance is one world.** Vercel can start more than one instance. Players on different instances do not see each other.
- **Vercel ends each connection after 300 seconds.** The page opens a new one after 280 seconds and then closes the old one. If the new one reaches the same instance, the other players see no gap.
- **A world holds 40 guests**, and a maximum of 20 from one address. The next guest is alone, and tries again.
- **A player who does nothing for ten minutes leaves the world**, and comes back with the next move.

The free plan of Vercel has two limits for the relay each month:

- **180 hours with a player in the city.** Vercel counts the memory of an instance while a connection is open, also when nothing moves. The plan includes 360 GB-hours, and an instance has 2 GB.
- **10 GB of traffic from functions.** With more than about 8 players, this limit comes first.

These are measured values of the traffic, without the overhead of the network:

| Players in a world | Traffic in one hour | Hours in 10 GB |
| --- | --- | --- |
| 2 | 0.006 GB | 1700, but the memory permits only 180 |
| 10 | 0.09 GB | 110 |
| 40 | 1.2 GB | 8 |

When a project uses more than its free part, Vercel can stop the site until the next month. To change the limit of 40, change `CROWD` in `api/world.ts`. The maximum is 100, because the page has figures for 100 guests.

## Deploy

`vercel.json` has the settings for Vercel: the build, the tests, the security headers and the cache. Import the repository in Vercel. Vercel then builds each pull request as a preview, and builds `main` as the public site. If a test fails, Vercel does not publish the build.

Set these in the project on Vercel:

| Setting | Use |
| --- | --- |
| Web Analytics, Speed Insights | Switch them on. They count visits and measure loading times without cookies. |
| System environment variables | Let the build read them. The error log then shows the version. |
| `VITE_POSTHOG_KEY` | Key of a PostHog project in the United States. Without it, the site records no visits and asks no question. |

In the PostHog project, switch on the recording of visits, and switch on the setting that discards IP addresses.

## Privacy

- The page asks before it records a visit. Before a yes, it gets no code of PostHog and sends nothing to it.
- The site has one cookie with the name `visitor`. It does not exist before an answer. It stays for half a year, and the player can change the answer in Help.
- After a yes, the cookie has a random number. PostHog gets this number, so that it can connect the visits of one person. A later version of the site can use it to remember its visitors.
- After a no, the cookie has only the word `no`.
- The relay knows a page by a random number, which the page forgets when it closes. The relay uses the address of a visitor only to count the guests from one address, and keeps it only during the connection.
- The browser keeps the choice of the player about sound. The site does not send this choice.
- A browser with Global Privacy Control gives a no at each visit, without a question.
- The error log has no data about the visitor, so it also works without a yes. The server of the site sends a copy to PostHog if `VITE_POSTHOG_KEY` is there.

## Credits

- The city plan comes from an example city of [amilich/isometric-city](https://github.com/amilich/isometric-city) (MIT licence).
- The typeface is [ChiKareGo2](https://www.pentacom.jp/pentacom/bitfontmaker2/gallery/?id=3780) by Giles Booth (Creative Commons Attribution).
- The code has the MIT licence. Refer to `LICENSE`.
