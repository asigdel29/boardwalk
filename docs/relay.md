# Relay

This document describes how players see each other. The relay is the function `api/world.ts` on Vercel, at the address `/api/world`. The page uses `src/net.ts`.

## Principles

- **The relay has no game rules.** It copies positions and knows nothing about the city.
- **One instance is one world.** Vercel can start more than one instance. Instances do not know each other, so Vercel can start and stop them at any time.
- **The page never waits for the relay.** It moves its own player at once. It shows the other players 110 ms late, between two known positions.

## A guest comes in

~~~mermaid
sequenceDiagram
  participant A as Page A
  participant R as Relay
  participant B as Page B
  A->>R: WebSocket /api/world?guest=random number
  R->>R: Check the origin, the number and the room
  R-->>A: First snapshot: slot of A
  loop Each second, while A is alone
    A->>R: Position, 10 bytes
    R-->>A: Snapshot
  end
  B->>R: WebSocket
  R-->>B: Snapshot with A
  loop Each 50 ms
    A->>R: Position
    B->>R: Position
    R-->>A: Snapshot of all guests
    R-->>B: Snapshot of all guests
  end
~~~

The relay refuses a connection in these cases:

| Status | Cause |
| --- | --- |
| 403 | The request comes from a different site, or the number of the page is not correct. |
| 426 | The request is not a WebSocket. |
| 503 | The world has 40 guests, or 20 guests from this address. |

## Packets

The page sends one position in 10 bytes. The relay ignores a packet of a different length. Each byte pattern gives a position on the map, so a bad packet cannot break a page.

| Byte | Content |
| --- | --- |
| 0 | Slot of the guest. The relay writes it, so that no page can use the slot of a different guest. |
| 1 and 2 | Position from west to east in centimetres |
| 3 and 4 | Position from north to south in centimetres |
| 5 | Height, in steps of 5 cm |
| 6 | Direction, in 256 steps of a turn |
| 7 | Ride, blow of the sword, jump |
| 8 and 9 | Angles of the ride |

A snapshot starts with two bytes: the slot of its reader and the number of the beat. The positions of all guests follow.

The clock gives the number of the beat, and not a counter. All instances thus count the same beats, and a page knows which snapshot is newer.

## A connection ends

Vercel ends each connection after 300 seconds. The page changes to a new connection after 280 seconds.

~~~mermaid
sequenceDiagram
  participant P as Page
  participant R as Relay
  P->>R: Positions on connection 1
  Note over P,R: 280 seconds pass
  P->>R: Open connection 2 with the same number
  R->>R: Same number: keep the slot
  R-->>P: First snapshot on connection 2
  P->>R: Close connection 1
  P->>R: Positions on connection 2
~~~

If the new connection reaches the same instance, the other players see no gap. On a different instance, the player comes into a different world. If a connection stops for a different reason, the page goes through these states:

~~~mermaid
stateDiagram-v2
  [*] --> Connecting
  Connecting --> Live: first snapshot
  Connecting --> Waiting: no answer in 5 s, or refused
  Live --> Waiting: closed, or no snapshot for 5 s
  Live --> Live: new connection after 280 s
  Live --> Idle: no move for 10 min
  Idle --> Connecting: next move
  Waiting --> Connecting: after 2 s, then 4 s, up to 60 s
~~~

In each state, the player can move, ride and play chess. A page that is hidden does not connect, and it takes no place in a world. The relay removes a guest after 10 seconds without a packet. A page has only one connection: the relay closes the old one a second after a new one arrives.

## Traffic and cost

The free plan of Vercel has two limits for the relay each month:

- **180 hours with a player in the city.** Vercel counts the memory of an instance while a connection is open, also when nothing moves. The plan includes 360 GB-hours, and an instance has 2 GB. A player who does nothing for 10 minutes thus leaves the world.
- **10 GB of traffic from functions.** With more than about 8 players, this limit comes first.

These are measured values of the traffic, without the overhead of the network:

| Players in a world | Traffic in one hour | Hours in 10 GB |
| --- | --- | --- |
| 2 | 0.006 GB | 1700, but the memory permits only 180 |
| 10 | 0.09 GB | 110 |
| 40 | 1.2 GB | 8 |

When a project uses more than its free part, Vercel can stop the site until the next month. To change the limit of 40, change `CROWD` in `api/world.ts`. The maximum is 100, because the page has figures for 100 guests.

## Options that were not used

- **WebTransport or UDP.** A lost packet then does not delay the packets behind it. Vercel has no UDP.
- **A server in Go.** The first version had one. It needed a second host, a certificate and a deploy of its own.
- **Redis between the instances.** All players then see each other, also on different instances. It is the next step when one instance is not sufficient.
