// Written by scripts/build-learn.mjs. Change content/learn/chapters.mjs instead.
export type Chapter = { id: string; title: string; elo: number; about: string; lessons: { id: string; title: string }[] };

export const CHAPTERS: Chapter[] = [
  {
    "id": "pieces",
    "title": "The pieces",
    "elo": 0,
    "about": "How each piece moves and what it is worth.",
    "lessons": [
      {
        "id": "rook",
        "title": "The rook"
      },
      {
        "id": "bishop",
        "title": "The bishop"
      },
      {
        "id": "queen",
        "title": "The queen"
      },
      {
        "id": "knight",
        "title": "The knight"
      },
      {
        "id": "king",
        "title": "The king"
      },
      {
        "id": "pawn",
        "title": "The pawn"
      },
      {
        "id": "value",
        "title": "What pieces are worth"
      }
    ]
  },
  {
    "id": "mate",
    "title": "Check and mate",
    "elo": 200,
    "about": "How a game is won.",
    "lessons": [
      {
        "id": "check",
        "title": "Check"
      },
      {
        "id": "checkmate",
        "title": "Checkmate"
      },
      {
        "id": "stalemate",
        "title": "Stalemate"
      },
      {
        "id": "ladder",
        "title": "Two rooks"
      },
      {
        "id": "queen-mate",
        "title": "King and queen"
      },
      {
        "id": "mate-mix",
        "title": "Find the mate"
      }
    ]
  },
  {
    "id": "rules",
    "title": "Your first real game",
    "elo": 400,
    "about": "The special rules, and how to start a game.",
    "lessons": [
      {
        "id": "notation",
        "title": "Reading moves"
      },
      {
        "id": "castling",
        "title": "Castling"
      },
      {
        "id": "en-passant",
        "title": "En passant"
      },
      {
        "id": "draws",
        "title": "Draws"
      },
      {
        "id": "first-moves",
        "title": "The first moves"
      },
      {
        "id": "four-move-mate",
        "title": "The four-move mate"
      }
    ]
  },
  {
    "id": "safe",
    "title": "Stop losing pieces",
    "elo": 600,
    "about": "Most games at this level are lost by a piece left where it can be taken.",
    "lessons": [
      {
        "id": "free",
        "title": "Take what is free"
      },
      {
        "id": "count",
        "title": "Count before you take"
      },
      {
        "id": "protect",
        "title": "Save your pieces"
      },
      {
        "id": "threats",
        "title": "What do they want?"
      },
      {
        "id": "trades",
        "title": "Good and bad trades"
      }
    ]
  },
  {
    "id": "tactics",
    "title": "First tactics",
    "elo": 800,
    "about": "Forks, pins and skewers win most games below 1200.",
    "lessons": [
      {
        "id": "knight-fork",
        "title": "The knight fork"
      },
      {
        "id": "fork",
        "title": "Every piece can fork"
      },
      {
        "id": "pin",
        "title": "The pin"
      },
      {
        "id": "skewer",
        "title": "The skewer"
      },
      {
        "id": "two-moves",
        "title": "Mate in two"
      },
      {
        "id": "tactics-mix",
        "title": "Which one is it?"
      }
    ]
  },
  {
    "id": "patterns",
    "title": "Mating patterns",
    "elo": 1000,
    "about": "The same few mates come up again and again.",
    "lessons": [
      {
        "id": "back-rank",
        "title": "The back rank"
      },
      {
        "id": "smothered",
        "title": "The smothered mate"
      },
      {
        "id": "helper",
        "title": "A queen and a helper"
      },
      {
        "id": "rook-knight",
        "title": "Rook and knight"
      },
      {
        "id": "patterns-mix",
        "title": "Mate in two, mixed"
      }
    ]
  },
  {
    "id": "openings",
    "title": "Opening sense",
    "elo": 1100,
    "about": "Ideas you can use in any opening, and two to start with.",
    "lessons": [
      {
        "id": "centre",
        "title": "Take the centre"
      },
      {
        "id": "tempo",
        "title": "Win time"
      },
      {
        "id": "legal",
        "title": "A trap worth knowing"
      },
      {
        "id": "italian",
        "title": "White: the Italian Game"
      },
      {
        "id": "caro",
        "title": "Black: the Caro-Kann"
      }
    ]
  },
  {
    "id": "sharper",
    "title": "Sharper tactics",
    "elo": 1200,
    "about": "Two ideas in one move.",
    "lessons": [
      {
        "id": "discovered",
        "title": "Discovered attacks"
      },
      {
        "id": "double-check",
        "title": "Double check"
      },
      {
        "id": "deflection",
        "title": "Pull the defender away"
      },
      {
        "id": "attraction",
        "title": "Pull the king in"
      },
      {
        "id": "trapped",
        "title": "Trap a piece"
      },
      {
        "id": "sharper-mix",
        "title": "All of them"
      }
    ]
  },
  {
    "id": "endgames",
    "title": "Endgames",
    "elo": 1300,
    "about": "Few pieces, exact moves. Easy points once you know them.",
    "lessons": [
      {
        "id": "race",
        "title": "The pawn race"
      },
      {
        "id": "opposition",
        "title": "The opposition"
      },
      {
        "id": "bridge",
        "title": "Rook endings: the bridge"
      },
      {
        "id": "hold",
        "title": "Rook endings: the draw"
      },
      {
        "id": "king-up",
        "title": "Use your king"
      }
    ]
  },
  {
    "id": "plans",
    "title": "Making a plan",
    "elo": 1400,
    "about": "What to do when there is nothing to win right now.",
    "lessons": [
      {
        "id": "files",
        "title": "Open files"
      },
      {
        "id": "outpost",
        "title": "Outposts"
      },
      {
        "id": "bishops",
        "title": "Good and bad bishops"
      },
      {
        "id": "weak-pawns",
        "title": "Weak pawns"
      },
      {
        "id": "convert",
        "title": "Win the won game"
      }
    ]
  },
  {
    "id": "calculation",
    "title": "Calculation",
    "elo": 1600,
    "about": "See the whole line before you touch a piece.",
    "lessons": [
      {
        "id": "sacrifice",
        "title": "Sacrifices"
      },
      {
        "id": "three-moves",
        "title": "Mate in three"
      },
      {
        "id": "defence",
        "title": "Defend like you attack"
      },
      {
        "id": "quiet",
        "title": "Quiet moves"
      },
      {
        "id": "between",
        "title": "The move in between"
      }
    ]
  },
  {
    "id": "expert",
    "title": "The long climb",
    "elo": 1800,
    "about": "Hard positions, one mistake decides.",
    "lessons": [
      {
        "id": "rook-hard",
        "title": "Rook endings"
      },
      {
        "id": "pawn-hard",
        "title": "Pawn endings"
      },
      {
        "id": "exposed",
        "title": "The open king"
      },
      {
        "id": "clearance",
        "title": "Clear the way"
      },
      {
        "id": "long",
        "title": "Long lines"
      }
    ]
  }
];
