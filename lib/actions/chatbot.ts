"use server";

import { prisma } from "@/lib/prisma";
import type { Prisma, AssetType } from "@prisma/client";
import type { ChatLang, SearchCriteria } from "@/lib/chatbot/script";
import { formatLandSize } from "@/lib/format";
import { parseSpecs, isCondoType } from "@/lib/assetSpecs";

const ASSET_TYPES = new Set([
  "DETACHED_HOUSE", "TOWNHOUSE", "SEMI_DETACHED", "VILLA", "FACTORY", "WAREHOUSE",
  "OFFICE", "RETAIL", "LAND", "COMMERCIAL", "APARTMENT", "CONDO", "OTHER",
]);

export interface ChatListing {
  code: string;
  title: string;
  price: string | null;
  location: string;
  image: string | null;
}

export interface ChatSearchResult {
  success: boolean;
  total: number;
  listings: ChatListing[];
  /** how wide the search had to go to find something: same district, same province, or anywhere */
  scope: "district" | "province" | "all";
}

/** Public search used by the chatbot: available, published listings only. */
export async function chatbotSearchAction(criteria: SearchCriteria, lang: ChatLang): Promise<ChatSearchResult> {
  try {
    const deal = criteria.deal === "rent" ? "rent" : "sell";
    // rent per month is stored in loanPrice (same as ListingGrid)
    const priceField = deal === "rent" ? "loanPrice" : "sellPrice";
    const base: Prisma.AssetWhereInput = {
      isAvailable: true,
      isDraft: false,
      ...(deal === "rent" ? { isRent: true } : { isSell: true }),
    };

    if (criteria.propertyType && ASSET_TYPES.has(criteria.propertyType)) {
      base.type = criteria.propertyType as AssetType;
    }
    const min = Number(criteria.minPrice);
    const max = Number(criteria.maxPrice);
    if (Number.isFinite(min) || Number.isFinite(max)) {
      base[priceField] = {
        ...(Number.isFinite(min) ? { gte: min } : {}),
        ...(Number.isFinite(max) ? { lte: max } : {}),
      };
    }
    if (criteria.excludeCode) base.code = { not: String(criteria.excludeCode) };

    // Same district first, then same province, then anywhere.
    const tries: { scope: ChatSearchResult["scope"]; where: Prisma.AssetWhereInput }[] = [];
    if (criteria.district && criteria.province) {
      tries.push({ scope: "district", where: { ...base, district: criteria.district, province: criteria.province } });
    }
    if (criteria.province) tries.push({ scope: "province", where: { ...base, province: criteria.province } });
    if (!tries.length) tries.push({ scope: "all", where: base });

    for (const { scope, where } of tries) {
      const total = await prisma.asset.count({ where });
      if (total === 0) continue;
      const assets = await prisma.asset.findMany({
        where,
        orderBy: [{ isRecommended: "desc" }, { createdAt: "desc" }],
        take: 5,
        select: {
          code: true,
          title: true,
          titleEn: true,
          titleZh: true,
          sellPrice: true,
          loanPrice: true,
          district: true,
          province: true,
          images: { select: { imageUrl: true, isFeature: true }, orderBy: { sortOrder: "asc" } },
        },
      });
      const listings = assets.map((a) => {
        const price = deal === "rent" ? a.loanPrice : a.sellPrice;
        return {
          code: a.code,
          title: (lang === "en" && a.titleEn) || (lang === "zh" && a.titleZh) || a.title,
          price: price && Number(price) > 0 ? Number(price).toLocaleString() : null,
          location: [a.district, a.province].filter(Boolean).join(", "),
          image: a.images.find((i) => i.isFeature)?.imageUrl || a.images[0]?.imageUrl || null,
        };
      });
      return { success: true, total, listings, scope };
    }
    return { success: true, total: 0, listings: [], scope: tries[tries.length - 1].scope };
  } catch (error) {
    console.error("chatbotSearchAction error:", error);
    return { success: false, total: 0, listings: [], scope: "all" };
  }
}

export interface ChatAssetInfo {
  found: boolean;
  code?: string;
  title?: string;
  isAvailable?: boolean;
  /** kind of the latest closed deal, if any: "sale" | "rent" */
  dealKind?: string | null;
  sellPrice?: string | null;
  rentPrice?: string | null;
  propertyType?: string;
  isSell?: boolean;
  isRent?: boolean;
  /** raw numbers, for "close to this price" searches */
  sellPriceNum?: number | null;
  rentPriceNum?: number | null;
  details?: ChatAssetDetails;
}

/** Facts the chatbot can answer straight from the listing. null = not filled in. */
export interface ChatAssetDetails {
  bedrooms: number | null;
  bathrooms: number | null;
  maidRooms: number | null;
  floors: number | null;
  unitFloor: string | null; // condo: the floor the unit is on
  usableArea: string | null; // ตร.ม., formatted
  landSize: string | null; // formatted like the listing page, e.g. "1 ไร่ 2 งาน 50 ตร.วา"
  parking: number | null;
  /** public location as on the listing page (no house number) */
  location: string | null;
  district: string | null;
  province: string | null;
  projectName: string | null;
  mapUrl: string | null;
  nearby: { name: string; distance: string | null; time: string | null }[];
}

/** Turn the stored map field (embed URL, <iframe>, link or text) into a link that opens Google Maps. */
function toMapLink(raw: string | null | undefined): string | null {
  const v = (raw || "").trim();
  if (!v) return null;
  let url = v;
  if (v.includes("<iframe")) url = v.match(/src=["']([^"']+)["']/)?.[1] || "";
  if (/^https?:\/\//.test(url)) {
    try {
      const q = new URL(url).searchParams.get("q");
      if (q) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
    } catch {}
    return url;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v)}`;
}

/** Availability, price and public facts of one published listing, by code (or id). No owner, deal or house-number details. */
export async function chatbotAssetInfoAction(codeOrId: string, lang: ChatLang): Promise<ChatAssetInfo> {
  const key = String(codeOrId || "").trim().slice(0, 40);
  if (!key) return { found: false };
  try {
    const a = await prisma.asset.findFirst({
      where: { isDraft: false, OR: [{ code: key }, { id: key }] },
      select: {
        code: true,
        title: true,
        titleEn: true,
        titleZh: true,
        isAvailable: true,
        isSell: true,
        isRent: true,
        sellPrice: true,
        loanPrice: true, // rent per month is stored in loanPrice (same as ListingGrid)
        type: true,
        noBedroom: true,
        noBathroom: true,
        maidRoom: true,
        noFloor: true,
        usableArea: true,
        landSize: true,
        parkingLot: true,
        specs: true,
        projectName: true,
        road: true,
        subdistrict: true,
        district: true,
        province: true,
        googleMap: true,
        assetPlaces: { select: { placeName: true, distance: true, travelTime: true }, orderBy: { id: "asc" } },
        deals: { select: { kind: true }, orderBy: { closedAt: "desc" }, take: 1 },
      },
    });
    if (!a) return { found: false };
    const money = (v: unknown) => (v && Number(v) > 0 ? Number(v).toLocaleString() : null);
    const count = (v: unknown) => (v !== null && v !== undefined && Number(v) > 0 ? Number(v) : null);
    const specs = parseSpecs(a.specs);
    const roadPrefix = lang === "th" ? "ถ." : "";
    const location = [
      a.road ? `${roadPrefix}${a.road}` : "",
      a.subdistrict,
      a.district,
      a.province,
    ].filter((x) => x && String(x).trim()).join(", ");
    const details: ChatAssetDetails = {
      bedrooms: count(a.noBedroom),
      bathrooms: count(a.noBathroom),
      maidRooms: count(a.maidRoom),
      floors: count(a.noFloor),
      unitFloor: isCondoType(a.type) ? specs.unitFloor || null : null,
      usableArea: count(a.usableArea) ? Number(a.usableArea).toLocaleString() : null,
      landSize: formatLandSize(a.landSize ? Number(a.landSize) : null, lang, specs.landParts) || null,
      parking: count(a.parkingLot),
      location: location || null,
      district: a.district?.trim() || null,
      province: a.province?.trim() || null,
      projectName: a.projectName?.trim() || null,
      mapUrl: toMapLink(a.googleMap),
      nearby: a.assetPlaces.map((p) => ({ name: p.placeName, distance: p.distance, time: p.travelTime })),
    };
    return {
      found: true,
      code: a.code,
      title: (lang === "en" && a.titleEn) || (lang === "zh" && a.titleZh) || a.title,
      isAvailable: a.isAvailable,
      dealKind: a.deals[0]?.kind ?? null,
      sellPrice: a.isSell ? money(a.sellPrice) : null,
      rentPrice: a.isRent ? money(a.loanPrice) : null,
      propertyType: a.type,
      isSell: a.isSell,
      isRent: a.isRent,
      sellPriceNum: a.isSell && Number(a.sellPrice) > 0 ? Number(a.sellPrice) : null,
      rentPriceNum: a.isRent && Number(a.loanPrice) > 0 ? Number(a.loanPrice) : null,
      details,
    };
  } catch (error) {
    console.error("chatbotAssetInfoAction error:", error);
    return { found: false };
  }
}
