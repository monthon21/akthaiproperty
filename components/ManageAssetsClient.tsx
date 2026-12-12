"use client";

import { useEffect, useState } from "react";
import { DATE_LOCALE, formatThaiPhone } from "@/lib/format";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { deleteAssetAction, getAssetImagesAction, toggleAssetAvailabilityAction, toggleAssetRecommendationAction } from "@/lib/actions/asset";
import { Eye, Edit, Trash2, CalendarDays, ClipboardCheck, UserRound, FileText, Download, SlidersHorizontal, ChevronDown } from "lucide-react";
import { EXPORT_ASSETS_EVENT } from "@/components/AdminNav";
import RowActionsMenu from "@/components/RowActionsMenu";
import { downloadPhotosZip } from "@/lib/photoZip";
import { buildXlsx, type SheetColumn } from "@/lib/xlsx";

const formatNumberWithCommas = (value: string) => {
  const clean = value.replace(/[^0-9]/g, "");
  if (!clean) return "";
  return parseInt(clean, 10).toLocaleString();
};

// Fixed locale + time zone so the server and the browser render the same text
const LISTED_DATE = new Intl.DateTimeFormat(DATE_LOCALE, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
const LISTED_DATE_TIME = new Intl.DateTimeFormat(DATE_LOCALE, {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Bangkok",
});

/** "24 พ.ย. 2026" (ค.ศ.); with `full` also the time, for the tooltip */
function formatListedDate(value: string | Date, full = false) {
  const date = new Date(value);
  if (isNaN(date.getTime())) return "";
  return (full ? LISTED_DATE_TIME : LISTED_DATE).format(date);
}

const ASSET_TYPE_LABELS: Record<string, string> = {
  DETACHED_HOUSE: "บ้านเดี่ยว",
  TOWNHOUSE: "ทาวน์เฮาส์",
  SEMI_DETACHED: "บ้านแฝด",
  VILLA: "วิลล่า",
  APARTMENT: "อพาร์ทเม้นท์",
  CONDO: "คอนโดมิเนียม",
  WAREHOUSE: "โกดัง",
  FACTORY: "โรงงาน",
  OFFICE: "ออฟฟิศ",
  RETAIL: "ร้านค้า",
  COMMERCIAL: "อาคารพาณิชย์",
  LAND: "ที่ดินเปล่า",
  OTHER: "อื่นๆ",
};

const ASSET_TYPE_GROUPS: { label: string; types: string[] }[] = [
  { label: "ที่อยู่อาศัย", types: ["DETACHED_HOUSE", "TOWNHOUSE", "SEMI_DETACHED", "VILLA", "CONDO", "APARTMENT"] },
  { label: "อุตสาหกรรม", types: ["WAREHOUSE", "FACTORY"] },
  { label: "พาณิชย์", types: ["OFFICE", "RETAIL", "COMMERCIAL"] },
  { label: "ที่ดินและอื่นๆ", types: ["LAND", "OTHER"] },
];

/** Advanced search: "at least this many" for room counts, a range for sizes */
const EMPTY_ADVANCED = { minBeds: "", minBaths: "", minParking: "", minArea: "", maxArea: "", minLand: "", maxLand: "" };

const COUNT_FILTERS = [
  { key: "minBeds", label: "ห้องนอน (Beds)", unit: "ห้อง", max: 6 },
  { key: "minBaths", label: "ห้องน้ำ (Baths)", unit: "ห้อง", max: 6 },
  { key: "minParking", label: "ที่จอดรถ (Parking)", unit: "คัน", max: 6 },
] as const;

const SIZE_FILTERS = [
  { min: "minArea", max: "maxArea", name: "พื้นที่ใช้สอย", unit: "ตร.ม." },
  { min: "minLand", max: "maxLand", name: "ขนาดที่ดิน", unit: "ตร.วา" },
] as const;

/** An asset with no recorded value never matches a filter on that value */
function inRange(value: unknown, min: string, max = "") {
  const lo = parseFloat(min.replace(/,/g, ""));
  const hi = parseFloat(max.replace(/,/g, ""));
  if (isNaN(lo) && isNaN(hi)) return true;
  const n = Number(value) || 0;
  return n > 0 && (isNaN(lo) || n >= lo) && (isNaN(hi) || n <= hi);
}

interface ExportAsset {
  code: string;
  title: string;
  type: string;
  projectName?: string | null;
  isAvailable: boolean;
  isDraft: boolean;
  isSell: boolean;
  isRent: boolean;
  sellPrice?: number | null;
  loanPrice?: number | null; // rent per month
  soi?: string | null;
  road?: string | null;
  subdistrict?: string | null;
  district?: string | null;
  province?: string | null;
  noBedroom?: number | null;
  noBathroom?: number | null;
  landSize?: number | null;
  usableArea?: number | null;
  noFloor?: number | null;
  parkingLot?: number | null;
  maidRoom?: number | null;
  facing?: string | null;
  createdAt: string;
  landlord?: { name: string } | null;
}

/** 0 means "not filled in" for these fields, so leave the cell empty */
const numberOrBlank = (v: unknown) => Number(v) || null;

const exportColumns = (isAdmin: boolean): SheetColumn<ExportAsset>[] => [
  { header: "รหัส", width: 10, value: (a) => a.code },
  { header: "Available", width: 11, value: (a) => (a.isDraft ? "แบบร่าง" : a.isAvailable ? "Yes" : "No") },
  { header: "วันที่ลง", width: 12, value: (a) => new Date(a.createdAt) },
  // owner: private contact details, admins only (same rule as the table)
  ...(isAdmin ? [{ header: "ชื่อเจ้าของ", width: 24, value: (a: ExportAsset) => a.landlord?.name }] : []),
  { header: "ชื่อทรัพย์", width: 50, value: (a) => a.title },
  { header: "โครงการ", width: 26, value: (a) => a.projectName },
  { header: "ประเภทสินทรัพย์", width: 17, value: (a) => ASSET_TYPE_LABELS[a.type] || a.type },
  { header: "ขาย", width: 8, value: (a) => (a.isSell ? "Yes" : "No") },
  { header: "ราคาขาย", width: 14, value: (a) => numberOrBlank(a.sellPrice) },
  { header: "ให้เช่า", width: 8, value: (a) => (a.isRent ? "Yes" : "No") },
  { header: "ราคาเช่า/เดือน", width: 15, value: (a) => numberOrBlank(a.loanPrice) },
  { header: "Location", width: 48, value: (a) => [a.soi, a.road, a.subdistrict, a.district, a.province].filter(Boolean).join(", ") },
  { header: "Bedroom", width: 10, value: (a) => numberOrBlank(a.noBedroom) },
  { header: "Bathroom", width: 10, value: (a) => numberOrBlank(a.noBathroom) },
  { header: "ขนาดที่ดิน (ตร.วา)", width: 18, value: (a) => numberOrBlank(a.landSize) },
  { header: "พท.ใช้สอย (ตร.ม.)", width: 18, value: (a) => numberOrBlank(a.usableArea) },
  { header: "จำนวนชั้น", width: 11, value: (a) => numberOrBlank(a.noFloor) },
  { header: "ที่จอดรถ", width: 10, value: (a) => numberOrBlank(a.parkingLot) },
  { header: "ห้องแม่บ้าน", width: 12, value: (a) => numberOrBlank(a.maidRoom) },
  { header: "ทิศ", width: 18, value: (a) => a.facing },
];

export default function ManageAssetsClient({ initialAssets, currentLang, isAdmin = false }: { initialAssets: any[], currentLang: string, isAdmin?: boolean }) {
  // "Export photos" in the row menu: progress / result shown in a small bar at the bottom of the screen
  const [zipStatus, setZipStatus] = useState<{ busy: boolean; text: string } | null>(null);
  const downloadPhotos = async (asset: { id: string; code: string }) => {
    // the table only carries the cover photo, so fetch every photo of this listing first
    setZipStatus({ busy: true, text: `กำลังโหลดรายการรูปทรัพย์ ${asset.code}...` });
    const { images: photos } = await getAssetImagesAction(asset.id).catch(() => ({ images: [] as { imageUrl: string; isFeature: boolean }[] }));
    if (photos.length === 0) {
      setZipStatus({ busy: false, text: `ทรัพย์ ${asset.code} ไม่มีรูป` });
      setTimeout(() => setZipStatus((cur) => (cur && !cur.busy ? null : cur)), 6000);
      return;
    }
    setZipStatus({ busy: true, text: `กำลังรวมรูปทรัพย์ ${asset.code} 0/${photos.length}...` });
    const { saved, failed } = await downloadPhotosZip(asset.code, photos, (done, total) =>
      setZipStatus({ busy: true, text: `กำลังรวมรูปทรัพย์ ${asset.code} ${done}/${total}...` })
    );
    setZipStatus({
      busy: false,
      text:
        saved === 0
          ? `ดาวน์โหลดรูปทรัพย์ ${asset.code} ไม่สำเร็จ`
          : `บันทึก ${asset.code}-photos.zip แล้ว (${saved} รูป${failed ? `, ดึงไม่ได้ ${failed} รูป` : ""})`,
    });
    setTimeout(() => setZipStatus((cur) => (cur && !cur.busy ? null : cur)), 6000);
  };

  const router = useRouter();
  const [assets, setAssets] = useState(initialAssets);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [dealType, setDealType] = useState("all");
  const [assetType, setAssetType] = useState("all");
  const [advanced, setAdvanced] = useState(EMPTY_ADVANCED);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const advancedCount = [advanced.minBeds, advanced.minBaths, advanced.minParking, advanced.minArea || advanced.maxArea, advanced.minLand || advanced.maxLand].filter(Boolean).length;

  // Filters take effect when "ค้นหา" is pressed (or Enter), not on every keystroke
  const EMPTY_FILTERS = { searchQuery: "", minPrice: "", maxPrice: "", dealType: "all", assetType: "all", ...EMPTY_ADVANCED };
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const draft = { searchQuery, minPrice, maxPrice, dealType, assetType, ...advanced };
  const hasDraft = JSON.stringify(draft) !== JSON.stringify(EMPTY_FILTERS);
  const hasApplied = JSON.stringify(applied) !== JSON.stringify(EMPTY_FILTERS);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(applied);

  const clearFilters = () => {
    setSearchQuery("");
    setMinPrice("");
    setMaxPrice("");
    setDealType("all");
    setAssetType("all");
    setAdvanced(EMPTY_ADVANCED);
    setApplied(EMPTY_FILTERS);
  };

  const typeCounts = assets.reduce((acc: Record<string, number>, a: { type: string }) => {
    acc[a.type] = (acc[a.type] || 0) + 1;
    return acc;
  }, {});

  const filteredAssets = assets.filter((asset) => {
    const { searchQuery, minPrice, maxPrice, dealType, assetType } = applied;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const codeMatch = asset.code?.toLowerCase().includes(q);
      const titleMatch = asset.title?.toLowerCase().includes(q) || asset.titleEn?.toLowerCase().includes(q) || asset.titleZh?.toLowerCase().includes(q);
      const projectMatch = asset.projectName?.toLowerCase().includes(q);
      const provinceMatch = asset.province?.toLowerCase().includes(q);
      const districtMatch = asset.district?.toLowerCase().includes(q);
      const ownerMatch = asset.landlord?.name?.toLowerCase().includes(q);
      const addressMatch = asset.address?.toLowerCase().includes(q);
      
      if (!codeMatch && !titleMatch && !projectMatch && !provinceMatch && !districtMatch && !ownerMatch && !addressMatch) {
        return false;
      }
    }

    if (assetType !== "all") {
      const group = ASSET_TYPE_GROUPS.find((g) => `group:${g.label}` === assetType);
      if (group ? !group.types.includes(asset.type) : asset.type !== assetType) {
        return false;
      }
    }

    if (dealType === "sell" && !asset.isSell) {
      return false;
    }
    if (dealType === "rent" && !asset.isRent) {
      return false;
    }

    if (
      !inRange(asset.noBedroom, applied.minBeds) ||
      !inRange(asset.noBathroom, applied.minBaths) ||
      !inRange(asset.parkingLot, applied.minParking) ||
      !inRange(asset.usableArea, applied.minArea, applied.maxArea) ||
      !inRange(asset.landSize, applied.minLand, applied.maxLand)
    ) {
      return false;
    }

    const sellPrice = asset.sellPrice ? Number(asset.sellPrice) : null;

    if (minPrice.trim()) {
      const min = parseFloat(minPrice.replace(/,/g, ""));
      if (sellPrice === null || sellPrice < min) {
        return false;
      }
    }

    if (maxPrice.trim()) {
      const max = parseFloat(maxPrice.replace(/,/g, ""));
      if (sellPrice === null || sellPrice > max) {
        return false;
      }
    }

    return true;
  });

  // Exports the rows the table shows now, in the same order
  const exportExcel = () => {
    const url = URL.createObjectURL(buildXlsx("ทรัพย์", exportColumns(isAdmin), filteredAssets as ExportAsset[]));
    const link = document.createElement("a");
    link.href = url;
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
    link.download = `AK-assets-${today}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // The "Export Excel" tile is in AdminNav, outside this component
  useEffect(() => {
    window.addEventListener(EXPORT_ASSETS_EVENT, exportExcel);
    return () => window.removeEventListener(EXPORT_ASSETS_EVENT, exportExcel);
  });

  const handleDelete = async (id: string, code: string) => {
    if (!window.confirm(`คุณแน่ใจหรือไม่ว่าต้องการลบทรัพย์สินรหัส ${code}?\nข้อมูลจะถูกลบถาวรและไม่สามารถกู้คืนได้`)) {
      return;
    }
    
    setIsDeleting(id);
    const res = await deleteAssetAction(id);
    if (res.success) {
      setAssets((prev) => prev.filter((asset) => asset.id !== id));
      router.refresh();
    } else {
      alert(res.error || "เกิดข้อผิดพลาดในการลบข้อมูล");
    }
    setIsDeleting(null);
  };

  const formatPrice = (price: any) => {
    if (!price) return "-";
    return `${Number(price).toLocaleString()}`;
  };

  return (
    <div className="space-y-6">
      {/* Search and Price Filter Controls */}
      <form
        className="bg-[#112240] border border-white/10 rounded-2xl p-5 shadow-xl"
        onSubmit={(e) => {
          e.preventDefault();
          setApplied(draft);
        }}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-2 lg:col-span-3 space-y-1.5 w-full">
            <label className="text-[11px] font-bold text-white/40 uppercase tracking-wider block whitespace-nowrap truncate">ค้นหา (Search)</label>
            <div className="relative">
              <input
                type="text"
                placeholder="รหัส, ชื่อทรัพย์, โครงการ, จังหวัด, เจ้าของ..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-11 pl-10 pr-4 bg-black/45 border border-white/10 rounded-xl text-sm text-white placeholder-white/30 focus:outline-none focus:border-accent transition-all"
              />
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-accent">
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
              </svg>
            </div>
          </div>

          <div className="col-span-1 lg:col-span-2 space-y-1.5 w-full">
            <label className="text-[11px] font-bold text-white/40 uppercase tracking-wider block whitespace-nowrap truncate">ประเภททรัพย์ (Type)</label>
            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value)}
              className="w-full h-11 bg-black/45 border border-white/10 rounded-xl px-4 text-sm text-white cursor-pointer focus:outline-none focus:border-accent appearance-none"
            >
              <option className="bg-[#112240]" value="all">ทุกประเภท ({assets.length})</option>
              {ASSET_TYPE_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label} className="bg-[#112240] text-white/50">
                  <option className="bg-[#112240] text-white" value={`group:${g.label}`}>
                    {g.label}ทั้งหมด ({g.types.reduce((n, t) => n + (typeCounts[t] || 0), 0)})
                  </option>
                  {g.types.map((t) => (
                    <option key={t} className="bg-[#112240] text-white" value={t}>
                      {ASSET_TYPE_LABELS[t]} ({typeCounts[t] || 0})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="col-span-1 lg:col-span-2 space-y-1.5 w-full">
            <label className="text-[11px] font-bold text-white/40 uppercase tracking-wider block whitespace-nowrap truncate">ขาย / เช่า (Deal)</label>
            <select
              value={dealType}
              onChange={(e) => setDealType(e.target.value)}
              className="w-full h-11 bg-black/45 border border-white/10 rounded-xl px-4 text-sm text-white cursor-pointer focus:outline-none focus:border-accent appearance-none"
            >
              <option className="bg-[#112240]" value="all">ทั้งหมด</option>
              <option className="bg-[#112240]" value="sell">ขาย</option>
              <option className="bg-[#112240]" value="rent">เช่า</option>
            </select>
          </div>
          
          <div className="col-span-1 lg:col-span-3 space-y-1.5 w-full">
            <label className="text-[11px] font-bold text-white/40 uppercase tracking-wider block whitespace-nowrap truncate">ช่วงราคาขาย (Price)</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                placeholder="ต่ำสุด"
                value={minPrice}
                onChange={(e) => setMinPrice(formatNumberWithCommas(e.target.value))}
                className="w-full min-w-0 h-11 bg-black/45 border border-white/10 rounded-xl px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-accent transition-all"
              />
              <span className="text-white/20 text-xs shrink-0">-</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="สูงสุด"
                value={maxPrice}
                onChange={(e) => setMaxPrice(formatNumberWithCommas(e.target.value))}
                className="w-full min-w-0 h-11 bg-black/45 border border-white/10 rounded-xl px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-accent transition-all"
              />
            </div>
          </div>

          <div className="md:col-span-2 lg:col-span-2 w-full flex gap-2">
            <button
              type="submit"
              className={`h-11 flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-black tracking-wide transition-all active:scale-95 cursor-pointer bg-accent text-primary-dark hover:bg-accent-dark shadow-lg ${isDirty ? "ring-2 ring-accent/40 ring-offset-2 ring-offset-[#112240]" : ""}`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
              </svg>
              ค้นหา
            </button>
            {(hasDraft || hasApplied) && (
              <button
                type="button"
                onClick={clearFilters}
                title="ล้างค่า"
                aria-label="ล้างค่าตัวกรอง"
                className="h-11 w-11 shrink-0 inline-flex items-center justify-center border border-white/10 text-white/60 hover:text-white rounded-xl hover:bg-white/5 active:scale-95 transition-all cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
          aria-controls="advanced-filters"
          className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-white/60 hover:text-accent transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-accent" aria-hidden />
          ค้นหาขั้นสูง
          {advancedCount > 0 && (
            <span className="min-w-5 h-5 px-1.5 inline-flex items-center justify-center rounded-full bg-accent text-primary-dark text-[10px] font-black">{advancedCount}</span>
          )}
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAdvanced ? "rotate-180" : ""}`} aria-hidden />
        </button>

        {showAdvanced && (
          <div id="advanced-filters" className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-12 gap-4 mt-3 pt-4 border-t border-white/10">
            {COUNT_FILTERS.map(({ key, label, unit, max }) => (
              <div key={key} className="lg:col-span-2 space-y-1.5 w-full">
                <label htmlFor={`filter-${key}`} className="text-[11px] font-bold text-white/40 uppercase tracking-wider block whitespace-nowrap truncate">{label}</label>
                <select
                  id={`filter-${key}`}
                  value={advanced[key]}
                  onChange={(e) => setAdvanced((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full h-11 bg-black/45 border border-white/10 rounded-xl px-4 text-sm text-white cursor-pointer focus:outline-none focus:border-accent appearance-none"
                >
                  <option className="bg-[#112240]" value="">ไม่ระบุ</option>
                  {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
                    <option key={n} className="bg-[#112240]" value={n}>{n} {unit}ขึ้นไป</option>
                  ))}
                </select>
              </div>
            ))}
            {SIZE_FILTERS.map(({ min, max, name, unit }) => (
              <div key={min} className="sm:col-span-3 lg:col-span-3 space-y-1.5 w-full">
                <span className="text-[11px] font-bold text-white/40 uppercase tracking-wider block whitespace-nowrap truncate">{name} ({unit})</span>
                <div className="flex items-center gap-2">
                  {([[min, "ต่ำสุด"], [max, "สูงสุด"]] as const).map(([key, hint]) => (
                    <input
                      key={key}
                      type="text"
                      inputMode="numeric"
                      aria-label={`${name}${hint}`}
                      placeholder={hint}
                      value={advanced[key]}
                      onChange={(e) => setAdvanced((prev) => ({ ...prev, [key]: formatNumberWithCommas(e.target.value) }))}
                      className="w-full min-w-0 h-11 bg-black/45 border border-white/10 rounded-xl px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-accent transition-all"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {hasApplied && (
          <p className="text-xs text-white/50 mt-3">
            พบ <span className="font-bold text-accent">{filteredAssets.length}</span> จาก {assets.length} รายการ
          </p>
        )}
      </form>

      <div className="bg-[#112240] border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-white min-w-[800px]">
            <thead className="bg-black/40 text-[10px] uppercase text-white/50 tracking-widest border-b border-white/5">
              <tr>
                <th className="px-3.5 py-3.5 font-bold">รูปภาพ</th>
                <th className="px-3.5 py-3.5 font-bold">รหัส</th>
                <th className="px-3.5 py-3.5 font-bold">ชื่อทรัพย์สิน</th>
                {isAdmin && <th className="px-3.5 py-3.5 font-bold">เจ้าของทรัพย์</th>}
                <th className="px-3.5 py-3.5 font-bold">สถานะ</th>
                <th className="px-3.5 py-3.5 font-bold">ราคาขาย</th>
                <th className="px-3.5 py-3.5 font-bold">ราคาเช่า</th>
                <th className="px-3.5 py-3.5 font-bold text-center">ออนไลน์</th>
                <th className="px-3.5 py-3.5 font-bold text-center">หน้าแรก</th>
                <th className="px-3.5 py-3.5 font-bold text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 [&_td]:align-top">
              {filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 10 : 9} className="px-4 py-12 text-center text-white/40">
                    <p className="text-sm">
                      {assets.length === 0 ? "ไม่มีข้อมูลทรัพย์สินในระบบ" : "ไม่พบทรัพย์สินที่ตรงกับเงื่อนไขการกรองของคุณ"}
                    </p>
                    {assets.length === 0 && (
                      <Link href={`/${currentLang}/addnew`} className="text-xs text-accent hover:underline mt-2 inline-block">
                        + เพิ่มทรัพย์สินใหม่
                      </Link>
                    )}
                  </td>
                </tr>
              ) : (
                filteredAssets.map((asset) => (
                <tr key={asset.id} className="hover:bg-white/5 transition-colors group">
                  <td className="px-3.5 py-3.5">
                    <Link
                      href={`/${currentLang}/edit/${asset.code || asset.id}`}
                      title={`แก้ไขทรัพย์ ${asset.code}`}
                      className="block w-16 h-12 relative rounded-md overflow-hidden bg-black/50 border border-white/10 hover:border-accent transition-colors"
                    >
                      {asset.images && asset.images.length > 0 ? (() => {
                        const featureImage = asset.images.find((img: any) => img.isFeature)?.imageUrl || asset.images[0].imageUrl;
                        return <Image src={featureImage} alt={asset.code} fill sizes="64px" className="object-cover" />;
                      })() : (
                        <div className="w-full h-full flex items-center justify-center text-[8px] font-bold uppercase text-white/30 tracking-widest">No Image</div>
                      )}
                    </Link>
                  </td>
                  <td className="px-3.5 py-3.5">
                    <Link href={`/${currentLang}/edit/${asset.code || asset.id}`} title={`แก้ไขทรัพย์ ${asset.code}`} className="font-mono text-xs text-accent font-bold block hover:underline underline-offset-2">
                      {asset.code}
                    </Link>
                    {asset.createdAt && (
                      <span
                        className="text-[10px] text-white/40 whitespace-nowrap flex items-center gap-1 mt-1"
                        title={`ลงเมื่อ ${formatListedDate(asset.createdAt, true)}${asset.updatedAt ? ` · แก้ไขล่าสุด ${formatListedDate(asset.updatedAt, true)}` : ""}`}
                      >
                        <CalendarDays className="w-3 h-3 text-accent/70 shrink-0" aria-hidden />
                        {formatListedDate(asset.createdAt)}
                      </span>
                    )}
                  </td>
                   <td className="px-3.5 py-3.5 font-medium max-w-[200px]">
                    <Link href={`/${currentLang}/edit/${asset.code || asset.id}`} className="block group/title" title={asset.title}>
                      <span className="block truncate text-white group-hover/title:text-accent transition-colors">{asset.title}</span>
                      {asset.titleEn && <span className="block truncate text-[10px] text-white/40">{asset.titleEn}</span>}
                    </Link>
                    <div className="text-[10px] text-accent/80 font-bold mt-1 uppercase tracking-wider">
                      {ASSET_TYPE_LABELS[asset.type as string] || asset.type}
                    </div>
                    <div className="text-[10px] text-white/45 mt-0.5">
                      {[
                        asset.noBedroom ? `${asset.noBedroom} นอน` : "",
                        asset.noBathroom ? `${asset.noBathroom} น้ำ` : "",
                        asset.parkingLot ? `จอด ${asset.parkingLot}` : "",
                        asset.usableArea ? `${Number(asset.usableArea).toLocaleString()} ตร.ม.` : "",
                        asset.landSize ? `ที่ดิน ${Number(asset.landSize).toLocaleString()} ตร.วา` : "",
                      ].filter(Boolean).join(" · ")}
                    </div>
                  </td>
                  {/* owner: private contact details, admins only */}
                  {isAdmin && (
                    <td className="px-3.5 py-3.5">
                      {asset.landlord ? (
                        <Link
                          href={`/${currentLang}/manage/landlord/edit/${asset.landlord.id}`}
                          title={`ดูข้อมูลเจ้าของทรัพย์: ${asset.landlord.name}`}
                          className="group/owner block max-w-[140px]"
                        >
                          <span className="block truncate text-[13px] font-semibold text-white group-hover/owner:text-accent transition-colors">{asset.landlord.name}</span>
                          {asset.landlord.phone && <span className="block text-[10px] text-white/45 font-mono leading-tight mt-0.5">{formatThaiPhone(asset.landlord.phone)}</span>}
                        </Link>
                      ) : (
                        <Link
                          href={`/${currentLang}/edit/${asset.code || asset.id}#sec-owner`}
                          className="text-[11px] font-bold text-amber-400/80 hover:text-amber-300 border border-dashed border-amber-400/40 rounded-md px-2 py-1 inline-block"
                        >
                          + ระบุเจ้าของ
                        </Link>
                      )}
                    </td>
                  )}
                  <td className="px-3.5 py-3.5">
                    <div className="flex flex-col items-start gap-1.5">
                      {asset.isDraft && <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[9px] font-bold uppercase px-2 py-0.5 rounded">แบบร่าง</span>}
                      {!asset.isAvailable && <span className="bg-white/5 text-white/50 border border-white/10 text-[9px] font-bold uppercase px-2 py-0.5 rounded">ปิดประกาศ</span>}
                      {asset.isAvailable && !asset.isDraft && (
                        <>
                          {asset.isSell && <span className="bg-green-500/10 text-green-400 border border-green-500/20 text-[9px] font-bold uppercase px-2 py-0.5 rounded">ขาย</span>}
                          {asset.isRent && <span className="bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[9px] font-bold uppercase px-2 py-0.5 rounded">เช่า</span>}
                        </>
                      )}
                    </div>
                  </td>
                  <td className="px-3.5 py-3.5 font-bold text-[13px]">{formatPrice(asset.sellPrice)}</td>
                  <td className="px-3.5 py-3.5 font-bold text-[13px]">{formatPrice(asset.loanPrice)}</td>
                  <td className="px-3.5 py-3.5 text-center">
                    <button
                      onClick={async () => {
                        const newValue = !asset.isAvailable;
                        // Optimistic update
                        setAssets((prev) => prev.map(a => a.id === asset.id ? { ...a, isAvailable: newValue } : a));
                        const res = await toggleAssetAvailabilityAction(asset.id, newValue);
                        if (!res.success) {
                          // Revert if failed
                          alert(res.error || "เกิดข้อผิดพลาดในการเปลี่ยนสถานะ");
                          setAssets((prev) => prev.map(a => a.id === asset.id ? { ...a, isAvailable: !newValue } : a));
                        } else {
                          router.refresh();
                        }
                      }}
                      title={asset.isAvailable ? "ปิดการแสดงผล" : "เปิดการแสดงผล"}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${asset.isAvailable ? 'bg-accent' : 'bg-white/20'}`}
                    >
                      <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#0A192F] transition-transform ${asset.isAvailable ? 'translate-x-4' : 'translate-x-1'}`} />
                    </button>
                  </td>
                  <td className="px-3.5 py-3.5 text-center">
                    <button
                      onClick={async () => {
                        const newValue = !asset.isRecommended;
                        // Optimistic update
                        setAssets((prev) => prev.map(a => a.id === asset.id ? { ...a, isRecommended: newValue } : a));
                        const res = await toggleAssetRecommendationAction(asset.id, newValue);
                        if (!res.success) {
                          // Revert if failed
                          alert(res.error || "เกิดข้อผิดพลาดในการเปลี่ยนสถานะแสดงหน้าแรก");
                          setAssets((prev) => prev.map(a => a.id === asset.id ? { ...a, isRecommended: !newValue } : a));
                        } else {
                          router.refresh();
                        }
                      }}
                      title={asset.isRecommended ? "นำออกจากหน้าแรก" : "แสดงในหน้าแรก"}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${asset.isRecommended ? 'bg-green-500' : 'bg-white/20'}`}
                    >
                      <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#0A192F] transition-transform ${asset.isRecommended ? 'translate-x-4' : 'translate-x-1'}`} />
                    </button>
                  </td>
                  <td className="px-3.5 py-3.5 text-right">
                    {isDeleting === asset.id ? (
                      <span className="inline-flex w-9 h-9 items-center justify-center" aria-label="กำลังลบ">
                        <span className="w-4 h-4 rounded-full border-2 border-white/15 border-t-red-400 animate-spin" />
                      </span>
                    ) : (
                      <RowActionsMenu
                        label={`เมนูจัดการ ${asset.code}`}
                        actions={[
                          { label: "View", Icon: Eye, href: `/${currentLang}/property/list/${asset.code || asset.id}`, newTab: true },
                          { label: "Edit", Icon: Edit, href: `/${currentLang}/edit/${asset.code || asset.id}` },
                          { label: "Checklist", Icon: ClipboardCheck, href: `/${currentLang}/edit/${asset.code || asset.id}/checklist` },
                          {
                            label: "Export photos",
                            Icon: Download,
                            disabled: !asset.images?.length || zipStatus?.busy,
                            onSelect: () => downloadPhotos(asset),
                          },
                          ...(isAdmin ? [{ label: "Documents", Icon: FileText, href: `/${currentLang}/manage/documents/broker-appointment?asset=${asset.code}` }] : []),
                          asset.landlordId
                            ? { label: "Landlord Info", Icon: UserRound, href: `/${currentLang}/manage/landlord/edit/${asset.landlordId}`, disabled: !isAdmin, hint: isAdmin ? undefined : "เฉพาะแอดมิน" }
                            : { label: "Landlord Info", Icon: UserRound, disabled: true, hint: "ยังไม่ระบุ" },
                          ...(isAdmin ? [{ label: "Trash", Icon: Trash2, danger: true, onSelect: () => handleDelete(asset.id, asset.code) }] : []),
                        ]}
                      />
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
      {zipStatus && (
        <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] max-w-[90vw] px-5 py-3 rounded-full bg-[#0A192F] border border-accent/40 shadow-2xl text-sm font-bold text-accent whitespace-nowrap">
          {zipStatus.text}
        </div>
      )}
    </div>
  );
}
