# Design

This document gives the goals, the decisions and the limits. `picture.md`, `sound.md` and `relay.md` describe the three large mechanisms.

## Goals

- Keep the look: black and white pixels, dense detail, chess theme.
- Show who made the city in the first minute, also to a reader who does not play.
- Keep the download below 20 MB. The present size is about 0.4 MB.
- Draw the city with 40 players at 60 pictures a second or more, also on a 4K screen.
- Work with a mouse and keys, with fingers on a phone, and with a controller.

## Decisions

### Start

- **The paper comes first.** The start of the page needs only 12 kB: the paper, its typeface and the styles. The city loads behind it.
- **One lesson at a time.** A lesson comes when it helps, and goes when the player does what it says.

### Game

- **No network wait for the player.** Each page moves its own player and draws the result in the next picture. The relay gets a copy.
- **A hit has weight.** The world stops for 80 ms, a star turns ink to paper, and the picture shakes. The star shows at most two times a second. With the setting for less motion, the page shows no star and no shake.
- **The game forgives small errors.** A jump works up to 120 ms after the edge of a ramp. It also works up to 150 ms before a landing. A second blow of the sword waits for the end of the first.
- **The compiler checks the languages.** The English text is the name of each text. A text without a translation in each language does not compile. The page loads only the language that it shows.
- **An order has a name, and a key has an order.** The game knows "strike", not "Space". The player can thus change each key, and the texts show the new one.
- **A controller can do everything.** Its direction buttons move through the menus and over the chessboard. The middle 15 percent of a stick does nothing, and small moves of a stick are fine.
- **Code makes all sounds and all music.** They are square waves and noise with one bit, like the picture. The music is so old that it belongs to nobody.
- **Chess, street pawns and lost pieces are local.** Each player has a different game, different pawns and different finds.
- **The sky belongs to the page.** Each player has a different hour and weather, so that each visit starts with the same clear morning.

- **A found piece stays found.** The browser keeps the list, so a player can go on in the next visit.
- **The photo mode stops the world, not the network.** The other players continue to move. A picture file has whole dots, because the page makes each picture pixel larger in whole steps.
- **The map is a drawing of the plan.** It comes from the same text that makes the city, so the two always agree.

### Tour

- **The tour starts by itself one time.** A new player sees the name of the maker after about four seconds. The tour does not start by itself if the system asks for less motion.
- **The player can always take the reins.** Each order to steer ends the tour. The tour later goes on with the next sign.
- **The guide knows the streets.** The way to a sign never goes against a ramp, because the high end of a ramp is a wall. A player on a street without a way out starts on the nearest street that has one.
- **The riders are part of the traffic.** Both stay in the lane on the right side. Cars wait before the crossings that the tour soon passes, and people do not step in front of a rider. A test rides whole tours through the traffic and fails at each contact.
- **Nothing interrupts the tour.** The black pawns do not fight, and no line about a lost piece shows. The question about cookies comes after the last sign. A visitor who leaves before that gets no question, and the site does not record them.
- **The texts have one source.** The signs show the sections of `about.html`. The page also works without JavaScript, for search engines and for readers without much time.
- **The signs are in English.** The buttons of the guide have the language of the player.

### System

- **A switch turns a part off without a release.** Each large part has one, and everything is on without an answer from the server. The page asks one time, behind the paper.
- **The heat stays small.** The page counts seconds on tiles of 8 m, not a path. The map shows only the players that this page has seen.
- **The game goes on without its parts.** It works without a relay, without PostHog and without the chess thread. If the graphics processor stops, the page shows a message.
- **All code comes from the site.** The security policy allows no other source of scripts. The recorder of PostHog is thus part of the build, in a file that loads only after a yes.
- **The build leaves out the code for headsets.** The library has this code for each page, and the game cannot use it. `src/noHeadset.ts` takes its place and saves 6 kB.
- **The build knows only two lights.** The library has a list of 9 lights and 13 materials for pages that choose them late. `src/lights.ts` takes its place and saves 11 kB.
- **Preact draws the menus.** It does the same work as React on this page, and it is 66 kB smaller.
- **A check is better than a rule in a text.** `scripts/gate.sh` runs all checks, and CI runs the same script.

## Limits

- Players on different instances of the relay do not see each other.
- The relay does not check the positions that players send. A changed page can thus put its figure at any place on the map.
- Other players have no names, no voice and no chat.
- Safari on a phone has no vibration.
- The relay runs in one region, in the east of the United States. Its distance sets the delay of the other players. Light in a cable needs about 1 ms for 100 km and back. An answer in 2 ms is thus possible only nearer than 200 km.
