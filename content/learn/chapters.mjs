/**
 * The learning road. scripts/build-learn.mjs checks every position and writes public/data/learn.json.
 * S: read. M: find the move (`only` keeps other good moves out). L: play a line. Q: pick an answer.
 * C: collect the targets with one piece. P: puzzles from the collection, by theme.
 */
const S = (fen, text, o = {}) => ({ t: "say", fen, text, ...o });
const M = (fen, text, moves, why, o = {}) => ({ t: "move", fen, text, moves: moves.split(" "), why, ...o });
const L = (fen, text, line, why) => ({ t: "line", fen, text, line, why });
const Q = (fen, text, options, answer, why) => ({ t: "pick", fen, text, options, answer, why });
const C = (fen, text) => ({ t: "collect", fen, text });
const P = (themes, n) => ({ t: "puzzles", themes: themes.split(" "), n });
/** Reads like S, with a real position on this theme as the example. */
const E = (theme, text) => ({ t: "say", example: theme, text });
const only = { only: true };
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export const CHAPTERS = [
  {
    id: "pieces", title: "The pieces", elo: 0, about: "How each piece moves and what it is worth.",
    lessons: [
      { id: "rook", title: "The rook", steps: [
        S("8/8/8/8/3R4/8/8/K6k", "The rook moves in straight lines: up, down and sideways, as far as it likes.", { arrows: "d4d8 d4a4 d4h4 d4d1" }),
        C("7k/8/8/1p3p2/8/8/1R6/K7", "Take both pawns with the rook."),
        C("7k/2p3p1/8/8/2p5/8/8/K5R1", "Three pawns this time. One move for each."),
        M("k7/8/8/8/1q3R2/8/8/7K", "A piece captures by moving onto the other piece's square. Take the queen.", "Rxb4", "The rook slides along the row and takes her.", only),
      ] },
      { id: "bishop", title: "The bishop", steps: [
        S("8/7k/8/8/3B4/8/8/K7", "The bishop moves on diagonals. It stays on the same colour for the whole game.", { arrows: "d4a7 d4h8 d4g1 d4b2" }),
        C("k7/4p3/8/6p1/1p6/8/8/2B4K", "Take all three pawns with the bishop."),
        Q("k7/8/8/8/8/8/8/2B4K", "Which square can this bishop never reach?", ["h6", "e4", "a3"], 1, "The bishop is on a dark square and e4 is light."),
        M("k7/8/7r/8/8/8/8/2B3K1", "Take the rook.", "Bxh6", "All the way along the diagonal.", only),
      ] },
      { id: "queen", title: "The queen", steps: [
        S("8/7k/8/8/3Q4/8/8/K7", "The queen moves like a rook and a bishop together. She is the strongest piece.", { arrows: "d4d8 d4a4 d4h4 d4d1 d4a7 d4h8 d4g1" }),
        C("1k6/8/8/3p3p/8/8/4p3/3Q2K1", "Take all three pawns with the queen."),
        M("q5k1/8/8/8/8/8/8/Q5K1", "The queens are looking at each other and it is your move.", "Qxa8+", "You moved first, so you win a whole queen.", only),
      ] },
      { id: "knight", title: "The knight", steps: [
        S("7k/8/8/8/3N4/8/8/K7", "The knight goes two squares in a straight line, then one to the side. It is the only piece that can jump over others.", { arrows: "d4c6 d4e6 d4b5 d4f5 d4b3 d4f3 d4c2 d4e2" }),
        C("7k/8/8/3p4/5p2/2p5/8/1N5K", "Take all three pawns with the knight."),
        C("7k/8/2p5/4p3/8/3p4/8/2N4K", "Once more, from another square."),
        M("7k/8/8/8/8/2q5/R7/KN6", "The queen attacks your king. Take her with the knight.", "Nxc3", "Two up, one to the side. The queen is gone.", only),
      ] },
      { id: "king", title: "The king", steps: [
        S("7k/8/8/8/3K4/8/8/8", "The king moves one square in any direction. If you lose him, you lose the game, so he may never step onto an attacked square.", { arrows: "d4d5 d4e5 d4e4 d4e3 d4d3 d4c3 d4c4 d4c5" }),
        M("7k/8/8/3p4/4K3/8/8/8", "The pawn attacks your king and nothing protects it.", "Kxd5", "The king can capture too, when it is safe.", only),
        Q("3r3k/8/8/8/2K5/8/8/8", "The black rook controls the whole d-file. Where can the king go?", ["d4", "d5", "b5"], 2, "b5 is the only one of the three the rook doesn't reach."),
        M("8/8/8/8/3k4/8/3p4/4K3", "Another pawn attacks your king.", "Kxd2", "The black king is too far away to protect it.", only),
      ] },
      { id: "pawn", title: "The pawn", steps: [
        S("7k/8/8/8/8/8/4P3/K7", "Pawns move forward one square, or two from where they start. They never go back.", { arrows: "e2e3 e2e4" }),
        M("7k/8/8/3p1n2/4P3/8/8/4K3", "A pawn captures one square diagonally forward. Take the knight.", "exf5", "A knight is worth more than a pawn.", only),
        Q("7k/8/8/4p3/4P3/8/8/K7", "Can the white pawn move?", ["Yes, to e5", "No, it is blocked"], 1, "Pawns can't capture straight ahead, so these two block each other."),
        M("7k/4P3/8/8/8/8/8/K7", "A pawn that reaches the last row becomes another piece. Make a queen.", "e8=Q+", "This is called promotion. A queen is almost always the best choice.", only),
      ] },
      { id: "value", title: "What pieces are worth", steps: [
        S(START, "Pawn 1, knight 3, bishop 3, rook 5, queen 9. The king has no number, because losing him ends the game."),
        Q("6k1/8/8/8/8/8/8/6K1", "You lose a knight and win a rook. Who came out ahead?", ["You did", "Your opponent did", "Nobody"], 0, "You gave 3 and got 5."),
        M("6k1/8/1p5r/8/8/4B3/8/6K1", "The bishop can take two things. Take the better one.", "Bxh6", "A rook is worth 5, a pawn only 1.", only),
        M("6k1/8/8/q6n/8/8/8/R5KR", "Take the piece worth most.", "Rxa5", "The queen is worth 9, and the knight was protected by her.", only),
      ] },
    ],
  },
  {
    id: "mate", title: "Check and mate", elo: 200, about: "How a game is won.",
    lessons: [
      { id: "check", title: "Check", steps: [
        S("4k3/8/8/8/8/8/4R3/6K1 b - - 0 1", "When a piece attacks the king, that is check. The king has to get out of it straight away.", { arrows: "e2e8" }),
        M("4k3/8/8/8/8/8/8/R5K1", "Give check with the rook.", "Ra8+ Re1+", "The rook now attacks the king.", only),
        M("6k1/8/8/8/8/2B5/5PPP/4r1K1", "There are three ways out of check. The first is to capture the attacker.", "Bxe1", "No attacker, no check.", only),
        M("7k/8/8/8/2B5/8/5PPP/3r2K1", "The second is to block. Put something between the rook and your king.", "Bf1", "The bishop stands in the way, and the king protects it.", only),
        M("6k1/8/8/8/8/8/7P/1r5K", "The third is to move the king.", "Kg2", "g2 is not on the rook's row.", only),
      ] },
      { id: "checkmate", title: "Checkmate", steps: [
        S("R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1", "Check with no way out is checkmate, and the game is over. Here Black's own pawns shut the king in.", { arrows: "a8g8" }),
        M("6k1/5ppp/8/8/8/8/8/R5K1", "Give checkmate.", "Ra8#", "The king can't leave the back row."),
        M("6k1/8/6K1/8/8/8/8/R7", "Your king helps this time. Give checkmate.", "Ra8#", "Your king covers f7, g7 and h7."),
        M("7k/8/5K2/8/8/8/8/6Q1", "The queen needs a protector next to the king.", "Qg7#", "Your king protects the queen, so she can't be taken."),
        P("mateIn1", 2),
      ] },
      { id: "stalemate", title: "Stalemate", steps: [
        S("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1", "Black is not in check but has no legal move. That is stalemate, and it is a draw. Watch for it when you are winning."),
        Q("k7/2Q5/8/8/8/8/8/K7 b - - 0 1", "Black to move. What is this?", ["Checkmate", "Stalemate", "Just check"], 1, "Nothing attacks the king, and every square next to him is covered."),
        M("7k/8/6K1/8/8/8/8/5Q2", "Win now. Careful: Qf7 would be stalemate.", "Qf8#", "Check with no way out: checkmate."),
        P("mateIn1", 3),
      ] },
      { id: "ladder", title: "Two rooks", steps: [
        S("8/8/4k3/1R6/R7/8/8/6K1", "Two rooks can walk a king to the edge like a ladder. One holds a row, the other gives check on the next.", { arrows: "b5h5 a4a6" }),
        L("8/8/4k3/1R6/R7/8/8/6K1", "The b5 rook holds the fifth row. Climb the ladder with the other one.", "Ra6+ Kf7 Rb7+ Kf8 Ra8#", "One row at a time, until there are no more rows."),
        M("6k1/1R6/R7/8/8/8/8/6K1", "Finish it.", "Ra8#", "The b7 rook holds the seventh row."),
        P("mateIn1", 2),
      ] },
      { id: "queen-mate", title: "King and queen", steps: [
        S("4k3/7Q/8/4K3/8/8/8/8", "A queen alone can't give mate. Push the king to the edge, then bring your own king closer to help."),
        L("4k3/7Q/8/4K3/8/8/8/8", "Black's king is stuck on the edge. Bring yours, then mate.", "Ke6 Kd8 Qd7#", "Your king protects the queen on d7."),
        M("k7/8/1K6/8/8/8/8/3Q4", "Checkmate in one move.", "Qd8#", "Your king covers a7 and b7."),
        P("mateIn1", 3),
      ] },
      { id: "mate-mix", title: "Find the mate", steps: [P("mateIn1", 6)] },
    ],
  },
  {
    id: "rules", title: "Your first real game", elo: 400, about: "The special rules, and how to start a game.",
    lessons: [
      { id: "notation", title: "Reading moves", steps: [
        S(START, "Each square has a name: a letter for the column and a number for the row. Moves use a letter for the piece: K, Q, R, B, and N for the knight. Pawns have no letter."),
        M(START, "Play Nc3.", "Nc3", "Knight to c3.", only),
        M("rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "An x means a capture. Play exd5.", "exd5", "The e-pawn takes on d5.", only),
        Q("R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1", "This move was written Ra8#. What does # mean?", ["Check", "Checkmate", "A capture"], 1, "A plus sign is check, # is checkmate."),
      ] },
      { id: "castling", title: "Castling", steps: [
        S("r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1", "Once per game the king moves two squares towards a rook, and the rook jumps over him. Neither may have moved before, and nothing may stand between them.", { arrows: "e1g1 e1c1" }),
        M("r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5", "Castle: move the king two squares to the right.", "O-O", "The king is safe behind his pawns and the rook joins the game.", only),
        M("r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/R3K2R w KQkq - 0 1", "Now castle to the other side.", "O-O-O", "Two squares again, towards the far rook.", only),
        Q("4k3/8/b7/8/8/8/5PPP/4K2R w K - 0 1", "The black bishop attacks f1. Can White castle?", ["Yes", "No"], 1, "The king can't castle out of check, into check, or across an attacked square."),
      ] },
      { id: "en-passant", title: "En passant", steps: [
        S("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "Black's pawn just jumped two squares and landed next to yours. You may take it as if it had moved only one, but only right now.", { arrows: "d7d5" }),
        M("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "Take it en passant.", "exd6", "Your pawn lands on d6 and the black pawn disappears.", only),
        M("1r2k3/P7/8/8/8/8/8/4K3", "One more pawn trick: capture and promote in one move.", "axb8=Q+", "You win a rook and get a queen.", only),
        Q(START, "How many queens can you have at once?", ["One", "Two", "As many as you promote"], 2, "Every pawn can become one, even while the first queen is still there."),
      ] },
      { id: "draws", title: "Draws", steps: [
        S("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1", "A game is drawn by stalemate, by agreement, when the same position comes up three times, after 50 moves with no capture or pawn move, or when nobody has enough left to give mate."),
        Q("8/8/4k3/8/8/3BK3/8/8", "White has an extra bishop. Can White win?", ["Yes", "No, it is a draw"], 1, "A king and one bishop can never give checkmate."),
        Q("8/8/8/8/3k4/8/6Q1/6K1", "You have a queen against a lone king. What should you watch out for?", ["Stalemate", "Losing on material", "Castling"], 0, "Always leave the king a move until you give mate."),
        P("mateIn1", 2),
      ] },
      { id: "first-moves", title: "The first moves", steps: [
        S(START, "Three jobs at the start: put a pawn in the centre, bring out your knights and bishops, and castle."),
        M(START, "Put a pawn in the centre.", "e4 d4", "It takes space and opens the way for a bishop.", only),
        M("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "Bring out a knight and attack the pawn on e5.", "Nf3", "Development with a threat.", only),
        M("r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3", "Bring out the bishop, so you can castle soon.", "Bc4 Bb5", "Both are played all the time, up to world championship games.", only),
        M("r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", "Make your king safe.", "O-O", "Centre, development, castling. That is a good opening.", only),
      ] },
      { id: "four-move-mate", title: "The four-move mate", steps: [
        S("r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3", "The queen and bishop both aim at f7, the weakest square around Black's king. Many games end here.", { arrows: "h5f7 c4f7" }),
        M("r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4", "Black missed it. Show what happens.", "Qxf7#", "The bishop protects the queen."),
        M("r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3", "Now you are Black. Stop the mate.", "g6 Qe7 Qf6", "f7 is covered, and White's queen came out too early."),
        M("r1bqkbnr/pppp1p1p/2n3p1/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 1 4", "The queen aims at f7 again. Block her with a piece you wanted to bring out anyway.", "Nf6", "You are ahead now: you develop while the queen keeps moving.", only),
        P("attackingF2F7", 2),
      ] },
    ],
  },
  {
    id: "safe", title: "Stop losing pieces", elo: 600, about: "Most games at this level are lost by a piece left where it can be taken.",
    lessons: [
      { id: "free", title: "Take what is free", steps: [
        S("r1bqkb1r/pppp1ppp/2n5/4p3/4n3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 0 5", "Before every move, ask: is anything of theirs free, and is anything of mine?"),
        M("r1bqkb1r/pppp1ppp/2n5/4p3/4n3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 0 5", "Black took a pawn. Was that a good idea?", "Nxe4", "Nothing protected the knight. You win a piece for a pawn."),
        P("hangingPiece", 4),
      ] },
      { id: "count", title: "Count before you take", steps: [
        S("3r1rk1/pp3ppp/8/3p4/8/8/PP1R1PPP/3R2K1", "Count the attackers and the defenders. Two rooks attack d5 and one protects it, so you can win the pawn.", { arrows: "d2d5 d8d5" }),
        L("3r1rk1/pp3ppp/8/3p4/8/8/PP1R1PPP/3R2K1", "Win the pawn.", "Rxd5 Rxd5 Rxd5", "Rooks were traded and you are a pawn up."),
        Q("3r1rk1/pp3ppp/2p5/3p4/8/8/PP1R1PPP/3R2K1", "Now a pawn protects d5 as well. Should you take?", ["Yes", "No"], 1, "You would lose a rook for a pawn. What captures matters, not only how many."),
        P("hangingPiece", 3),
      ] },
      { id: "protect", title: "Save your pieces", steps: [
        S("rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2", "When a piece is attacked you can move it, protect it, block the attack, take the attacker, or attack something bigger."),
        M("rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2", "White attacks your pawn on e5. Deal with it.", "Nc6 d6 Nf6", "Nc6 is the usual choice: it protects the pawn and brings out a piece."),
        M("r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4", "Your bishop is attacked.", "Ba4 Bxc6 Bc4", "Stepping back or trading are both fine. Bc4 and Ba4 keep the bishop active."),
        M("rnbqkb1r/pppppppp/5n2/4P3/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2", "A pawn attacks your knight. Move it to a square in the centre.", "Nd5", "The knight is safe there and hard to ignore.", only),
        P("hangingPiece", 2),
      ] },
      { id: "threats", title: "What do they want?", steps: [
        S("6k1/1R3pp1/7p/8/8/8/r4PPP/6K1", "After each move of your opponent, ask what it threatens. Do it every time, even when you have a great idea."),
        Q("6k1/1R3pp1/7p/8/8/8/r4PPP/6K1", "What does Black threaten here?", ["To take on f2", "Mate on a1", "Nothing"], 1, "Your king has no way off the back row."),
        M("6k1/1R3pp1/7p/8/8/8/r4PPP/6K1", "Deal with it.", "h3 h4 g3 g4 f3 f4", "One small pawn move gives the king a way out."),
        P("mateIn1", 2),
        P("hangingPiece", 2),
      ] },
      { id: "trades", title: "Good and bad trades", steps: [
        S("3q1rk1/5ppp/8/8/8/8/R4PPP/3Q1RK1", "When you are ahead, trade pieces: the fewer are left, the more your extra one matters. When you are behind, keep them on."),
        M("3q1rk1/5ppp/8/8/8/8/R4PPP/3Q1RK1", "You have an extra rook. Make the game simple.", "Qxd8", "With the queens gone, Black has no attack left."),
        Q("6k1/8/8/8/8/8/8/6K1", "You can give a bishop and a knight for a rook. Usually a good trade?", ["Yes", "No"], 1, "6 points for 5, and two pieces do more than one."),
        P("hangingPiece fork", 3),
      ] },
    ],
  },
  {
    id: "tactics", title: "First tactics", elo: 800, about: "Forks, pins and skewers win most games below 1200.",
    lessons: [
      { id: "knight-fork", title: "The knight fork", steps: [
        S("r3k3/8/8/3N4/8/8/8/6K1", "One piece attacks two at once, and only one of them can get away. That is a fork.", { arrows: "d5c7 c7a8 c7e8" }),
        L("r3k3/8/8/3N4/8/8/8/6K1", "Fork the king and rook.", "Nc7+ Kd7 Nxa8", "The king had to move, so the rook was lost."),
        P("fork", 4),
      ] },
      { id: "fork", title: "Every piece can fork", steps: [
        M("4k3/pp3ppp/2n1n3/8/3P4/8/PP3PPP/4K3", "Fork two knights with a pawn.", "d5", "A pawn attacks both, and nobody wants to trade a knight for it.", only),
        L("r3k3/p5p1/8/8/7Q/8/PP4PP/6K1", "Queens fork best with check. Win the rook.", "Qe4+ Kd7 Qxa8", "Check on the file, rook on the diagonal."),
        P("fork", 4),
      ] },
      { id: "pin", title: "The pin", steps: [
        S("4k3/ppp3pp/3p4/4n3/8/8/PPP2PPP/4R1K1", "The knight can't move: the king stands behind it. It is pinned.", { arrows: "e1e8" }),
        M("4k3/ppp3pp/3p4/4n3/8/8/PPP2PPP/4R1K1", "A pinned piece can't run. Attack it with something cheap.", "f4", "The knight has to wait and be taken.", only),
        M("4k3/ppp2ppp/8/4q3/8/8/PPP2PPP/3R1RK1", "Pin the queen.", "Rfe1 Rde1", "She can't leave the file, so she is lost for a rook."),
        P("pin", 3),
      ] },
      { id: "skewer", title: "The skewer", steps: [
        S("8/8/8/q2k4/8/8/6K1/7R", "A skewer is a pin turned round. The bigger piece is in front and has to move, and you take what is behind it.", { arrows: "h1h5 h5a5" }),
        L("8/8/8/q2k4/8/8/6K1/7R", "Win the queen.", "Rh5+ Kc4 Rxa5", "The king stepped aside and left her alone."),
        L("6r1/8/4k3/8/8/8/7K/3B4", "Now with the bishop.", "Bb3+ Ke5 Bxg8", "King in front, rook behind, all on one diagonal."),
        P("skewer", 3),
      ] },
      { id: "two-moves", title: "Mate in two", steps: [
        S("r5k1/5ppp/8/8/8/8/3R1PPP/3R2K1", "Look at checks first. Your opponent has very few answers to a check, so you can see further."),
        L("r5k1/5ppp/8/8/8/8/3R1PPP/3R2K1", "Mate in two.", "Rd8+ Rxd8 Rxd8#", "The first rook clears the way for the second."),
        P("mateIn2", 4),
      ] },
      { id: "tactics-mix", title: "Which one is it?", steps: [P("fork", 2), P("pin skewer", 2), P("mateIn2", 1), P("fork", 1)] },
    ],
  },
  {
    id: "patterns", title: "Mating patterns", elo: 1000, about: "The same few mates come up again and again.",
    lessons: [
      { id: "back-rank", title: "The back rank", steps: [
        S("6k1/5ppp/8/8/8/8/8/R5K1", "A castled king with three pawns in front of him has no way out along the back row. Look for it in every game, for both sides.", { arrows: "a1a8" }),
        P("backRankMate", 5),
      ] },
      { id: "smothered", title: "The smothered mate", steps: [
        S("6rk/6pp/8/4N3/8/8/6PP/6K1", "A king surrounded by his own pieces can be mated by a knight alone."),
        M("6rk/6pp/8/4N3/8/8/6PP/6K1", "Mate in one.", "Nf7#", "Black's rook and pawns take every square away."),
        L("5r1k/6pp/7N/8/2Q5/8/6PP/6K1", "The famous version: give up the queen first.", "Qg8+ Rxg8 Nf7#", "The rook had to take, and that shut the king in."),
        P("smotheredMate", 3),
      ] },
      { id: "helper", title: "A queen and a helper", steps: [
        M("5rk1/5ppp/5P2/6Q1/8/8/6PP/6K1", "The queen mates next to the king when something protects her. Here it is a pawn.", "Qxg7#", "The pawn on f6 protects her."),
        M("5rk1/pppq1ppp/8/7Q/8/3B4/PPP3PP/6K1", "Here it is a bishop.", "Qxh7#", "The bishop on d3 looks straight at h7."),
        P("kingsideAttack", 4),
      ] },
      { id: "rook-knight", title: "Rook and knight", steps: [
        S("7k/1R6/5N2/8/8/8/8/6K1", "The knight covers g8 and protects h7. That leaves the king nothing.", { arrows: "f6g8 f6h7" }),
        M("7k/1R6/5N2/8/8/8/8/6K1", "Mate in one.", "Rh7#", "The knight protects the rook and covers the only way out."),
        P("mateIn2", 4),
      ] },
      { id: "patterns-mix", title: "Mate in two, mixed", steps: [P("mateIn2", 6)] },
    ],
  },
  {
    id: "openings", title: "Opening sense", elo: 1100, about: "Ideas you can use in any opening, and two to start with.",
    lessons: [
      { id: "centre", title: "Take the centre", steps: [
        S("rnbqkbnr/1ppppppp/p7/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "Pieces in the centre reach both sides of the board. If your opponent doesn't fight for it, take all of it."),
        M("rnbqkbnr/1ppppppp/p7/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "Black played a move on the edge.", "d4", "Two pawns side by side in the centre: the best you can hope for.", only),
        Q("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "Which first move does least for you?", ["1. d4", "1. h4", "1. Nf3"], 1, "It opens nothing for a bishop and leaves the centre alone."),
        P("opening", 3),
      ] },
      { id: "tempo", title: "Win time", steps: [
        S("rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3", "A queen that comes out early can be chased. Each time she runs, you get a free move."),
        M("rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3", "Bring out a piece and attack her.", "Nc3", "Black has to move the queen again.", only),
        M("rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2", "The white queen attacks e5. Protect it with a developing move.", "Nc6", "Next you can chase her with Nf6 or g6.", only),
        P("opening", 3),
      ] },
      { id: "legal", title: "A trap worth knowing", steps: [
        S("rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5", "The bishop on g4 pins your knight to the queen. Or so Black thinks.", { arrows: "g4d1" }),
        L("rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5", "Move the knight anyway, and mate if Black takes the queen.", "Nxe5 Bxd1 Bxf7+ Ke7 Nd5#", "Légal's mate, more than 250 years old. A pin to the queen can be broken."),
        P("opening", 3),
      ] },
      { id: "italian", title: "White: the Italian Game", steps: [
        S("r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", "An opening that follows every rule: centre, knight, bishop, castle. Good at any level.", { arrows: "c4f7" }),
        L(START, "Play it: e4, Nf3, Bc4, then c3 and d3.", "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3", "Next you castle, and later push d4 when it is ready."),
        S("r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R b KQkq - 0 5", "The openings library has the full lessons, the traps and a model game.", { link: ["/openings?open=italian", "Open the Italian Game"] }),
        P("opening", 2),
      ] },
      { id: "caro", title: "Black: the Caro-Kann", steps: [
        S("rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "A solid answer to 1. e4. The c-pawn helps the d-pawn take its place in the centre.", { arrows: "d7d5" }),
        L("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", "Play it: c6, d5, take on e4, then bring the bishop out.", "c6 d4 d5 Nc3 dxe4 Nxe4 Bf5", "The bishop is out before the pawns close the door behind it."),
        S("rn1qkbnr/pp2pppp/2p5/5b2/3PN3/8/PPP2PPP/R1BQKBNR w KQkq - 1 5", "There is more on this one in the library too, with what people really play at your level.", { link: ["/openings?open=caro-kann", "Open the Caro-Kann"] }),
        P("opening", 2),
      ] },
    ],
  },
  {
    id: "sharper", title: "Sharper tactics", elo: 1200, about: "Two ideas in one move.",
    lessons: [
      { id: "discovered", title: "Discovered attacks", steps: [
        S("3qk3/8/8/4N3/8/8/6PP/4R1K1", "Move one piece out of the way and the one behind it attacks. The first piece gets a free move.", { arrows: "e1e8" }),
        L("3qk3/8/8/4N3/8/8/6PP/4R1K1", "The rook will give check. Where should the knight go?", "Nc6+ Kd7 Nxd8", "The king had to answer the check, so the queen was lost."),
        P("discoveredAttack", 4),
      ] },
      { id: "double-check", title: "Double check", steps: [
        S("rnb1kb1r/pp3ppp/2p5/4q3/4n3/3Q4/PPPB1PPP/2KR1BNR w kq - 0 9", "When two pieces give check at once you can't block or capture both. The king must move. This is Réti against Tartakower, Vienna 1910."),
        L("rnb1kb1r/pp3ppp/2p5/4q3/4n3/3Q4/PPPB1PPP/2KR1BNR w kq - 0 9", "Give up the queen to pull the king onto the file.", "Qd8+ Kxd8 Bg5+ Kc7 Bd8#", "Rook and bishop both gave check, and there was no good square left."),
        P("doubleCheck", 3),
      ] },
      { id: "deflection", title: "Pull the defender away", steps: [
        E("deflection", "When one piece holds everything together, make it leave: attack it, trade it, or give it something it has to take."),
        P("deflection", 5),
      ] },
      { id: "attraction", title: "Pull the king in", steps: [
        E("attraction", "Sometimes you give up a piece to put the king or queen on a bad square, where the next move wins more back."),
        P("attraction", 5),
      ] },
      { id: "trapped", title: "Trap a piece", steps: [
        M("5rk1/pp3ppp/8/8/8/8/bPP2PPP/2KR4", "The bishop took a pawn on a2. Close the door.", "b3", "It has no way back, and your king comes to b2 to take it.", only),
        P("trappedPiece", 5),
      ] },
      { id: "sharper-mix", title: "All of them", steps: [P("discoveredAttack", 2), P("deflection", 2), P("attraction", 2)] },
    ],
  },
  {
    id: "endgames", title: "Endgames", elo: 1300, about: "Few pieces, exact moves. Easy points once you know them.",
    lessons: [
      { id: "race", title: "The pawn race", steps: [
        S("8/8/8/P4k2/8/8/8/7K", "Draw a square from the pawn to the last row. If the other king can't step into it, the pawn gets through alone.", { arrows: "a5a8 a5d5" }),
        Q("8/8/8/P4k2/8/8/8/7K", "White to move. Can Black catch the pawn?", ["Yes", "No"], 1, "The square ends on the d-file, and the king is still outside it."),
        M("8/8/8/P4k2/8/8/8/7K", "Then don't wait.", "a6", "The pawn arrives with a move to spare."),
        P("pawnEndgame", 3),
      ] },
      { id: "opposition", title: "The opposition", steps: [
        S("4k3/8/3K4/4P3/8/8/8/8", "Two kings facing each other with one square between them: the one who has to move gives way. That is the opposition."),
        M("4k3/8/3K4/4P3/8/8/8/8", "Take the opposition.", "Ke6", "Black must step aside, and the pawn walks through. Pushing the pawn at once is only a draw."),
        P("pawnEndgame", 4),
      ] },
      { id: "bridge", title: "Rook endings: the bridge", steps: [
        S("1K1k4/1P6/8/8/8/8/r7/2R5", "The most useful win in rook endings, called the Lucena position. Your king is stuck in front of the pawn."),
        L("1K1k4/1P6/8/8/8/8/r7/2R5", "Chase the king one file further, then put the rook on the fourth row.", "Rd1+ Ke7 Rd4", "The rook waits there to block the checks that are coming."),
        M("8/1P2k3/8/1K6/3R4/8/8/1r6", "Your king came out and Black gives check. Finish the bridge.", "Rb4", "The rook blocks and the pawn can't be stopped."),
        P("rookEndgame", 3),
      ] },
      { id: "hold", title: "Rook endings: the draw", steps: [
        S("4k3/7R/8/3KP3/8/8/8/r7 b - - 0 1", "A pawn down, you can still hold. Put your rook on the sixth row so the white king can't come forward. This is Philidor's defence."),
        M("4k3/7R/8/3KP3/8/8/8/r7 b - - 0 1", "Hold the sixth row.", "Ra6", "When the pawn moves to e6, go behind it and check from far away.", only),
        P("rookEndgame", 4),
      ] },
      { id: "king-up", title: "Use your king", steps: [
        E("pawnEndgame", "With the queens gone the king is a strong piece. Bring him to the centre early."),
        P("endgame", 5),
      ] },
    ],
  },
  {
    id: "plans", title: "Making a plan", elo: 1400, about: "What to do when there is nothing to win right now.",
    lessons: [
      { id: "files", title: "Open files", steps: [
        S("r4rk1/pp3ppp/2p5/8/8/2P5/PP3PPP/R4RK1", "A file without pawns is a road for your rooks. Whoever gets there first usually keeps it.", { arrows: "d1d8 e1e8" }),
        M("r4rk1/pp3ppp/2p5/8/8/2P5/PP3PPP/R4RK1", "Put a rook on an open file.", "Rfd1 Rfe1 Rad1 Rae1", "Next you can double the rooks or go to the seventh row."),
        M("r4rk1/pp3ppp/8/8/8/8/PP3PPP/3R1RK1", "The file is yours. Go where the rook does most.", "Rd7", "On the seventh row it attacks pawns from the side and shuts the king in."),
        P("middlegame", 3),
      ] },
      { id: "outpost", title: "Outposts", steps: [
        S("3r1rk1/pp2bppp/3p4/2p1p3/4P3/2N5/PPP2PPP/3R1RK1", "No black pawn can ever attack d5 again. A piece there stays for good.", { arrows: "c3d5" }),
        M("3r1rk1/pp2bppp/3p4/2p1p3/4P3/2N5/PPP2PPP/3R1RK1", "Take the outpost.", "Nd5", "From the middle of the board the knight bothers everything.", only),
        P("middlegame", 4),
      ] },
      { id: "bishops", title: "Good and bad bishops", steps: [
        S("6k1/pp3p1p/3bp1p1/3p4/3P4/2PBP3/PP3PPP/6K1", "A bishop likes its own pawns on the other colour, so they don't stand in its way."),
        Q("6k1/pp1b1p1p/4p1p1/3pP3/3P4/3B4/PP3PPP/6K1", "Who has the better bishop?", ["White", "Black", "They are equal"], 0, "Black's pawns on e6 and d5 stand on the colour of Black's own bishop."),
        Q("6k1/pp1b1p1p/4p1p1/3pP3/3P4/3B4/PP3PPP/6K1", "Which trade would Black like?", ["The bishops", "None"], 0, "Trading your worst piece for a good one is always worth a look."),
        P("middlegame", 3),
      ] },
      { id: "weak-pawns", title: "Weak pawns", steps: [
        S("3r2k1/pp3ppp/8/3p4/8/4P3/PP3PPP/3R2K1", "No other pawn can protect the one on d5. Attack it, block it, and pile up on it.", { arrows: "d1d5" }),
        Q("3r2k1/pp3ppp/8/3p4/8/4P3/PP3PPP/3R2K1", "Which square should White control most?", ["d4, in front of the pawn", "h4", "a1"], 0, "A pawn that can't move is a pawn you can attack all day."),
        P("middlegame", 4),
      ] },
      { id: "convert", title: "Win the won game", steps: [
        E("crushing", "When you are ahead: king safe, trade pieces, then push a pawn. Don't look for something beautiful."),
        P("crushing", 5),
      ] },
    ],
  },
  {
    id: "calculation", title: "Calculation", elo: 1600, about: "See the whole line before you touch a piece.",
    lessons: [
      { id: "sacrifice", title: "Sacrifices", steps: [
        E("sacrifice", "Don't stop your line at the move where you lose a piece. Look at every check and capture that comes after it."),
        P("sacrifice", 5),
      ] },
      { id: "three-moves", title: "Mate in three", steps: [
        E("mateIn3", "Find the mate from the end: which squares does the king have, and who takes them away?"),
        P("mateIn3", 5),
      ] },
      { id: "defence", title: "Defend like you attack", steps: [
        E("defensiveMove", "In a bad position there is often one move that holds. List your opponent's threats first, then look for it."),
        P("defensiveMove", 5),
      ] },
      { id: "quiet", title: "Quiet moves", steps: [
        E("quietMove", "The strongest move is sometimes not a check or a capture. It takes away the last way out."),
        P("quietMove", 5),
      ] },
      { id: "between", title: "The move in between", steps: [
        E("intermezzo", "Before you take back, ask if there is something bigger first. A check in the middle can change everything."),
        P("intermezzo", 4),
      ] },
    ],
  },
  {
    id: "expert", title: "The long climb", elo: 1800, about: "Hard positions, one mistake decides.",
    lessons: [
      { id: "rook-hard", title: "Rook endings", steps: [E("rookEndgame", "Keep the rook active. In rook endings an active rook is often worth a pawn."), P("rookEndgame", 5)] },
      { id: "pawn-hard", title: "Pawn endings", steps: [E("pawnEndgame", "Count every move for both sides. In pawn endings there is almost never a second chance."), P("pawnEndgame", 5)] },
      { id: "exposed", title: "The open king", steps: [E("exposedKing", "An open king is worth more than material. Keep giving him problems."), P("exposedKing", 5)] },
      { id: "clearance", title: "Clear the way", steps: [E("clearance", "If your own piece stands on the square you need, move it with a threat, or give it away."), P("clearance interference xRayAttack", 5)] },
      { id: "long", title: "Long lines", steps: [E("veryLong", "Go to the end before you move. If you lose the thread, start again from the first move."), P("veryLong", 4)] },
    ],
  },
];
