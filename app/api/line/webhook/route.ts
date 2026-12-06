import { NextRequest, NextResponse, after } from "next/server";
import { verifyLineSignature, replyText, showLoading } from "@/lib/line/messaging";
import { answerLineMessage } from "@/lib/line/agent";

// LINE webhook for the "AK Property" Official Account.
// Set in LINE Developers Console: https://akthaiproperty.com/api/line/webhook
export const runtime = "nodejs";
export const maxDuration = 60;

interface LineEvent {
  type: string;
  replyToken?: string;
  mode?: string;
  source?: { type: string; userId?: string };
  message?: { type: string; text?: string };
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verifyLineSignature(raw, req.headers.get("x-line-signature"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let events: LineEvent[] = [];
  try {
    events = (JSON.parse(raw).events ?? []) as LineEvent[];
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }

  // Answer LINE right away (it times out after a few seconds), then do the AI work.
  after(async () => {
    await Promise.all(
      events.map(async (ev) => {
        if (ev.type !== "message" || ev.mode === "standby" || !ev.replyToken) return;
        // Only 1:1 chats; stay quiet in groups.
        if (ev.source?.type !== "user" || !ev.source.userId) return;
        const userId = ev.source.userId;

        if (ev.message?.type !== "text" || !ev.message.text) {
          await replyText(
            ev.replyToken,
            "ได้รับแล้วครับ 🙏 เจ้าหน้าที่จะตรวจสอบและตอบกลับเร็วๆ นี้ครับ\nThanks! Our team will get back to you soon."
          );
          return;
        }

        await showLoading(userId);
        const answer = await answerLineMessage(userId, ev.message.text);
        await replyText(ev.replyToken, answer);
      })
    );
  });

  return NextResponse.json({ ok: true });
}
