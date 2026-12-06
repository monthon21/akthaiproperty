import crypto from "node:crypto";

/** Minimal LINE Messaging API helpers (no SDK dependency). */

const API = "https://api.line.me/v2/bot";

export function verifyLineSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest();
  let given: Buffer;
  try {
    given = Buffer.from(signature, "base64");
  } catch {
    return false;
  }
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

async function call(path: string, body: unknown) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) console.error(`LINE ${path} failed: ${res.status} ${await res.text()}`);
  return res.ok;
}

/** Shows the "typing…" animation in a 1:1 chat while the bot thinks. */
export function showLoading(userId: string, seconds = 20) {
  return call("/chat/loading/start", { chatId: userId, loadingSeconds: seconds });
}

/** LINE text messages max out at 5000 chars; a reply can carry up to 5 messages. */
export function replyText(replyToken: string, text: string) {
  const chunks: string[] = [];
  for (let i = 0; i < text.length && chunks.length < 5; i += 4900) chunks.push(text.slice(i, i + 4900));
  return call("/message/reply", {
    replyToken,
    messages: chunks.map((t) => ({ type: "text", text: t })),
  });
}
