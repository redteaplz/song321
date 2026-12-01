"use client";

import { useEffect, useRef, useState } from "react";
import {
  Disc3,
  ExternalLink,
  Loader2,
  Play,
  Pause,
  RotateCcw,
  Trophy,
  Volume2,
} from "lucide-react";
import { useGameStore } from "@/store/game-store";
import { lockMediaSession } from "@/lib/media-session";
import { isFirebaseConfigured } from "@/lib/firebase";
import {
  fetchActiveSongs,
  saveGameSessionResult,
} from "@/lib/firestore-songs";
import { ComboboxInput } from "@/components/ComboboxInput";
import { YearPicker } from "@/components/YearPicker";
import type { GameOptionsResponse } from "@/types/game";

const GENRE_OPTIONS = [
  { label: "全部曲風", value: "ALL" },
  { label: "華語流行", value: "華語流行" },
  { label: "K-POP", value: "K-POP" },
  { label: "西洋", value: "西洋" },
  { label: "日語", value: "日語" },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function GamePage() {
  const {
    phase,
    playerName,
    genre,
    totalRounds,
    totalScore,
    currentRound,
    nextRound,
    lastReveal,
    history,
    error,
    startGame,
    setAudioReady,
    submitGuess,
    proceedNextRound,
    setError,
    reset,
  } = useGameStore();

  // Lobby form state
  const [nameInput, setNameInput] = useState("音樂達人");
  const [roundsInput, setRoundsInput] = useState(10);
  const [genreInput, setGenreInput] = useState("ALL");
  const [starting, setStarting] = useState(false);

  // Autocomplete dictionary
  const [options, setOptions] = useState<GameOptionsResponse>({
    titles: [],
    artists: [],
  });

  // Guess form state
  const [guessTitle, setGuessTitle] = useState("");
  const [guessArtist, setGuessArtist] = useState("");
  const [guessYear, setGuessYear] = useState(2010);

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(30);
  const [volume, setVolume] = useState(0.8);

  // 載入所有啟用歌曲以建立 Combobox 自動補全字典
  useEffect(() => {
    if (!isFirebaseConfigured()) return;
    fetchActiveSongs("ALL")
      .then((songs) => {
        const titles = Array.from(new Set(songs.map((s) => s.title))).sort(
          (a, b) => a.localeCompare(b, "zh-Hant")
        );
        const artists = Array.from(
          new Set(songs.map((s) => s.artistName))
        ).sort((a, b) => a.localeCompare(b, "zh-Hant"));
        setOptions({ titles, artists });
      })
      .catch(() => {});
  }, []);

  // 當進入新回合載入音檔時，綁定音訊來源並覆寫 MediaSession
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentRound) return;
    if (phase !== "LOADING_AUDIO") return;

    audio.src = currentRound.previewUrl;
    audio.volume = volume;
    audio.loop = true;
    audio.load();

    const handleCanPlay = () => {
      setAudioReady();
      lockMediaSession(currentRound.roundNumber, totalRounds);
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    };

    const handleError = () => {
      setError("音檔載入失敗，請檢查網路連線或嘗試重新播放。");
      setAudioReady();
    };

    audio.addEventListener("canplaythrough", handleCanPlay, { once: true });
    audio.addEventListener("error", handleError, { once: true });

    return () => {
      audio.removeEventListener("canplaythrough", handleCanPlay);
      audio.removeEventListener("error", handleError);
    };
  }, [phase, currentRound, totalRounds, volume, setAudioReady, setError]);

  // 揭曉階段於背景預載下一題音檔
  useEffect(() => {
    if (phase === "REVEAL" && nextRound && preloadAudioRef.current) {
      preloadAudioRef.current.src = nextRound.previewUrl;
      preloadAudioRef.current.preload = "auto";
      preloadAudioRef.current.load();
    }
  }, [phase, nextRound]);

  async function handleStartGame(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStarting(true);

    if (audioRef.current) {
      audioRef.current.muted = false;
    }

    try {
      const candidates = await fetchActiveSongs(genreInput);
      if (candidates.length === 0) {
        setError("目前題庫沒有符合條件的啟用歌曲，請先至「題庫後台」新增歌曲。");
        return;
      }

      const selected = shuffle(candidates).slice(
        0,
        Math.min(roundsInput, candidates.length)
      );

      setGuessTitle("");
      setGuessArtist("");
      setGuessYear(2010);
      startGame({
        playerName: nameInput.trim() || "匿名玩家",
        genre: genreInput,
        songs: selected,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "無法載入題庫，請檢查 Firebase 設定。");
    } finally {
      setStarting(false);
    }
  }

  function handleSubmitGuess(e: React.FormEvent) {
    e.preventDefault();
    if (!currentRound) return;

    const response = submitGuess({
      title: guessTitle,
      artist: guessArtist,
      year: guessYear,
    });

    if (response && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }

    // 若為最後一題，於背景將成績寫入 Firestore game_sessions
    if (response?.isGameFinished) {
      const state = useGameStore.getState();
      saveGameSessionResult({
        playerName: state.playerName,
        genre: state.genre,
        totalRounds: state.totalRounds,
        totalScore: state.totalScore,
        history: state.history,
      }).catch(() => {});
    }
  }

  function handleNextRound() {
    setGuessTitle("");
    setGuessArtist("");
    setGuessYear(2010);
    setCurrentTime(0);
    proceedNextRound();
  }

  function togglePlayPause() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 30)}
      />
      <audio ref={preloadAudioRef} className="hidden" />

      {!isFirebaseConfigured() && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">
          尚未偵測到 Firebase 環境變數（<code>NEXT_PUBLIC_FIREBASE_*</code>），請先參照{" "}
          <code>.env.example</code> 完成設定。
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* IDLE：待機大廳 */}
      {phase === "IDLE" && (
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 shadow-xl">
          <div className="mb-6 space-y-2 text-center">
            <h1 className="text-3xl font-bold tracking-tight text-white">
              🎵 音樂猜歌挑戰
            </h1>
            <p className="text-sm text-zinc-400">
              聆聽 30 秒片段，挑戰猜出歌名、歌手與正確發行年份！
            </p>
          </div>

          <form onSubmit={handleStartGame} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                玩家暱稱
              </label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="輸入你的暱稱"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                  題數
                </label>
                <select
                  value={roundsInput}
                  onChange={(e) => setRoundsInput(Number(e.target.value))}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                >
                  {[5, 10, 15, 20].map((n) => (
                    <option key={n} value={n}>
                      {n} 題
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                  曲風分類
                </label>
                <select
                  value={genreInput}
                  onChange={(e) => setGenreInput(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                >
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={starting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              {starting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  載入題庫中...
                </>
              ) : (
                "開始遊戲"
              )}
            </button>
          </form>
        </section>
      )}

      {/* LOADING_AUDIO & PLAYING */}
      {(phase === "LOADING_AUDIO" || phase === "PLAYING") && currentRound && (
        <section className="space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 shadow-xl">
          <div className="flex items-center justify-between text-sm">
            <span className="rounded-full bg-indigo-500/20 px-3 py-1 font-semibold text-indigo-300">
              第 {currentRound.roundNumber} / {totalRounds} 題
            </span>
            <span className="text-zinc-300">
              目前總分：<strong className="text-white">{totalScore}</strong>
            </span>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={togglePlayPause}
                disabled={phase === "LOADING_AUDIO"}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {phase === "LOADING_AUDIO" ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-5 w-5" />
                ) : (
                  <Play className="h-5 w-5 translate-x-0.5" />
                )}
              </button>

              <div className="flex-1 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span className="flex items-center gap-1.5">
                    <Disc3
                      className={`h-4 w-4 text-indigo-400 ${
                        isPlaying ? "animate-spin" : ""
                      }`}
                    />
                    {phase === "LOADING_AUDIO"
                      ? "載入音檔中..."
                      : "30 秒循環試聽中"}
                  </span>
                  <span>
                    {Math.floor(currentTime)}s / {Math.floor(duration)}s
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-indigo-500 transition-all"
                    style={{
                      width: `${Math.min(100, (currentTime / duration) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="hidden items-center gap-2 sm:flex">
                <Volume2 className="h-4 w-4 text-zinc-400" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    if (audioRef.current) audioRef.current.volume = v;
                  }}
                  className="w-20 accent-indigo-500"
                />
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmitGuess} className="space-y-4">
            <ComboboxInput
              label="歌名"
              placeholder="輸入或選擇歌名（支援繁簡與容錯）"
              value={guessTitle}
              onChange={setGuessTitle}
              options={options.titles}
            />

            <ComboboxInput
              label="歌手"
              placeholder="輸入或選擇歌手名稱 / 別名"
              value={guessArtist}
              onChange={setGuessArtist}
              options={options.artists}
            />

            <YearPicker value={guessYear} onChange={setGuessYear} />

            <button
              type="submit"
              disabled={phase === "LOADING_AUDIO"}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              送出答案
            </button>
          </form>
        </section>
      )}

      {/* REVEAL：揭曉解答 */}
      {phase === "REVEAL" && lastReveal && (
        <section className="space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 shadow-xl">
          <div className="flex flex-col items-center gap-5 sm:flex-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lastReveal.answer.artworkUrl}
              alt={lastReveal.answer.title}
              className="h-36 w-36 rounded-xl border border-zinc-700 object-cover shadow-lg"
            />
            <div className="flex-1 space-y-1.5 text-center sm:text-left">
              <h2 className="text-2xl font-bold text-white">
                {lastReveal.answer.title}
              </h2>
              <p className="text-base text-indigo-300">
                {lastReveal.answer.artistName}
              </p>
              <p className="text-sm text-zinc-400">
                專輯：{lastReveal.answer.albumName || "—"} · 發行年份：
                <strong className="text-zinc-200">
                  {lastReveal.answer.releaseYear}
                </strong>
              </p>
              <a
                href={lastReveal.answer.trackViewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-indigo-500 hover:text-white"
              >
                🎧 在 Apple Music 收聽完整版
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="text-xs text-zinc-400">歌名</div>
              <div className="mt-1 text-xl font-bold text-white">
                +{lastReveal.result.scores.title}
              </div>
              <div className="text-xs text-zinc-500">
                {lastReveal.result.titleCorrect ? "✅ 命中" : "❌ 未命中"}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="text-xs text-zinc-400">歌手</div>
              <div className="mt-1 text-xl font-bold text-white">
                +{lastReveal.result.scores.artist}
              </div>
              <div className="text-xs text-zinc-500">
                {lastReveal.result.artistCorrect ? "✅ 命中" : "❌ 未命中"}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="text-xs text-zinc-400">年份</div>
              <div className="mt-1 text-xl font-bold text-white">
                +{lastReveal.result.scores.year}
              </div>
              <div className="text-xs text-zinc-500">
                誤差 {lastReveal.result.yearDiff} 年
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-indigo-600/15 px-4 py-3 text-sm">
            <span className="text-indigo-200">
              本題得分：<strong>+{lastReveal.result.scores.roundTotal}</strong>
            </span>
            <span className="text-white">
              累計總分：<strong>{lastReveal.totalScore}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={handleNextRound}
            className="w-full rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500"
          >
            {lastReveal.isGameFinished ? "查看最終結算" : "下一題"}
          </button>
        </section>
      )}

      {/* SUMMARY：總結算 */}
      {phase === "SUMMARY" && (
        <section className="space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 shadow-xl">
          <div className="space-y-2 text-center">
            <Trophy className="mx-auto h-12 w-12 text-amber-400" />
            <h2 className="text-2xl font-bold text-white">
              挑戰完成，{playerName}！
            </h2>
            <p className="text-xs text-zinc-400">曲風模式：{genre}</p>
            <p className="text-4xl font-extrabold text-indigo-400">
              {totalScore}{" "}
              <span className="text-base font-normal text-zinc-400">
                / {totalRounds * 300} 分
              </span>
            </p>
          </div>

          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.roundNumber}
                className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm"
              >
                <div>
                  <div className="font-medium text-white">
                    #{item.roundNumber} {item.answer.title} —{" "}
                    {item.answer.artistName} ({item.answer.releaseYear})
                  </div>
                  <div className="text-xs text-zinc-400">
                    你的作答：{item.guessTitle || "未填"} /{" "}
                    {item.guessArtist || "未填"} / {item.guessYear}
                  </div>
                </div>
                <span className="font-bold text-indigo-300">
                  +{item.result.scores.roundTotal}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={reset}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500"
          >
            <RotateCcw className="h-4 w-4" />
            再玩一局
          </button>
        </section>
      )}
    </div>
  );
}
