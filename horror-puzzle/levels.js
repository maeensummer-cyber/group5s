/* ==========================================================================
   Escape the Whispering Castle — co-op castle levels
   Legend:  # wall   . floor   1 player-1 start   2 player-2 start
            E exit    K key     G ghost start     D locked door
   Keys are spent to open doors. Locked doors seal the exit (and block
   ghosts) until a player opens them. Every key is reachable without a
   door; the doors only gate the way out. keysTotal >= doorsTotal.
   ========================================================================== */

const LEVELS = [
  {
    name: "The Lower Dungeon",
    ghostSpeed: 540,
    candle: 120,
    map: [
      "###################",
      "#1..K.........D.DE#",
      "#.###.###.###.#####",
      "#.......G.........#",
      "#.###.###.###.###.#",
      "#..K..............#",
      "#.###.###.###.###.#",
      "#.........G.......#",
      "#.###.###.###.###.#",
      "#2...........K....#",
      "#.###.###.###.###.#",
      "#................K#",
      "###################",
    ],
  },
  {
    name: "The Haunted Halls",
    ghostSpeed: 430,
    candle: 130,
    map: [
      "###################",
      "#1....K.....K.D.DE#",
      "#.###.###.###.#####",
      "#....G......G.....#",
      "#.###.###.###.###.#",
      "#K................#",
      "#.###.###.###.###.#",
      "#........G........#",
      "#.###.###.###.###.#",
      "#2....K.....K.....#",
      "#.###.###.###.###.#",
      "#G...............K#",
      "###################",
    ],
  },
  {
    name: "The Bleeding Chapel",
    ghostSpeed: 360,
    candle: 145,
    map: [
      "###################",
      "#1..K....G..D.D.DE#",
      "#.###.###.#########",
      "#......K...K......#",
      "#.###.###.###.###.#",
      "#G......K...G.....#",
      "#.###.###.###.###.#",
      "#....K.......K....#",
      "#.###.###.###.###.#",
      "#..K......G....K..#",
      "#.###.###.###.###.#",
      "#2.G..........K..K#",
      "###################",
    ],
  },
];

const CAUGHT_LINES = [
  "It found you. The floor drinks what's left.",
  "You should not have let it get so close.",
  "The dark was patient. You were not.",
];

const TIMEOUT_LINE =
  "Both torches gutter out at once. In the black, the whispers finally answer you.";

const ESCAPE_LINE =
  "You drag each other through the last door and collapse into the night. Behind you, the castle screams — robbed of two more.";

const REVIVE_LINES = ["you pull them back to their feet", "\"...don't leave me down here\"", "up — quickly, before it circles back"];

const DOOR_OPEN_LINES = ["a key turns — the door groans open for you both", "iron scrapes stone... it's open, for both of you", "the lock gives way"];
const DOOR_LOCKED_LINES = ["locked — someone needs to bring a key", "it won't budge without a key", "chained shut. find a key first"];
