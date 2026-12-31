// Response types for the (Open)Subsonic API, limited to what melomane uses.
// Reference: https://opensubsonic.netlify.app/docs/responses/
// Fields not guaranteed by the spec are optional; OpenSubsonic additions are marked.

export type Id = string;

/** Envelope every JSON response is wrapped in: `{ "subsonic-response": { ... } }`. */
export interface ResponseBase {
  status: "ok" | "failed";
  version: string;
  /** OpenSubsonic */
  type?: string;
  /** OpenSubsonic */
  serverVersion?: string;
  /** OpenSubsonic */
  openSubsonic?: boolean;
  error?: ErrorBody;
}

export interface ErrorBody {
  code: number;
  message?: string;
}

/** A song (Subsonic calls this `Child`, as it doubles for directory entries). */
export interface Song {
  id: Id;
  title: string;
  isDir?: false;
  parent?: Id;
  album?: string;
  albumId?: Id;
  artist?: string;
  artistId?: Id;
  track?: number;
  discNumber?: number;
  year?: number;
  genre?: string;
  coverArt?: Id;
  size?: number;
  contentType?: string;
  suffix?: string;
  /** Seconds. */
  duration?: number;
  /** kbps. */
  bitRate?: number;
  path?: string;
  starred?: string;
  playCount?: number;
  created?: string;
  type?: string;
  /** OpenSubsonic */
  mediaType?: string;
  /** OpenSubsonic */
  bpm?: number;
  /** OpenSubsonic */
  sortName?: string;
  /** OpenSubsonic */
  displayArtist?: string;
  /** OpenSubsonic */
  displayAlbumArtist?: string;
  /** OpenSubsonic */
  artists?: ArtistRef[];
  /** OpenSubsonic */
  albumArtists?: ArtistRef[];
  /** OpenSubsonic */
  replayGain?: ReplayGain;
  /** OpenSubsonic */
  bitDepth?: number;
  /** OpenSubsonic, Hz. */
  samplingRate?: number;
  /** OpenSubsonic */
  channelCount?: number;
}

export interface ArtistRef {
  id: Id;
  name: string;
}

export interface ReplayGain {
  trackGain?: number;
  albumGain?: number;
  trackPeak?: number;
  albumPeak?: number;
  baseGain?: number;
}

export interface Album {
  id: Id;
  name: string;
  artist?: string;
  artistId?: Id;
  coverArt?: Id;
  songCount: number;
  /** Seconds. */
  duration: number;
  playCount?: number;
  created: string;
  starred?: string;
  year?: number;
  genre?: string;
  /** OpenSubsonic */
  played?: string;
  /** OpenSubsonic */
  sortName?: string;
  /** OpenSubsonic */
  displayArtist?: string;
  /** OpenSubsonic */
  artists?: ArtistRef[];
  /** OpenSubsonic */
  isCompilation?: boolean;
}

export interface AlbumWithSongs extends Album {
  song?: Song[];
}

export interface Artist {
  id: Id;
  name: string;
  coverArt?: Id;
  albumCount?: number;
  starred?: string;
  /** OpenSubsonic */
  sortName?: string;
}

export interface ArtistWithAlbums extends Artist {
  album?: Album[];
}

export interface ArtistIndex {
  name: string;
  artist?: Artist[];
}

export interface Playlist {
  id: Id;
  name: string;
  comment?: string;
  owner?: string;
  public?: boolean;
  songCount: number;
  /** Seconds. */
  duration: number;
  created: string;
  changed: string;
  coverArt?: Id;
}

export interface PlaylistWithSongs extends Playlist {
  entry?: Song[];
}

export interface PlayQueue {
  /** Id of the current track. */
  current?: Id;
  /** Milliseconds into the current track. */
  position?: number;
  username: string;
  changed: string;
  /** Client name (`c` parameter) of the device that saved it. */
  changedBy: string;
  entry?: Song[];
}

/** An internet radio station, shared by all users; only admins can change them. */
export interface RadioStation {
  id: Id;
  name: string;
  streamUrl: string;
  homePageUrl?: string;
  /** OpenSubsonic; only when an image was uploaded for the station. */
  coverArt?: Id;
}

/** What an admin fills in for a station. */
export interface RadioStationInput {
  name: string;
  streamUrl: string;
  /** Empty for none. */
  homePageUrl: string;
}

export interface OpenSubsonicExtension {
  name: string;
  versions: number[];
}

export interface SearchResult3 {
  artist?: Artist[];
  album?: Album[];
  song?: Song[];
}

/** `getStarred2`: what the user starred (each item carries its `starred` date). */
export interface Starred2 {
  artist?: Artist[];
  album?: Album[];
  song?: Song[];
}

export type AlbumListType =
  | "random"
  | "newest"
  | "highest"
  | "frequent"
  | "recent"
  | "alphabeticalByName"
  | "alphabeticalByArtist"
  | "starred"
  | "byYear"
  | "byGenre";
