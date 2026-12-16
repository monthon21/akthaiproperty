"use client";

import { useState, useRef, useCallback } from "react";
import Image from "next/image";
import { suggestPhotoOrderAction } from "@/lib/actions/photo-order";

export interface ImageItem {
  imageUrl: string;
  isFeature: boolean;
}

interface ImageUploaderProps {
  images: ImageItem[];
  onChange: (images: ImageItem[]) => void;
  folder?: string;
  /** Helps the AI pick the right cover, e.g. front of house vs. condo living room. */
  hint?: { type?: string; title?: string };
}

// The first photo is always the cover (isFeature): the listing page, cards and share images use it.
const withCoverFirst = (list: ImageItem[]): ImageItem[] =>
  list.map((img, i) => ({ ...img, isFeature: i === 0 }));

const resizeImage = (file: File, maxWidth: number = 2048): Promise<File> => {
  return new Promise((resolve) => {
    if (file.type === "image/gif" || !file.type.startsWith("image/")) {
      resolve(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new window.Image();
      img.onload = () => {
        if (img.width <= maxWidth) {
          resolve(file);
          return;
        }

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }

        const scaleFactor = maxWidth / img.width;
        canvas.width = maxWidth;
        canvas.height = img.height * scaleFactor;

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        canvas.toBlob(
          (blob) => {
            if (blob) {
              const resizedFile = new File([blob], file.name, {
                type: file.type,
                lastModified: Date.now(),
              });
              resolve(resizedFile);
            } else {
              resolve(file);
            }
          },
          file.type,
          0.85
        );
      };
      img.onerror = () => resolve(file);
      img.src = event.target?.result as string;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
};

export default function ImageUploader({ images, onChange, folder, hint }: ImageUploaderProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [aiStatus, setAiStatus] = useState<"" | "working" | "done">("");
  const imagesRef = useRef(images);
  imagesRef.current = images;
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadFile = async (file: File): Promise<string | null> => {
    const form = new FormData();
    form.append("file", file);
    if (folder) {
      form.append("folder", folder);
    }
    
    try {
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = await res.json();
      if (data.success) return data.url as string;
      setUploadError(data.error || "อัพโหลดล้มเหลว");
      return null;
    } catch {
      setUploadError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้");
      return null;
    }
  };

  const processFiles = useCallback(
    async (files: FileList | File[]) => {
      setUploadError("");
      const arr = Array.from(files);
      setUploadingCount((n) => n + arr.length);

      try {
        const resizedFiles = await Promise.all(arr.map((file) => resizeImage(file, 2048)));
        const results = await Promise.all(resizedFiles.map(uploadFile));
        const newImages: ImageItem[] = [];

        results.forEach((url) => {
          if (url) newImages.push({ imageUrl: url, isFeature: false });
        });

        if (newImages.length > 0) {
          const next = withCoverFirst([...imagesRef.current, ...newImages]);
          onChange(next);
          // First batch of photos for this listing: let AI put the front of the house first right away.
          if (imagesRef.current.length === 0 && next.length > 1) {
            imagesRef.current = next;
            runAiOrder();
          }
        }
      } catch (err) {
        console.error("Error processing files:", err);
        setUploadError("เกิดข้อผิดพลาดในการประมวลผลไฟล์ภาพ");
      } finally {
        setUploadingCount((n) => n - arr.length);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onChange]
  );

  const runAiOrder = async () => {
    const urls = imagesRef.current.map((img) => img.imageUrl);
    if (urls.length < 2) return;
    setUploadError("");
    setAiStatus("working");
    const res = await suggestPhotoOrderAction(urls, hint);
    if (!res.success) {
      setAiStatus("");
      setUploadError(res.error);
      return;
    }
    // Apply the order to the latest list (photos added or removed meanwhile are kept/dropped correctly).
    const current = imagesRef.current;
    const byUrl = new Map(current.map((img) => [img.imageUrl, img]));
    const sorted = res.order.filter((u) => byUrl.has(u)).map((u) => byUrl.get(u)!);
    const extra = current.filter((img) => !res.order.includes(img.imageUrl));
    onChange(withCoverFirst([...sorted, ...extra]));
    setAiStatus("done");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
      // Reset input so same file can be re-selected
      e.target.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const handleSetFeature = (idx: number) => {
    const reordered = [images[idx], ...images.filter((_, i) => i !== idx)];
    onChange(withCoverFirst(reordered));
  };

  const handleMove = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= images.length) return;
    const reordered = [...images];
    [reordered[idx], reordered[target]] = [reordered[target], reordered[idx]];
    onChange(withCoverFirst(reordered));
  };

  const handleRemove = (idx: number) => {
    onChange(withCoverFirst(images.filter((_, i) => i !== idx)));
  };

  const handleDragStartImage = (e: React.DragEvent, index: number) => {
    setDraggedIdx(index);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOverImage = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIdx !== index) {
      setDragOverIdx(index);
    }
  };

  const handleDropImage = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    setDragOverIdx(null);
    if (draggedIdx === null || draggedIdx === targetIndex) return;

    const reordered = [...images];
    const [draggedItem] = reordered.splice(draggedIdx, 1);
    reordered.splice(targetIndex, 0, draggedItem);

    onChange(withCoverFirst(reordered));
    setDraggedIdx(null);
  };

  const handleDragEndImage = () => {
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const isUploading = uploadingCount > 0;

  return (
    <div className="space-y-4">
      {/* Drop Zone */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`
          relative flex flex-col items-center justify-center gap-3
          border-2 border-dashed rounded-2xl p-8 text-center
          cursor-pointer transition-all duration-200 select-none
          ${isDragOver
            ? "border-accent bg-accent/10 scale-[1.01]"
            : "border-white/15 bg-black/25 hover:border-white/30 hover:bg-black/35"
          }
        `}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />

        {isUploading ? (
          <>
            <div className="w-10 h-10 rounded-full border-2 border-accent border-t-transparent animate-spin" />
            <p className="text-xs font-bold text-accent tracking-wider uppercase">
              กำลังอัพโหลด {uploadingCount} ไฟล์...
            </p>
          </>
        ) : (
          <>
            <div className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${isDragOver ? "bg-accent/20" : "bg-white/5"}`}>
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={`w-6 h-6 ${isDragOver ? "text-accent" : "text-white/30"}`}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-bold text-white/60 tracking-wider">
                <span className="text-accent">คลิกเลือกไฟล์</span> หรือลากรูปมาวางที่นี่
              </p>
              <p className="text-[10px] text-white/25 mt-1 tracking-wider uppercase">
                JPG · PNG · WEBP · GIF — สูงสุด 10MB ต่อไฟล์ · เลือกได้หลายไฟล์พร้อมกัน
              </p>
            </div>
          </>
        )}
      </div>

      {/* Upload Error */}
      {uploadError && (
        <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-2.5">
          ⚠ {uploadError}
        </p>
      )}

      {/* AI cover + order */}
      {images.length > 1 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <button
            type="button"
            onClick={runAiOrder}
            disabled={aiStatus === "working" || isUploading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent text-primary-dark text-xs font-bold px-4 py-2.5 hover:bg-accent/90 disabled:opacity-50 cursor-pointer"
          >
            {aiStatus === "working" ? (
              <>
                <span className="w-3.5 h-3.5 rounded-full border-2 border-primary-dark border-t-transparent animate-spin" />
                AI กำลังเรียงรูป...
              </>
            ) : (
              <>✨ ให้ AI เลือกรูปปกและเรียงรูป</>
            )}
          </button>
          <p className="text-[10px] text-white/40">
            {aiStatus === "done"
              ? "เรียงแล้ว: หน้าบ้านเป็นรูปปก ตามด้วยภายนอก ห้องรับแขก ครัว ห้องนอน ห้องน้ำ สวน ตรวจดูแล้วกดบันทึก"
              : "รูปแรกคือรูปปก ใช้ปุ่ม ◀ ▶ เลื่อนลำดับ หรือ ⭐ ตั้งเป็นรูปปก"}
          </p>
        </div>
      )}

      {/* Image Grid */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {images.map((img, idx) => (
            <div
              key={img.imageUrl + idx}
              draggable
              onDragStart={(e) => handleDragStartImage(e, idx)}
              onDragOver={(e) => handleDragOverImage(e, idx)}
              onDrop={(e) => handleDropImage(e, idx)}
              onDragEnd={handleDragEndImage}
              className={`
                relative group rounded-xl overflow-hidden border-2 transition-all duration-200 cursor-grab active:cursor-grabbing select-none
                ${img.isFeature ? "border-accent shadow-lg shadow-accent/20" : "border-white/10 hover:border-white/25"}
                ${draggedIdx === idx ? "opacity-30 scale-95 border-dashed bg-accent/5" : ""}
                ${dragOverIdx === idx ? "border-accent scale-[1.03] shadow-md shadow-accent/10" : ""}
              `}
            >
              {/* Thumbnail */}
              <div className="aspect-square relative bg-black/40">
                <Image
                  src={img.imageUrl}
                  alt={`Image ${idx + 1}`}
                  fill
                  className="object-cover pointer-events-none"
                  sizes="200px"
                  unoptimized={img.imageUrl.startsWith("/")}
                />
                {/* Feature badge */}
                {img.isFeature && (
                  <div className="absolute top-1.5 left-1.5 bg-accent text-primary-dark text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full shadow">
                    ⭐ รูปปก
                  </div>
                )}
                {/* Drag Handle Indicator */}
                <div className="absolute top-1.5 right-1.5 p-1 bg-black/60 rounded-md text-white/50 group-hover:text-accent transition-colors shadow">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
                    <path d="M7 6a1 1 0 100-2 1 1 0 000 2zM7 11a1 1 0 100-2 1 1 0 000 2zM7 16a1 1 0 100-2 1 1 0 000 2zM13 6a1 1 0 100-2 1 1 0 000 2zM13 11a1 1 0 100-2 1 1 0 000 2zM13 16a1 1 0 100-2 1 1 0 000 2z" />
                  </svg>
                </div>
                {/* Overlay buttons */}
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col gap-1.5 items-center justify-center p-2">
                  {!img.isFeature && (
                    <button
                      type="button"
                      onDragStart={(e) => e.stopPropagation()}
                      onClick={(e) => { e.stopPropagation(); handleSetFeature(idx); }}
                      className="w-full text-[9px] font-bold uppercase tracking-wider bg-accent text-primary-dark rounded-lg py-1.5 hover:bg-accent/90 transition-colors cursor-pointer"
                    >
                      ⭐ ตั้งเป็นรูปปก
                    </button>
                  )}
                  <button
                    type="button"
                    onDragStart={(e) => e.stopPropagation()}
                    onClick={(e) => { e.stopPropagation(); handleRemove(idx); }}
                    className="w-full text-[9px] font-bold uppercase tracking-wider bg-red-500/80 text-white rounded-lg py-1.5 hover:bg-red-500 transition-colors cursor-pointer"
                  >
                    🗑 ลบรูป
                  </button>
                </div>
              </div>

              {/* Caption + touch-friendly controls (hover/drag don't work on phones) */}
              <div className="px-1.5 py-1 bg-black/40 flex items-center gap-1">
                <p className={`flex-1 text-[9px] font-bold uppercase tracking-wider truncate ${img.isFeature ? "text-accent" : "text-white/40"}`}>
                  {img.isFeature ? "รูปปก" : `ภาพที่ ${idx + 1}`}
                </p>
                {!img.isFeature && (
                  <button type="button" title="ตั้งเป็นรูปปก" onClick={() => handleSetFeature(idx)}
                    className="w-6 h-6 rounded-md bg-white/5 hover:bg-accent/30 text-[11px] cursor-pointer">⭐</button>
                )}
                <button type="button" title="เลื่อนไปก่อน" disabled={idx === 0} onClick={() => handleMove(idx, -1)}
                  className="w-6 h-6 rounded-md bg-white/5 hover:bg-white/15 text-[10px] text-white/70 disabled:opacity-20 cursor-pointer">◀</button>
                <button type="button" title="เลื่อนไปหลัง" disabled={idx === images.length - 1} onClick={() => handleMove(idx, 1)}
                  className="w-6 h-6 rounded-md bg-white/5 hover:bg-white/15 text-[10px] text-white/70 disabled:opacity-20 cursor-pointer">▶</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Validation hint */}
      {images.length > 0 && !images.some(i => i.isFeature) && (
        <p className="text-[10px] text-amber-400/80 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-2.5">
          ⚠ กรุณากด ⭐ ที่รูปที่ต้องการเป็นรูปปก
        </p>
      )}
      {images.length > 0 && images.some(i => i.isFeature) && (
        <p className="text-[10px] text-accent/70 bg-accent/5 border border-accent/15 rounded-xl px-4 py-2.5">
          ✓ มีรูปภาพ {images.length} รูป — รูปแรกเป็นรูปปก (ลากสลับ หรือใช้ปุ่ม ◀ ▶ เพื่อเรียงลำดับ)
        </p>
      )}
    </div>
  );
}
