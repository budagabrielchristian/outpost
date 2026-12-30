/**
 * Runs a Supabase request nobody waits for. A request is only sent once something reads its result,
 * so `void supabase.from(...)...` on its own never leaves the browser.
 */
export function send(request: PromiseLike<{ error: { message: string } | null }>) {
  request.then(
    ({ error }) => {
      if (error) console.error("Not saved:", error.message);
    },
    (e) => console.error("Not saved:", e),
  );
}
