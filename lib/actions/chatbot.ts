"use server";

import { prisma } from "@/lib/prisma";
import type { Prisma, AssetType } from "@prisma/client";
import type { ChatLang, SearchCriteria } from "@/lib/chatbot/script";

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

/** Public search used by the chatbot: available, published, for-sale listings only. */
export async function chatbotSearchAction(
  criteria: SearchCriteria,
  lang: ChatLang
): Promise<{ success: boolean; total: number; listings: ChatListing[] }> {
  try {
    const where: Prisma.AssetWhereInput = { isAvailable: true, isDraft: false, isSell: true };

    if (criteria.propertyType && ASSET_TYPES.has(criteria.propertyType)) {
      where.type = criteria.propertyType as AssetType;
    }
    const min = Number(criteria.minPrice);
    const max = Number(criteria.maxPrice);
    if (Number.isFinite(min) || Number.isFinite(max)) {
      where.sellPrice = {
        ...(Number.isFinite(min) ? { gte: min } : {}),
        ...(Number.isFinite(max) ? { lte: max } : {}),
      };
    }

    const [total, assets] = await Promise.all([
      prisma.asset.count({ where }),
      prisma.asset.findMany({
        where,
        orderBy: [{ isRecommended: "desc" }, { createdAt: "desc" }],
        take: 5,
        select: {
          code: true,
          title: true,
          titleEn: true,
          titleZh: true,
          sellPrice: true,
          district: true,
          province: true,
          images: { select: { imageUrl: true, isFeature: true }, orderBy: { sortOrder: "asc" } },
        },
      }),
    ]);

    const listings = assets.map((a) => ({
      code: a.code,
      title: (lang === "en" && a.titleEn) || (lang === "zh" && a.titleZh) || a.title,
      price: a.sellPrice && Number(a.sellPrice) > 0 ? Number(a.sellPrice).toLocaleString() : null,
      location: [a.district, a.province].filter(Boolean).join(", "),
      image: a.images.find((i) => i.isFeature)?.imageUrl || a.images[0]?.imageUrl || null,
    }));

    return { success: true, total, listings };
  } catch (error) {
    console.error("chatbotSearchAction error:", error);
    return { success: false, total: 0, listings: [] };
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
}

/** Availability + price of one published listing, by code (or id). No owner or deal details. */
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
        deals: { select: { kind: true }, orderBy: { closedAt: "desc" }, take: 1 },
      },
    });
    if (!a) return { found: false };
    const money = (v: unknown) => (v && Number(v) > 0 ? Number(v).toLocaleString() : null);
    return {
      found: true,
      code: a.code,
      title: (lang === "en" && a.titleEn) || (lang === "zh" && a.titleZh) || a.title,
      isAvailable: a.isAvailable,
      dealKind: a.deals[0]?.kind ?? null,
      sellPrice: a.isSell ? money(a.sellPrice) : null,
      rentPrice: a.isRent ? money(a.loanPrice) : null,
    };
  } catch (error) {
    console.error("chatbotAssetInfoAction error:", error);
    return { found: false };
  }
}
