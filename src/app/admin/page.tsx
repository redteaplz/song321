"use client";

import { useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  AlertTriangle,
  Loader2,
  LogIn,
  LogOut,
  Play,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
  getFirebaseAuth,
  googleProvider,
  isAdminEmail,
  isFirebaseConfigured,
} from "@/lib/firebase";
import {
  createSongInFirestore,
  deleteSongInFirestore,
  fetchAllSongs,
} from "@/lib/firestore-songs";
import { searchItunesSongsJsonp } from "@/lib/itunes-jsonp";
import type { AdminSongDTO, ItunesSearchItem } from "@/types/admin";

interface DraftEdit {
  releaseYear: number;
  titleAliases: string;
  artistAliases: string;
  genre: string;
  difficulty: number;
}

export default function AdminPage() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [term, setTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<ItunesSearchItem[]>([]);
  const [drafts, setDrafts] = useState<Record<number, DraftEdit>>({});
  const [songs, setSongs] = useState<AdminSongDTO[]>([]);
  const [loadingSongs, setLoadingSongs] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const configured = isFirebaseConfigured();
  const isAdmin = isAdminEmail(user?.email);

  useEffect(() => {
    if (!configured) {
      setAuthReady(true);
      return;
    }
    const auth = getFirebaseAuth();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, [configured]);

  useEffect(() => {
    if (user && isAdmin) {
      loadSongs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isAdmin]);

  async function handleLogin() {
    setMessage(null);
    try {
      await signInWithPopup(getFirebaseAuth(), googleProvider);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Google 登入失敗");
    }
  }

  async function handleLogout() {
    await signOut(getFirebaseAuth());
    setSongs([]);
  }

  async function loadSongs() {
    setLoadingSongs(true);
    setMessage(null);
    try {
      const list = await fetchAllSongs();
      setSongs(list);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "讀取題庫失敗");
    } finally {
      setLoadingSongs(false);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!term.trim()) return;
    setSearching(true);
    setMessage(null);

    try {
      const items = await searchItunesSongsJsonp(term.trim(), 20);
      setResults(items);

      const initialDrafts: Record<number, DraftEdit> = {};
      for (const item of items) {
        initialDrafts[item.trackId] = {
          releaseYear: item.releaseYear,
          titleAliases: "",
          artistAliases: "",
          genre: "華語流行",
          difficulty: 2,
        };
      }
      setDrafts(initialDrafts);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "搜尋失敗");
    } finally {
      setSearching(false);
    }
  }

  async function handleImportSong(item: ItunesSearchItem) {
    const draft = drafts[item.trackId];
    if (!draft) return;

    setSavingId(item.trackId);
    setMessage(null);

    const parseAliases = (raw: string) =>
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    try {
      await createSongInFirestore({
        itunesTrackId: item.trackId,
        title: item.trackName,
        titleAliases: parseAliases(draft.titleAliases),
        artistName: item.artistName,
        artistAliases: parseAliases(draft.artistAliases),
        releaseYear: draft.releaseYear,
        albumName: item.collectionName,
        previewUrl: item.previewUrl,
        artworkUrl: item.artworkUrl600,
        trackViewUrl: item.trackViewUrl,
        genre: draft.genre,
        difficulty: draft.difficulty,
      });
      setMessage(`已入庫：${item.trackName} — ${item.artistName}`);
      await loadSongs();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "入庫失敗");
    } finally {
      setSavingId(null);
    }
  }

  async function handleDeleteSong(id: string) {
    try {
      await deleteSongInFirestore(id);
      setSongs((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "刪除失敗");
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-white">🛠️ 題庫建置後台</h1>
          <p className="text-sm text-zinc-400">
            透過 JSONP 查詢 iTunes Search API，試聽並校對正確發行年份後寫入 Firestore。
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!authReady ? (
            <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
          ) : user ? (
            <>
              <span className="text-xs text-zinc-400">{user.email}</span>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-700"
              >
                <LogOut className="h-4 w-4" />
                登出
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={!configured}
              onClick={handleLogin}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              使用 Google 登入管理員
            </button>
          )}
        </div>
      </div>

      {!configured && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">
          尚未設定 Firebase 環境變數，請先填入 <code>NEXT_PUBLIC_FIREBASE_*</code>。
        </div>
      )}

      {user && !isAdmin && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
          目前登入帳號（{user.email}）不在管理員名單內，無法寫入題庫。
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-indigo-500/40 bg-indigo-950/40 px-4 py-3 text-sm text-indigo-200">
          {message}
        </div>
      )}

      {/* iTunes 搜尋區塊 */}
      <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="搜尋關鍵字，例如：周杰倫 七里香"
            className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={searching}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {searching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            搜尋 iTunes
          </button>
        </form>

        {results.length > 0 && (
          <div className="space-y-3">
            {results.map((item) => {
              const draft = drafts[item.trackId];
              if (!draft) return null;

              return (
                <div
                  key={item.trackId}
                  className={`rounded-xl border p-4 ${
                    item.isCompilationWarning
                      ? "border-amber-500/70 bg-amber-950/20"
                      : "border-zinc-800 bg-zinc-950"
                  }`}
                >
                  <div className="flex flex-col gap-4 sm:flex-row">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.artworkUrl100}
                      alt={item.trackName}
                      className="h-20 w-20 rounded-lg object-cover"
                    />
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-white">
                          {item.trackName}
                        </span>
                        <span className="text-sm text-indigo-300">
                          {item.artistName}
                        </span>
                        {item.isCompilationWarning && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            精選輯／重製版警示：請校對原始發行年份
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-400">
                        專輯：{item.collectionName} · iTunes 原始年份：
                        {item.releaseYear}
                      </div>

                      <audio
                        controls
                        preload="none"
                        src={item.previewUrl}
                        className="h-8 w-full max-w-md"
                      />

                      <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-4">
                        <input
                          type="number"
                          value={draft.releaseYear}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [item.trackId]: {
                                ...draft,
                                releaseYear: Number(e.target.value),
                              },
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-sm text-white outline-none ${
                            item.isCompilationWarning
                              ? "border-amber-400 bg-amber-950/40"
                              : "border-zinc-700 bg-zinc-900"
                          }`}
                          placeholder="正確年份"
                        />
                        <input
                          type="text"
                          value={draft.titleAliases}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [item.trackId]: {
                                ...draft,
                                titleAliases: e.target.value,
                              },
                            }))
                          }
                          placeholder="歌名別名（逗號分隔）"
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm text-white outline-none"
                        />
                        <input
                          type="text"
                          value={draft.artistAliases}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [item.trackId]: {
                                ...draft,
                                artistAliases: e.target.value,
                              },
                            }))
                          }
                          placeholder="歌手別名（逗號分隔）"
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm text-white outline-none"
                        />
                        <button
                          type="button"
                          disabled={savingId === item.trackId || !user || !isAdmin}
                          onClick={() => handleImportSong(item)}
                          className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          {savingId === item.trackId ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Plus className="h-4 w-4" />
                          )}
                          入庫
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 已入庫題庫清單 */}
      <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">
            已入庫歌曲 ({songs.length})
          </h2>
          {user && isAdmin && (
            <button
              type="button"
              onClick={loadSongs}
              disabled={loadingSongs}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-700"
            >
              {loadingSongs ? "重新載入中..." : "重新整理"}
            </button>
          )}
        </div>

        {songs.length === 0 ? (
          <p className="text-sm text-zinc-500">
            {user
              ? "目前題庫為空，請從上方搜尋並匯入歌曲。"
              : "請先使用管理員 Google 帳號登入以檢視與管理題庫。"}
          </p>
        ) : (
          <div className="divide-y divide-zinc-800">
            {songs.map((song) => (
              <div
                key={song.id}
                className="flex items-center justify-between gap-4 py-3 text-sm"
              >
                <div className="flex items-center gap-3">
                  <Play className="h-4 w-4 text-zinc-500" />
                  <div>
                    <div className="font-medium text-white">
                      {song.title} — {song.artistName} ({song.releaseYear})
                    </div>
                    <div className="text-xs text-zinc-400">
                      {song.genre} · 難度 {song.difficulty} ·{" "}
                      {song.isActive ? "啟用中" : "已停用"}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteSong(song.id)}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-red-950/50 hover:text-red-400"
                  title="刪除歌曲"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
