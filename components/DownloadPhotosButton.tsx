"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { downloadPhotosZip, ZipPhoto } from "@/lib/photoZip";

/** "Download all photos (ZIP)" — for re-posting a listing on other portals */
export default function DownloadPhotosButton({ code, photos }: { code: string; photos: ZipPhoto[] }) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [note, setNote] = useState("");
  const count = photos.filter((p) => /^https?:\/\//.test(p.imageUrl)).length;

  const run = async () => {
    setNote("");
    setProgress({ done: 0, total: count });
    const { saved, failed } = await downloadPhotosZip(code, photos, (done, total) => setProgress({ done, total }));
    setProgress(null);
    setNote(
      saved === 0
        ? "ดาวน์โหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง"
        : failed > 0
          ? `บันทึกแล้ว ${saved} รูป — ดึงไม่ได้ ${failed} รูป`
          : `บันทึกไฟล์ ${code}-photos.zip แล้ว (${saved} รูป)`
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={run}
        disabled={count === 0 || progress !== null}
        className="h-10 px-4 inline-flex items-center gap-2 rounded-xl border border-accent/30 bg-accent/5 hover:bg-accent/15 text-accent text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
      >
        <Download className="w-4 h-4" />
        {progress ? `กำลังรวมรูป ${progress.done}/${progress.total}...` : `ดาวน์โหลดรูปทั้งหมด (ZIP) · ${count} รูป`}
      </button>
      {note && <span className="text-xs text-white/50">{note}</span>}
    </div>
  );
}
