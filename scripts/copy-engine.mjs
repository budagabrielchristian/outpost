// Copies the Stockfish (GPL-3) lite single-threaded engine into public/engine
// so the browser can load it as a web worker. Runs after every npm install.
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const src = join("node_modules", "stockfish");
const out = join("public", "engine");
mkdirSync(out, { recursive: true });
for (const f of ["stockfish-19-lite-single.js", "stockfish-19-lite-single.wasm"]) {
  copyFileSync(join(src, "bin", f), join(out, f.replace("-19-lite-single", "")));
}
for (const lic of ["Copying.txt", "COPYING.txt", "COPYING", "LICENSE"]) {
  if (existsSync(join(src, lic))) {
    copyFileSync(join(src, lic), join(out, "COPYING.txt"));
    break;
  }
}
console.log("Stockfish engine copied to public/engine");
