"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { Property } from "@/lib/properties";
import PropertyGallery from "./PropertyGallery";
import { formatNumber, formatLandSize, DATE_LOCALE } from "@/lib/format";
import ListingCarousel from "@/components/ListingCarousel";
import FormattedText from "./FormattedText";
import { getSessionAction } from "@/lib/actions/auth";
import SearchBox from "./SearchBox";
import { usePathname } from "next/navigation";
import * as htmlToImage from "html-to-image";
import th from "@/lib/i18n/th.json";
import en from "@/lib/i18n/en.json";
import zh from "@/lib/i18n/zh.json";
import { Bed, Bath, Maximize, Link as LinkIcon, Check, Compass } from "lucide-react";
import { FacebookShareButton, FacebookIcon, LineShareButton, LineIcon, TwitterShareButton, XIcon, FacebookMessengerShareButton, FacebookMessengerIcon } from "react-share";

const dictionaries = { th, en, zh };

interface PropertyDetailClientProps {
  property: Property;
  similarProperties: Property[];
}

export default function PropertyDetailClient({ property, similarProperties }: PropertyDetailClientProps) {
  const pathname = usePathname();
  const pathParts = pathname.split("/");
  const currentLang = (pathParts[1] && ["th", "en", "zh"].includes(pathParts[1])) ? pathParts[1] : "th";

  const t = (key: string) => {
    const keys = key.split(".");
    let result: any = dictionaries[currentLang as keyof typeof dictionaries];
    for (const k of keys) {
      if (result) {
        result = result[k];
      }
    }
    return result || key;
  };

  const translateFacing = (facingValue: string | undefined | null) => {
    if (!facingValue) return "";
    const cleanValue = facingValue.trim();

    const facingMap: Record<string, { th: string; en: string; zh: string }> = {
      "เหนือ": { th: "ทิศเหนือ", en: "North", zh: "北" },
      "ใต้": { th: "ทิศใต้", en: "South", zh: "南" },
      "ตะวันออก": { th: "ทิศตะวันออก", en: "East", zh: "东" },
      "ตะวันตก": { th: "ทิศตะวันตก", en: "West", zh: "西" },
      "ตะวันออกเฉียงเหนือ": { th: "ทิศตะวันออกเฉียงเหนือ", en: "Northeast", zh: "东北" },
      "ตะวันออกเฉียงใต้": { th: "ทิศตะวันออกเฉียงใต้", en: "Southeast", zh: "东南" },
      "ตะวันตกเฉียงเหนือ": { th: "ทิศตะวันตกเฉียงเหนือ", en: "Northwest", zh: "西北" },
      "ตะวันตกเฉียงใต้": { th: "ทิศตะวันตกเฉียงใต้", en: "Southwest", zh: "西南" },
      "North": { th: "ทิศเหนือ", en: "North", zh: "北" },
      "South": { th: "ทิศใต้", en: "South", zh: "南" },
      "East": { th: "ทิศตะวันออก", en: "East", zh: "东" },
      "West": { th: "ทิศตะวันตก", en: "West", zh: "西" },
      "Northeast": { th: "ทิศตะวันออกเฉียงเหนือ", en: "Northeast", zh: "东北" },
      "Southeast": { th: "ทิศตะวันออกเฉียงใต้", en: "Southeast", zh: "东南" },
      "Northwest": { th: "ทิศตะวันตกเฉียงเหนือ", en: "Northwest", zh: "西北" },
      "Southwest": { th: "ทิศตะวันตกเฉียงใต้", en: "Southwest", zh: "西南" }
    };

    const matched = facingMap[cleanValue];
    if (matched) {
      if (currentLang === "en") return matched.en;
      if (currentLang === "zh") return matched.zh;
      return matched.th;
    }
    return facingValue;
  };

  const [session, setSession] = useState<any>(null);

  useEffect(() => {
    async function fetchSession() {
      try {
        const res = await getSessionAction();
        if (res?.session) {
          setSession(res.session);
        }
      } catch (err) {
        console.error("Error fetching session:", err);
      }
    }
    fetchSession();
  }, []);

  // Airbnb & Mortgage Calculator state
  const sellPriceNum = property.sellPrice ? parseInt(property.sellPrice.replace(/[^0-9]/g, "")) || 0 : 0;
  const rentPriceNum = property.rentPrice ? parseInt(property.rentPrice.replace(/[^0-9]/g, "")) || 0 : 0;
  const isRent = property.type === "เช่า" || property.type === "Rent" || property.type === "租";

  // Use sell price if available for mortgage/basic price number, else fallback
  const priceNum = sellPriceNum > 0 ? sellPriceNum : (rentPriceNum > 0 ? rentPriceNum : 5000000);

  // Calculate default nightly rate: standard yield metric
  const defaultNightlyRate = Math.max(
    100,
    rentPriceNum > 0
      ? Math.round(rentPriceNum / 10)
      : (sellPriceNum > 0 ? Math.round(sellPriceNum * 0.0011) : 2500)
  );

  const [nightlyRate, setNightlyRate] = useState(defaultNightlyRate);
  const [occupancy, setOccupancy] = useState(58);

  // Mortgage Calculator state
  const [loanAmount, setLoanAmount] = useState(Math.round(priceNum * 0.8));
  const [interestRate, setInterestRate] = useState(3.5);
  const [tenureYears, setTenureYears] = useState(30);

  // Share Card Modal state
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareUrl, setShareUrl] = useState("");

  useEffect(() => {
    setShareUrl(window.location.href);
  }, []);

  const handleShareLink = async () => {
    if (typeof window === "undefined") return;
    const shareUrl = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({
          title: property.title,
          url: shareUrl,
        });
        return;
      } catch (err) {
        console.log("Web Share API failed, falling back to copy to clipboard:", err);
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy link:", err);
    }
  };

  const getMultilingualFacing = (facingValue: string | undefined | null) => {
    if (!facingValue) return "-";
    const cleanValue = facingValue.trim();

    const facingMap: Record<string, { th: string; en: string; zh: string }> = {
      "เหนือ": { th: "เหนือ", en: "North", zh: "北" },
      "ใต้": { th: "ใต้", en: "South", zh: "南" },
      "ตะวันออก": { th: "ตะวันออก", en: "East", zh: "东" },
      "ตะวันตก": { th: "ตะวันตก", en: "West", zh: "西" },
      "ตะวันออกเฉียงเหนือ": { th: "ตะวันออกเฉียงเหนือ", en: "Northeast", zh: "东北" },
      "ตะวันออกเฉียงใต้": { th: "ตะวันออกเฉียงใต้", en: "Southeast", zh: "东南" },
      "ตะวันตกเฉียงเหนือ": { th: "ตะวันตกเฉียงเหนือ", en: "Northwest", zh: "西北" },
      "ตะวันตกเฉียงใต้": { th: "ตะวันตกเฉียงใต้", en: "Southwest", zh: "西南" },
      "North": { th: "เหนือ", en: "North", zh: "北" },
      "South": { th: "ใต้", en: "South", zh: "南" },
      "East": { th: "ตะวันออก", en: "East", zh: "东" },
      "West": { th: "ตะวันตก", en: "West", zh: "西" },
      "Northeast": { th: "ตะวันออกเฉียงเหนือ", en: "Northeast", zh: "东北" },
      "Southeast": { th: "ตะวันออกเฉียงใต้", en: "Southeast", zh: "东南" },
      "Northwest": { th: "ตะวันตกเฉียงเหนือ", en: "Northwest", zh: "西北" },
      "Southwest": { th: "ตะวันตกเฉียงใต้", en: "Southwest", zh: "西南" }
    };

    const matched = facingMap[cleanValue];
    if (matched) {
      return `${matched.th}/${matched.en}/${matched.zh}`;
    }
    return facingValue;
  };

  /** Convert an external image URL to a base64 data URI via the server-side proxy. */
  const toDataUri = async (url: string): Promise<string> => {
    const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(url)}`;
    const res = await fetch(proxyUrl);
    if (!res.ok) throw new Error(`Proxy fetch failed for ${url}: ${res.status}`);
    const blob = await res.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const handleDownloadImage = async () => {
    const node = document.getElementById("share-property-card");
    if (!node) return;

    // Collect all <img> elements inside the card and replace their src with
    // proxy-fetched base64 data URIs so html-to-image can draw them on canvas
    // without triggering browser CORS restrictions.
    const imgEls = Array.from(node.querySelectorAll<HTMLImageElement>("img"));
    const originalSrcs: string[] = imgEls.map((img) => img.src);

    try {
      // Pre-resolve all images in parallel
      const dataUris = await Promise.all(
        imgEls.map((img) => toDataUri(img.src).catch(() => img.src))
      );
      imgEls.forEach((img, i) => { img.src = dataUris[i]; });

      const dataUrl = await htmlToImage.toPng(node, {
        cacheBust: false,
        backgroundColor: "#ffffff",
        style: {
          transform: 'scale(1)',
          transformOrigin: 'top left',
          width: '100%'
        }
      });

      const link = document.createElement("a");
      link.download = `property-${property.id_string || "detail"}.png`;
      link.href = dataUrl;
      link.click();
    } catch (error) {
      console.error("Error generating image:", error);
    } finally {
      // Restore original src values
      imgEls.forEach((img, i) => { img.src = originalSrcs[i]; });
    }
  };

  // Agent Form state
  const [activeTab, setActiveTab] = useState<"email" | "message">("email");
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    message: `${t("property_detail.msg_template")} ${property.id_string} - ${property.title} ${t("property_detail.msg_template_end")}`
  });
  const [formSubmitted, setFormSubmitted] = useState(false);

  // Accordion state
  const [openAccordions, setOpenAccordions] = useState<{ [key: string]: boolean }>({
    rental: true,
    mortgage: false
  });

  // Calculate dynamic Airbnb returns
  const monthlyDays = 30.4;
  const estMonthlyIncome = Math.round(nightlyRate * monthlyDays * (occupancy / 100));
  const estAnnualIncome = Math.round(estMonthlyIncome * 12);
  const youKeep = Math.round(estAnnualIncome * 0.845);
  const airbnbFee = Math.round(estAnnualIncome * 0.155);

  // Calculate Mortgage dynamic monthly payment
  const calculateMortgage = () => {
    const monthlyRate = (interestRate / 12) / 100;
    const totalPayments = tenureYears * 12;
    if (monthlyRate === 0) return Math.round(loanAmount / totalPayments);
    const payment = loanAmount * (monthlyRate * Math.pow(1 + monthlyRate, totalPayments)) / (Math.pow(1 + monthlyRate, totalPayments) - 1);
    return Math.round(payment);
  };

  const monthlyMortgagePayment = calculateMortgage();

  // Handle Form submit
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmitted(true);
    setTimeout(() => {
      setFormSubmitted(false);
      setFormData({
        fullName: "",
        email: "",
        phone: "",
        message: `${t("property_detail.msg_template")} ${property.id_string} - ${property.title} ${t("property_detail.msg_template_end")}`
      });
    }, 4000);
  };

  // Toggle Accordions
  const toggleAccordion = (key: string) => {
    setOpenAccordions(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Google Maps helper
  const getGoogleMapsEmbedUrl = (googleMapField: string | null | undefined, fallbackAddress: string) => {
    if (!googleMapField) {
      return `https://maps.google.com/maps?q=${encodeURIComponent(fallbackAddress || "กรุงเทพมหานคร")}&t=&z=13&ie=UTF8&iwloc=&output=embed`;
    }

    if (googleMapField.includes("<iframe")) {
      const match = googleMapField.match(/src=["']([^"']+)["']/);
      if (match && match[1]) {
        return match[1];
      }
    }

    if (googleMapField.includes("output=embed") && (googleMapField.startsWith("http://") || googleMapField.startsWith("https://"))) {
      return googleMapField;
    }

    return `https://maps.google.com/maps?q=${encodeURIComponent(googleMapField)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  };

  // Google Maps Iframe Query
  const mapUrl = getGoogleMapsEmbedUrl(property.googleMap, property.location);

  // Calculated Price per Sqm Text
  const pricePerSqmText = isRent
    ? `${Math.round(priceNum / property.sqft).toLocaleString()} / Sq.M.`
    : `${Math.round((priceNum / property.sqft) / 1000)}k / Sq.M.`;

  /** Jump links to the sections of the page (Overview / Features / Location / Contact) */
  const sectionLinks = (
    <>
          <a href="#overview" className="text-xs font-bold text-white/70 hover:text-accent tracking-widest uppercase transition-colors shrink-0">
            {currentLang === "th" ? "ภาพรวม" : currentLang === "zh" ? "概览" : "Overview"}
          </a>
          {property.facilities.length > 0 && (
            <a href="#amenities" className="text-xs font-bold text-white/70 hover:text-accent tracking-widest uppercase transition-colors shrink-0">
              {currentLang === "th" ? "สิ่งอำนวยความสะดวก" : currentLang === "zh" ? "设施与特点" : "Property Features"}
            </a>
          )}
          <a href="#location" className="text-xs font-bold text-white/70 hover:text-accent tracking-widest uppercase transition-colors shrink-0">
            {currentLang === "th" ? "ที่ตั้ง" : currentLang === "zh" ? "位置" : "Location"}
          </a>
          <a href="#contact" className="text-xs font-bold text-white/70 hover:text-accent tracking-widest uppercase transition-colors shrink-0">
            {currentLang === "th" ? "ติดต่อ" : currentLang === "zh" ? "联系" : "Contact"}
          </a>
    </>
  );

  /** Every spec of the listing (rooms, sizes, floors, parking, facing, industrial specs…) as tiles */
  const specTiles = (
    <>
                  {property.specs?.map((sp) => (
                    <div key={sp.key} className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 hover:border-accent/35 rounded-xl p-3.5 flex items-center gap-3.5 transition-all duration-300 shadow-md">
                      <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center text-accent shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21" />
                        </svg>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[9px] font-extrabold text-white/40 uppercase tracking-widest truncate mb-0.5">{sp.label}</span>
                        <span className="text-sm font-black text-accent truncate" title={sp.value}>
                          {sp.value} {sp.unit && <span className="text-xs font-normal text-white/60 ml-0.5">{sp.unit}</span>}
                        </span>
                      </div>
                    </div>
                  ))}

                  {property.beds !== undefined && property.beds !== null ? (
                    <div className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 hover:border-accent/35 rounded-xl p-3.5 flex items-center gap-3.5 transition-all duration-300 shadow-md">
                      <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center text-accent shrink-0">
                        <Bed className="w-5 h-5" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[9px] font-extrabold text-white/40 uppercase tracking-widest truncate mb-0.5">{t("property_detail.beds_label")}</span>
                        <span className="text-sm font-black text-accent truncate">
                          {property.beds} <span className="text-xs font-normal text-white/60 ml-0.5">{currentLang === "th" ? "ห้อง" : currentLang === "zh" ? "间" : "Rooms"}</span>
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {property.baths !== undefined && property.baths !== null ? (
                    <div className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 hover:border-accent/35 rounded-xl p-3.5 flex items-center gap-3.5 transition-all duration-300 shadow-md">
                      <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center text-accent shrink-0">
                        <Bath className="w-5 h-5" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[9px] font-extrabold text-white/40 uppercase tracking-widest truncate mb-0.5">{t("property_detail.baths_label")}</span>
                        <span className="text-sm font-black text-accent truncate">
                          {property.baths} <span className="text-xs font-normal text-white/60 ml-0.5">{currentLang === "th" ? "ห้อง" : currentLang === "zh" ? "间" : "Rooms"}</span>
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {property.landSize ? (
                    <div className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 hover:border-accent/35 rounded-xl p-3.5 flex items-center gap-3.5 transition-all duration-300 shadow-md">
                      <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center text-accent shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.61c-.38.19-.622.58-.622 1.006v10.156c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.996 2.498a1.125 1.125 0 0 0 1.006 0Z" />
                        </svg>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[9px] font-extrabold text-white/40 uppercase tracking-widest truncate mb-0.5">{t("property_detail.land_size")}</span>
                        <span className="text-sm font-black text-accent truncate">
                          {formatLandSize(property.landSize, currentLang, property.landParts)}
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {property.usableArea ? (
                    <div className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 hover:border-accent/35 rounded-xl p-3.5 flex items-center gap-3.5 transition-all duration-300 shadow-md">
                      <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center text-accent shrink-0">
                        <Maximize className="w-5 h-5" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[9px] font-extrabold text-white/40 uppercase tracking-widest truncate mb-0.5">{t("property_detail.area_label")}</span>
                        <span className="text-sm font-black text-accent truncate">
                          {formatNumber(property.usableArea)} <span className="text-xs font-normal text-white/60 ml-0.5">{t("property_detail.sqm")}</span>
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {property.noFloor ? (
                    <div className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 hover:border-accent/35 rounded-xl p-3.5 flex items-center gap-3.5 transition-all duration-300 shadow-md">
                      <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center text-accent shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 6.878V6a2.25 2.25 0 0 1 2.25-2.25h7.5A2.25 2.25 0 0 1 18 6v.878m-12 0c.235-.083.487-.128.75-.128h10.5c.263 0 .515.045.75.128m-12 0A2.25 2.25 0 0 0 4.5 9v.878m13.5-3A2.25 2.25 0 0 1 19.5 9v.878m-15 0c.235-.083.487-.128.75-.128h10.5c.263 0 .515.045.75.128m-12 0A2.25 2.25 0 0 0 3 12v.878m18-3A2.25 2.25 0 0 1 21 12v.878m-18 0c.235-.083.487-.128.75-.128h10.5c.263 0 .515.045.75.128m-12 0A2.25 2.25 0 0 0 1.5 15v.878m19.5-3A2.25 2.25 0 0 1 22.5 15v.878m-21 0a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 15" />
                        </svg>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[9px] font-extrabold text-white/40 uppercase tracking-widest truncate mb-0.5">{t("property_detail.no_floor")}</span>
                        <span className="text-sm font-black text-accent truncate">
                          {property.noFloor} <span className="text-xs font-normal text-white/60 ml-0.5">{t("property_detail.floor")}</span>
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {property.parkingLot ? (
                    <div className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 hover:border-accent/35 rounded-xl p-3.5 flex items-center gap-3.5 transition-all duration-300 shadow-md">
                      <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center text-accent shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.129-1.125V14.25M3 14.25h18M4.5 14.25l1.687-3.374a2.25 2.25 0 0 1 2.013-1.246h7.6c.866 0 1.636.49 2.013 1.246l1.687 3.374M2.25 5.25h19.5" />
                        </svg>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[9px] font-extrabold text-white/40 uppercase tracking-widest truncate mb-0.5">{t("property_detail.parking_lot")}</span>
                        <span className="text-sm font-black text-accent truncate">
                          {property.parkingLot} <span className="text-xs font-normal text-white/60 ml-0.5">{t("property_detail.cars")}</span>
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {property.maidRoom ? (
                    <div className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 hover:border-accent/35 rounded-xl p-3.5 flex items-center gap-3.5 transition-all duration-300 shadow-md">
                      <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center text-accent shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                        </svg>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[9px] font-extrabold text-white/40 uppercase tracking-widest truncate mb-0.5">{t("property_detail.maid_room")}</span>
                        <span className="text-sm font-black text-accent truncate">
                          {property.maidRoom} <span className="text-xs font-normal text-white/60 ml-0.5">{t("property_detail.beds")}</span>
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {property.facing ? (
                    <div className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 hover:border-accent/35 rounded-xl p-3.5 flex items-center gap-3.5 transition-all duration-300 shadow-md">
                      <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center text-accent shrink-0">
                        <Compass className="w-5 h-5" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[9px] font-extrabold text-white/40 uppercase tracking-widest truncate mb-0.5">{t("property_detail.facing")}</span>
                        <span className="text-sm font-black text-accent truncate">{translateFacing(property.facing)}</span>
                      </div>
                    </div>
                  ) : null}

                  {property.otherFeatures ? (
                    <div className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 hover:border-accent/35 rounded-xl p-3.5 flex items-center gap-3.5 transition-all duration-300 shadow-md sm:col-span-1 col-span-2">
                      <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center text-accent shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 21l8.982-5.096c.071-.04.148-.061.226-.061h2.292a1.125 1.125 0 0 0 1.125-1.125V4.875A1.125 1.125 0 0 0 20.378 3.75H3.622a1.125 1.125 0 0 0-1.125 1.125v9.964c0 .621.504 1.125 1.125 1.125h2.292c.078 0 .155.021.226.061L12 18l-.982-5.096" />
                        </svg>
                      </div>
                      <div className="flex flex-col min-w-0 w-full">
                        <span className="text-[9px] font-extrabold text-white/40 uppercase tracking-widest truncate mb-0.5">{t("property_detail.other_features")}</span>
                        <span className="text-xs font-bold text-accent truncate block" title={property.otherFeatures}>{property.otherFeatures}</span>
                      </div>
                    </div>
                  ) : null}
    </>
  );

  const quickMetricsContent = (
    <>
      <div className="absolute inset-0 bg-gradient-to-r from-accent/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>

      <div className="relative z-10 grid grid-cols-2 w-full md:w-fit gap-2 md:gap-4 items-stretch">
        {property.sellPrice || property.rentPrice ? (
          <>
            {/* Sell Price */}
            <div className={`min-w-0 border rounded-xl px-3 py-1.5 md:px-6 md:py-4 flex flex-col transition-all duration-300 ${property.sellPrice ? 'bg-accent/[0.04] border-accent/30 hover:border-accent/50 hover:bg-accent/[0.06] shadow-[0_0_20px_rgba(212,175,55,0.08)]' : 'bg-white/5 border-white/10 opacity-50'}`}>
              <span className={`text-[9px] md:text-[10px] font-extrabold uppercase tracking-widest flex items-center justify-between gap-2 mb-0.5 md:mb-1 ${property.sellPrice ? 'text-accent/80' : 'text-white/40'}`}>
                <span className="truncate">{t("property_card.sell_price")}</span>
                {property.sellPrice && <span className="md:hidden shrink-0 text-accent/60">THB</span>}
              </span>
              <div className={`text-xl sm:text-2xl md:text-3xl lg:text-4xl font-black leading-none flex flex-wrap items-baseline gap-1 md:gap-1.5 break-words ${property.sellPrice ? 'text-accent drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]' : 'text-white/30'}`}>
                {property.sellPrice ? (
                  <>{property.sellPrice} <span className="hidden md:inline text-base font-bold text-accent/70 uppercase">THB</span></>
                ) : (
                  <>-</>
                )}
              </div>
            </div>
            {/* Rent Price */}
            <div className={`min-w-0 border rounded-xl px-3 py-1.5 md:px-6 md:py-4 flex flex-col transition-all duration-300 ${property.rentPrice ? 'bg-accent/[0.04] border-accent/30 hover:border-accent/50 hover:bg-accent/[0.06] shadow-[0_0_20px_rgba(212,175,55,0.08)]' : 'bg-white/5 border-white/10 opacity-50'}`}>
              <span className={`text-[9px] md:text-[10px] font-extrabold uppercase tracking-widest flex items-center justify-between gap-2 mb-0.5 md:mb-1 ${property.rentPrice ? 'text-accent/80' : 'text-white/40'}`}>
                <span className="truncate">{t("property_card.rent_price")}</span>
                {property.rentPrice && <span className="md:hidden shrink-0 text-accent/60">THB</span>}
              </span>
              <div className={`text-xl sm:text-2xl md:text-3xl lg:text-4xl font-black leading-none flex flex-wrap items-baseline gap-1 md:gap-1.5 break-words ${property.rentPrice ? 'text-accent drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]' : 'text-white/30'}`}>
                {property.rentPrice ? (
                  <>
                    {property.rentPrice}
                    <span className="hidden md:inline text-base font-bold text-accent/70 uppercase">THB</span>
                  </>
                ) : (
                  <>-</>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="col-span-2 min-w-0 bg-accent/[0.04] border border-accent/30 rounded-xl px-3 py-3 md:px-6 md:py-4 shadow-[0_0_20px_rgba(212,175,55,0.08)] flex flex-col hover:border-accent/50 hover:bg-accent/[0.06] transition-all duration-300 w-full">
            <span className="text-[9px] md:text-[10px] font-extrabold text-accent/80 uppercase tracking-widest block mb-1 truncate">{t("property_card.starts_from")}</span>
            <div className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-black text-accent drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)] leading-none flex flex-wrap items-baseline gap-1 md:gap-1.5 break-words">
              {property.price} <span className="text-xs sm:text-sm md:text-base font-bold text-accent/70 uppercase">THB</span>
            </div>
          </div>
        )}
      </div>

      {/* Phones: all specs right under the prices, as plain rows (no boxes inside the box) */}
      <div className="md:hidden relative z-10 grid grid-cols-2 gap-x-3 gap-y-2.5 pt-2.5 border-t border-white/10 [&>div]:bg-transparent [&>div]:border-0 [&>div]:p-0 [&>div]:shadow-none [&>div]:rounded-none [&>div]:gap-2 [&>div>div:first-child]:w-7 [&>div>div:first-child]:h-7 [&>div>div:first-child_svg]:w-4 [&>div>div:first-child_svg]:h-4">
        {specTiles}
      </div>

      <div className="hidden md:grid relative z-10 grid-cols-2 xl:grid-cols-3 gap-y-4 gap-x-6 lg:gap-x-8 pt-5 md:pt-0 border-t md:border-t-0 md:border-l border-white/10 md:pl-8 items-center content-center">
        {property.beds !== undefined && property.beds !== null ? (
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center text-accent shrink-0">
              <Bed className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-extrabold text-white/40 uppercase tracking-widest leading-none mb-1.5">{t("property_detail.beds_label")}</span>
              <span className="text-sm font-black text-white leading-none">{property.beds} <span className="text-[10px] font-bold text-white/70 ml-0.5">{currentLang === "th" ? "ห้อง" : currentLang === "zh" ? "间" : "Rooms"}</span></span>
            </div>
          </div>
        ) : null}

        {property.baths !== undefined && property.baths !== null ? (
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center text-accent shrink-0">
              <Bath className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-extrabold text-white/40 uppercase tracking-widest leading-none mb-1.5">{t("property_detail.baths_label")}</span>
              <span className="text-sm font-black text-white leading-none">{property.baths} <span className="text-[10px] font-bold text-white/70 ml-0.5">{currentLang === "th" ? "ห้อง" : currentLang === "zh" ? "间" : "Rooms"}</span></span>
            </div>
          </div>
        ) : null}

        {property.sqft ? (
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center text-accent shrink-0">
              <Maximize className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-extrabold text-white/40 uppercase tracking-widest leading-none mb-1.5">{t("property_detail.area_label")}</span>
              <span className="text-sm font-black text-white leading-none">{property.sqft} <span className="text-[10px] font-bold text-white/70 ml-0.5">{t("property_detail.sqm")}</span></span>
            </div>
          </div>
        ) : null}

        {property.landSize ? (
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center text-accent shrink-0">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.61c-.38.19-.622.58-.622 1.006v10.156c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.996 2.498a1.125 1.125 0 0 0 1.006 0Z" />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-extrabold text-white/40 uppercase tracking-widest leading-none mb-1.5">{t("property_detail.land_size")}</span>
              <span className="text-sm font-black text-white leading-none">{formatLandSize(property.landSize, currentLang, property.landParts)}</span>
            </div>
          </div>
        ) : null}

        {property.parkingLot ? (
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center text-accent shrink-0">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.129-1.125V14.25M3 14.25h18M4.5 14.25l1.687-3.374a2.25 2.25 0 0 1 2.013-1.246h7.6c.866 0 1.636.49 2.013 1.246l1.687 3.374M2.25 5.25h19.5" />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-extrabold text-white/40 uppercase tracking-widest leading-none mb-1.5">{t("property_detail.parking_lot")}</span>
              <span className="text-sm font-black text-white leading-none">{property.parkingLot} <span className="text-[10px] font-bold text-white/70 ml-0.5">{currentLang === "th" ? "คัน" : currentLang === "zh" ? "车" : "Cars"}</span></span>
            </div>
          </div>
        ) : null}

        {property.facing ? (
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center text-accent shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-extrabold text-white/40 uppercase tracking-widest leading-none mb-1.5">{t("property_detail.facing")}</span>
              <span className="text-sm font-black text-white leading-none">{translateFacing(property.facing)}</span>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );

  return (
    <main className="pt-28 md:pt-36 pb-24 bg-[#0A192F] text-white min-h-screen font-sans">

      {/* Breadcrumbs & Search — not on phones, so the title, photo and price fit on the first screen */}
      <div className="hidden md:flex max-w-7xl mx-auto px-6 py-4 flex-row justify-between items-center gap-4">
        <div className="text-[10px] font-alt tracking-widest text-white/40 flex flex-wrap items-center gap-2">
          <Link href={`/${currentLang}`} className="hover:text-accent transition-colors uppercase">
            {t("property_detail.home")}
          </Link>
          <span>/</span>
          <span className="text-white/60 uppercase">{t("property_detail.property")}</span>
          <span>/</span>
          <span className="text-accent uppercase truncate max-w-[200px] sm:max-w-[400px] inline-block" title={property.title}>
            {property.title}
          </span>
        </div>
        <div className="w-full md:w-80 relative z-50">
          <SearchBox
            currentLang={currentLang}
            placeholder={currentLang === "th" ? "รหัสทรัพย์, ทำเล, ชื่อโครงการ..." : "ID, Location, Project..."}
            buttonText={currentLang === "en" ? "Search" : currentLang === "zh" ? "搜索" : "ค้นหา"}
          />
        </div>
      </div>

      {/* Top Fold Title Block & Pricing Metrics */}
      <div className="max-w-7xl mx-auto px-6 pt-3 pb-4 md:py-8 md:mb-8 md:space-y-6">
        {/* Title and ID (Full Width) */}
        <div className="w-full">
          <div className="flex items-center gap-2 md:gap-2.5 mb-2 md:mb-4 flex-wrap">
            <span className="px-3 py-1 bg-accent/10 text-accent border border-accent/20 rounded-full text-[10px] font-black uppercase tracking-widest shadow-[0_0_15px_rgba(212,175,55,0.1)]">
              {property.sellPrice && property.rentPrice
                ? t("property_card.for_sale_rent")
                : property.sellPrice
                  ? t("property_card.for_sale")
                  : property.rentPrice
                    ? t("property_card.for_rent")
                    : property.type}
            </span>
            <span className="px-3 py-1 bg-white/5 text-white/70 border border-white/10 rounded-full text-[10px] font-bold uppercase tracking-widest">
              {property.category}
            </span>
            <span className="px-3 py-1 bg-white/5 text-white/70 border border-white/10 rounded-full text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)] animate-pulse"></span>
              Available
            </span>
          </div>
          <h1 className="text-lg md:text-4xl lg:text-5xl font-semibold md:font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-br from-white via-white/90 to-white/50 mb-1.5 md:mb-5 leading-snug md:leading-tight w-full">
            {property.title}
          </h1>
          {property.projectName && (
            <h2 className="text-base md:text-2xl font-bold tracking-tight text-accent mb-2 md:mb-4 leading-snug w-full">
              {property.projectName}
            </h2>
          )}
          <div className="flex items-center gap-x-3 md:gap-x-4 gap-y-2 text-white/50 text-xs md:text-sm font-medium tracking-wide flex-wrap">
            <div className="basis-full md:basis-auto flex items-center gap-1 md:gap-1.5 text-[11px] md:text-sm">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3 md:w-4 md:h-4 shrink-0 text-accent">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
              </svg>
              {property.location} {property.zipCode ? property.zipCode : ""}
            </div>
            <span className="hidden md:block w-1 h-1 rounded-full bg-white/20"></span>
            {/* same gold pill as on the listing cards */}
            <span className="text-[11px] md:text-xs font-alt font-bold text-accent uppercase tracking-widest bg-accent/10 border border-accent/30 px-2.5 py-1 rounded-full leading-none whitespace-nowrap">
              ID: {property.id_string}
            </span>

            {shareUrl && (
              <>
                <span className="hidden md:block w-1 h-1 rounded-full bg-white/20"></span>
                <div className="flex items-center gap-2">
                  <FacebookShareButton url={shareUrl} className="hover:scale-110 transition-transform active:scale-95">
                    <FacebookIcon size={20} round />
                  </FacebookShareButton>
                  <FacebookMessengerShareButton url={shareUrl} appId="" className="hover:scale-110 transition-transform active:scale-95">
                    <FacebookMessengerIcon size={20} round />
                  </FacebookMessengerShareButton>
                  <TwitterShareButton url={shareUrl} title={property.title} className="hover:scale-110 transition-transform active:scale-95">
                    <XIcon size={20} round />
                  </TwitterShareButton>
                  <LineShareButton url={shareUrl} title={property.title} className="hover:scale-110 transition-transform active:scale-95">
                    <LineIcon size={20} round />
                  </LineShareButton>
                  <button 
                    onClick={handleShareLink} 
                    className="w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center hover:scale-110 transition-all active:scale-95"
                    title={copied ? "Copied!" : "Copy Link"}
                  >
                    {copied ? <Check size={12} className="text-green-400" /> : <LinkIcon size={12} />}
                  </button>
                </div>

              </>
            )}

            {/* 
            <span className="hidden md:block w-1 h-1 rounded-full bg-white/20"></span>
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="inline-flex items-center gap-1.5 text-[10px] font-black text-primary-dark uppercase tracking-wider transition-all duration-300 bg-accent hover:bg-accent-dark px-3 py-1.5 rounded-md shadow-md hover:shadow-accent/20 transform hover:-translate-y-0.5 active:scale-95 cursor-pointer animate-fade-in"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3.5 h-3.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 7.5h-.75A2.25 2.25 0 0 0 4.5 9.75v7.5a2.25 2.25 0 0 0 2.25 2.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-7.5a2.25 2.25 0 0 0-2.25-2.25h-.75m-6 3.75 3-3m0 0 3 3m-3-3V1.5" />
              </svg>
              {currentLang === "th" ? "แชร์การ์ดข้อมูล" : currentLang === "zh" ? "分享卡片" : "Share Card"}
            </button>
            */}
            {session && (
              <>
                <span className="hidden md:block w-1 h-1 rounded-full bg-white/20"></span>
                {/* phones: a round icon button in the same row as the share icons; md and up: icon + text */}
                <Link
                  href={`/edit/${property.code || property.id}`}
                  title="แก้ไขข้อมูล"
                  aria-label="แก้ไขข้อมูล"
                  className="inline-flex items-center justify-center gap-1.5 w-7 h-7 md:w-auto md:h-auto rounded-full md:rounded-md md:px-2.5 md:py-1 text-[10px] font-bold text-accent hover:text-white uppercase tracking-wider transition-colors border border-accent/30 md:border-accent/20 bg-accent/10 md:bg-accent/5 hover:bg-accent/10"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
                  </svg>
                  <span className="hidden md:inline">แก้ไขข้อมูล</span>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Quick Metrics Bar (Desktop) */}
        <div className="hidden md:flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white/[0.03] border border-white/10 rounded-2xl p-6 lg:p-7 w-full shadow-2xl backdrop-blur-sm relative overflow-hidden group">
          {quickMetricsContent}
        </div>
      </div>

      {/* Sub-Navigation Anchor Menu (md and up; on phones it sits under the price box, see below) */}
      <div className="below-nav hidden md:block sticky top-[91px] bg-[#0A192F]/95 backdrop-blur-md z-30 border-y border-white/5 py-3 mb-8">
        <div className="max-w-7xl mx-auto px-6 flex items-center gap-6 overflow-x-auto no-scrollbar py-1">
          {sectionLinks}
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 items-start">

          {/* LEFT COLUMN: Gallery, About, Amenities, Map */}
          <div className="lg:col-span-2 space-y-8 md:space-y-12">

            {/* Gallery slideshow (phones: the price box follows closely) */}
            <div className="w-full mb-4 md:mb-12">
              <PropertyGallery 
                gallery={property.gallery} 
                title={property.title} 
                id_string={property.id_string}
                sellPrice={property.sellPrice}
                rentPrice={property.rentPrice}
                type={property.type}
                lang={currentLang}
              />
            </div>

            {/* Quick Metrics Bar (Mobile) */}
            <div className="flex md:hidden flex-col justify-between gap-2.5 bg-white/[0.03] border border-white/10 rounded-2xl px-3 py-2.5 w-full shadow-2xl backdrop-blur-sm relative overflow-hidden group">
              {quickMetricsContent}
            </div>

            {/* Section tabs (phones): under the price box; sticks to the top of the screen while reading on */}
            <div className="below-nav md:hidden sticky top-[91px] z-30 -mx-6 px-6 bg-[#0A192F]/95 backdrop-blur-md border-y border-white/5 py-2">
              <div className="flex items-center gap-6 overflow-x-auto no-scrollbar py-1">{sectionLinks}</div>
            </div>

            {/* About this House */}
            <section id="overview" className="scroll-mt-36 pt-4 space-y-4">
              <h2 className="text-lg font-bold text-white tracking-wide border-l-2 border-accent pl-3">
                {currentLang === "th" ? "ข้อมูลอสังหาริมทรัพย์" : currentLang === "zh" ? "关于此房产" : "About this Property"}
              </h2>
              <div className="text-sm text-white/80 leading-relaxed font-medium space-y-4">
                {/* Detailed Specs Grid */}
                {/* Detailed specs — on phones these sit inside the price box at the top instead */}
                <div className="hidden md:grid grid-cols-3 gap-4 border-white/5">
                  {specTiles}
                </div>

                <div className="pt-4 border-t border-white/5">
                  <FormattedText text={property.description} className="text-white/70" />
                </div>

                <div className="pt-2 border-t border-white/5">
                  <span className="font-bold text-accent">ID:</span> <span className="font-mono text-white/80">{property.id_string}</span>
                </div>
              </div>
            </section>

            {/* Deal Terms Sections */}
            {([
              { id: "sale-terms", items: property.saleTerms, th: "เงื่อนไขการซื้อขาย", en: "Sale Terms", zh: "买卖条件" },
              { id: "rent-terms", items: property.rentTerms, th: "เงื่อนไขการเช่า", en: "Rental Terms", zh: "租赁条件" },
            ]).filter((sec) => sec.items && sec.items.length > 0).map((sec) => (
              <section key={sec.id} id={sec.id} className="scroll-mt-36 pt-4 space-y-6">
                <h2 className="text-lg font-bold text-white tracking-wide border-l-2 border-accent pl-3">
                  {currentLang === "th" ? sec.th : currentLang === "zh" ? sec.zh : sec.en}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1 gap-x-12 bg-white/5 border border-white/10 rounded-xl p-6">
                  {sec.items!.map((t) => (
                    <div key={t.key} className={`py-2.5 border-b border-white/5 ${t.long ? "sm:col-span-2 space-y-1.5" : "flex justify-between items-center gap-4"}`}>
                      <span className="text-xs font-semibold text-white/50">{t.label}</span>
                      {t.long ? (
                        <p className="text-sm text-white/85 whitespace-pre-line leading-relaxed">{t.value}</p>
                      ) : (
                        <span className="text-sm font-bold text-accent text-right">
                          {t.value} {t.unit && <span className="text-xs font-normal text-white/60">{t.unit}</span>}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}

            {/* Amenities Section */}
            {property.facilities.length > 0 && <section id="amenities" className="scroll-mt-36 pt-4 space-y-6">
              <h2 className="text-lg font-bold text-white tracking-wide border-l-2 border-accent pl-3">
                {currentLang === "th" ? "สิ่งอำนวยความสะดวก" : currentLang === "zh" ? "设施与特点" : "Amenities & Features"}
              </h2>
              <div className="grid grid-cols-2 gap-y-1 sm:gap-y-4 gap-x-5 sm:gap-x-12 bg-white/5 border border-white/10 rounded-xl p-4 sm:p-6">
                {property.facilities.map((fac, idx) => (
                  <div key={idx} className="flex justify-between items-center gap-2 py-2.5 border-b border-white/5">
                    <span className="text-xs font-semibold text-white/80 leading-snug">{fac}</span>
                    <div className="w-5 h-5 rounded-full bg-accent/20 flex items-center justify-center text-accent shrink-0">
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-3 h-3">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                      </svg>
                    </div>
                  </div>
                ))}
              </div>
            </section>}

            {/* Location Section */}
            <section id="location" className="scroll-mt-36 pt-4 space-y-6">
              <h2 className="text-lg font-bold text-white tracking-wide border-l-2 border-accent pl-3">
                {currentLang === "th" ? "แผนที่และที่ตั้ง" : currentLang === "zh" ? "位置地图" : "Location Map"}
              </h2>
              <div className="w-full h-[320px] rounded-xl overflow-hidden border border-white/10 shadow-lg relative group">
                <iframe
                  src={mapUrl}
                  width="100%"
                  height="100%"
                  style={{ border: 0 }}
                  allowFullScreen={false}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="w-full h-full grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-500"
                ></iframe>
              </div>

              {/* Nearby Places */}
              {property.nearbyPlaces && property.nearbyPlaces.length > 0 && (
                <div className="mt-6 pt-6 border-t border-white/5 space-y-4">
                  <h3 className="text-sm font-bold text-accent uppercase tracking-widest">
                    {currentLang === "th" ? "สถานที่ใกล้เคียง (Nearby Places)" : currentLang === "zh" ? "附近地点" : "Nearby Places"}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4">
                    {property.nearbyPlaces.map((place, idx) => (
                      <div key={idx} className="flex justify-between items-center px-4 py-3 sm:p-4 bg-black/20 border border-white/5 rounded-xl hover:bg-white/5 transition-colors">
                        <span className="text-xs font-semibold text-white">{place.placeName}</span>
                        <div className="text-right whitespace-nowrap shrink-0 pl-3">
                          {place.distance && (
                            <span className="block text-xs md:text-sm font-black tracking-wider text-accent">
                              {currentLang === "en" ? place.distance.replace("กิโลเมตร", "km").replace("เมตร", "m") :
                                currentLang === "zh" ? place.distance.replace("กิโลเมตร", "公里").replace("km", "公里").replace("เมตร", "米").replace("m", "米") :
                                  place.distance.replace("km", "กิโลเมตร").replace("m", "เมตร")}
                            </span>
                          )}
                          {place.travelTime && (
                            <span className="block text-xs md:text-sm font-black tracking-wider text-accent mt-1">
                              {currentLang === "en" ? place.travelTime.replace("ชั่วโมง", "hrs").replace("นาที", "mins") :
                                currentLang === "zh" ? place.travelTime.replace("ชั่วโมง", "小时").replace("hrs", "小时").replace("นาที", "分钟").replace("mins", "分钟") :
                                  place.travelTime.replace("hrs", "ชั่วโมง").replace("mins", "นาที")}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

          </div>

          {/* RIGHT COLUMN: Sticky Sidebars, Calculators, Form */}
          <div className="lg:col-span-1 space-y-8 lg:sticky lg:top-32">

            {/* 1. Airbnb Returns Calculator */}
            <div className="bg-[#112240] border border-white/10 rounded-xl p-6 shadow-2xl space-y-6">
              <div className="flex items-center gap-2">
                <svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" className="w-6 h-6 fill-accent shrink-0">
                  <path d="M16 1c-2.007 0-3.478.895-4.475 2.185-1.077 1.393-1.637 3.39-1.92 5.176-.328 2.072-.258 4.225-.258 5.762 0 1.096-.289 2.062-1.01 2.873-.807.91-1.996 1.488-3.176 1.488-1.528 0-2.836-.889-3.693-2.05-.889-1.205-1.127-2.906-.807-4.636.31-1.666.985-3.08 1.83-4.148C3.33 6.643 4.417 5.926 5.56 5.56L6.5 4.5 4.393 2.393C2.868 3.018 1.63 4.14 1.012 5.56c-1.1 2.535-.747 5.727.674 8.528.847 1.67 2.455 3.016 4.314 3.335C6.262 18.06 6.5 18.775 6.5 19.5c0 1.954.835 3.633 2.227 4.747 1.35.807 3.09.807 4.747.807 2.138 0 4.093.882 5.437 2.227C20.256 28.625 21.5 30.2 21.5 31c0 1-1 1-1.5 1h-8c-1.65 0-3-1.35-3-3s1.35-3 3-3h11.233c.69 0 1.343.342 1.737.913L28.167 31H31v-2.833l-2.087-2.087C28.342 25.686 28 25.033 28 24.343V13.11c0-1.65-1.35-3-3-3s-3 1.35-3 3v5.727c0 .69-.342 1.343-.913 1.737l-3.087 3.087V21.5c0-.725-.238-1.44-.5-2.077 1.86-.319 3.467-1.665 4.314-3.335 1.42-2.8 1.774-6 .674-8.528-.618-1.42-1.856-2.542-3.38-3.167L20.5 6.5l.94 1.06c1.143.366 2.23.136 3.06-.883.845-1.068 1.52-2.482 1.83-4.148.32-1.73.082-3.43-.807-4.636-.857-1.161-2.165-2.05-3.693-2.05-1.18 0-2.37.578-3.176 1.488-.721.81-1.01 1.777-1.01 2.873 0 1.537.07 3.69-.258 5.762-.283 1.786-.843 3.783-1.92 5.176C19.478 1.895 18.007 1 16 1z" />
                </svg>
                <h3 className="text-sm font-bold tracking-wider text-white uppercase">Airbnb Returns Calculator</h3>
              </div>

              {/* Dynamic Rates Input */}
              <div className="space-y-4 pt-2">
                <div>
                  <div className="flex justify-between items-center text-xs font-semibold text-white/50 mb-1.5">
                    <span>Est. Nightly Rate (ค่าเช่า/คืน)</span>
                    <span className="text-accent font-bold">{nightlyRate.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min={Math.round(defaultNightlyRate * 0.5)}
                    max={Math.round(defaultNightlyRate * 2)}
                    value={nightlyRate}
                    onChange={(e) => setNightlyRate(parseInt(e.target.value))}
                    className="w-full accent-accent h-1 bg-white/10 rounded-lg cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center text-xs font-semibold text-white/50 mb-1.5">
                    <span>Estimated Occupancy (อัตราเข้าพัก)</span>
                    <span className="text-accent font-bold">{occupancy}%</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={occupancy}
                    onChange={(e) => setOccupancy(parseInt(e.target.value))}
                    className="w-full accent-accent h-1 bg-white/10 rounded-lg cursor-pointer"
                  />
                </div>
              </div>

              {/* Calculated Outputs */}
              <div className="border-t border-white/5 pt-4 space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-medium text-white/50">Est. Monthly Income</span>
                  <span className="text-base font-bold text-white">{estMonthlyIncome.toLocaleString()}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-xs font-medium text-white/50">Est. Annual Income</span>
                  <span className="text-lg font-black text-accent">{estAnnualIncome.toLocaleString()}</span>
                </div>

                {/* Progress bar split */}
                <div className="space-y-2 pt-2">
                  <div className="w-full h-2.5 bg-white/10 rounded-full overflow-hidden flex">
                    <div className="h-full bg-accent" style={{ width: "84.5%" }}></div>
                    <div className="h-full bg-white/20" style={{ width: "15.5%" }}></div>
                  </div>
                  <div className="flex justify-between text-[9px] font-bold tracking-wider uppercase text-white/40">
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent"></span> You Keep (84.5%): {youKeep.toLocaleString()}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-white/30"></span> Airbnb fee (15.5%): {airbnbFee.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-[9px] text-white/40 text-center leading-relaxed">
                * Estimates based on Airbnb market data for this area. Actual returns may vary. Not financial advice.
              </div>
            </div>

            {/* 2. Estimated Rental Income / Mortgage Calculator Accordions */}
            <div className="space-y-4">

              {/* Accordion 1: Estimated Rental Income */}
              <div className="bg-[#112240] border border-white/10 rounded-xl overflow-hidden shadow-2xl">
                <button
                  onClick={() => toggleAccordion("rental")}
                  className="w-full flex justify-between items-center p-5 text-left font-bold text-xs tracking-wider uppercase text-white hover:bg-white/5 transition-colors"
                >
                  <span>+ Estimated Rental Income</span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2.5}
                    stroke="currentColor"
                    className={`w-3.5 h-3.5 text-accent transition-transform duration-300 ${openAccordions.rental ? "rotate-45" : ""}`}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                </button>

                {openAccordions.rental && (
                  <div className="p-5 border-t border-white/5 text-xs text-white/60 space-y-3 bg-black/10">
                    <p>ทรัพย์สินทำเลนี้ให้ผลตอบแทนการเช่าดีเยี่ยม โดยค่าเฉลี่ยสถิติย้อนหลัง:</p>
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="bg-white/5 p-2 rounded">
                        <span className="text-[9px] text-white/40 block uppercase">Rental Yield</span>
                        <span className="text-sm font-bold text-accent">6.8% / ปี</span>
                      </div>
                      <div className="bg-white/5 p-2 rounded">
                        <span className="text-[9px] text-white/40 block uppercase">Avg. Occupancy</span>
                        <span className="text-sm font-bold text-accent">65% - 72%</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Accordion 2: Mortgage Calculator */}
              <div className="bg-[#112240] border border-white/10 rounded-xl overflow-hidden shadow-2xl">
                <button
                  onClick={() => toggleAccordion("mortgage")}
                  className="w-full flex justify-between items-center p-5 text-left font-bold text-xs tracking-wider uppercase text-white hover:bg-white/5 transition-colors"
                >
                  <span>+ Mortgage Calculator</span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2.5}
                    stroke="currentColor"
                    className={`w-3.5 h-3.5 text-accent transition-transform duration-300 ${openAccordions.mortgage ? "rotate-45" : ""}`}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                </button>

                {openAccordions.mortgage && (
                  <div className="p-5 border-t border-white/5 space-y-4 bg-black/10 text-xs">
                    <div>
                      <div className="flex justify-between items-center text-[10px] font-bold text-white/50 mb-1.5">
                        <span>Loan Amount (วงเงินกู้)</span>
                        <span className="text-accent font-bold">{loanAmount.toLocaleString()}</span>
                      </div>
                      <input
                        type="number"
                        value={loanAmount}
                        onChange={(e) => setLoanAmount(Math.max(0, parseInt(e.target.value) || 0))}
                        className="w-full bg-black/50 border border-white/10 rounded-lg h-9 px-3 text-white text-xs focus:outline-none focus:border-accent"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center text-[10px] font-bold text-white/50 mb-1.5">
                        <span>Interest Rate (ดอกเบี้ยปี)</span>
                        <span className="text-accent font-bold">{interestRate}%</span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="10"
                        step="0.1"
                        value={interestRate}
                        onChange={(e) => setInterestRate(parseFloat(e.target.value))}
                        className="w-full accent-accent h-1 bg-white/10 rounded-lg cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center text-[10px] font-bold text-white/50 mb-1.5">
                        <span>Loan Tenure (ระยะเวลากู้)</span>
                        <span className="text-accent font-bold">{tenureYears} ปี</span>
                      </div>
                      <input
                        type="range"
                        min="5"
                        max="35"
                        value={tenureYears}
                        onChange={(e) => setTenureYears(parseInt(e.target.value))}
                        className="w-full accent-accent h-1 bg-white/10 rounded-lg cursor-pointer"
                      />
                    </div>

                    <div className="border-t border-white/5 pt-3 flex justify-between items-center">
                      <span className="font-bold text-white/60">ยอดผ่อนชำระ/เดือน</span>
                      <span className="text-lg font-black text-accent">{monthlyMortgagePayment.toLocaleString()}</span>
                    </div>
                  </div>
                )}
              </div>

            </div>

            {/* 3. Inquiry Form Console */}
            <div id="contact" className="scroll-mt-36 bg-[#112240] border border-white/10 rounded-xl p-6 shadow-2xl space-y-6">

              {/* Agent Info Box */}
              <div className="flex items-center gap-4 bg-black/40 p-4 border border-white/5 rounded-xl">
                <div className="w-12 h-12 bg-accent/20 border border-accent/40 rounded-full flex items-center justify-center text-accent font-black text-sm shrink-0">
                  AK
                </div>
                <div className="overflow-hidden">
                  <p className="text-[9px] font-bold text-accent uppercase tracking-widest leading-none mb-1">{t("property_detail.agent_name")}</p>
                  <p className="text-xs font-bold text-white truncate">{t("property_detail.agent_slogan")}</p>
                  <p className="text-[10px] text-white/70 truncate mt-0.5">{t("property_detail.agent_contact")}</p>
                </div>
              </div>

              {/* Inquiry Form Tabs */}
              <div className="space-y-4">
                <div className="flex border-b border-white/5 text-center">
                  <button
                    onClick={() => setActiveTab("email")}
                    className={`flex-1 pb-3 text-[10px] font-bold uppercase tracking-widest border-b-2 transition-all ${activeTab === "email" ? "border-accent text-accent" : "border-transparent text-white/40 hover:text-white/70"
                      }`}
                  >
                    Email
                  </button>
                  <button
                    onClick={() => setActiveTab("message")}
                    className={`flex-1 pb-3 text-[10px] font-bold uppercase tracking-widest border-b-2 transition-all ${activeTab === "message" ? "border-accent text-accent" : "border-transparent text-white/40 hover:text-white/70"
                      }`}
                  >
                    Message
                  </button>
                </div>

                {/* Form fields */}
                {formSubmitted ? (
                  <div className="bg-accent/10 border border-accent/30 text-accent rounded-lg p-5 text-center space-y-2 animate-fade-in">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-8 h-8 mx-auto">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                    </svg>
                    <p className="text-xs font-bold uppercase tracking-wider">{t("contact_page.success_title")}</p>
                    <p className="text-[10px] text-white/75 leading-relaxed">{t("contact_page.success_desc")}</p>
                  </div>
                ) : (
                  <form onSubmit={handleFormSubmit} className="space-y-4">
                    <div>
                      <label className="text-[9px] font-bold text-white/40 uppercase tracking-widest block mb-1">
                        {t("contact_page.label_name")}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={t("contact_page.ph_name")}
                        value={formData.fullName}
                        onChange={(e) => setFormData(prev => ({ ...prev, fullName: e.target.value }))}
                        className="w-full h-10 bg-black/40 border border-white/10 rounded-lg px-4 text-xs text-white placeholder-white/20 focus:outline-none focus:border-accent transition-all font-medium"
                      />
                    </div>

                    <div>
                      <label className="text-[9px] font-bold text-white/40 uppercase tracking-widest block mb-1">
                        {t("contact_page.email")}
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="email@example.com"
                        value={formData.email}
                        onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                        className="w-full h-10 bg-black/40 border border-white/10 rounded-lg px-4 text-xs text-white placeholder-white/20 focus:outline-none focus:border-accent transition-all font-medium"
                      />
                    </div>

                    <div>
                      <label className="text-[9px] font-bold text-white/40 uppercase tracking-widest block mb-1">
                        {t("contact_page.label_phone")}
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="08X-XXX-XXXX"
                        value={formData.phone}
                        onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                        className="w-full h-10 bg-black/40 border border-white/10 rounded-lg px-4 text-xs text-white placeholder-white/20 focus:outline-none focus:border-accent transition-all font-medium"
                      />
                    </div>

                    <div>
                      <label className="text-[9px] font-bold text-white/40 uppercase tracking-widest block mb-1">
                        {t("contact_page.label_message")}
                      </label>
                      <textarea
                        rows={3}
                        value={formData.message}
                        onChange={(e) => setFormData(prev => ({ ...prev, message: e.target.value }))}
                        className="w-full bg-black/40 border border-white/10 rounded-lg p-4 text-xs text-white placeholder-white/20 focus:outline-none focus:border-accent transition-all font-medium resize-none leading-relaxed"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full h-11 bg-accent text-primary-dark font-black text-xs tracking-widest uppercase rounded-lg hover:bg-accent-dark transition-all shadow-lg hover:shadow-accent/15 cursor-pointer"
                    >
                      {activeTab === "email" ? t("contact_page.btn_submit") : t("contact_page.btn_submit")}
                    </button>
                  </form>
                )}
              </div>

              {/* Call/Line Buttons */}
              <div className="flex gap-3 pt-2">
                <a 
                  href="tel:+66824448989"
                  className="flex-1 h-10 border border-accent/40 text-accent font-black text-[10px] tracking-wider uppercase rounded-lg flex items-center justify-center gap-1.5 hover:bg-accent hover:text-primary-dark hover:border-accent transition-all duration-300"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.387a20.373 20.373 0 0 1-7.147-7.147c-.154-.441.012-.928.388-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z" />
                  </svg>
                  {t("property_detail.call_btn")}
                </a>
                <a
                  href="https://line.me/R/ti/p/@akthai59"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 h-10 bg-[#06C755] text-white font-black text-[10px] tracking-wider uppercase rounded-lg flex items-center justify-center gap-1.5 hover:scale-[1.02] transition-transform duration-300"
                >
                  {t("property_detail.line_btn")}
                </a>
              </div>

              <p className="text-[9px] text-white/40 text-center leading-relaxed">
                By submitting your enquiry, you agree to our <Link href="/privacy" className="underline hover:text-accent">Privacy Policy</Link>.
              </p>
            </div>

          </div>

        </div>

        {/* BOTTOM SECTION: Similar Listings */}
        {similarProperties.length > 0 && (
          <section className="mt-12 md:mt-20 border-t border-white/5 pt-10 md:pt-16 space-y-5 md:space-y-8">
            <h2 className="text-xl font-bold text-white tracking-wide border-l-2 border-accent pl-3">
              Similar Listings
            </h2>
            {/* same carousel as the home page: swipe on phones (side arrows + counter), arrow buttons on larger screens */}
            <ListingCarousel>
              {similarProperties.map((simProp) => (
                <Link
                  key={simProp.id}
                  href={`/${currentLang}/property/list/${simProp.id_string}`}
                  className="group relative w-full rounded-xl overflow-hidden aspect-4/3 border border-white/10 shadow-2xl flex flex-col justify-end p-4 md:p-6 bg-black/40"
                >
                  {/* Badge */}
                  <div className="absolute top-4 left-4 z-10 flex flex-wrap gap-2">
                    {simProp.sellPrice && (
                      <span className="px-3 py-1 bg-accent text-[#112240] text-[10px] font-alt font-black uppercase tracking-widest rounded-full shadow-lg border border-accent-dark">
                        {t("property_card.for_sale") || "ขาย"}
                      </span>
                    )}
                    {simProp.rentPrice && (
                      <span className="px-3 py-1 bg-gradient-to-r from-gray-200 to-gray-400 text-[#112240] text-[10px] font-alt font-black uppercase tracking-widest rounded-full shadow-lg border border-gray-500">
                        {t("property_card.for_rent") || "เช่า"}
                      </span>
                    )}
                    {!simProp.sellPrice && !simProp.rentPrice && (
                      <span className="px-3 py-1 bg-white/20 backdrop-blur-sm text-white text-[10px] font-alt font-black uppercase tracking-widest rounded-full shadow-lg border border-white/20">
                        {simProp.type}
                      </span>
                    )}
                  </div>

                  {/* Image */}
                  <Image
                    src={simProp.image}
                    alt={simProp.title}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-500 z-0"
                  />

                  {/* Dark gradient overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-transparent z-1"></div>

                  {/* Content */}
                  <div className="relative z-10 flex flex-col items-start gap-1.5 md:flex-row md:justify-between md:items-end w-full">
                    <div className="space-y-1 min-w-0 w-full md:w-auto md:flex-1 md:pr-2">
                      <p className="text-xs sm:text-sm font-black text-white group-hover:text-accent transition-colors leading-tight">
                        {simProp.price}
                      </p>
                      <p className="text-[10px] text-white/70 font-semibold uppercase tracking-wide line-clamp-1">
                        {simProp.location}
                      </p>
                    </div>

                    {/* Quick Specs */}
                    <div className="flex gap-3 text-[9px] text-white/50 font-bold uppercase tracking-wider shrink-0">
                      {simProp.beds ? <span>{simProp.beds} Beds</span> : null}
                      {simProp.baths ? <span>{simProp.baths} Baths</span> : null}
                      <span>{simProp.sqft} Sqm</span>
                    </div>
                  </div>

                </Link>
              ))}
            </ListingCarousel>
          </section>
        )}

      </div>

      {/* Share Property Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 overflow-y-auto backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-[420px] bg-[#112240] border border-white/10 rounded-2xl p-5 shadow-2xl relative my-8 animate-scale-up">
            {/* Modal Header */}
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xs font-bold text-accent uppercase tracking-widest">
                {currentLang === "th" ? "พรีวิวการ์ดส่งต่อ" : currentLang === "zh" ? "房源卡片预览" : "Share Card Preview"}
              </h3>
              <button
                onClick={() => setShowShareModal(false)}
                className="p-1.5 text-white/60 hover:text-white hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* The Card for Screenshot */}
            <div
              id="share-property-card"
              className="bg-white text-gray-900 rounded-xl overflow-hidden shadow-lg p-5 font-sans"
            >
              {/* Card Brand Header */}
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-accent rounded-full flex items-center justify-center text-slate-900 font-bold text-sm shrink-0 shadow-sm">
                    AK
                  </div>
                  <div className="flex flex-col">
                    <span className="font-bold text-sm tracking-wide text-gray-950">AKThaiProperty.com</span>
                    <span className="text-[10px] text-gray-500 font-medium">
                      {new Date().toLocaleDateString(DATE_LOCALE, { day: '2-digit', month: '2-digit' })}, {new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false })} น.
                    </span>
                  </div>
                </div>
              </div>

              {/* Feature Image */}
              <div className="relative aspect-video w-full rounded-lg overflow-hidden bg-gray-100 mb-2 border border-gray-100">
                <img
                  src={property.image}
                  alt={property.title}
                  className="object-cover w-full h-full"
                />
              </div>

              {/* Gallery Row (up to 4 small images) */}
              {property.gallery && property.gallery.length > 0 && (
                <div className="grid grid-cols-4 gap-1.5 mb-4">
                  {property.gallery.slice(0, 4).map((img, idx) => (
                    <div key={idx} className="relative aspect-4/3 rounded overflow-hidden bg-gray-50 border border-gray-100">
                      <img
                        src={img}
                        alt={`gallery-${idx}`}
                        className="object-cover w-full h-full"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Property Summary Section */}
              <div className="space-y-3.5 text-sm text-gray-800 leading-normal pl-1">
                {/* Project / Title */}
                <div className="flex items-start gap-2 text-[15px] font-bold text-gray-950">
                  <span className="shrink-0 mt-0.5">🏡</span>
                  <span>
                    {property.projectName ? `${property.projectName}` : property.title}
                  </span>
                </div>

                {/* Price */}
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {property.sellPrice || property.rentPrice ? (
                    <>
                      {/* Sell Price Box */}
                      <div className={`border rounded-lg px-2.5 py-2 flex flex-col justify-center min-w-0 min-h-[52px] ${property.sellPrice ? 'bg-accent/10 border-accent/30' : 'bg-gray-50 border-gray-100 opacity-60'}`}>
                        <span className={`text-[8px] font-extrabold uppercase tracking-widest block mb-0.5 truncate ${property.sellPrice ? 'text-accent' : 'text-gray-400'}`}>
                          {t("property_card.sell_price")}
                        </span>
                        <div className={`text-[15px] font-black leading-none break-words ${property.sellPrice ? 'text-accent' : 'text-gray-300'}`}>
                          {property.sellPrice ? (
                            <>{property.sellPrice} <span className="text-[9px] font-bold text-gray-500 ml-0.5 whitespace-nowrap">THB</span></>
                          ) : (
                            <>-</>
                          )}
                        </div>
                      </div>

                      {/* Rent Price Box */}
                      <div className={`border rounded-lg px-2.5 py-2 flex flex-col justify-center min-w-0 min-h-[52px] ${property.rentPrice ? 'bg-accent/10 border-accent/30' : 'bg-gray-50 border-gray-100 opacity-60'}`}>
                        <span className={`text-[8px] font-extrabold uppercase tracking-widest block mb-0.5 truncate ${property.rentPrice ? 'text-accent' : 'text-gray-400'}`}>
                          {t("property_card.rent_price")}
                        </span>
                        <div className={`text-[15px] font-black leading-none break-words ${property.rentPrice ? 'text-accent' : 'text-gray-300'}`}>
                          {property.rentPrice ? (
                            <>{property.rentPrice} <span className="text-[9px] font-bold text-gray-500 ml-0.5 whitespace-nowrap">THB/{currentLang === "th" ? "ด." : currentLang === "zh" ? "月" : "Mo"}</span></>
                          ) : (
                            <>-</>
                          )}
                        </div>
                      </div>
                    </>
                  ) : (
                    /* Starts From Box (Fallback) */
                    <div className="col-span-2 bg-accent/10 border border-accent/30 rounded-lg px-2.5 py-2 flex flex-col justify-center min-w-0 min-h-[52px]">
                      <span className="text-[8px] font-extrabold text-accent uppercase tracking-widest block mb-0.5 truncate">{t("property_card.starts_from")}</span>
                      <div className="text-[15px] font-black text-accent leading-none break-words">{property.price}</div>
                    </div>
                  )}
                </div>

                {/* Attributes Detail Grid */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-3 mt-2 border-t border-gray-100">
                  {property.id_string ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-5 h-5 rounded bg-accent/20 flex items-center justify-center text-accent shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3 h-3">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 8.25h15m-16.5 7.5h15m-1.8-13.5l-3.9 19.5m-2.1-19.5l-3.9 19.5" />
                        </svg>
                      </div>
                      <span className="text-[11px] font-black text-accent leading-none uppercase">{property.id_string}</span>
                    </div>
                  ) : null}

                  {property.beds !== undefined && property.beds !== null ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-5 h-5 rounded bg-gray-100 flex items-center justify-center text-gray-500 shrink-0">
                        <Bed className="w-3 h-3" />
                      </div>
                      <span className="text-[11px] font-black text-gray-900 leading-none">{property.beds} <span className="text-[9px] font-bold text-gray-500">{currentLang === "th" ? "ห้องนอน" : currentLang === "zh" ? "卧" : "Beds"}</span></span>
                    </div>
                  ) : null}

                  {property.baths !== undefined && property.baths !== null ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-5 h-5 rounded bg-gray-100 flex items-center justify-center text-gray-500 shrink-0">
                        <Bath className="w-3 h-3" />
                      </div>
                      <span className="text-[11px] font-black text-gray-900 leading-none">{property.baths} <span className="text-[9px] font-bold text-gray-500">{currentLang === "th" ? "ห้องน้ำ" : currentLang === "zh" ? "卫" : "Baths"}</span></span>
                    </div>
                  ) : null}

                  {property.landSize ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-5 h-5 rounded bg-gray-100 flex items-center justify-center text-gray-500 shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.61c-.38.19-.622.58-.622 1.006v10.156c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.996 2.498a1.125 1.125 0 0 0 1.006 0Z" />
                        </svg>
                      </div>
                      <span className="text-[11px] font-black text-gray-900 leading-none">{formatLandSize(property.landSize, currentLang, property.landParts)}</span>
                    </div>
                  ) : null}

                  {property.usableArea ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-5 h-5 rounded bg-gray-100 flex items-center justify-center text-gray-500 shrink-0">
                        <Maximize className="w-3 h-3" />
                      </div>
                      <span className="text-[11px] font-black text-gray-900 leading-none">{formatNumber(property.usableArea)} <span className="text-[9px] font-bold text-gray-500">{t("property_detail.sqm")}</span></span>
                    </div>
                  ) : null}

                  {property.noFloor ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-5 h-5 rounded bg-gray-100 flex items-center justify-center text-gray-500 shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 6.878V6a2.25 2.25 0 0 1 2.25-2.25h7.5A2.25 2.25 0 0 1 18 6v.878m-12 0c.235-.083.487-.128.75-.128h10.5c.263 0 .515.045.75.128m-12 0A2.25 2.25 0 0 0 4.5 9v.878m13.5-3A2.25 2.25 0 0 1 19.5 9v.878m-15 0c.235-.083.487-.128.75-.128h10.5c.263 0 .515.045.75.128m-12 0A2.25 2.25 0 0 0 3 12v.878m18-3A2.25 2.25 0 0 1 21 12v.878m-18 0c.235-.083.487-.128.75-.128h10.5c.263 0 .515.045.75.128m-12 0A2.25 2.25 0 0 0 1.5 15v.878m19.5-3A2.25 2.25 0 0 1 22.5 15v.878m-21 0a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 15" />
                        </svg>
                      </div>
                      <span className="text-[11px] font-black text-gray-900 leading-none">{property.noFloor} <span className="text-[9px] font-bold text-gray-500">{t("property_detail.floor")}</span></span>
                    </div>
                  ) : null}

                  {property.parkingLot ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-5 h-5 rounded bg-gray-100 flex items-center justify-center text-gray-500 shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.129-1.125V14.25M3 14.25h18M4.5 14.25l1.687-3.374a2.25 2.25 0 0 1 2.013-1.246h7.6c.866 0 1.636.49 2.013 1.246l1.687 3.374M2.25 5.25h19.5" />
                        </svg>
                      </div>
                      <span className="text-[11px] font-black text-gray-900 leading-none">{property.parkingLot} <span className="text-[9px] font-bold text-gray-500">{currentLang === "th" ? "คัน" : "Cars"}</span></span>
                    </div>
                  ) : null}
                  
                  {property.facing && property.facing !== "-" ? (
                    <div className="flex items-center gap-1.5">
                      <div className="w-5 h-5 rounded bg-gray-100 flex items-center justify-center text-gray-500 shrink-0">
                        <Compass className="w-3 h-3" />
                      </div>
                      <span className="text-[11px] font-black text-gray-900 leading-none">{getMultilingualFacing(property.facing)}</span>
                    </div>
                  ) : null}
                </div>

                {/* Contact Footer */}
                <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-full bg-accent/10 flex items-center justify-center text-accent">
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z" />
                      </svg>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[9px] text-gray-500 font-extrabold uppercase tracking-widest leading-none mb-1">Contact Us</span>
                      <span className="text-sm font-black text-gray-950 leading-none">082-444-8989</span>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-full bg-[#06C755]/10 flex items-center justify-center text-[#06C755]">
                      <span className="font-alt font-black text-[10px] tracking-wider">LINE</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[9px] text-gray-500 font-extrabold uppercase tracking-widest leading-none mb-1">Line ID</span>
                      <span className="text-sm font-black text-gray-950 leading-none">@akthai59</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Button: Download Image / Help Tip */}
            <div className="mt-5 flex flex-col gap-2.5">
              <p className="text-[10px] text-white/50 text-center leading-normal">
                {currentLang === "th" ? "💡 ดาวน์โหลดเพื่อบันทึกและแชร์ต่อได้ทันที" : "💡 Click download to save and share."}
              </p>
              <button
                onClick={() => handleDownloadImage()}
                className="w-full h-11 bg-accent hover:bg-accent-dark text-primary-dark font-black text-xs tracking-widest uppercase rounded-lg flex items-center justify-center gap-2 cursor-pointer shadow-lg hover:shadow-accent/15"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                {currentLang === "th" ? "ดาวน์โหลดรูปภาพการ์ด" : currentLang === "zh" ? "下载房源图片" : "Download Card Image"}
              </button>
              
              <button
                onClick={handleShareLink}
                className={`w-full h-11 border transition-all font-black text-xs tracking-widest uppercase rounded-lg flex items-center justify-center gap-2 cursor-pointer shadow-lg ${
                  copied 
                    ? "bg-emerald-600 border-emerald-600 text-white" 
                    : "border-white/10 hover:border-white/20 bg-white/5 hover:bg-white/10 text-white/80 hover:text-white"
                }`}
              >
                {copied ? (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                    </svg>
                    {currentLang === "th" ? "คัดลอกลิงก์สำเร็จ!" : currentLang === "zh" ? "已复制链接!" : "Copied Link!"}
                  </>
                ) : (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4.5 h-4.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z" />
                    </svg>
                    {currentLang === "th" ? "แชร์ลิงก์ / คัดลอกลิงก์" : currentLang === "zh" ? "分享/复制链接" : "Share / Copy Link"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </main>
  );
}
