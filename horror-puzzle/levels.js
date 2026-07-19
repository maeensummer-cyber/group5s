/* ==========================================================================
   The Whispering Manor — castle levels
   Legend:  # wall   . floor   P player start   E exit gate
            K key     G ghost start
   Every floor tile in these maps is reachable (open pillar layout).
   ========================================================================== */

const LEVELS = [
  {
    name: "The Lower Dungeon",
    ghostSpeed: 520,   // ms per ghost step (lower = faster)
    candle: 100,       // seconds of torchlight
    map: [
      "###################",
      "#P..K............E#",
      "#.###.###.###.###.#",
      "#.......G.........#",
      "#.###.###.###.###.#",
      "#..K..............#",
      "#.###.###.###.###.#",
      "#.........G.......#",
      "#.###.###.###.###.#",
      "#............K....#",
      "#.###.###.###.###.#",
      "#................K#",
      "###################",
    ],
  },
  {
    name: "The Haunted Halls",
    ghostSpeed: 400,
    candle: 110,
    map: [
      "###################",
      "#P....K.....K....E#",
      "#.###.###.###.###.#",
      "#....G......G.....#",
      "#.###.###.###.###.#",
      "#K................#",
      "#.###.###.###.###.#",
      "#........G........#",
      "#.###.###.###.###.#",
      "#.....K.....K.....#",
      "#.###.###.###.###.#",
      "#G..............K.#",
      "###################",
    ],
  },
];

const CAUGHT_LINES = [
  "Cold hands close around you. The last thing you see is its smile.",
  "It was faster than you. It is always faster.",
  "The dark drank your torch, and then it drank you.",
];

const TIMEOUT_LINE =
  "The torch dies. In the total black, the whispers finally reach your ear.";

const ESCAPE_LINE =
  "You force the last gate open and fall into the night air. The castle groans behind you — cheated, this time.";
