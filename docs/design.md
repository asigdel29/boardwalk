# Design notes

## Goals

- Keep the look: black and white pixels, dense detail, chess theme.
- Keep the download below 20 MB. The present size is about 0.4 MB.
- Draw the city with 40 players at 60 pictures a second or more, also on a 4K screen.
- Work with a mouse and keys, and with fingers on a phone.

## Decisions

- **Code makes all shapes.** There are no models and no image files. A change to one builder changes each building of that type.
- **One material for the city.** Each vertex holds the number of its pattern. The graphics processor thus draws a full chunk in one call.
- **Four detail levels.** The shader hides solids that are smaller than a few pixels. The page makes the smallest solids only near the player.
- **The paper comes first.** The start of the page needs only 12 kB: the paper, its typeface and the styles. The city loads behind it.
- **Separate threads for slow work.** One makes the city and one thinks about the chess moves, so the picture does not stop.
- **No network wait for the player.** Each page moves its own player and draws the result in the next picture. The relay gets a copy.
- **A relay without game rules.** The relay copies states and knows nothing about the city. Its instances do not know each other, so the host can start and stop them at any time.
- **The relay is a function of the site.** It needs no other server, no certificate and no address of its own. The price is a connection over TCP: one lost packet delays the packets behind it.
- **The clock numbers the snapshots.** All instances count the same 50 ms beats. A page can thus go from one instance to another and knows which snapshot is newer.
- **A new connection replaces the old one before its end.** The page keeps the old connection until the new one gives a snapshot. An instance knows the page by its random number and gives it the same slot. On a different instance, the player comes into a different world.
- **Late drawing of other players.** The page shows them 110 ms late, between two known states. The fastest packets set the clock, so a slow packet does not make a player jump. If a state is missing, the page estimates the position for a maximum of 250 ms.
- **A hit has weight.** The world stops for 80 ms, a star turns ink to paper, and the picture shakes. The star shows at most two times a second. With the setting for less motion, the page shows no star and no shake.
- **The game forgives small errors.** A jump works up to 120 ms after the edge of a ramp, and up to 150 ms before a landing. A second blow of the sword waits for the end of the first.
- **One lesson at a time.** A lesson comes when it helps, and goes when the player does what it says.
- **Code makes all sounds.** They are square waves and noise with one bit, like the picture. There are no sound files.
- **The game goes on without its parts.** It works without a relay, without PostHog and without the chess thread. If the graphics processor stops, the page shows a message.
- **All code comes from the site.** The security policy allows no other source of scripts. The recorder of PostHog is thus part of the build, in a file that loads only after a yes.
- **Chess and street pawns are local.** Each player has a different game and different pawns.

## Limits

- Players on different instances of the relay do not see each other. A shared store, for example Redis, can connect the instances.
- The relay does not check the positions that players send. A changed page can thus put its figure at any place on the map.
- Other players have no names, no sound and no chat.
- Safari on a phone has no vibration.
- The relay runs in one region, in the east of the United States. Its distance sets the delay of the other players. Light in a cable needs about 1 ms for 100 km and back, so an answer in 2 ms is possible only nearer than 200 km.
