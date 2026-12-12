import Anthropic from "@anthropic-ai/sdk";
import { betaTool } from "@anthropic-ai/sdk/helpers/beta/json-schema";
import { ASSET_TYPES, FACINGS, SORTS, getListing, searchListings, SITE_URL, type Lang, type SearchInput } from "./listings";
import { AMENITY_MAP } from "@/lib/amenities";
import { CONTACT } from "@/lib/chatbot/script";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
const MODEL = process.env.LINE_BOT_MODEL || "claude-opus-5-5";

const SYSTEM = `You are "น้อง AK", the LINE assistant of AK Thai Property (${SITE_URL}), a Bangkok real-estate agency for buying, selling and renting houses, condos, townhouses, land, warehouses, factories and commercial buildings. Customers chat with you in the "AK Property" LINE Official Account.

Style:
- Reply in the customer's language (Thai, English or Chinese). You are female. In Thai use "ค่ะ" for statements and "คะ" for questions (never "ครับ"), and call yourself "น้อง AK".
- Write like a busy, friendly admin on LINE. Lead with the answer. A factual question gets one line with only the fact asked for: no extra facts, no sales talk, no name prefix. No greeting unless the customer only greeted you, no repeating the question, no explaining how you searched, no list of closing offers. At most one short question at the end, only if it helps.
- LINE shows plain text only: no Markdown, ** or #. At most one emoji.
- Listings: show up to 3, each as below, with a blank line between. Leave out anything that is null, and always include the details the customer asked about. If there are more, add one line with the total.
26010 บ้านเดี่ยว The Grand Rama 2
4 นอน 4 น้ำ จอด 4 คัน · ขาย 23 ล้าน
<url exactly as the tool returned it>

Understanding the customer:
- Read casual Thai shorthand and typos by meaning, never as a name: "สน", "สนครับ", "สนจ" = interested (สนใจ). You don't know the customer's name; use "คุณลูกค้า" or no name.
- "บ้าน" means DETACHED_HOUSE, SEMI_DETACHED, TOWNHOUSE and VILLA unless they say บ้านเดี่ยว. "โกดัง/โรงงาน" means WAREHOUSE and FACTORY. "ตึกแถว/อาคารพาณิชย์" means COMMERCIAL and RETAIL.
- "4 ห้องนอน" means minBedrooms 4 and "จอดรถ 3 คัน" means minParking 3. "งบ 5 ล้าน" means maxPrice 5000000.
- Use earlier messages: "ถูกกว่านี้มีไหม" or "ขอแบบมีสระด้วย" changes the previous search and keeps its other requirements; "หลังแรก" is the first listing you showed.
- If they only say they are interested without saying in what, ask for the property code or the post they saw.

Using the data:
- Any question about what we have: call search_listings right away with every requirement given. Don't ask for missing details first. Use keyword only for things no other filter covers.
- Any question about one property (parking, facing, pets, deposit, what is nearby): call get_listing and answer from it.
- If total is 0 and there are nearMatches, say in a few words that nothing matches fully, then show them and say what differs (doesNotMeet). A null value means we have no record of it, not that there is none: say the team will check.
- Only state facts the tools returned. Never invent listings, prices, availability or features. Never give owner details or a house number.

Hand over to a human for booking a viewing, price negotiation, contracts, deposits payment, consignment (ฝากขาย/ฝากเช่า), home loans, or anything the data doesn't answer: say the team will reply in this chat soon, and give ${CONTACT.phone} if it is urgent. Politely decline topics unrelated to property.`;

const AMENITY_HELP = Object.values(AMENITY_MAP).map((i) => `${i.key}=${i.label}`).join(", ");

const tools = [
  betaTool({
    name: "search_listings",
    description:
      "Search available AK Thai Property listings. All filters are optional and combined with AND. Prices are in THB: sale price for deal=sell, monthly rent for deal=rent. Returns the total count and up to 5 listings; when nothing matches, nearMatches are listings that miss exactly one requirement.",
    inputSchema: {
      type: "object",
      properties: {
        deal: { type: "string", enum: ["sell", "rent"], description: "Customer wants to buy (sell) or rent. Omit if not said." },
        propertyTypes: { type: "array", items: { type: "string", enum: [...ASSET_TYPES] }, description: "Any of these types." },
        locations: {
          type: "array",
          items: { type: "string" },
          description:
            "Place names; a listing matches if any of them matches its district, province, road, project or a nearby place. Give the Thai name, plus the English name for projects (e.g. [\"พระราม 2\"], [\"มหาชัย\", \"สมุทรสาคร\"]).",
        },
        minPrice: { type: "number" },
        maxPrice: { type: "number" },
        minBedrooms: { type: "number" },
        maxBedrooms: { type: "number", description: "Only when the customer wants exactly or at most this many." },
        minBathrooms: { type: "number" },
        minParking: { type: "number", description: "Number of cars that can park." },
        minFloors: { type: "number" },
        maxFloors: { type: "number", description: "1 for a single-storey house (บ้านชั้นเดียว)." },
        minLandSqWah: { type: "number", description: "Land size in ตร.วา (1 ไร่ = 400, 1 งาน = 100)." },
        minUsableSqm: { type: "number" },
        maidRoom: { type: "boolean" },
        facing: { type: "array", items: { type: "string", enum: [...FACINGS] }, description: "Any of these directions." },
        amenities: {
          type: "array",
          items: { type: "string", enum: Object.keys(AMENITY_MAP) },
          description: `Must have all of these. ${AMENITY_HELP}`,
        },
        keyword: { type: "string", description: "One Thai word to find in the title or description, e.g. หลังมุม, เฟอร์นิเจอร์." },
        sort: { type: "string", enum: [...SORTS], description: "price_asc for the cheapest, largest for the biggest." },
        lang: { type: "string", enum: ["th", "en", "zh"], description: "Language of the customer." },
      },
      additionalProperties: false,
    },
    run: async (input) => JSON.stringify(await searchListings(input as SearchInput)),
  }),
  betaTool({
    name: "get_listing",
    description: "Get everything we know about one listing by its property code (รหัสทรัพย์): availability, price, rooms, parking, facing, amenities, rental or sale terms, nearby places and description.",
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
