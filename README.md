# Boardwalk

[![check](https://github.com/asigdel29/boardwalk/actions/workflows/check.yml/badge.svg)](https://github.com/asigdel29/boardwalk/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

This project is a 3D city on a chessboard that you can explore in a browser. The picture uses only black and white pixels, in the style of the desktop games of 1988. It is also the portfolio of [Anu Sigdel](https://untitled-game-seven.vercel.app/about). Tear the paper to go in.

![The guide shows a sign over the street.](docs/share.png)

## Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Usage](#usage)
- [Configuration](#configuration)
- [Deployment](#deployment)
- [Tests](#tests)
- [Project structure](#project-structure)
- [Privacy](#privacy)
- [Documentation](#documentation)
- [Contributions](#contributions)
- [Security](#security)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## Overview

The city has 50 by 50 tiles. A tile is 8 m wide. All shapes, signs and sounds come from code, so the game has no model, image or sound file. The full download is about 0.4 MB with compression.

The picture has about 900 rows on each screen. The page makes each picture pixel larger in whole steps, so a 4K screen costs about the same as a small screen.

Other players are in the same city. Nobody needs an account. The game also works when no other part of the system answers.

## Features

- Follow the guide. Your horse goes behind the guide by itself, and stops at ten signs about the work of Anu. Steer at any time to take the reins back.
- Select a sign to read its text. The page `/about` has the same texts without the game.
- Walk, run, and ride a horse or a dirt bike over the ramps.
- Take the eight black pawns that walk on the streets.
- Walk to the chess square and play white. The pieces walk and fight for their squares.
- Meet other players. One world holds 40 guests.
- Stay for the evening. A day has 12 minutes, with rain, storm, snow and fog. The lamps and the windows shine at night.
- Set the hour and the weather, if you do not want to wait.
- Find the 16 lost pieces of White. Some of them are in the air, and only a jump gets them.
- Open the map to see pawns, rides, players and lost pieces. Tap the map to walk there. The map can also show where players spend their time.
- Stop the city in the photo mode, move a free camera, and save a postcard.
- Change to the isometric view of the full city.
- Hear each thing from its place: cars, the train, steps, birds, crickets and thunder. Four old pieces of music play quietly, one for each moment.
- Read the page in English, Spanish, French, German or Portuguese. The signs in the city stay in English.
- Play with a mouse and keys, with fingers on a phone, or with a controller. You can change each key.

## Architecture

~~~mermaid
flowchart LR
  subgraph Browser["Browser of a player"]
    PAPER["Paper: first page"]
    GAME["Game: player, rides, camera"]
    CITY["City threads: shapes"]
    CHESS["Chess thread: moves"]
    PICTURE["Picture: WebGPU or WebGL 2"]
    LINK["Link: other players"]
  end
  subgraph Vercel["Vercel"]
    FILES["Static files"]
    WORLD["/api/world: relay"]
    CONSENT["/api/consent: cookie"]
    ERROR["/api/error: error log"]
    FLAGS["/api/flags: switches"]
    ROAD["/pawn: road to PostHog"]
  end
  POSTHOG["PostHog"]
  FILES -->|HTTPS| PAPER
  PAPER --> GAME
  CITY --> PICTURE
  CHESS --> GAME
  GAME --> PICTURE
  GAME <--> LINK
  LINK <-->|WebSocket| WORLD
  Browser -->|answer about cookies| CONSENT
  Browser -->|errors| ERROR
  FLAGS -->|parts that are off| Browser
  Browser -->|visit, only after a yes| ROAD
  ROAD --> POSTHOG
  ERROR --> POSTHOG
~~~

| Part | File | Job |
| --- | --- | --- |
| Paper | `src/main.ts`, `src/paper.ts` | Shows the first page at once, and loads the game behind it. |
| Game | `src/game.ts`, `src/ride.ts`, `src/sword.ts` | Moves the player and the rides, and does what the player orders. |
| Camera | `src/eye.ts`, `src/photo.ts` | Follows the player, or goes free in the photo mode. |
| Walls | `src/walls.ts` | Stop a walker, a ride, the camera and a tap. |
| Tour | `src/tour.ts`, `src/stops.ts`, `src/gantry.ts` | Leads the player from sign to sign, and makes the signs. |
| Streets | `src/streets.ts` | Moves the people, the pawns and the cars, and tells who waits for whom. |
| Texts of the signs | `about.html`, `src/SignPage.tsx` | One page about the maker. A sign shows one section of it. |
| City threads | `src/builder.worker.ts`, `src/buildings.ts` | Make the shapes of the city, away from the page. |
| Chess thread | `src/opponent.worker.ts` | Finds the moves of the black pieces. |
| Controls | `src/hands.ts`, `src/keys.ts`, `src/pad.ts`, `src/focus.ts` | Change keys and buttons to orders, also in the dialogs. |
| Picture | `src/picture.ts`, `src/ink.ts` | Draws the scene and changes it to black and white pixels. |
| Link | `src/net.ts` | Sends the position of the player, and gives smooth positions of the others. |
| Relay | `api/world.ts` | Sends the positions of all guests to all guests. It knows no rules of the game. |
| Cookie function | `api/consent.ts` | Keeps the answer of the visitor about cookies. |
| Error log | `api/error.ts` | Writes the errors of the page to the log. |

## Requirements

| Where | Requirement |
| --- | --- |
| Player | A browser with WebGPU or WebGL 2 |
| Development computer | Node 26 |
| Full gate | [Bun](https://bun.sh) 1.4 and Python 3.12 or later |
| Site | A Vercel account. The free plan is sufficient for a start. |

## Quick start

1. Clone the repository:

   ~~~bash
   git clone https://github.com/asigdel29/boardwalk.git
   cd boardwalk
   ~~~

2. Install the packages:

   ~~~bash
   npm install
   ~~~

3. Start the page and the relay:

   ~~~bash
   npm run dev
   ~~~

4. Open `http://localhost:5180/` in two windows to see two players.

## Usage

| Keys | Touch | Controller | Action |
| --- | --- | --- | --- |
| W, A, S, D, or arrows | Stick | Left stick, or direction buttons | Walk or steer |
| Shift | Stick at its end | Left stick at its end, or a press on it | Run, or gallop |
| W, S | Stick | Right and left trigger | Gas and brake on a ride |
| Space | Round button | A | Swing the sword, or jump on a ride |
| E | Button | X | Ride, get off, play chess, or read a sign |
| T | Button | Right bumper | Start or stop the guided tour |
| Drag, wheel | Drag | Right stick | Look around, zoom |
| Click | Tap | | Go there, attack a pawn, ride, or read a sign |
| I, P | Menu "View" | Y | Isometric view, large pixels |
| F | Menu "View" | Left bumper | Photo mode |
| C | Menu "View" | Back | Map |
| M, N | Options | Start | Sound on or off, music on or off |
| | Options | Start | Set the hour, the weather and the language |

<img src="docs/phone.png" alt="The game on a phone: the stick is on the left, and the buttons are on the right" width="300">

On the chessboard, the movement keys or the direction buttons move a frame from square to square. Space or A chooses the square under the frame.

In the photo mode, the movement keys or the left stick move the camera. E or the right trigger moves it up. Shift or the left trigger moves it down. The wheel changes the lens. Space or A takes the picture. Escape or B ends the mode.

To change a key, open "Options" and then "Keys...". If a different action has the new key, the two actions exchange their keys.

Add `?at=x,y,angle` to the address to start at a different place. The units are tiles and degrees. The tour then does not start by itself.

## Configuration

| Setting | Location | Content |
| --- | --- | --- |
| `VITE_POSTHOG_KEY` | Environment variable in Vercel | Key of a PostHog project in the United States. Without it, the site records no visits and asks no question. |
| `EDGE_CONFIG` | Environment variable in Vercel, set by the store | Address of the store with the switches. `docs/deploy.md` tells how to turn a part of the game off without a release. |
| `CROWD`, `TOGETHER` | `api/world.ts` | Most guests in one world, and most guests from one address. |
| `LIMIT` | `checks/size.ts` | Most bytes of the built site. |
| Headers, cache, rewrites | `vercel.json` | The security policy of the site and the road to PostHog. |

## Deployment

Vercel builds each pull request as a preview, and builds `main` as the public site. If a test fails, Vercel does not publish the build. `docs/deploy.md` gives the procedures.

## Tests

| Command | Content |
| --- | --- |
| `npm test` | Map, sky, keys, controller, lost pieces, music, places of sounds, languages, switches, time on tiles, rides, tour, chess, paper, network, relay and site functions. |
| `npm run build` | Types of all files, and the production files. |
| `sh scripts/gate.sh` | All tests, the size limit, the code quality numbers and the factory declaration. |
| `sh scripts/gate.sh origin/main` | The same, and the comparison with the base. CI does the same for each pull request. |

## Project structure

~~~text
boardwalk/
  src/           The page: city, picture, game, chess, network, paper
  api/           Functions on Vercel: relay, cookie, error log, switches
  public/        Icon, and the files for search engines
  docs/          Design documents, deploy procedures, correction ledger
  factory/       Declaration of the software factory, and its guides
  checks/        Checks that the gate runs
  scripts/       The gate, and the slop gate
  templates/     Template for a new feature
  vercel.json    Build, headers, cache and rewrites
~~~

## Privacy

- The page asks before it records a visit. Before a yes, it gets no code of PostHog and sends nothing to it.
- The site has one cookie with the name `visitor`. It does not exist before an answer. It stays for half a year, and the player can change the answer in Options.
- After a yes, the cookie has a random number. PostHog gets this number, so that it can connect the visits of one person. A later version of the site can use it to remember its visitors.
- After a yes, PostHog also gets the seconds that the player spent on each tile, and the places of clicks on the page.
- After a no, the cookie has only the word `no`.
- The relay knows a page by a random number, which the page forgets when it closes. The relay uses the address of a visitor only to count the guests from one address, and keeps it only during the connection.
- The browser keeps the choices about sound, music and language, the changed keys, the lost pieces that the player has found, and that the player knows the tour. The site does not send them.
- A browser with Global Privacy Control gives a no at each visit, without a question.
- The error log has no data about the visitor, so it also works without a yes. The server of the site sends a copy to PostHog if `VITE_POSTHOG_KEY` is there.

## Documentation

| Document | Content |
| --- | --- |
| `docs/design.md` | Goals, decisions and limits. |
| `docs/picture.md` | How the code makes the city and draws it in black and white. |
| `docs/sound.md` | How the code makes the sounds, their places and the music. |
| `docs/relay.md` | Packets, connections, limits and traffic of the relay. |
| `docs/deploy.md` | Procedures for Vercel, PostHog and a failed release. |
| `docs/correction-ledger.md` | Corrections that occurred again, and the check that stops each one. |
| `SDLC.md` | What a repository must give to the agents that work in it. |
| `AGENTS.md` | Rules for a change in this repository. |

Each document owns one mechanism. When a document and the code disagree, correct the document first.

## Contributions

`CONTRIBUTING.md` gives the steps for a change. The owner merges each pull request.

## Security

Do not open a public issue for a security problem. Send a private report through [GitHub security advisories](https://github.com/asigdel29/boardwalk/security/advisories/new). `SECURITY.md` gives the scope.

## License

This project uses the MIT License. See [LICENSE](LICENSE). `NOTICE.md` lists the parts with a different source.

## Acknowledgements

- [amilich/isometric-city](https://github.com/amilich/isometric-city) (MIT): the city plan comes from one of its example cities.
- [ChiKareGo2](https://www.pentacom.jp/pentacom/bitfontmaker2/gallery/?id=3780) by Giles Booth (Creative Commons Attribution): the typeface.
- [three.js](https://threejs.org/) (MIT): the renderer.
- [Open Factory Spec](https://github.com/warpdotdev/open-factory-spec) by Warp (MIT): the format of `factory/`.
