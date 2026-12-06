import { prisma } from "@/lib/prisma";
import type { Prisma, AssetType } from "@prisma/client";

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

export interface SearchInput {
  deal?: "sell" | "rent";
  propertyType?: string;
  location?: string;
  minPrice?: number;
  maxPrice?: number;
  minBedrooms?: number;
  lang?: Lang;
}

const money = (v: unknown) => (v != null && Number(v) > 0 ? Number(v).toLocaleString("en-US") : null);

function pickTitle(a: { title: string; titleEn: string | null; titleZh: string | null }, lang: Lang) {
  return (lang === "en" && a.titleEn) || (lang === "zh" && a.titleZh) || a.title;
}

function listingUrl(code: string, lang: Lang) {
  return `${SITE_URL}/${lang}/property/list/${encodeURIComponent(code)}`;
}

export async function searchListings(input: SearchInput) {
  const lang: Lang = input.lang ?? "th";
  const where: Prisma.AssetWhereInput = { isAvailable: true, isDraft: false };
  const and: Prisma.AssetWhereInput[] = [];

  if (input.deal === "sell") where.isSell = true;
  if (input.deal === "rent") where.isRent = true;

  if (input.propertyType && (ASSET_TYPES as readonly string[]).includes(input.propertyType)) {
    where.type = input.propertyType as AssetType;
  }

  // Rent per month is stored in loanPrice (same as ListingGrid); sale price in sellPrice.
  const priceField = input.deal === "rent" ? "loanPrice" : "sellPrice";
  const min = Number(input.minPrice);
  const max = Number(input.maxPrice);
  if (Number.isFinite(min) || Number.isFinite(max)) {
    and.push({
      [priceField]: {
        ...(Number.isFinite(min) ? { gte: min } : {}),
        ...(Number.isFinite(max) ? { lte: max } : {}),
      },
    });
  }

  if (input.minBedrooms && input.minBedrooms > 0) {
    and.push({ noBedroom: { gte: Math.floor(input.minBedrooms) } });
  }

  const loc = input.location?.trim().slice(0, 60);
  if (loc) {
    and.push({
      OR: [
        { province: { contains: loc } },
        { district: { contains: loc } },
        { subdistrict: { contains: loc } },
        { road: { contains: loc } },
        { projectName: { contains: loc } },
        { title: { contains: loc } },
        { titleEn: { contains: loc } },
        { titleZh: { contains: loc } },
        { assetPlaces: { some: { placeName: { contains: loc } } } },
      ],
    });
  }
  if (and.length) where.AND = and;

  const [total, assets] = await Promise.all([
    prisma.asset.count({ where }),
    prisma.asset.findMany({
      where,
      orderBy: [{ isRecommended: "desc" }, { createdAt: "desc" }],
      take: 6,
      select: {
        code: true, title: true, titleEn: true, titleZh: true, type: true,
        isSell: true, isRent: true, sellPrice: true, loanPrice: true,
        noBedroom: true, noBathroom: true, landSize: true, usableArea: true,
        district: true, province: true,
      },
    }),
  ]);

  return {
    total,
    shown: assets.length,
    listings: assets.map((a) => ({
      code: a.code,
      title: pickTitle(a, lang),
      type: a.type,
      salePrice: a.isSell ? money(a.sellPrice) : null,
      rentPerMonth: a.isRent ? money(a.loanPrice) : null,
      bedrooms: a.noBedroom,
      bathrooms: a.noBathroom,
      landSqWah: a.landSize != null ? Number(a.landSize) : null,
      usableSqm: a.usableArea != null ? Number(a.usableArea) : null,
      location: [a.district, a.province].filter(Boolean).join(", "),
      url: listingUrl(a.code, lang),
    })),
  };
}

export async function getListing(code: string, lang: Lang = "th") {
  const key = String(code || "").trim().slice(0, 40);
  if (!key) return { found: false };
  const a = await prisma.asset.findFirst({
    where: { isDraft: false, code: key },
    select: {
      code: true, title: true, titleEn: true, titleZh: true,
      description: true, descriptionEn: true, descriptionZh: true,
      type: true, projectName: true, isAvailable: true, isSell: true, isRent: true,
      sellPrice: true, loanPrice: true, noBedroom: true, noBathroom: true, noFloor: true,
      landSize: true, usableArea: true, maidRoom: true, parkingLot: true, facing: true,
      soi: true, road: true, subdistrict: true, district: true, province: true,
      assetPlaces: { select: { placeName: true, distance: true, travelTime: true }, take: 8 },
    },
  });
  if (!a) return { found: false };
  const desc =
    (lang === "en" && a.descriptionEn) || (lang === "zh" && a.descriptionZh) || a.description || "";
  return {
    found: true,
    code: a.code,
    title: pickTitle(a, lang),
    available: a.isAvailable,
    type: a.type,
    project: a.projectName,
    salePrice: a.isSell ? money(a.sellPrice) : null,
    rentPerMonth: a.isRent ? money(a.loanPrice) : null,
    bedrooms: a.noBedroom, bathrooms: a.noBathroom, floors: a.noFloor,
    maidRoom: a.maidRoom, parking: a.parkingLot, facing: a.facing,
    landSqWah: a.landSize != null ? Number(a.landSize) : null,
    usableSqm: a.usableArea != null ? Number(a.usableArea) : null,
    location: [a.soi, a.road, a.subdistrict, a.district, a.province].filter(Boolean).join(", "),
    nearby: a.assetPlaces,
    description: desc.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 1500),
    url: listingUrl(a.code, lang),
  };
}
