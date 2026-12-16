"use server";

import Anthropic from "@anthropic-ai/sdk";
import { isSignedIn, LOGIN_REQUIRED } from "@/lib/requireLogin";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
const MODEL = process.env.PHOTO_ORDER_MODEL || "claude-opus-5-5";
const MAX_PHOTOS = 60;

// Order buyers expect when they scroll a listing: the house itself first, then the rooms people
// care about most, then the rest. The model maps each photo to one of these keys.
const ROOM_ORDER = [
  "front_exterior",
  "exterior",
  "living",
  "dining",
  "kitchen",
  "bedroom",
  "bathroom",
  "other_room",
  "garden_outdoor",
  "facility",
  "map_or_plan",
  "other",
] as const;

const SYSTEM = `You sort photos for a Thai real-estate listing website (houses, condos, land, warehouses, shops).
You get numbered photos. Choose the best cover photo and a viewing order.

Cover photo rules:
- For a house, townhouse, shophouse or building: a clear daytime shot of the front of the property, whole facade visible, straight, bright. Never a room, a corner, a close-up, a ceiling, a toilet, a dark or night shot.
- For a condo: the best living room shot, or the building exterior if no good room shot.
- For land: the widest clear shot of the plot. For a warehouse or factory: the front of the building.
- Avoid photos showing readable car licence plates, people's faces, clutter, or heavy blur.

Order: sort by category in this order: ${ROOM_ORDER.join(", ")}. Within a category, put the clearest and most attractive photo first. Put weak photos (dark, blurry, cluttered, licence plates visible) last within their category.

Return every photo number exactly once.`;

const SCHEMA = {
  type: "object",
  properties: {
    photos: {
      type: "array",
      items: {
        type: "object",
        properties: {
          photo: { type: "integer" },
          category: { type: "string", enum: [...ROOM_ORDER] },
          quality: { type: "integer", description: "1 (poor) to 5 (excellent) as a listing photo" },
        },
        required: ["photo", "category", "quality"],
        additionalProperties: false,
      },
    },
    cover: { type: "integer", description: "Photo number of the best cover photo" },
  },
  required: ["photos", "cover"],
  additionalProperties: false,
} as const;

type Labeled = { photo: number; category: (typeof ROOM_ORDER)[number]; quality: number };

export type PhotoOrderResult =
  | { success: true; order: string[]; cover: string }
  | { success: false; error: string };

/**
 * Ask Claude to pick the cover photo (front of the house for houses) and a sensible order
 * (exterior, living, kitchen, bedrooms, bathrooms, garden...). Returns the image URLs reordered with
 * the cover first. Nothing is saved here: the caller shows the new order and the user saves the listing.
 */
export async function suggestPhotoOrderAction(
  imageUrls: string[],
  hint?: { type?: string; title?: string }
): Promise<PhotoOrderResult> {
  if (!(await isSignedIn())) return { success: false, error: LOGIN_REQUIRED };

  const urls = imageUrls.filter((u) => /^https:\/\//.test(u)).slice(0, MAX_PHOTOS);
  if (urls.length < 2) return { success: false, error: "ต้องมีรูปที่อัพโหลดแล้วอย่างน้อย 2 รูป" };

  const content: Anthropic.Beta.Messages.BetaContentBlockParam[] = [];
  urls.forEach((url, i) => {
    content.push({ type: "text", text: `Photo ${i + 1}:` });
    content.push({ type: "image", source: { type: "url", url } });
  });
  content.push({
    type: "text",
    text: `Property type: ${hint?.type || "unknown"}. Listing title: ${hint?.title || "-"}. Label all ${urls.length} photos and choose the cover.`,
  });

  try {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content }],
    });

    if (res.stop_reason === "refusal") return { success: false, error: "AI จัดเรียงรูปไม่ได้ กรุณาเรียงเอง" };
    const text = res.content
      .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const parsed = JSON.parse(text) as { photos: Labeled[]; cover: number };

    // Validate: keep each in-range photo once; anything the model skipped goes to the end in its original order.
    const seen = new Set<number>();
    const labeled = parsed.photos.filter((p) => {
      const ok = Number.isInteger(p.photo) && p.photo >= 1 && p.photo <= urls.length && !seen.has(p.photo);
      if (ok) seen.add(p.photo);
      return ok;
    });
    const rank = (c: string) => {
      const i = ROOM_ORDER.indexOf(c as (typeof ROOM_ORDER)[number]);
      return i === -1 ? ROOM_ORDER.length : i;
    };
    labeled.sort((a, b) => rank(a.category) - rank(b.category) || b.quality - a.quality || a.photo - b.photo);

    let ordered = labeled.map((p) => p.photo);
    for (let n = 1; n <= urls.length; n++) if (!seen.has(n)) ordered.push(n);

    const cover = seen.has(parsed.cover) ? parsed.cover : ordered[0];
    ordered = [cover, ...ordered.filter((n) => n !== cover)];

    // Photos beyond MAX_PHOTOS or non-https ones keep their place after the sorted ones.
    const sortedUrls = ordered.map((n) => urls[n - 1]);
    const rest = imageUrls.filter((u) => !sortedUrls.includes(u));
    return { success: true, order: [...sortedUrls, ...rest], cover: urls[cover - 1] };
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) console.error("Photo order: rate limited", err.message);
    else if (err instanceof Anthropic.APIError) console.error("Photo order: API error", err.status, err.message);
    else console.error("Photo order: unexpected error", err);
    return { success: false, error: "AI จัดเรียงรูปไม่สำเร็จ ลองใหม่อีกครั้ง หรือเรียงเอง" };
  }
}
