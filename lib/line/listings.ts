import { prisma } from "@/lib/prisma";
import { AMENITY_MAP, parseAmenities } from "@/lib/amenities";
import { formatSpecs, parseSpecs, publicTypeSpecFields, RENT_TERM_FIELDS, SALE_TERM_FIELDS } from "@/lib/assetSpecs";

/**
 * Read-only listing lookups for the LINE AI chatbot.
 * Only published, available listings. Never returns owner/landlord details,
 * house numbers (address) or internal deal data.
 */

export const SITE_URL = (process.env.SITE_URL || "https://akthaiproperty.com").replace(/\/$/, "");

export const ASSET_TYPES = [
  "DETACHED_HOUSE", "TOWNHOUSE", "SEMI_DETACHED", "VILLA", "FACTORY", "WAREHOUSE",
  "OFFICE", "RETAIL", "LAND", "COMMERCIAL", "APARTMENT", "CONDO", "OTHER",
] as const;

export type Lang = "th" | "en" | "zh";

export const FACINGS = [
  "เหนือ", "ใต้", "ตะวันออก", "ตะวันตก",
  "ตะวันออกเฉียงเหนือ", "ตะวันออกเฉียงใต้", "ตะวันตกเฉียงเหนือ", "ตะวันตกเฉียงใต้",
] as const;

export const SORTS = ["recommended", "price_asc", "price_desc", "newest", "largest"] as const;

export interface SearchInput {
  deal?: "sell" | "rent";
  propertyTypes?: string[];
  locations?: string[];
  minPrice?: number;
  maxPrice?: number;
  minBedrooms?: number;
  maxBedrooms?: number;
  minBathrooms?: number;
  minParking?: number;
  minFloors?: number;
  maxFloors?: number;
  minLandSqWah?: number;
  minUsableSqm?: number;
  maidRoom?: boolean;
  facing?: string[];
  amenities?: string[];
  keyword?: string;
  sort?: (typeof SORTS)[number];
  lang?: Lang;
}

const money = (v: unknown) => (v != null && Number(v) > 0 ? Number(v).toLocaleString("en-US") : null);

function pickTitle(a: { title: string; titleEn: string | null; titleZh: string | null }, lang: Lang) {
  return (lang === "en" && a.titleEn) || (lang === "zh" && a.titleZh) || a.title;
}

function listingUrl(code: string, lang: Lang) {
  return `${SITE_URL}/${lang}/property/list/${encodeURIComponent(code)}`;
}

/** Same spelling for the ways people write a place: "พระราม 2" = "พระรามสอง", "กทม." = "กรุงเทพมหานคร". */
function normalize(v: string) {
  return v
    .toLowerCase()
    .replace(/[\s.,()\-_/ฯ'"]+/g, "")
    .replace(/พระรามที่/g, "พระราม")
    .replace(/พระรามสอง|พระราม๒/g, "พระราม2")
    .replace(/ramaii|ramatwo/g, "rama2")
    .replace(/กรุงเทพมหานคร|กทม|bangkok/g, "กรุงเทพ");
}

const normalizePlace = (v: string) => normalize(v.trim().replace(/^(ถนน|ถ\.|เขต|แขวง|อำเภอ|อ\.|ตำบล|ต\.|จังหวัด|จ\.|ย่าน|แถว)\s*/, ""));

const num = (v: unknown) => (v != null && Number(v) > 0 ? Number(v) : null);

function amenityLabels(json: string | null, lang: Lang) {
  return parseAmenities(json).map((k) => {
    const i = AMENITY_MAP[k];
    return !i ? k : lang === "en" ? i.labelEn : lang === "zh" ? i.labelZh : i.label;
  });
}

const MAX_SHOWN = 5;

export async function searchListings(input: SearchInput) {
  const lang: Lang = input.lang ?? "th";
  const min = num(input.minPrice);
  const max = num(input.maxPrice);
  // A budget without "buy" or "rent": its size tells which one is meant.
  const budget = max ?? min;
  const deal = input.deal ?? (budget ? (budget >= 500_000 ? "sell" : "rent") : undefined);

  // The catalogue is small, so filter in memory: this allows loose place-name
  // matching and finding listings that miss only one requirement.
  const assets = await prisma.asset.findMany({
    where: {
      isAvailable: true,
      isDraft: false,
      ...(deal === "sell" ? { isSell: true } : deal === "rent" ? { isRent: true } : {}),
    },
    select: {
      code: true, title: true, titleEn: true, titleZh: true, type: true, projectName: true,
      description: true, descriptionEn: true, otherFeatures: true,
      isSell: true, isRent: true, sellPrice: true, loanPrice: true, isRecommended: true, createdAt: true,
      noBedroom: true, noBathroom: true, noFloor: true, parkingLot: true, maidRoom: true, facing: true,
      landSize: true, usableArea: true, amenities: true,
      soi: true, road: true, subdistrict: true, district: true, province: true,
      assetPlaces: { select: { placeName: true } },
    },
  });
  type Row = (typeof assets)[number];

  // Rent per month is stored in loanPrice (same as ListingGrid); sale price in sellPrice.
  const price = (a: Row) => num(deal === "rent" || (!deal && !a.isSell) ? a.loanPrice : a.sellPrice);

  const tests: { name: string; ok: (a: Row) => boolean }[] = [];
  const range = (name: string, lo: unknown, hi: unknown, get: (a: Row) => unknown) => {
    const l = num(lo);
    const h = num(hi);
    if (l == null && h == null) return;
    tests.push({
      name,
      ok: (a) => {
        const v = num(get(a));
        return v != null && (l == null || v >= l) && (h == null || v <= h);
      },
    });
  };

  range("price", min, max, price);
  range("bedrooms", input.minBedrooms, input.maxBedrooms, (a) => a.noBedroom);
  range("bathrooms", input.minBathrooms, null, (a) => a.noBathroom);
  range("parking", input.minParking, null, (a) => a.parkingLot);
  range("floors", input.minFloors, input.maxFloors, (a) => a.noFloor);
  range("landSqWah", input.minLandSqWah, null, (a) => a.landSize);
  range("usableSqm", input.minUsableSqm, null, (a) => a.usableArea);
  if (input.maidRoom) range("maidRoom", 1, null, (a) => a.maidRoom);
  if (input.facing?.length) {
    const facing = input.facing;
    tests.push({ name: "facing", ok: (a) => !!a.facing && facing.includes(a.facing.trim()) });
  }
  for (const key of input.amenities ?? []) {
    tests.push({ name: `amenity:${key}`, ok: (a) => parseAmenities(a.amenities).includes(key) });
  }
  const places = (input.locations ?? []).map((l) => normalizePlace(String(l).slice(0, 60))).filter(Boolean);
  if (places.length) {
    const has = (parts: (string | null)[]) => {
      const text = normalize(parts.filter(Boolean).join("|"));
      return places.some((p) => text.includes(p));
    };
    const isIn = (a: Row) =>
      has([a.province, a.district, a.subdistrict, a.road, a.soi, a.projectName, a.title, a.titleEn, a.titleZh]);
    // Nearby landmarks count only for places we have no listings in (a mall, a school):
    // a "บางบอน" school near a house does not put the house in บางบอน.
    const known = assets.some(isIn);
    tests.push({ name: "location", ok: (a) => (known ? isIn(a) : has(a.assetPlaces.map((p) => p.placeName))) });
  }
  const keyword = normalize((input.keyword ?? "").slice(0, 60));
  if (keyword) {
    tests.push({
      name: "keyword",
      ok: (a) =>
        normalize([a.title, a.titleEn, a.titleZh, a.projectName, a.otherFeatures, a.description, a.descriptionEn]
          .filter(Boolean).join("|")).includes(keyword),
    });
  }

  const types = input.propertyTypes ?? [];
  const scored = assets
    .filter((a) => !types.length || types.includes(a.type))
    .map((a) => ({ a, missing: tests.filter((t) => !t.ok(a)).map((t) => t.name) }));

  const byPrice = (dir: 1 | -1) => (x: Row, y: Row) => {
    const p = price(x);
    const q = price(y);
    return p == null ? 1 : q == null ? -1 : (p - q) * dir;
  };
  const newest = (x: Row, y: Row) => y.createdAt.getTime() - x.createdAt.getTime();
  const compare =
    input.sort === "price_asc" ? byPrice(1)
    : input.sort === "price_desc" ? byPrice(-1)
    : input.sort === "newest" ? newest
    : input.sort === "largest" ? (x: Row, y: Row) => (num(y.usableArea) ?? num(y.landSize) ?? 0) - (num(x.usableArea) ?? num(x.landSize) ?? 0)
    : (x: Row, y: Row) => Number(y.isRecommended) - Number(x.isRecommended) || newest(x, y);

  const view = (a: Row) => ({
    code: a.code,
    title: pickTitle(a, lang),
    type: a.type,
    project: a.projectName,
    salePrice: a.isSell ? money(a.sellPrice) : null,
    rentPerMonth: a.isRent ? money(a.loanPrice) : null,
    bedrooms: num(a.noBedroom),
    bathrooms: num(a.noBathroom),
    parking: num(a.parkingLot),
    floors: num(a.noFloor),
    maidRoom: num(a.maidRoom),
    facing: a.facing,
    landSqWah: num(a.landSize),
    usableSqm: num(a.usableArea),
    amenities: amenityLabels(a.amenities, lang),
    location: [a.road, a.subdistrict, a.district, a.province].filter(Boolean).join(", "),
    url: listingUrl(a.code, lang),
  });

  const matches = scored.filter((s) => !s.missing.length).map((s) => s.a).sort(compare);
  const near = matches.length
    ? []
    : scored.filter((s) => s.missing.length === 1).sort((x, y) => compare(x.a, y.a)).slice(0, 3);

  return {
    deal: deal ?? "any",
    total: matches.length,
    listings: matches.slice(0, MAX_SHOWN).map(view),
    ...(near.length ? { nearMatches: near.map((s) => ({ ...view(s.a), doesNotMeet: s.missing[0] })) } : {}),
  };
}

export async function getListing(code: string, lang: Lang = "th") {
  const raw = String(code || "").trim().slice(0, 40);
  // Customers also write "AK26010", "รหัส 26010" or "#26010".
  const key = raw.match(/\d{5}/)?.[0] ?? raw;
  if (!key) return { found: false };
  const a = await prisma.asset.findFirst({
    where: { isDraft: false, code: key },
    select: {
      code: true, title: true, titleEn: true, titleZh: true,
      description: true, descriptionEn: true, descriptionZh: true,
      type: true, projectName: true, isAvailable: true, isSell: true, isRent: true,
      sellPrice: true, loanPrice: true, noBedroom: true, noBathroom: true, noFloor: true,
      landSize: true, usableArea: true, maidRoom: true, parkingLot: true, facing: true,
      amenities: true, specs: true, otherFeatures: true,
      soi: true, road: true, subdistrict: true, district: true, province: true,
      assetPlaces: { select: { placeName: true, distance: true, travelTime: true }, take: 8 },
    },
  });
  if (!a) return { found: false };
  const desc =
    (lang === "en" && a.descriptionEn) || (lang === "zh" && a.descriptionZh) || a.description || "";
  const specs = parseSpecs(a.specs);
  const specLines = [
    ...formatSpecs(specs, lang, publicTypeSpecFields(a.type)),
    ...(a.isRent ? formatSpecs(specs, lang, RENT_TERM_FIELDS) : []),
    ...(a.isSell ? formatSpecs(specs, lang, SALE_TERM_FIELDS) : []),
  ].map((f) => `${f.label}: ${f.value}${f.unit ? ` ${f.unit}` : ""}`);
  return {
    found: true,
    code: a.code,
    title: pickTitle(a, lang),
    available: a.isAvailable,
    type: a.type,
    project: a.projectName,
    salePrice: a.isSell ? money(a.sellPrice) : null,
    rentPerMonth: a.isRent ? money(a.loanPrice) : null,
    bedrooms: num(a.noBedroom), bathrooms: num(a.noBathroom), floors: num(a.noFloor),
    maidRoom: num(a.maidRoom), parking: num(a.parkingLot), facing: a.facing,
    landSqWah: a.landSize != null ? Number(a.landSize) : null,
    usableSqm: a.usableArea != null ? Number(a.usableArea) : null,
    location: [a.soi, a.road, a.subdistrict, a.district, a.province].filter(Boolean).join(", "),
    amenities: amenityLabels(a.amenities, lang),
    specsAndTerms: specLines,
    otherFeatures: a.otherFeatures,
    nearby: a.assetPlaces,
    description: desc.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 1500),
    url: listingUrl(a.code, lang),
  };
}
