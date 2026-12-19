# Design notes

## Goals

- Keep the look: black and white pixels, dense detail, chess theme.
- Keep the download below 20 MB. The present size is about 0.6 MB.
- Draw the city with 100 players at 60 pictures a second or more, also on a 4K screen.
- Work with a mouse and keys, and with fingers on a phone.

## Decisions

- **Code makes all shapes.** There are no models and no image files. A change to one builder changes each building of that type.
- **One material for the city.** Each vertex holds the number of its pattern. The graphics processor thus draws a full chunk in one call.
- **Four detail levels.** The shader hides solids that are smaller than a few pixels. The page makes the smallest solids only near the player.
- **Separate threads for slow work.** One makes the city and one thinks about the chess moves, so the picture does not stop.
- **A relay without game rules.** The relay copies states and knows nothing about the city. Each page owns its player.
- **Late drawing of other players.** The page shows them 110 ms late, between two known states. If a state is missing, the page estimates the position for a maximum of 250 ms.
- **Chess and street pawns are local.** Each player has a different game and different pawns.

## Limits

- The relay has no certificate for a public address. Put a certificate in the relay before you use it on the internet.
- The relay does not check the positions that players send. A changed page can thus put its figure at any place on the map.
- Other players have no names, no sound and no chat.
