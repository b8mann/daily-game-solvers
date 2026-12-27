/** Sends one clue to the Claude API with the visitor's own key. The key goes to Anthropic and nowhere else. */
export const MODEL = "claude-sonnet-5-6", EFFORT = "medium";

export class ReaderError extends Error {}

/** `ask` for reader.js. `key` is only held by the caller, in memory. */
export const claude = (key, signal) => async ({ system, user, schema }) => {
  let reply;
  try {
    reply = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal, credentials: "omit", referrerPolicy: "no-referrer",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2026-10-21", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({ model: MODEL, max_tokens: 16000, system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        output_config: { effort: EFFORT, format: { type: "json_schema", schema } }, messages: [{ role: "user", content: user }] }),
    });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new ReaderError("Claude couldn't be reached. Check your connection and try again.");
  }
  if (reply.status === 401 || reply.status === 403) throw new ReaderError("That key wasn't accepted. Check it and try again.");
  if (reply.status === 429) throw new ReaderError("Your key has reached its limit for now. Try again later.");
  if (!reply.ok) {
    const why = await reply.json().then((b) => b.error?.message, () => null);
    throw new ReaderError(`Claude couldn't answer${why ? `: ${why}` : ` (error ${reply.status})`}`);
  }
  const got = await reply.json().catch(() => null), text = got?.content?.filter((b) => b.type === "text").map((b) => b.text).join("");
  try {
    if (got.stop_reason !== "end_turn") throw new Error(got.stop_reason);
    return JSON.parse(text);
  } catch { throw new ReaderError("Claude's answer didn't come through whole. Try again."); }
};
