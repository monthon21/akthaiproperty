"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  NODES,
  MENU_OPTIONS,
  BACK_TO_MENU,
  TALK_TO_STAFF,
  STATUS_TEXT,
  PAGE_QUESTIONS,
  DETAIL_TEXT,
  SIMILAR_TEXT,
  TYPE_NAMES,
  NEAR_PRICE_RANGE,
  primaryOptions,
  detectAsks,
  CONTACT,
  fill,
  findCode,
  matchNode,
  type AskKey,
  type ChatLang,
  type ChatNode,
  type ChatOption,
  type SearchCriteria,
} from "@/lib/chatbot/script";
import {
  chatbotSearchAction,
  chatbotAssetInfoAction,
  type ChatAssetInfo,
  type ChatListing,
} from "@/lib/actions/chatbot";

type NewMessage =
  | { from: "bot" | "user"; text: string; link?: { href: string; label: string } }
  | { from: "bot"; listings: ChatListing[]; total: number; moreHref: string; perMonth: boolean };
type Message = NewMessage & { id: number };

const UI = {
  th: {
    title: "น้อง AK ผู้ช่วยซื้อบ้าน",
    subtitle: "ตอบอัตโนมัติ",
    placeholder: "พิมพ์คำถาม...",
    send: "ส่ง",
    open: "เปิดแชท",
    close: "ปิดแชท",
    found: (n: number) => `เจอ ${n} รายการที่ตรงกับที่ต้องการครับ`,
    none: "ยังไม่มีทรัพย์ที่ตรงเงื่อนไขนี้ครับ ลองปรับงบหรือประเภท หรือให้ทีมงานช่วยหาให้ได้ครับ",
    error: "ขออภัย ค้นหาไม่สำเร็จ ลองใหม่อีกครั้งนะครับ",
    seeAll: "ดูทั้งหมดในหน้าค้นหา »",
    contactPrice: "สอบถามราคา",
    baht: "บาท",
  },
  en: {
    title: "AK Home-buying Assistant",
    subtitle: "Automated replies",
    placeholder: "Type a question...",
    send: "Send",
    open: "Open chat",
    close: "Close chat",
    found: (n: number) => `Found ${n} matching listing${n === 1 ? "" : "s"}.`,
    none: "No listings match yet. Try another budget or type, or let our team search for you.",
    error: "Sorry, the search failed. Please try again.",
    seeAll: "See all on the search page »",
    contactPrice: "Price on request",
    baht: "THB",
  },
  zh: {
    title: "AK 购房助手",
    subtitle: "自动回复",
    placeholder: "输入您的问题...",
    send: "发送",
    open: "打开聊天",
    close: "关闭聊天",
    found: (n: number) => `找到 ${n} 个符合条件的房源。`,
    none: "暂无符合条件的房源。请尝试调整预算或类型，或让我们的团队帮您寻找。",
    error: "抱歉，搜索失败，请重试。",
    seeAll: "在搜索页面查看全部 »",
    contactPrice: "价格面议",
    baht: "泰铢",
  },
} as const;

const HIDDEN_SECTIONS = ["manage", "addnew", "edit"];
const SPEC_KEYS: AskKey[] = ["bedrooms", "bathrooms", "size", "parking", "floors"];
/** typed words that also ask for availability/price when mixed with other questions */
const STATUS_WORDS = /ราคา|ว่าง|price|available|价格|还在/i;

function searchHref(lang: ChatLang, c: SearchCriteria, district?: string) {
  const p = new URLSearchParams({ deal: c.deal === "rent" ? "rent" : "sell" });
  if (c.propertyType) p.set("propertyType", c.propertyType);
  if (c.minPrice !== undefined) p.set("minPrice", String(c.minPrice));
  if (c.maxPrice !== undefined) p.set("maxPrice", String(c.maxPrice));
  if (c.province) p.set("province", c.province);
  if (district) p.set("q", district);
  return `/${lang}/search?${p.toString()}`;
}

export default function ChatbotWidget() {
  const pathname = usePathname() || "/";
  const segments = pathname.split("/");
  const lang: ChatLang = (["th", "en", "zh"] as const).includes(segments[1] as ChatLang)
    ? (segments[1] as ChatLang)
    : "th";
  const t = UI[lang];
  // On a listing page (/{lang}/property/list/{code}) its questions come first.
  const pageCode =
    segments[2] === "property" && segments[3] === "list" && segments[4]
      ? decodeURIComponent(segments[4])
      : null;

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [options, setOptions] = useState<ChatOption[]>([]);
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState("");
  const [teaserClosedFor, setTeaserClosedFor] = useState<string | null>(null);
  const showTeaser = !!pageCode && !open && teaserClosedFor !== pageCode;
  const criteria = useRef<SearchCriteria>({});
  /** set while looking for "others like this one": skips the type question, offers "close to this price" */
  const similarTo = useRef<ChatAssetInfo | null>(null);
  const nextId = useRef(1);
  const bottomRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const awaitingCode = useRef(false);
  /** questions asked before we knew which property ("กี่ห้องนอน" with no code yet) */
  const pendingAsks = useRef<AskKey[] | null>(null);
  /** last property the customer asked about, so "how much?" later still means that one */
  const lastCode = useRef<string | null>(null);
  const contextCode = pageCode ?? lastCode.current;
  const announcedCode = useRef<string | null>(null);

  const push = (m: NewMessage) =>
    setMessages((prev) => [...prev, { ...m, id: nextId.current++ }]);

  /** Main menus put this page's main questions first (see primaryOptions in the script). */
  function withPageOptions(opts: ChatOption[]) {
    return opts === MENU_OPTIONS ? primaryOptions(segments[2], pageCode) : opts;
  }

  async function startReply() {
    setOptions([]);
    setTyping(true);
    awaitingCode.current = false;
    await new Promise((r) => setTimeout(r, 450));
  }

  function endReply(next: ChatOption[]) {
    setTyping(false);
    setOptions(next);
  }

  /** Answer questions about one property, straight from the listing data. */
  async function answer(code: string, asks: AskKey[]) {
    await startReply();
    const info = await chatbotAssetInfoAction(code, lang);
    const S = STATUS_TEXT;
    const D = DETAIL_TEXT;

    if (!info.found) {
      push({ from: "bot", text: fill(S.notFound[lang], { code }) });
      awaitingCode.current = true;
      pendingAsks.current = asks;
      return endReply([TALK_TO_STAFF, BACK_TO_MENU]);
    }
    lastCode.current = info.code!;
    const vars = { code: info.code!, title: info.title! };
    const onThisPage = pageCode === info.code;
    const similarOpt: ChatOption = { label: S.findSimilar, lookupCode: info.code!, ask: ["similar"] };

    if (asks.includes("similar")) return startSimilar(info);

    if (!info.isAvailable) {
      const tpl = info.dealKind === "rent" ? S.rented : info.dealKind === "sale" ? S.sold : S.unavailable;
      push({ from: "bot", text: fill(tpl[lang], vars) });
      push({ from: "bot", text: S.unavailableNote[lang] });
      return endReply([similarOpt, TALK_TO_STAFF, { label: S.otherCode, next: "ask_code" }, BACK_TO_MENU]);
    }

    const d = info.details!;
    const wantStatus = asks.length === 0 || asks.includes("status");
    const keys = new Set<AskKey>(asks.flatMap((a) => (a === "specs" ? SPEC_KEYS : [a])));
    let missing = false;

    const lines = [wantStatus ? fill(S.available[lang], vars) : fill(D.header[lang], vars)];
    if (wantStatus) {
      if (info.sellPrice) lines.push(fill(S.sellPrice[lang], { price: info.sellPrice }));
      if (info.rentPrice) lines.push(fill(S.rentPrice[lang], { price: info.rentPrice }));
      if (!info.sellPrice && !info.rentPrice) lines.push(S.noPrice[lang]);
    }
    const line = (value: string | number | null, tpl: { [k in ChatLang]: string }, missingTpl?: { [k in ChatLang]: string }) => {
      if (value !== null && value !== "") lines.push(fill(tpl[lang], { n: String(value) }));
      else if (missingTpl) {
        lines.push(missingTpl[lang]);
        missing = true;
      }
    };
    // land / factories have no bedrooms: when all specs were asked, skip those instead of "not specified"
    const noRooms = asks.includes("specs") && ["LAND", "FACTORY", "WAREHOUSE"].includes(info.propertyType ?? "");
    if (keys.has("bedrooms")) line(d.bedrooms, D.bedrooms, noRooms ? undefined : D.missingBedrooms);
    if (keys.has("bathrooms")) line(d.bathrooms, D.bathrooms, noRooms ? undefined : D.missingBathrooms);
    if (keys.has("bedrooms") && keys.has("bathrooms")) line(d.maidRooms, D.maidRooms);
    if (keys.has("size")) {
      if (!d.usableArea && !d.landSize) line(null, D.usableArea, D.missingSize);
      line(d.usableArea, D.usableArea);
      line(d.landSize, D.landSize);
    }
    if (keys.has("floors")) {
      if (d.unitFloor) line(d.unitFloor, D.unitFloor);
      // land has no floors: only say "not specified" when floors were asked on their own
      else line(d.floors, D.floors, asks.includes("specs") ? undefined : D.missingFloors);
    }
    if (keys.has("parking")) line(d.parking, D.parking, D.missingParking);
    push({ from: "bot", text: lines.join("\n") });

    if (keys.has("location")) {
      const loc = [d.location ? fill(D.location[lang], { n: d.location }) : D.noLocation[lang]];
      if (d.projectName) loc.push(fill(D.project[lang], { n: d.projectName }));
      if (d.nearby.length) {
        loc.push("", D.nearbyTitle[lang]);
        for (const p of d.nearby.slice(0, 6)) {
          const extra = [p.distance, p.time].filter(Boolean).join(" · ");
          loc.push(`• ${p.name}${extra ? ` (${extra})` : ""}`);
        }
      }
      push({
        from: "bot",
        text: loc.join("\n"),
        link: d.mapUrl ? { href: d.mapUrl, label: D.openMap[lang] } : undefined,
      });
    }

    if (wantStatus) push({ from: "bot", text: S.availableNote[lang] });
    if (missing) push({ from: "bot", text: D.missingNote[lang] });

    // Offer what they haven't asked yet.
    const id = info.code!;
    const next: ChatOption[] = [];
    if (!wantStatus) next.push({ label: PAGE_QUESTIONS.isAvailable, lookupCode: id });
    if (!SPEC_KEYS.every((k) => keys.has(k))) next.push({ label: PAGE_QUESTIONS.specs, lookupCode: id, ask: ["specs"] });
    if (!keys.has("location")) next.push({ label: PAGE_QUESTIONS.location, lookupCode: id, ask: ["location"] });
    next.push({ label: PAGE_QUESTIONS.similar, lookupCode: id, ask: ["similar"] });
    next.push({ label: S.bookViewing, next: "contact" });
    if (!onThisPage) next.push({ label: S.viewListing, href: `/property/list/${id}` });
    next.push(BACK_TO_MENU);
    endReply(next);
  }

  /** "Other properties like this one": same deal, type and area; ask only the budget. */
  async function startSimilar(info: ChatAssetInfo) {
    const d = info.details!;
    similarTo.current = info;
    const deal = info.isSell && !info.isRent ? "sell" : info.isRent && !info.isSell ? "rent" : undefined;
    criteria.current = {
      deal,
      propertyType: info.propertyType,
      district: d.district ?? undefined,
      province: d.province ?? undefined,
      excludeCode: info.code,
    };
    const typeName = (info.propertyType && TYPE_NAMES[info.propertyType]) || SIMILAR_TEXT.anyType;
    const dealName = deal === "sell" ? SIMILAR_TEXT.dealSell[lang] : deal === "rent" ? SIMILAR_TEXT.dealRent[lang] : "";
    const area = d.district || d.province || "";
    push({
      from: "bot",
      text: fill(SIMILAR_TEXT.intro[lang], { type: typeName[lang], deal: dealName, area }),
    });
    // buy or rent still open -> ask that first
    const node = !deal ? NODES.search_deal : deal === "rent" ? NODES.search_budget_rent : NODES.search_budget;
    await showNode(node, true);
  }

  /** Budget buttons, plus "close to this price" when comparing with a listing. */
  function budgetOptions(node: ChatNode): ChatOption[] {
    const ref = similarTo.current;
    if (!ref || (node.id !== "search_budget" && node.id !== "search_budget_rent")) return node.options;
    const price = node.id === "search_budget_rent" ? ref.rentPriceNum : ref.sellPriceNum;
    if (!price) return node.options;
    return [{ label: SIMILAR_TEXT.nearPrice, next: "search_results", search: { near: true, refPrice: price } }, ...node.options];
  }

  async function runSearch() {
    const c = { ...criteria.current };
    if (c.near && c.refPrice) {
      c.minPrice = Math.round(c.refPrice * (1 - NEAR_PRICE_RANGE));
      c.maxPrice = Math.round(c.refPrice * (1 + NEAR_PRICE_RANGE));
    }
    delete c.near;
    delete c.refPrice;
    const res = await chatbotSearchAction(c, lang);
    if (!res.success) return push({ from: "bot", text: t.error });
    if (res.total === 0) return push({ from: "bot", text: t.none });
    if (c.district && res.scope === "district") {
      push({ from: "bot", text: fill(SIMILAR_TEXT.foundDistrict[lang], { n: String(res.total), area: c.district }) });
    } else if (c.district && res.scope === "province") {
      push({
        from: "bot",
        text: fill(SIMILAR_TEXT.foundProvince[lang], { n: String(res.total), district: c.district, province: c.province ?? "" }),
      });
    } else {
      push({ from: "bot", text: t.found(res.total) });
    }
    push({
      from: "bot",
      listings: res.listings,
      total: res.total,
      perMonth: c.deal === "rent",
      moreHref: searchHref(lang, c, res.scope === "district" ? c.district : undefined),
    });
  }

  async function showNode(node: ChatNode, alreadyStarted = false) {
    if (!alreadyStarted) await startReply();

    for (const msg of node.messages) push({ from: "bot", text: msg[lang] });
    if (node.id === "welcome" && pageCode) {
      announcedCode.current = pageCode;
      push({ from: "bot", text: fill(STATUS_TEXT.viewing[lang], { code: pageCode }) });
    }
    const code = pageCode ?? lastCode.current;
    if (node.id === "contact" && code) {
      push({ from: "bot", text: fill(STATUS_TEXT.handoff[lang], { code }) });
    }
    if (node.runSearch) await runSearch();

    setTyping(false);
    awaitingCode.current = !!node.askCode;
    setOptions(withPageOptions(budgetOptions(node)));
  }

  // Greet the first time the chat is opened.
  useEffect(() => {
    if (open && !started.current) {
      started.current = true;
      showNode(NODES.welcome);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Customer moved to another listing page with the chat already going: say so.
  useEffect(() => {
    if (!started.current || !pageCode || announcedCode.current === pageCode) return;
    announcedCode.current = pageCode;
    (async () => {
      await startReply();
      push({ from: "bot", text: fill(STATUS_TEXT.viewing[lang], { code: pageCode }) });
      endReply(primaryOptions(segments[2], pageCode));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageCode]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, typing, options]);

  if (HIDDEN_SECTIONS.includes(segments[2])) return null;

  const SEARCH_STEPS = ["search_type", "search_budget", "search_budget_rent", "search_results"];

  function goTo(nextId: string) {
    let id = nextId;
    // a fresh search ("find a property by budget" / "search again") forgets the old one
    if (id === "search_deal") {
      similarTo.current = null;
      criteria.current = {};
    } else if (!SEARCH_STEPS.includes(id)) {
      similarTo.current = null;
    }
    // comparing with a listing: type is already known
    if (id === "search_type" && similarTo.current) id = "search_budget";
    if (id === "search_budget" && criteria.current.deal === "rent") id = "search_budget_rent";
    if (NODES[id]) showNode(NODES[id]);
  }

  function pickOption(opt: ChatOption) {
    if (opt.href) {
      let url = opt.href.startsWith("/") ? `/${lang}${opt.href}` : opt.href;
      if (contextCode && (opt.href === CONTACT.lineHref || opt.href === "/contact")) {
        const pageUrl = `${window.location.origin}/${lang}/property/list/${contextCode}`;
        const msg = fill(STATUS_TEXT.handoffMessage[lang], { code: contextCode, url: pageUrl });
        url =
          opt.href === CONTACT.lineHref
            ? `https://line.me/R/oaMessage/${encodeURIComponent(CONTACT.line)}/?${encodeURIComponent(msg)}`
            : `/${lang}/contact?message=${encodeURIComponent(msg)}`;
      }
      if (url.startsWith("/")) window.location.href = url;
      else window.open(url, url.startsWith("tel:") ? "_self" : "_blank", "noopener,noreferrer");
      return;
    }
    push({ from: "user", text: opt.label[lang] });
    if (opt.lookupCode) {
      answer(opt.lookupCode, opt.ask ?? ["status"]);
      return;
    }
    if (opt.search) criteria.current = { ...criteria.current, ...opt.search };
    if (opt.next) goTo(opt.next);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || typing) return;
    setInput("");
    push({ from: "user", text });

    const code = findCode(text) ?? (awaitingCode.current && /^[A-Za-z0-9-]{3,20}$/.test(text) ? text : null);
    const node = matchNode(text);
    let asks = detectAsks(text);
    if (node.id === "ask_code" && (asks.length === 0 || STATUS_WORDS.test(text))) asks = ["status", ...asks];

    if (asks.length) {
      const target = code ?? contextCode;
      if (target) return void answer(target, asks);
      if (asks.length === 1 && asks[0] === "similar") return goTo("search_deal");
      pendingAsks.current = asks; // ask for the code, then answer these
      return void showNode(NODES.ask_code);
    }
    if (code) {
      const pending = pendingAsks.current;
      pendingAsks.current = null;
      return void answer(code, pending ?? ["status"]);
    }
    goTo(node.id);
  }

  return (
    <>
      {/* On a listing page, put its main question next to the launcher */}
      {showTeaser && (
        <div className="fixed z-50 bottom-9 right-[92px] sm:bottom-11 sm:right-[108px] max-w-[220px] animate-fade-in">
          <button
            onClick={() => {
              setTeaserClosedFor(pageCode);
              setOpen(true);
            }}
            className="block text-left bg-white text-primary-dark text-xs font-semibold leading-snug px-3 py-2 pr-6 rounded-2xl rounded-br-sm shadow-2xl cursor-pointer hover:bg-accent-light transition-colors"
          >
            {fill(PAGE_QUESTIONS.teaser[lang], { code: pageCode! })}
          </button>
          <button
            onClick={() => setTeaserClosedFor(pageCode)}
            aria-label={t.close}
            className="absolute top-1 right-1.5 text-primary-dark/40 hover:text-primary-dark text-sm leading-none cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Launcher */}
      <button
        onClick={() => {
          setTeaserClosedFor(pageCode);
          setOpen((v) => !v);
        }}
        aria-label={open ? t.close : t.open}
        title={open ? t.close : t.open}
        className="fixed bottom-8 right-7 sm:bottom-10 sm:right-9 z-50 w-14 h-14 rounded bg-accent text-primary-dark shadow-2xl border border-accent/30 flex items-center justify-center hover:scale-105 hover:bg-accent-dark transition-all duration-300 cursor-pointer"
      >
        {open ? (
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-6 h-6">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-7 h-7">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM2.25 12.76c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 0 1 .778-.332 48.294 48.294 0 0 0 5.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z" />
          </svg>
        )}
      </button>

      {/* Panel */}
      {open && (
        <div className="fixed z-[60] bottom-28 left-4 right-4 sm:left-auto sm:right-10 sm:w-[380px] h-[min(70vh,580px)] flex flex-col rounded-2xl overflow-hidden bg-primary-dark border border-white/10 shadow-2xl animate-fade-in">
          <div className="px-4 py-3 bg-primary border-b border-white/10 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-accent text-primary-dark font-black flex items-center justify-center text-sm">AK</div>
            <div className="flex-1 min-w-0">
              <p className="text-white font-bold text-sm truncate">{t.title}</p>
              <p className="text-white/50 text-xs truncate">
                {pageCode ? fill(STATUS_TEXT.viewingBadge[lang], { code: pageCode }) : t.subtitle}
              </p>
            </div>
            <button onClick={() => setOpen(false)} aria-label={t.close} className="text-white/60 hover:text-white p-1 cursor-pointer">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-4 space-y-2">
            {messages.map((m) =>
              "listings" in m ? (
                <div key={m.id} className="space-y-2">
                  {m.listings.map((l) => (
                    <Link
                      key={l.code}
                      href={`/${lang}/property/list/${l.code}`}
                      className="flex gap-3 p-2 rounded-xl bg-white/5 border border-white/10 hover:border-accent/50 transition-colors"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={l.image || "/house1.png"} alt="" className="w-20 h-16 rounded-lg object-cover flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-white text-sm font-semibold line-clamp-2 leading-snug">{l.title}</p>
                        <p className="text-accent text-xs font-bold mt-0.5">
                          {l.price ? `${l.price} ${m.perMonth ? SIMILAR_TEXT.perMonth[lang] : t.baht}` : t.contactPrice}
                        </p>
                        <p className="text-white/40 text-[11px] truncate">{l.code}{l.location ? ` · ${l.location}` : ""}</p>
                      </div>
                    </Link>
                  ))}
                  {m.total > m.listings.length && (
                    <Link href={m.moreHref} className="block text-center text-accent text-xs font-semibold py-1 hover:underline">
                      {t.seeAll}
                    </Link>
                  )}
                </div>
              ) : (
                <div key={m.id} className={`flex ${m.from === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] px-3 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-line ${
                      m.from === "user"
                        ? "bg-accent text-primary-dark rounded-br-sm"
                        : "bg-white/10 text-white/90 rounded-bl-sm"
                    }`}
                  >
                    {m.text}
                    {"link" in m && m.link && (
                      <a
                        href={m.link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block mt-2 text-accent font-semibold underline underline-offset-2"
                      >
                        {m.link.label}
                      </a>
                    )}
                  </div>
                </div>
              )
            )}

            {typing && (
              <div className="flex justify-start">
                <div className="px-4 py-3 rounded-2xl rounded-bl-sm bg-white/10 flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            )}

            {!typing && options.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {options.map((opt, i) => (
                  <button
                    key={i}
                    onClick={() => pickOption(opt)}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold border border-accent/50 text-accent hover:bg-accent hover:text-primary-dark transition-colors cursor-pointer"
                  >
                    {opt.label[lang]}
                  </button>
                ))}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={submit} className="p-3 border-t border-white/10 bg-primary flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.placeholder}
              maxLength={300}
              className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-full px-4 py-2 text-base sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-accent/60"
            />
            <button
              type="submit"
              disabled={!input.trim() || typing}
              className="px-4 rounded-full bg-accent text-primary-dark text-sm font-bold disabled:opacity-40 cursor-pointer"
            >
              {t.send}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
