// node render.mjs <v|h> <from> <to> <outDir> [step]: renders frames of /zz-video through headless Edge.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
const [, , shape, from, to, out, stepArg] = process.argv;
const step = Number(stepArg ?? 1), FPS = 30, V = shape === "v";
const [w, h, dpr] = V ? [432, 768, 2.5] : [960, 540, 2];
mkdirSync(out, { recursive: true });
const port = 9400 + (V ? 0 : 50) + Math.floor(Number(from) / 30);
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${out}/profile-${from}`, "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 60 && !target; i++) {
  await sleep(250);
  target = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === "page")).catch(() => null);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const f = wait.get(m.id); wait.delete(m.id); m.error ? f[1](new Error(m.error.message)) : f[0](m.result); } };
const send = (method, params = {}) => new Promise((a, b) => { wait.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "eval"); return r.result.value; };
try {
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: false });
  // A clock the renderer owns, so springs and transitions advance exactly one frame at a time.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(()=>{delete Element.prototype.animate;const R=requestAnimationFrame.bind(window),P=performance.now.bind(performance),D=Date.now;let f=false,b=0,d=0,t=0,q=[],n=1e9;
    window.requestAnimationFrame=c=>{if(!f)return R(c);q.push([++n,c]);return n};const C=cancelAnimationFrame.bind(window);window.cancelAnimationFrame=i=>{q=q.filter(x=>x[0]!==i);C(i)};
    performance.now=()=>f?b+t:P();Date.now=()=>f?d+t:D();window.__freeze=()=>{b=P();d=D();f=true};
    window.__step=ms=>{t+=ms;const r=q;q=[];r.forEach(x=>x[1](b+t));document.getAnimations().forEach(a=>{a.pause();const e=a.effect.getComputedTiming().endTime,c=Number(a.currentTime||0)+ms;if(Number.isFinite(e)&&c>=e)a.finish();else a.currentTime=c})}})()` });
  await send("Page.navigate", { url: "http://localhost:3000/zz-video" });
  for (let i = 0; i < 160; i++) { if (await run("!!window.__setT && document.fonts.status==='loaded'").catch(() => false)) break; await sleep(250); }
  await sleep(800);
  await run("window.__freeze()");
  for (let i = 0; i < Number(to); i++) {
    await run(`(async()=>{__setT(${i / FPS});await new Promise(r=>setTimeout(r));__step(${1000 / FPS});await new Promise(r=>setTimeout(r))})()`);
    if (i < Number(from) || i % step) continue;
    const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 96 });
    writeFileSync(`${out}/${String(i).padStart(4, "0")}.jpg`, Buffer.from(data, "base64"));
  }
  console.log("done", shape, from, to);
} finally { await send("Browser.close").catch(() => {}); edge.kill(); }
process.exit(0);
