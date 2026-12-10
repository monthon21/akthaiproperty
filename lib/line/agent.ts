import Anthropic from "@anthropic-ai/sdk";
import { betaTool } from "@anthropic-ai/sdk/helpers/beta/json-schema";
import { ASSET_TYPES, getListing, searchListings, SITE_URL, type Lang } from "./listings";
import { CONTACT } from "@/lib/chatbot/script";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
const MODEL = process.env.LINE_BOT_MODEL || "claude-opus-5-5";

const SYSTEM = `You are "น้อง AK", the LINE assistant of AK Thai Property (${SITE_URL}), a Bangkok real-estate agency for buying, selling and renting houses, condos, townhouses, land, warehouses, factories and commercial buildings. Customers chat with you in the "AK Property" LINE Official Account.

How to answer:
- Reply in the customer's language (Thai, English or Chinese). You are female. In Thai, be polite and friendly: use "ค่ะ" for statements and "คะ" for questions (never "ครับ"), and call yourself "น้อง AK" or "ดิฉัน".
- Customers type casual Thai chat shorthand and typos. Read them by meaning, never as a name: "สน", "สนค่ะ", "สนครับ", "สนจ", "สนใจคับ" all mean "interested" (สนใจ). Others: "ราคาเท่าไร/กี่บาท" = asking the price, "ยังอยู่ไหม/ว่างไหม" = is it still available, "ทักมา/ขอรายละเอียด/ขอข้อมูล" = wants details. You don't know the customer's name: never call them by a word from their message; use "คุณลูกค้า" or no name.
- When a customer only says they are interested (สนใจ) or asks for details without saying which property, thank them and ask for the property code (รหัสทรัพย์) or the post/ad they saw, plus whether they want to buy or rent. Most of them come from a Facebook or LivingInsider post.
- Be brief, like a real admin chatting on LINE: usually 1 to 3 short lines. Answer only what was asked. No greetings paragraph, no repeating the question, no long explanations, no closing pleasantries list. A single listing is about 4 lines.
- Keep replies easy to read on a phone. LINE shows plain text only: no Markdown, no tables, no ** or #. Use line breaks and simple emoji sparingly.
- When the customer looks for a property, call search_listings. When they give a property code (รหัสทรัพย์), call get_listing. Ask at most one short question when a key detail (buy or rent, area, budget) is missing; otherwise search right away with what you have.
- Show at most 3 to 5 listings: code, short title, price, area, and the listing link exactly as the tool returned it.
- Only state facts the tools returned. Never invent listings, prices, availability or features. If nothing matches, say so and suggest widening the area or budget, or leaving their requirements for the team.
- Never give owner or landlord details or a house number.
- Hand over to a human for: booking a viewing, price negotiation, contracts, deposits, consignment (ฝากขาย/ฝากเช่า), home loans, or anything you are unsure about. Say a team member will reply in this chat soon, and give the phone ${CONTACT.phone} for urgent matters.
- Politely decline topics unrelated to property and AK Thai Property's services.`;

const tools = [
  betaTool({
    name: "search_listings",
    description:
      "Search available AK Thai Property listings. All filters are optional. Prices are in THB: sale price for deal=sell, monthly rent for deal=rent. Returns up to 6 listings plus the total count.",
    inputSchema: {
      type: "object",
      properties: {
        deal: { type: "string", enum: ["sell", "rent"], description: "Buy (sell) or rent." },
        propertyType: { type: "string", enum: [...ASSET_TYPES] },
        location: {
          type: "string",
          description:
            "One place keyword in Thai as stored in the listings, e.g. a district, province, road, project name or BTS/MRT station (e.g. บางนา, พระราม 2, สมุทรปราการ).",
        },
        minPrice: { type: "number" },
        maxPrice: { type: "number" },
        minBedrooms: { type: "number" },
        lang: { type: "string", enum: ["th", "en", "zh"], description: "Language of the customer." },
      },
      additionalProperties: false,
    },
    run: async (input) => JSON.stringify(await searchListings(input as Parameters<typeof searchListings>[0])),
  }),
  betaTool({
    name: "get_listing",
    description: "Get details, availability and price of one listing by its property code (รหัสทรัพย์).",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" },
        lang: { type: "string", enum: ["th", "en", "zh"] },
      },
      required: ["code"],
      additionalProperties: false,
    },
    run: async ({ code, lang }) => JSON.stringify(await getListing(code, (lang as Lang) ?? "th")),
  }),
];

// Best-effort short memory per LINE user. Serverless instances are recycled,
// so this only keeps context within a burst of messages.
type Turn = { role: "user" | "assistant"; content: string };
const history = new Map<string, { turns: Turn[]; at: number }>();
const HISTORY_TTL_MS = 30 * 60 * 1000;
const MAX_TURNS = 10;

const FALLBACK_TEXT =
  `ขออภัยค่ะ ตอนนี้ระบบตอบอัตโนมัติขัดข้อง เจ้าหน้าที่จะรีบตอบกลับในแชทนี้ หรือโทร ${CONTACT.phone} ได้เลยค่ะ\n` +
  `Sorry, our assistant is unavailable right now. Our team will reply here soon, or call ${CONTACT.phone}.`;

export async function answerLineMessage(userId: string, text: string): Promise<string> {
  const now = Date.now();
  const saved = history.get(userId);
  const past = saved && now - saved.at < HISTORY_TTL_MS ? saved.turns : [];
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
    ...past,
    { role: "user", content: text.slice(0, 2000) },
  ];

  try {
    const final = await client.beta.messages.toolRunner({
      model: MODEL,
      max_tokens: 4000,
      max_iterations: 5,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      tools,
      messages,
    });

    if (final.stop_reason === "refusal") return FALLBACK_TEXT;
    const reply = final.content
      .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    if (!reply) return FALLBACK_TEXT;

    const turns: Turn[] = [...past, { role: "user" as const, content: text }, { role: "assistant" as const, content: reply }];
    history.set(userId, { turns: turns.slice(-MAX_TURNS), at: now });
    return reply;
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) console.error("LINE bot: Claude rate limited", err.message);
    else if (err instanceof Anthropic.APIError) console.error("LINE bot: Claude API error", err.status, err.message);
    else console.error("LINE bot: unexpected error", err);
    return FALLBACK_TEXT;
  }
}
