import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { getDb } from "@/lib/firebase";
import { upgradeArtworkUrl } from "@/lib/itunes";
import type { AdminSongDTO, CreateSongPayload } from "@/types/admin";
import type { RoundHistoryItem } from "@/types/game";

const SONGS_COLLECTION = "songs";
const SESSIONS_COLLECTION = "game_sessions";

function mapSongDoc(id: string, data: Record<string, unknown>): AdminSongDTO {
  const createdAtRaw = data.createdAt as { toDate?: () => Date } | string | undefined;
  const createdAt =
    typeof createdAtRaw === "object" && createdAtRaw?.toDate
      ? createdAtRaw.toDate().toISOString()
      : typeof createdAtRaw === "string"
        ? createdAtRaw
        : new Date().toISOString();

  return {
    id,
    itunesTrackId: String(data.itunesTrackId ?? ""),
    title: String(data.title ?? ""),
    titleAliases: Array.isArray(data.titleAliases) ? (data.titleAliases as string[]) : [],
    artistName: String(data.artistName ?? ""),
    artistAliases: Array.isArray(data.artistAliases) ? (data.artistAliases as string[]) : [],
    releaseYear: Number(data.releaseYear ?? 2000),
    albumName: String(data.albumName ?? ""),
    previewUrl: String(data.previewUrl ?? ""),
    artworkUrl: String(data.artworkUrl ?? ""),
    trackViewUrl: String(data.trackViewUrl ?? ""),
    genre: String(data.genre ?? "華語流行"),
    difficulty: Number(data.difficulty ?? 2),
    isActive: data.isActive !== false,
    createdAt,
  };
}

/**
 * 取得所有啟用歌曲（供遊戲抽題與自動補全使用）。
 */
export async function fetchActiveSongs(genre = "ALL"): Promise<AdminSongDTO[]> {
  const db = getDb();
  const baseRef = collection(db, SONGS_COLLECTION);
  const q =
    genre !== "ALL"
      ? query(baseRef, where("isActive", "==", true), where("genre", "==", genre))
      : query(baseRef, where("isActive", "==", true));

  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapSongDoc(d.id, d.data() as Record<string, unknown>));
}

/**
 * 後台取得全部歌曲清單。
 */
export async function fetchAllSongs(): Promise<AdminSongDTO[]> {
  const db = getDb();
  const q = query(collection(db, SONGS_COLLECTION), orderBy("createdAt", "desc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapSongDoc(d.id, d.data() as Record<string, unknown>));
}

/**
 * 後台新增校對後的歌曲至 Firestore（防重複 itunesTrackId）。
 */
export async function createSongInFirestore(
  payload: CreateSongPayload
): Promise<AdminSongDTO> {
  const db = getDb();
  const trackIdStr = String(payload.itunesTrackId);

  const dupQuery = query(
    collection(db, SONGS_COLLECTION),
    where("itunesTrackId", "==", trackIdStr)
  );
  const dupSnap = await getDocs(dupQuery);
  if (!dupSnap.empty) {
    throw new Error("此 iTunes 歌曲已存在於題庫中。");
  }

  const docData = {
    itunesTrackId: trackIdStr,
    title: payload.title.trim(),
    titleAliases: payload.titleAliases ?? [],
    artistName: payload.artistName.trim(),
    artistAliases: payload.artistAliases ?? [],
    releaseYear: payload.releaseYear,
    albumName: payload.albumName.trim(),
    previewUrl: payload.previewUrl,
    artworkUrl: upgradeArtworkUrl(payload.artworkUrl),
    trackViewUrl: payload.trackViewUrl,
    genre: payload.genre ?? "華語流行",
    difficulty: payload.difficulty ?? 2,
    isActive: payload.isActive ?? true,
    createdAt: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, SONGS_COLLECTION), docData);
  return mapSongDoc(ref.id, { ...docData, createdAt: new Date().toISOString() });
}

/**
 * 後台刪除歌曲。
 */
export async function deleteSongInFirestore(id: string): Promise<void> {
  const db = getDb();
  await deleteDoc(doc(db, SONGS_COLLECTION, id));
}

/**
 * 遊戲結束時儲存場次成績至 Firestore `game_sessions`。
 */
export async function saveGameSessionResult(params: {
  playerName: string;
  genre: string;
  totalRounds: number;
  totalScore: number;
  history: RoundHistoryItem[];
}): Promise<string> {
  const db = getDb();
  const ref = await addDoc(collection(db, SESSIONS_COLLECTION), {
    playerName: params.playerName,
    config: { totalRounds: params.totalRounds, genre: params.genre },
    totalScore: params.totalScore,
    status: "COMPLETED",
    rounds: params.history.map((h) => ({
      roundNumber: h.roundNumber,
      title: h.answer.title,
      artistName: h.answer.artistName,
      guessTitle: h.guessTitle,
      guessArtist: h.guessArtist,
      guessYear: h.guessYear,
      scoreBreakdown: h.result.scores,
    })),
    createdAt: serverTimestamp(),
  });
  return ref.id;
}
