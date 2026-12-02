// ============================================================
// Download every photo of a listing as one ZIP file, built in the browser.
//
// Why: the photos live on Cloudflare R2, which sends no CORS headers, so scripts on
// other sites (and this one) can't read them directly — and saving 30 photos one by one
// to re-upload them on a listing portal is painful. The photos are fetched through our
// own /api/image-proxy (same origin) and packed without compression (JPEGs don't shrink).
// ============================================================

export interface ZipPhoto {
  imageUrl: string;
  isFeature?: boolean;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Minimal ZIP writer ("stored" entries, UTF-8 names) */
export function buildZip(files: { name: string; data: Uint8Array }[]): Blob {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  const parts: BlobPart[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    const crc = crc32(file.data);
    const size = file.data.length;

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // version needed
    local.setUint16(6, 0x0800, true); // UTF-8 file names
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, size, true);
    local.setUint32(22, size, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(local.buffer, name as BlobPart, file.data as BlobPart);

    const entry = new Uint8Array(46 + name.length);
    const view = new DataView(entry.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 20, true);
    view.setUint16(8, 0x0800, true);
    view.setUint16(10, 0, true);
    view.setUint16(12, dosTime, true);
    view.setUint16(14, dosDate, true);
    view.setUint32(16, crc, true);
    view.setUint32(20, size, true);
    view.setUint32(24, size, true);
    view.setUint16(28, name.length, true);
    view.setUint32(42, offset, true); // where the local header starts
    entry.set(name, 46);
    central.push(entry);

    offset += 30 + name.length + size;
  }

  const centralSize = central.reduce((n, e) => n + e.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  return new Blob([...parts, ...(central as BlobPart[]), end.buffer], { type: "application/zip" });
}

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

/**
 * Fetches the photos (cover first, then in gallery order), names them CODE-01.jpg, CODE-02.jpg…
 * and saves CODE-photos.zip. Returns how many were packed and how many could not be fetched.
 */
export async function downloadPhotosZip(
  code: string,
  photos: ZipPhoto[],
  onProgress?: (done: number, total: number) => void
): Promise<{ saved: number; failed: number }> {
  const ordered = [...photos.filter((p) => p.isFeature), ...photos.filter((p) => !p.isFeature)].filter((p) => /^https?:\/\//.test(p.imageUrl));
  const total = ordered.length;
  const results: ({ name: string; data: Uint8Array } | null)[] = new Array(total).fill(null);
  let done = 0;
  let next = 0;

  const worker = async () => {
    while (next < total) {
      const index = next++;
      try {
        const res = await fetch(`/api/image-proxy?url=${encodeURIComponent(ordered[index].imageUrl)}`);
        if (!res.ok) throw new Error(String(res.status));
        const type = (res.headers.get("content-type") || "").split(";")[0].trim();
        const ext = EXTENSIONS[type] || ordered[index].imageUrl.split("?")[0].split(".").pop()?.toLowerCase() || "jpg";
        results[index] = { name: `${code}-${String(index + 1).padStart(2, "0")}.${ext}`, data: new Uint8Array(await res.arrayBuffer()) };
      } catch {
        results[index] = null;
      }
      onProgress?.(++done, total);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, total) }, worker));

  const files = results.filter((r): r is { name: string; data: Uint8Array } => r !== null);
  if (files.length > 0) {
    const url = URL.createObjectURL(buildZip(files));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${code}-photos.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return { saved: files.length, failed: total - files.length };
}
