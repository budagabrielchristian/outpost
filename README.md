# Boardside

A chess training platform for a coach and their students: play bots, learn openings, solve puzzles, and review games.

Built with Next.js 16, TypeScript, Tailwind CSS 4, Motion, chess.js and Supabase.

## Run it

```powershell
npm install
npm run dev
```

Open http://localhost:3000. Without Supabase keys the app runs in **guest mode**: bots, puzzles, openings, review and analysis all work, and progress is saved in the browser. Accounts, the coach dashboard, the league and live games need Supabase.

`npm install` also copies the Stockfish engine into `public/engine/` (see Licenses).

## Turn on accounts (Supabase)

1. Create a free project at https://supabase.com.
2. In the dashboard, open **SQL Editor → New query**, paste the contents of `supabase/migrations/0001_profiles_and_coaching.sql`, and click **Run**. Then do the same with `0002_training_data.sql` (progress sync, games, assignments, league, live games).
3. Open **Project Settings → API**. Copy `.env.example` to `.env.local` and fill in the **Project URL** and the **publishable** key (the Next.js snippet under **Connect** has both).
4. Restart `npm run dev`.
5. Sign up in the app with your own email. Then make yourself the coach by running this in the SQL editor:

   ```sql
   select public.promote_to_coach('your@email.com');
   ```

   Your invite code appears on the **Account** page. Students sign up, open **Account**, and enter the code.

Signed-in users' progress (ratings, repertoires, puzzle stats, games) syncs to Supabase, so it follows them between devices and their coach can see it.

For local testing you can turn off email confirmation in **Authentication → Sign In / Providers → Email → Confirm email**.

## Turn on the AI coach (Gemini)

Game review works without it (Stockfish does the analysis). The **Ask the coach** button writes a plain-language review with Gemini:

1. Get a key at https://aistudio.google.com/apikey.
2. Add `GEMINI_API_KEY=...` to `.env.local` and restart `npm run dev`.

The key stays on the server (`src/app/api/coach/route.ts`). When accounts are on, only signed-in users can call it. **Word export** saves the review (with coach notes and board diagrams) as a .docx.

## Structure

| Path | What it is |
|---|---|
| `src/components/board/Board.tsx` | The board: animations, drag and drop, legal move hints, promotion, arrows |
| `src/lib/chess/useGame.ts` | Game state: moves, history navigation, PGN/FEN import and export |
| `src/lib/sounds.ts` | Move sounds, synthesized with Web Audio |
| `src/lib/settings.tsx` | Theme, board colors, sound and animation preferences |
| `src/lib/engine/` | Stockfish over UCI, the bot characters, and game review (accuracy, move classes) |
| `src/lib/openings.ts`, `src/lib/puzzles.ts` | Opening book and puzzle data (`public/data/`) |
| `src/lib/data/` | Progress that syncs: ratings (Glicko-2), games, repertoires, XP |
| `src/app/` | Pages: home, play, puzzles, openings, review, analysis, live, league, students, account, settings |
| `supabase/migrations/` | Database schema, security rules and coaching functions |

## Features

- **Play**: nine bot characters from 400 to 3000, rated or training games, clocks, premoves, takebacks and hints in training.
- **Review**: Stockfish accuracy, move classes (brilliant to blunder), eval graph, best-move arrows, AI coach, Word export.
- **Openings**: explorer with 3,800+ named lines, your repertoires, and a spaced-repetition drill.
- **Puzzles**: about 4,800 rated puzzles, by theme, and a streak mode.
- **Coach**: student pages with ratings, games and weak themes; assign puzzle sets, opening lines, bot games or tasks.
- **League**: weekly XP table for your group.
- **Live**: real-time games between members of the same group.

## Licenses

- Piece artwork: the Cburnett set, as shipped in the MIT-licensed `react-chessboard` package.
- Openings: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).
- Puzzles: the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0), filtered to popular, well-rated puzzles.
- Engine: [Stockfish](https://stockfishchess.org) (GPL-3.0), via the `stockfish` npm package. It runs as a separate program in a web worker served from `public/engine/`, with its license in `public/engine/COPYING.txt`; it is not bundled into the app code. If you distribute the app, the GPL requires you to offer Stockfish's source code too (a link to its repository is the usual way).
