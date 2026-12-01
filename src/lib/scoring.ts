import * as OpenCC from "opencc-js";
import type { ScoreBreakdown } from "@/types/game";

// 統一轉換為繁體中文（台灣標準），解決簡繁異體字比對問題
const toTraditional = OpenCC.Converter({ from: "cn", to: "tw" });

/**
 * 文字正規化管線：
 * 1. 繁簡統一 (opencc-js)
 * 2. 移除括號內附註（如 `(feat. xxx)`、`（電影主題曲）`）
 * 3. 轉小寫
 * 4. 移除空白與全半形標點符號
 */
export function normalizeText(input: string): string {
  if (!input) return "";

  const traditional = toTraditional(input);
  const withoutParens = traditional
    .replace(/\([^)]*\)/g, "")
    .replace(/（[^）]*）/g, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/【[^】]*】/g, "");

  return withoutParens
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .trim();
}

/**
 * 計算兩個字串的編輯距離（Levenshtein Distance）。
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array<number>(n + 1);

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }

  return prev[n];
}

/**
 * 歌名判定（滿分 100 分）：
 * - 正規化後與 title 或任一 titleAliases 完全符合 -> 100 分
 * - 若答案字數 >= 4 且編輯距離 <= 1 -> 100 分（容錯答對）
 */
export function scoreTitle(
  guessTitle: string,
  title: string,
  titleAliases: string[]
): { correct: boolean; score: number } {
  const normalizedGuess = normalizeText(guessTitle);
  if (!normalizedGuess) return { correct: false, score: 0 };

  const candidates = [title, ...titleAliases]
    .map(normalizeText)
    .filter(Boolean);

  for (const candidate of candidates) {
    if (normalizedGuess === candidate) {
      return { correct: true, score: 100 };
    }
    if (candidate.length >= 4 && levenshteinDistance(normalizedGuess, candidate) <= 1) {
      return { correct: true, score: 100 };
    }
  }

  return { correct: false, score: 0 };
}

/**
 * 歌手判定（滿分 100 分）：
 * - 正規化後與 artistName 或任一 artistAliases 完全符合 -> 100 分
 */
export function scoreArtist(
  guessArtist: string,
  artistName: string,
  artistAliases: string[]
): { correct: boolean; score: number } {
  const normalizedGuess = normalizeText(guessArtist);
  if (!normalizedGuess) return { correct: false, score: 0 };

  const candidates = [artistName, ...artistAliases]
    .map(normalizeText)
    .filter(Boolean);

  const matched = candidates.some((candidate) => candidate === normalizedGuess);
  return { correct: matched, score: matched ? 100 : 0 };
}

/**
 * 年份距離計分（滿分 100 分）：
 * - 0 年：100 分
 * - ±1 年：70 分
 * - ±2 ~ 3 年：40 分
 * - ±4 ~ 5 年：20 分
 * - > 5 年：0 分
 */
export function scoreYear(
  guessYear: number,
  releaseYear: number
): { yearDiff: number; score: number } {
  const yearDiff = Math.abs(guessYear - releaseYear);

  let score = 0;
  if (yearDiff === 0) score = 100;
  else if (yearDiff === 1) score = 70;
  else if (yearDiff <= 3) score = 40;
  else if (yearDiff <= 5) score = 20;

  return { yearDiff, score };
}

/**
 * 整合三維度計分邏輯。
 */
export function evaluateGuess(params: {
  guessTitle: string;
  guessArtist: string;
  guessYear: number;
  title: string;
  titleAliases: string[];
  artistName: string;
  artistAliases: string[];
  releaseYear: number;
}): {
  titleCorrect: boolean;
  artistCorrect: boolean;
  yearDiff: number;
  scores: ScoreBreakdown;
} {
  const titleEval = scoreTitle(params.guessTitle, params.title, params.titleAliases);
  const artistEval = scoreArtist(
    params.guessArtist,
    params.artistName,
    params.artistAliases
  );
  const yearEval = scoreYear(params.guessYear, params.releaseYear);

  return {
    titleCorrect: titleEval.correct,
    artistCorrect: artistEval.correct,
    yearDiff: yearEval.yearDiff,
    scores: {
      title: titleEval.score,
      artist: artistEval.score,
      year: yearEval.score,
      roundTotal: titleEval.score + artistEval.score + yearEval.score,
    },
  };
}
