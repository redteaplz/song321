import { create } from "zustand";
import { evaluateGuess } from "@/lib/scoring";
import { upgradeArtworkUrl } from "@/lib/itunes";
import type { AdminSongDTO } from "@/types/admin";
import type {
  GamePhase,
  GuessResponse,
  RoundHistoryItem,
  SanitizedRound,
} from "@/types/game";

interface GameState {
  phase: GamePhase;
  playerName: string;
  genre: string;
  totalRounds: number;
  totalScore: number;
  roundSongs: AdminSongDTO[];
  currentIndex: number;
  currentRound: SanitizedRound | null;
  nextRound: SanitizedRound | null;
  lastReveal: GuessResponse | null;
  history: RoundHistoryItem[];
  error: string | null;

  startGame: (params: {
    playerName: string;
    genre: string;
    songs: AdminSongDTO[];
  }) => void;
  setAudioReady: () => void;
  submitGuess: (guess: {
    title: string;
    artist: string;
    year: number;
  }) => GuessResponse | null;
  proceedNextRound: () => void;
  setError: (msg: string | null) => void;
  reset: () => void;
}

const initialState = {
  phase: "IDLE" as GamePhase,
  playerName: "",
  genre: "ALL",
  totalRounds: 10,
  totalScore: 0,
  roundSongs: [] as AdminSongDTO[],
  currentIndex: 0,
  currentRound: null,
  nextRound: null,
  lastReveal: null,
  history: [] as RoundHistoryItem[],
  error: null,
};

function toSanitizedRound(song: AdminSongDTO, idx: number): SanitizedRound {
  return {
    roundId: `${song.id}-${idx + 1}`,
    roundNumber: idx + 1,
    previewUrl: song.previewUrl,
  };
}

export const useGameStore = create<GameState>((set, get) => ({
  ...initialState,

  startGame: ({ playerName, genre, songs }) => {
    if (songs.length === 0) return;
    set({
      phase: "LOADING_AUDIO",
      playerName,
      genre,
      totalRounds: songs.length,
      totalScore: 0,
      roundSongs: songs,
      currentIndex: 0,
      currentRound: toSanitizedRound(songs[0], 0),
      nextRound: songs[1] ? toSanitizedRound(songs[1], 1) : null,
      lastReveal: null,
      history: [],
      error: null,
    });
  },

  setAudioReady: () => {
    if (get().phase === "LOADING_AUDIO") {
      set({ phase: "PLAYING" });
    }
  },

  submitGuess: ({ title, artist, year }) => {
    const { roundSongs, currentIndex, totalScore, history, phase } = get();
    if (phase !== "PLAYING") return null;

    const song = roundSongs[currentIndex];
    if (!song) return null;

    const evaluation = evaluateGuess({
      guessTitle: title,
      guessArtist: artist,
      guessYear: year,
      title: song.title,
      titleAliases: song.titleAliases,
      artistName: song.artistName,
      artistAliases: song.artistAliases,
      releaseYear: song.releaseYear,
    });

    const newTotalScore = totalScore + evaluation.scores.roundTotal;
    const nextIdx = currentIndex + 1;
    const isGameFinished = nextIdx >= roundSongs.length;
    const nextRound = !isGameFinished
      ? toSanitizedRound(roundSongs[nextIdx], nextIdx)
      : null;

    const response: GuessResponse = {
      result: evaluation,
      answer: {
        title: song.title,
        artistName: song.artistName,
        releaseYear: song.releaseYear,
        albumName: song.albumName,
        artworkUrl: upgradeArtworkUrl(song.artworkUrl),
        trackViewUrl: song.trackViewUrl,
      },
      totalScore: newTotalScore,
      isGameFinished,
      nextRound,
    };

    const nextHistory: RoundHistoryItem[] = [
      ...history,
      {
        roundNumber: currentIndex + 1,
        guessTitle: title,
        guessArtist: artist,
        guessYear: year,
        result: response.result,
        answer: response.answer,
      },
    ];

    set({
      phase: "REVEAL",
      totalScore: newTotalScore,
      lastReveal: response,
      nextRound,
      history: nextHistory,
    });

    return response;
  },

  proceedNextRound: () => {
    const { lastReveal, roundSongs, currentIndex } = get();
    const nextIdx = currentIndex + 1;
    if (!lastReveal || lastReveal.isGameFinished || nextIdx >= roundSongs.length) {
      set({ phase: "SUMMARY", currentRound: null, nextRound: null });
      return;
    }
    set({
      phase: "LOADING_AUDIO",
      currentIndex: nextIdx,
      currentRound: toSanitizedRound(roundSongs[nextIdx], nextIdx),
      nextRound: roundSongs[nextIdx + 1]
        ? toSanitizedRound(roundSongs[nextIdx + 1], nextIdx + 1)
        : null,
      lastReveal: null,
    });
  },

  setError: (error) => set({ error }),

  reset: () => set(initialState),
}));
