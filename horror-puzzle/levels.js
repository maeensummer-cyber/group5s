/* ==========================================================================
   Escape the Whispering Castle — co-op castle levels
   Legend:  # wall   . floor   1 player-1 start   2 player-2 start
            E exit gate   K key   G ghost start
   Every floor tile is reachable (open pillar layout).
   ========================================================================== */

const LEVELS = [
  {
    name: "The Lower Dungeon",
    ghostSpeed: 540,
    candle: 110,
    map: [
      "###################",
      "#1..K............E#",
      "#.###.###.###.###.#",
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
    candle: 120,
    map: [
      "###################",
      "#1....K.....K....E#",
      "#.###.###.###.###.#",
      "#....G......G.....#",
      "#.###.###.###.###.#",
      "#K................#",
      "#.###.###.###.###.#",
      "#........G........#",
      "#.###.###.###.###.#",
      "#2....K.....K.....#",
      "#.###.###.###.###.#",
      "#G..............K.#",
      "###################",
    ],
  },
  {
    name: "The Bleeding Chapel",
    ghostSpeed: 360,
    candle: 130,
    map: [
      "###################",
      "#1..K....G....K..E#",
      "#.###.###.###.###.#",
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
  "You drag each other through the last gate and collapse into the night. Behind you, the castle screams — robbed of two more.";

const REVIVE_LINES = ["you pull them back to their feet", "\"...don't leave me down here\"", "up — quickly, before it circles back"];
