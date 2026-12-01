import { hasCompilationWarning, upgradeArtworkUrl } from "@/lib/itunes";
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

/**
 * 瀏覽器端透過 JSONP 直接查詢 iTunes Search API（country=TW），
 * 適用純靜態 GitHub Pages 環境，無需後端代理即可繞過 CORS。
 */
export function searchItunesSongsJsonp(
  term: string,
  limit = 20
): Promise<ItunesSearchItem[]> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("JSONP can only run in browser environment."));
      return;
    }

    const callbackName = `__itunes_cb_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const script = document.createElement("script");

    const cleanup = () => {
      delete (window as unknown as Record<string, unknown>)[callbackName];
      script.remove();
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("iTunes API 請求逾時，請稍後再試。"));
    }, 10000);

    (window as unknown as Record<string, unknown>)[callbackName] = (
      data: RawItunesResponse
    ) => {
      window.clearTimeout(timer);
      cleanup();

      const items: ItunesSearchItem[] = (data.results ?? [])
        .filter(
          (item): item is Required<
            Pick<
              RawItunesTrack,
              | "trackId"
              | "trackName"
              | "artistName"
              | "previewUrl"
              | "artworkUrl100"
              | "trackViewUrl"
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
            releaseYear: Number.isNaN(parsedYear)
              ? new Date().getUTCFullYear()
              : parsedYear,
            previewUrl: item.previewUrl,
            artworkUrl100: item.artworkUrl100,
            artworkUrl600: upgradeArtworkUrl(item.artworkUrl100),
            trackViewUrl: item.trackViewUrl,
            primaryGenreName: item.primaryGenreName ?? "華語流行",
            isCompilationWarning: hasCompilationWarning(collectionName),
          };
        });

      resolve(items);
    };

    const params = new URLSearchParams({
      term,
      country: "TW",
      media: "music",
      entity: "song",
      limit: String(limit),
      callback: callbackName,
    });

    script.src = `https://itunes.apple.com/search?${params.toString()}`;
    script.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new Error("無法連線至 iTunes Search API。"));
    };

    document.body.appendChild(script);
  });
}
