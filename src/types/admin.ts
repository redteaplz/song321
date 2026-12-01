export interface ItunesSearchItem {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName: string;
  releaseDate: string;
  releaseYear: number;
  previewUrl: string;
  artworkUrl100: string;
  artworkUrl600: string;
  trackViewUrl: string;
  primaryGenreName: string;
  isCompilationWarning: boolean;
}

export interface AdminSongDTO {
  id: string;
  itunesTrackId: string;
  title: string;
  titleAliases: string[];
  artistName: string;
  artistAliases: string[];
  releaseYear: number;
  albumName: string;
  previewUrl: string;
  artworkUrl: string;
  trackViewUrl: string;
  genre: string;
  difficulty: number;
  isActive: boolean;
  createdAt: string;
}

export interface CreateSongPayload {
  itunesTrackId: number | string;
  title: string;
  titleAliases?: string[];
  artistName: string;
  artistAliases?: string[];
  releaseYear: number;
  albumName: string;
  previewUrl: string;
  artworkUrl: string;
  trackViewUrl: string;
  genre?: string;
  difficulty?: number;
  isActive?: boolean;
}
