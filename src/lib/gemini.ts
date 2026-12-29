import "server-only";

/** Calls Gemini with the server key. Google retires and overloads models now and then, so each is tried in turn. */
export class GeminiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Models that were just overloaded go to the back of the line for a while, so the next player doesn't wait for them too. */
const REST = 5 * 60_000;
const busyUntil = new Map<string, number>();

export async function askGemini(prompt: string, opts: { json?: boolean; temperature?: number; /** Milliseconds each model gets. */ patience?: number } = {}): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("The AI isn't set up yet. Add GEMINI_API_KEY to .env.local and restart the server.", 501);

  const models = [process.env.GEMINI_MODEL, "gemini-flash-latest", "gemini-3.5-flash-lite", "gemini-flash-lite-latest"].filter(
    (m, i, all): m is string => !!m && all.indexOf(m) === i,
  );
  const now = Date.now();
  const resting = (m: string) => ((busyUntil.get(m) ?? 0) > now ? 1 : 0);
  models.sort((a, b) => resting(a) - resting(b));
  let res: Response | null = null;
  for (const model of models) {
    // An overloaded model can take a minute just to say so: give each one some seconds, then try the next.
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        signal: AbortSignal.timeout(opts.patience ?? 40_000),
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          // Newer models think before answering, which counts toward this limit.
          generationConfig: {
            temperature: opts.temperature ?? 0.6,
            maxOutputTokens: 8192,
            ...(opts.json ? { responseMimeType: "application/json" } : {}),
          },
        }),
      });
    } catch {
      busyUntil.set(model, Date.now() + REST);
      res = null; // timed out or the network failed: next model
      continue;
    }
    if (res.ok || ![404, 429, 500, 503].includes(res.status)) break;
    busyUntil.set(model, Date.now() + REST);
  }

  if (!res || !res.ok) {
    const detail = res ? await res.text().catch(() => "") : "";
    console.error("Gemini error", res?.status, detail.slice(0, 500));
    throw new GeminiError(`The AI is unavailable right now (${res?.status ?? "no response"}). Try again in a minute.`, 502);
  }
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
  const text =
    data.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("") ?? "";
  if (!text) throw new GeminiError("The AI returned nothing. Try again.", 502);
  return text;
}
