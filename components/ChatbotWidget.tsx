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
  fill,
  findCode,
  matchNode,
  type ChatLang,
  type ChatNode,
  type ChatOption,
  type SearchCriteria,
} from "@/lib/chatbot/script";
import { chatbotSearchAction, chatbotAssetInfoAction, type ChatListing } from "@/lib/actions/chatbot";

type NewMessage =
  | { from: "bot" | "user"; text: string }
  | { from: "bot"; listings: ChatListing[]; total: number; moreHref: string };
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

function searchHref(lang: ChatLang, c: SearchCriteria) {
  const p = new URLSearchParams({ deal: "sell" });
  if (c.propertyType) p.set("propertyType", c.propertyType);
  if (c.minPrice !== undefined) p.set("minPrice", String(c.minPrice));
  if (c.maxPrice !== undefined) p.set("maxPrice", String(c.maxPrice));
  return `/${lang}/search?${p.toString()}`;
}

export default function ChatbotWidget() {
  const pathname = usePathname() || "/";
  const segments = pathname.split("/");
  const lang: ChatLang = (["th", "en", "zh"] as const).includes(segments[1] as ChatLang)
    ? (segments[1] as ChatLang)
    : "th";
  const t = UI[lang];
  // On a listing page (/{lang}/property/list/{code}) offer a one-tap status/price check.
  const pageCode =
    segments[2] === "property" && segments[3] === "list" && segments[4]
      ? decodeURIComponent(segments[4])
      : null;

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [options, setOptions] = useState<ChatOption[]>([]);
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState("");
  const criteria = useRef<SearchCriteria>({});
  const nextId = useRef(1);
  const bottomRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const awaitingCode = useRef(false);

  const push = (m: NewMessage) =>
    setMessages((prev) => [...prev, { ...m, id: nextId.current++ }]);

  function withPageOption(opts: ChatOption[]) {
    if (!pageCode || opts !== MENU_OPTIONS) return opts;
    return [{ label: STATUS_TEXT.thisProperty, lookupCode: pageCode }, ...opts];
  }

  async function startReply() {
    setOptions([]);
    setTyping(true);
    awaitingCode.current = false;
    await new Promise((r) => setTimeout(r, 450));
  }

  async function lookupCode(code: string) {
    await startReply();
    const info = await chatbotAssetInfoAction(code, lang);
    const S = STATUS_TEXT;
    let next: ChatOption[];

    if (!info.found) {
      push({ from: "bot", text: fill(S.notFound[lang], { code }) });
      awaitingCode.current = true;
      next = [TALK_TO_STAFF, BACK_TO_MENU];
    } else {
      const vars = { code: info.code!, title: info.title! };
      if (info.isAvailable) {
        const lines = [fill(S.available[lang], vars)];
        if (info.sellPrice) lines.push(fill(S.sellPrice[lang], { price: info.sellPrice }));
        if (info.rentPrice) lines.push(fill(S.rentPrice[lang], { price: info.rentPrice }));
        if (!info.sellPrice && !info.rentPrice) lines.push(S.noPrice[lang]);
        push({ from: "bot", text: lines.join("\n") });
        push({ from: "bot", text: S.availableNote[lang] });
        next = [
          { label: S.bookViewing, next: "contact" },
          ...(pageCode === info.code ? [] : [{ label: S.viewListing, href: `/property/list/${info.code}` }]),
          { label: S.otherCode, next: "ask_code" },
          BACK_TO_MENU,
        ];
      } else {
        const tpl = info.dealKind === "rent" ? S.rented : info.dealKind === "sale" ? S.sold : S.unavailable;
        push({ from: "bot", text: fill(tpl[lang], vars) });
        push({ from: "bot", text: S.unavailableNote[lang] });
        next = [
          { label: S.findSimilar, next: "search_type" },
          TALK_TO_STAFF,
          { label: S.otherCode, next: "ask_code" },
          BACK_TO_MENU,
        ];
      }
    }

    setTyping(false);
    setOptions(next);
  }

  async function showNode(node: ChatNode) {
    await startReply();

    for (const msg of node.messages) push({ from: "bot", text: msg[lang] });

    if (node.runSearch) {
      const c = criteria.current;
      const res = await chatbotSearchAction(c, lang);
      if (!res.success) push({ from: "bot", text: t.error });
      else if (res.total === 0) push({ from: "bot", text: t.none });
      else {
        push({ from: "bot", text: t.found(res.total) });
        push({ from: "bot", listings: res.listings, total: res.total, moreHref: searchHref(lang, c) });
      }
    }

    setTyping(false);
    awaitingCode.current = !!node.askCode;
    setOptions(withPageOption(node.options));
  }

  // Greet the first time the chat is opened.
  useEffect(() => {
    if (open && !started.current) {
      started.current = true;
      showNode(NODES.welcome);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, typing, options]);

  if (HIDDEN_SECTIONS.includes(segments[2])) return null;

  function pickOption(opt: ChatOption) {
    if (opt.href) {
      const url = opt.href.startsWith("/") ? `/${lang}${opt.href}` : opt.href;
      if (url.startsWith("/")) window.location.href = url;
      else window.open(url, url.startsWith("tel:") ? "_self" : "_blank", "noopener,noreferrer");
      return;
    }
    if (opt.lookupCode) {
      push({ from: "user", text: opt.label[lang] });
      lookupCode(opt.lookupCode);
      return;
    }
    if (opt.search) criteria.current = { ...criteria.current, ...opt.search };
    if (opt.next === "search_type") criteria.current = {};
    push({ from: "user", text: opt.label[lang] });
    if (opt.next && NODES[opt.next]) showNode(NODES[opt.next]);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || typing) return;
    setInput("");
    push({ from: "user", text });
    const code = findCode(text) ?? (awaitingCode.current && /^[A-Za-z0-9-]{3,20}$/.test(text) ? text : null);
    if (code) {
      lookupCode(code);
      return;
    }
    const node = matchNode(text);
    // "is this one still available / how much?" asked on a listing page: answer for that listing.
    if (node.id === "ask_code" && pageCode) {
      lookupCode(pageCode);
      return;
    }
    if (node.id === "search_type") criteria.current = {};
    showNode(node);
  }

  return (
    <>
      {/* Launcher */}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? t.close : t.open}
        title={open ? t.close : t.open}
        className="fixed bottom-8 right-7 sm:bottom-10 sm:right-9 z-50 w-14 h-14 rounded-full bg-accent text-primary-dark shadow-2xl border border-accent/30 flex items-center justify-center hover:scale-105 hover:bg-accent-dark transition-all duration-300 cursor-pointer"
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
              <p className="text-white/50 text-xs">{t.subtitle}</p>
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
                          {l.price ? `${l.price} ${t.baht}` : t.contactPrice}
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
