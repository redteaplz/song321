import type { ItunesSearchItem } from "@/types/admin";

interface RawItunesTrack {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  trackViewUrl?: string;
  primaryGenreName?: string;
}

interface RawItunesResponse {
  resultCount: number;
  results: RawItunesTrack[];
}

const COMPILATION_KEYWORDS = [
  "精選",
  "greatest hits",
  "best",
  "live",
  "remastered",
  "合輯",
];

/**
 * 檢查專輯名稱是否疑似為精選輯、現場版或重製版，提醒管理員校對原始發行年份。
 */
export function hasCompilationWarning(collectionName: string): boolean {
  const lower = collectionName.toLowerCase();
  return COMPILATION_KEYWORDS.some((keyword) => lower.includes(keyword));
}

/**
 * 將 iTunes 預設 100x100 封面網址升級為 600x600 高解析度封面。
 */
export function upgradeArtworkUrl(url: string): string {
  return url.replace(/100x100bb\.(jpg|png|webp)$/i, "600x600bb.$1");
}

/**
 * 透過後端代理查詢 iTunes Search API (country=TW)。
 */
export async function searchItunesSongs(
  term: string,
  limit = 20
): Promise<ItunesSearchItem[]> {
  const params = new URLSearchParams({
    term,
    country: "TW",
    media: "music",
    entity: "song",
    limit: String(limit),
  });

  const res = await fetch(`https://itunes.apple.com/search?${params.toString()}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`iTunes Search API failed with status ${res.status}`);
  }

  const data = (await res.json()) as RawItunesResponse;

  return data.results
    .filter(
      (item): item is Required<
        Pick<
          RawItunesTrack,
          "trackId" | "trackName" | "artistName" | "previewUrl" | "artworkUrl100" | "trackViewUrl"
        >
      > &
        RawItunesTrack =>
        Boolean(
          item.trackId &&
            item.trackName &&
            item.artistName &&
            item.previewUrl &&
            item.artworkUrl100 &&
            item.trackViewUrl
        )
    )
    .map((item) => {
      const collectionName = item.collectionName ?? "";
      const parsedYear = item.releaseDate
        ? new Date(item.releaseDate).getUTCFullYear()
        : new Date().getUTCFullYear();

      return {
        trackId: item.trackId,
        trackName: item.trackName,
        artistName: item.artistName,
        collectionName,
        releaseDate: item.releaseDate ?? "",
        releaseYear: Number.isNaN(parsedYear) ? new Date().getUTCFullYear() : parsedYear,
        previewUrl: item.previewUrl,
        artworkUrl100: item.artworkUrl100,
        artworkUrl600: upgradeArtworkUrl(item.artworkUrl100),
        trackViewUrl: item.trackViewUrl,
        primaryGenreName: item.primaryGenreName ?? "華語流行",
        isCompilationWarning: hasCompilationWarning(collectionName),
      };
    });
}

/**
 * 批次查詢 iTunes Lookup API，用於排程更新失效的 preview_url。
 */
export async function lookupItunesTracks(
  trackIds: Array<string | number | bigint>
): Promise<Map<string, RawItunesTrack>> {
  const resultMap = new Map<string, RawItunesTrack>();
  if (trackIds.length === 0) return resultMap;

  const params = new URLSearchParams({
    id: trackIds.map(String).join(","),
    country: "TW",
  });

  const res = await fetch(`https://itunes.apple.com/lookup?${params.toString()}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`iTunes Lookup API failed with status ${res.status}`);
  }

  const data = (await res.json()) as RawItunesResponse;
  for (const track of data.results) {
    if (track.trackId) {
      resultMap.set(String(track.trackId), track);
    }
  }

  return resultMap;
}
