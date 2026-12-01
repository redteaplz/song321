export type GamePhase =
  | "IDLE"
  | "LOADING_AUDIO"
  | "PLAYING"
  | "REVEAL"
  | "SUMMARY";

export interface SanitizedRound {
  roundId: string;
  roundNumber: number;
  previewUrl: string;
}

export interface CreateSessionRequest {
  playerName: string;
  totalRounds: number;
  genre: string;
}

export interface CreateSessionResponse {
  sessionId: string;
  totalRounds: number;
  currentRound: SanitizedRound;
}

export interface GuessRequest {
  roundId: string;
  guessTitle: string;
  guessArtist: string;
  guessYear: number;
}

export interface ScoreBreakdown {
  title: number;
  artist: number;
  year: number;
  roundTotal: number;
}

export interface RevealedAnswer {
  title: string;
  artistName: string;
  releaseYear: number;
  albumName: string;
  artworkUrl: string;
  trackViewUrl: string;
}

export interface GuessResponse {
  result: {
    titleCorrect: boolean;
    artistCorrect: boolean;
    yearDiff: number;
    scores: ScoreBreakdown;
  };
  answer: RevealedAnswer;
  totalScore: number;
  isGameFinished: boolean;
  nextRound: SanitizedRound | null;
}

export interface GameOptionsResponse {
  titles: string[];
  artists: string[];
}

export interface RoundHistoryItem {
  roundNumber: number;
  guessTitle: string;
  guessArtist: string;
  guessYear: number;
  result: GuessResponse["result"];
  answer: RevealedAnswer;
}
