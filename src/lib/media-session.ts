/**
 * 系統媒體列「零劇透」防線（Media Session 覆寫）。
 */
export function lockMediaSession(roundNumber: number, totalRounds: number): void {
  if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `第 ${roundNumber} / ${totalRounds} 題 - 猜歌進行中...`,
      artist: "???",
      album: "音樂猜歌挑戰",
      artwork: [
        {
          src: `${basePath}/assets/mystery-vinyl.svg`,
          sizes: "512x512",
          type: "image/svg+xml",
        },
      ],
    });
  }
}
