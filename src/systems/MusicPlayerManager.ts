export type RepeatMode = 'off' | 'all' | 'one';

export interface MusicTrack {
  id: string;
  name: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  objectUrl: string;
  file: File;
  duration: number;
}

export interface MusicPlayerState {
  tracks: MusicTrack[];
  currentTrackId: string | null;
  isPlaying: boolean;
  isImporting: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  error: string | null;
}

const PREFS_STORAGE_KEY = 'lost_temple_music_player_prefs_v1';

const AUDIO_EXTENSIONS_RE = /\.(mp3|wav|wave|ogg|oga|m4a|m4b|mp4|aac|flac|opus|webm|weba|3gp|amr)$/i;

const KNOWN_NON_AUDIO_MIME_PREFIXES = ['image/', 'text/', 'font/', 'model/'];
const KNOWN_NON_AUDIO_MIMES = new Set([
  'application/pdf',
  'application/zip',
  'application/x-zip-compressed',
  'application/json',
  'application/javascript',
  'application/xml',
]);

const EXTENSION_MIME_MAP: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  wave: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/opus',
  m4a: 'audio/mp4',
  m4b: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
  webm: 'audio/webm',
  weba: 'audio/webm',
  '3gp': 'audio/3gpp',
  amr: 'audio/amr',
};

const MIME_ALIAS_MAP: Record<string, string> = {
  'audio/mp3': 'audio/mpeg',
  'audio/x-mp3': 'audio/mpeg',
  'audio/x-mpeg': 'audio/mpeg',
  'audio/mpeg3': 'audio/mpeg',
  'audio/x-mpeg-3': 'audio/mpeg',
  'audio/x-m4a': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
  'audio/mp4a-latm': 'audio/mp4',
  'audio/x-mp4': 'audio/mp4',
  'audio/x-aac': 'audio/aac',
  'audio/aacp': 'audio/aac',
  'audio/adts': 'audio/aac',
  'audio/vnd.dlna.adts': 'audio/aac',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/vnd.wave': 'audio/wav',
  'audio/x-pn-wav': 'audio/wav',
  'audio/x-flac': 'audio/flac',
  'application/flac': 'audio/flac',
  'application/x-flac': 'audio/flac',
  'application/ogg': 'audio/ogg',
  'application/x-ogg': 'audio/ogg',
  'audio/vorbis': 'audio/ogg',
  'audio/x-ogg': 'audio/ogg',
  'video/mp4': 'audio/mp4',
  'video/webm': 'audio/webm',
  'video/ogg': 'audio/ogg',
  'video/3gpp': 'audio/3gpp',
};

let probeCapabilityAudio: HTMLAudioElement | null = null;
function getCapabilityAudio(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  if (!probeCapabilityAudio) {
    probeCapabilityAudio = new Audio();
  }
  return probeCapabilityAudio;
}

function getFileExtension(fileName: string): string {
  const clean = fileName.trim();
  const match = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
  return match ? match[1].toLowerCase() : '';
}

function normalizeDeclaredMime(rawMime: string): string {
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (!base) return '';
  return MIME_ALIAS_MAP[base] || base;
}

function checkBrowserCanPlay(mime: string): boolean {
  const audio = getCapabilityAudio();
  if (!audio || typeof audio.canPlayType !== 'function') return true;
  const variants: Record<string, string[]> = {
    'audio/mpeg': ['audio/mpeg', 'audio/mp3'],
    'audio/mp4': ['audio/mp4', 'audio/mp4; codecs="mp4a.40.2"', 'audio/x-m4a', 'audio/aac'],
    'audio/aac': ['audio/aac', 'audio/aacp', 'audio/mp4; codecs="mp4a.40.2"'],
    'audio/wav': ['audio/wav', 'audio/wave', 'audio/x-wav', 'audio/wav; codecs="1"'],
    'audio/ogg': ['audio/ogg', 'audio/ogg; codecs="vorbis"', 'audio/ogg; codecs="opus"', 'application/ogg'],
    'audio/opus': ['audio/opus', 'audio/ogg; codecs="opus"', 'audio/webm; codecs="opus"'],
    'audio/flac': ['audio/flac', 'audio/x-flac'],
    'audio/webm': ['audio/webm', 'audio/webm; codecs="opus"', 'audio/webm; codecs="vorbis"'],
  };
  const candidates = variants[mime] || [mime];
  return candidates.some((c) => {
    try {
      return audio.canPlayType(c) !== '';
    } catch {
      return false;
    }
  });
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  for (let i = 0; i < len && start + i < bytes.length; i++) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

type SniffResult =
  | { kind: 'audio'; mime: string }
  | { kind: 'non_audio' }
  | { kind: 'unknown' };

async function sniffAudioSignature(file: File): Promise<SniffResult> {
  try {
    const sliceLen = Math.min(file.size, 4096);
    if (sliceLen < 4) return { kind: 'unknown' };
    const buf = await file.slice(0, sliceLen).arrayBuffer();
    const bytes = new Uint8Array(buf);

    // Reject obvious non-audio binary headers (PNG, JPEG, GIF, PDF, ZIP/APK)
    if (
      (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) ||
      (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
      readAscii(bytes, 0, 4) === 'GIF8' ||
      readAscii(bytes, 0, 4) === '%PDF' ||
      (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04)
    ) {
      return { kind: 'non_audio' };
    }

    // ID3v2 MP3 tag
    if (readAscii(bytes, 0, 3) === 'ID3') {
      return { kind: 'audio', mime: 'audio/mpeg' };
    }
    // WAV (RIFF....WAVE)
    if (bytes.length >= 12 && readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WAVE') {
      return { kind: 'audio', mime: 'audio/wav' };
    }
    // OGG container (Vorbis / Opus)
    if (readAscii(bytes, 0, 4) === 'OggS') {
      return { kind: 'audio', mime: 'audio/ogg' };
    }
    // FLAC lossless stream
    if (readAscii(bytes, 0, 4) === 'fLaC') {
      return { kind: 'audio', mime: 'audio/flac' };
    }
    // WebM / Matroska EBML header
    if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
      return { kind: 'audio', mime: 'audio/webm' };
    }
    // ISO Base Media File Format (M4A / MP4 / AAC-in-MP4 / 3GP)
    if (bytes.length >= 12 && readAscii(bytes, 4, 4) === 'ftyp') {
      return { kind: 'audio', mime: 'audio/mp4' };
    }
    // AAC ADIF header
    if (readAscii(bytes, 0, 4) === 'ADIF') {
      return { kind: 'audio', mime: 'audio/aac' };
    }
    // AMR voice/audio
    if (bytes.length >= 5 && readAscii(bytes, 0, 5) === '#!AMR') {
      return { kind: 'audio', mime: 'audio/amr' };
    }

    // Scan leading bytes for raw MPEG MP3 or ADTS AAC sync frame
    const scanLimit = Math.min(bytes.length - 1, 2048);
    for (let i = 0; i < scanLimit; i++) {
      if (bytes[i] === 0xff) {
        const b1 = bytes[i + 1];
        // ADTS AAC frame sync (FFFx where layer bits == 00)
        if ((b1 & 0xf6) === 0xf0) {
          return { kind: 'audio', mime: 'audio/aac' };
        }
        // MPEG Audio (MP3/MP2) frame sync (layer bits != 00)
        if ((b1 & 0xe0) === 0xe0 && (b1 & 0x06) !== 0x00) {
          return { kind: 'audio', mime: 'audio/mpeg' };
        }
      }
    }

    return { kind: 'unknown' };
  } catch {
    return { kind: 'unknown' };
  }
}

function testObjectUrlLoadable(url: string, timeoutMs = 4500): Promise<{ ok: boolean; duration: number }> {
  return new Promise((resolve) => {
    let settled = false;
    const probe = new Audio();
    probe.preload = 'metadata';

    const finish = (ok: boolean, duration = 0) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      probe.removeEventListener('loadedmetadata', onReady);
      probe.removeEventListener('canplay', onReady);
      probe.removeEventListener('error', onError);
      try {
        probe.removeAttribute('src');
        probe.load();
      } catch {
        // ignore cleanup errors
      }
      resolve({ ok, duration });
    };

    const onReady = () => {
      const dur = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 0;
      finish(true, dur);
    };

    const onError = () => {
      finish(false, 0);
    };

    const timer = window.setTimeout(() => {
      // On slow mobile storage, if readyState >= 1 treat as loadable; otherwise fail probe
      if (probe.readyState >= 1) {
        onReady();
      } else {
        finish(false, 0);
      }
    }, timeoutMs);

    probe.addEventListener('loadedmetadata', onReady);
    probe.addEventListener('canplay', onReady);
    probe.addEventListener('error', onError);
    probe.src = url;
    try {
      probe.load();
    } catch {
      finish(false, 0);
    }
  });
}

async function preparePlayableTrackSource(
  file: File
): Promise<{ ok: boolean; mimeType: string; objectUrl: string; duration: number }> {
  const rawType = (file.type || '').split(';')[0].trim().toLowerCase();
  const normalizedDeclared = normalizeDeclaredMime(file.type || '');
  const ext = getFileExtension(file.name);
  const extMime = EXTENSION_MIME_MAP[ext] || '';

  const sniff = await sniffAudioSignature(file);
  if (sniff.kind === 'non_audio') {
    return { ok: false, mimeType: '', objectUrl: '', duration: 0 };
  }

  const isExplicitNonAudio =
    KNOWN_NON_AUDIO_MIMES.has(rawType) ||
    KNOWN_NON_AUDIO_MIME_PREFIXES.some((p) => rawType.startsWith(p));

  const sniffedMime = sniff.kind === 'audio' ? sniff.mime : '';
  const isCandidateAudio =
    Boolean(sniffedMime) ||
    normalizedDeclared.startsWith('audio/') ||
    AUDIO_EXTENSIONS_RE.test(file.name.trim()) ||
    rawType === '' ||
    rawType === 'application/octet-stream';

  if (isExplicitNonAudio && !sniffedMime && !extMime) {
    return { ok: false, mimeType: '', objectUrl: '', duration: 0 };
  }
  if (!isCandidateAudio) {
    return { ok: false, mimeType: '', objectUrl: '', duration: 0 };
  }

  // Prefer binary-sniffed MIME, then extension MIME, then normalized declared MIME
  const preferredMime =
    sniffedMime ||
    extMime ||
    (normalizedDeclared.startsWith('audio/') ? normalizedDeclared : 'audio/mpeg');

  // Step 1: Test direct zero-copy File object URL when declared type isn't empty/generic
  const directUrl = URL.createObjectURL(file);
  if (rawType.startsWith('audio/') || rawType === 'application/ogg') {
    const directRes = await testObjectUrlLoadable(directUrl);
    if (directRes.ok) {
      return {
        ok: true,
        mimeType: preferredMime,
        objectUrl: directUrl,
        duration: directRes.duration,
      };
    }
  }

  // Step 2: Zero-copy re-typed Blob wrapper (fixes empty / octet-stream / video/* MIME types without copying RAM)
  const retypedBlob = new Blob([file], { type: preferredMime });
  const retypedUrl = URL.createObjectURL(retypedBlob);
  const retypedRes = await testObjectUrlLoadable(retypedUrl);
  if (retypedRes.ok) {
    URL.revokeObjectURL(directUrl);
    return {
      ok: true,
      mimeType: preferredMime,
      objectUrl: retypedUrl,
      duration: retypedRes.duration,
    };
  }
  URL.revokeObjectURL(retypedUrl);

  // Step 3: Copy bytes into an explicit audio-typed Blob (solves Android WebView content:// FD streaming bugs)
  try {
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength === 0) {
      URL.revokeObjectURL(directUrl);
      return { ok: false, mimeType: '', objectUrl: '', duration: 0 };
    }

    const candidateMimes = Array.from(
      new Set([
        sniffedMime,
        extMime,
        normalizedDeclared.startsWith('audio/') ? normalizedDeclared : '',
        'audio/mpeg',
        'audio/mp4',
        'audio/aac',
        'audio/ogg',
        'audio/wav',
        'audio/webm',
        'audio/flac',
      ].filter((m) => Boolean(m) && (m === sniffedMime || m === extMime || checkBrowserCanPlay(m))))
    );

    const mimesToTry = candidateMimes.length > 0 ? candidateMimes : [preferredMime];

    // Try the primary detected MIME first, then alternate container aliases only if needed
    for (const mimeToTry of mimesToTry.slice(0, 3)) {
      const typedBlob = new Blob([buffer], { type: mimeToTry });
      const blobUrl = URL.createObjectURL(typedBlob);
      const blobRes = await testObjectUrlLoadable(blobUrl);
      if (blobRes.ok) {
        URL.revokeObjectURL(directUrl);
        return {
          ok: true,
          mimeType: mimeToTry,
          objectUrl: blobUrl,
          duration: blobRes.duration,
        };
      }
      URL.revokeObjectURL(blobUrl);
    }
  } catch {
    // Fall back to direct probe check below if arrayBuffer() isn't permitted
  }

  // Step 4: Last-chance check on directUrl (e.g. if arrayBuffer() failed but browser still loads stream)
  const fallbackDirectRes = await testObjectUrlLoadable(directUrl);
  if (fallbackDirectRes.ok) {
    return {
      ok: true,
      mimeType: preferredMime,
      objectUrl: directUrl,
      duration: fallbackDirectRes.duration,
    };
  }

  URL.revokeObjectURL(directUrl);
  return { ok: false, mimeType: '', objectUrl: '', duration: 0 };
}

function stripExtension(fileName: string): string {
  const clean = fileName.trim();
  return clean.replace(/\.[a-zA-Z0-9]{2,5}$/, '').trim() || clean || 'Audio Track';
}

interface StoredPrefs {
  volume: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
}

function loadPrefs(): StoredPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { volume: 0.8, repeatMode: 'all', shuffle: false };
    const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : 0.8;
    const repeatMode: RepeatMode =
      parsed.repeatMode === 'off' || parsed.repeatMode === 'all' || parsed.repeatMode === 'one'
        ? parsed.repeatMode
        : 'all';
    const shuffle = typeof parsed.shuffle === 'boolean' ? parsed.shuffle : false;
    return { volume, repeatMode, shuffle };
  } catch {
    return { volume: 0.8, repeatMode: 'all', shuffle: false };
  }
}

function savePrefs(prefs: StoredPrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/**
 * Persistent singleton Music Player controller using a single HTMLAudioElement.
 * Lives outside React modals and GameEngine so playback continues seamlessly across
 * Home Screen, Gameplay, Pause, and Game Over without duplicate instances.
 */
class MusicPlayerController {
  private audio: HTMLAudioElement;
  private listeners = new Set<() => void>();
  private tracks: MusicTrack[] = [];
  private currentTrackId: string | null = null;
  private isPlaying = false;
  private activeImports = 0;
  private currentTime = 0;
  private duration = 0;
  private volume: number;
  private repeatMode: RepeatMode;
  private shuffle: boolean;
  private error: string | null = null;
  private playToken = 0;
  private fallbackRetriedIds = new Set<string>();
  private snapshot: MusicPlayerState;

  constructor() {
    const prefs = loadPrefs();
    this.volume = prefs.volume;
    this.repeatMode = prefs.repeatMode;
    this.shuffle = prefs.shuffle;

    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.volume = this.volume;

    this.bindAudioEvents();
    this.snapshot = this.buildSnapshot();
  }

  private bindAudioEvents(): void {
    this.audio.addEventListener('loadedmetadata', () => {
      const dur = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
      this.duration = dur;
      if (this.currentTrackId && dur > 0) {
        this.tracks = this.tracks.map((t) =>
          t.id === this.currentTrackId ? { ...t, duration: dur } : t
        );
      }
      this.emit();
    });

    this.audio.addEventListener('timeupdate', () => {
      this.currentTime = Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.duration = this.audio.duration;
      }
      this.emit();
    });

    this.audio.addEventListener('play', () => {
      this.isPlaying = true;
      this.error = null;
      this.emit();
    });

    this.audio.addEventListener('pause', () => {
      // Ignore transient pause fired right before ended->next transition
      if (!this.audio.ended) {
        this.isPlaying = false;
        this.emit();
      }
    });

    this.audio.addEventListener('ended', () => {
      this.handleTrackEnded();
    });

    this.audio.addEventListener('error', () => {
      void this.handleAudioError();
    });
  }

  private async handleAudioError(): Promise<void> {
    const track = this.getCurrentTrack();
    if (!track) return;

    // Fallback for WebView content:// backed File objects that may fail direct objectUrl streaming
    if (!this.fallbackRetriedIds.has(track.id)) {
      this.fallbackRetriedIds.add(track.id);
      try {
        const buffer = await track.file.arrayBuffer();
        const blob = new Blob([buffer], { type: track.mimeType });
        const freshUrl = URL.createObjectURL(blob);
        try {
          URL.revokeObjectURL(track.objectUrl);
        } catch {
          // ignore
        }
        this.tracks = this.tracks.map((t) =>
          t.id === track.id ? { ...t, objectUrl: freshUrl } : t
        );
        if (this.currentTrackId === track.id) {
          const shouldPlay = this.isPlaying;
          this.audio.src = freshUrl;
          this.audio.load();
          if (shouldPlay) {
            await this.safePlay(track.id);
          }
          return;
        }
      } catch {
        // Fall through to error message
      }
    }

    this.isPlaying = false;
    this.error = `Could not play "${track.name}". The file format may not be supported on this device.`;
    this.emit();
  }

  private handleTrackEnded(): void {
    if (this.tracks.length === 0) {
      this.isPlaying = false;
      this.currentTime = 0;
      this.emit();
      return;
    }

    if (this.repeatMode === 'one') {
      this.audio.currentTime = 0;
      this.currentTime = 0;
      void this.safePlay(this.currentTrackId);
      return;
    }

    const currentIdx = this.tracks.findIndex((t) => t.id === this.currentTrackId);
    if (this.shuffle && this.tracks.length > 1) {
      const nextIdx = this.pickRandomIndex(currentIdx);
      void this.selectAndPlayTrack(this.tracks[nextIdx].id);
      return;
    }

    const isLast = currentIdx >= this.tracks.length - 1;
    if (isLast && this.repeatMode === 'off') {
      this.isPlaying = false;
      this.currentTime = 0;
      this.audio.currentTime = 0;
      this.emit();
      return;
    }

    const nextIdx = (currentIdx + 1) % this.tracks.length;
    void this.selectAndPlayTrack(this.tracks[nextIdx].id);
  }

  private pickRandomIndex(excludeIdx: number): number {
    if (this.tracks.length <= 1) return 0;
    let idx = excludeIdx;
    while (idx === excludeIdx) {
      idx = Math.floor(Math.random() * this.tracks.length);
    }
    return idx;
  }

  private getCurrentTrack(): MusicTrack | undefined {
    if (!this.currentTrackId) return undefined;
    return this.tracks.find((t) => t.id === this.currentTrackId);
  }

  private buildSnapshot(): MusicPlayerState {
    return {
      tracks: this.tracks,
      currentTrackId: this.currentTrackId,
      isPlaying: this.isPlaying,
      isImporting: this.activeImports > 0,
      currentTime: this.currentTime,
      duration: this.duration,
      volume: this.volume,
      repeatMode: this.repeatMode,
      shuffle: this.shuffle,
      error: this.error,
    };
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((cb) => cb());
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): MusicPlayerState => {
    return this.snapshot;
  };

  private async safePlay(expectedTrackId: string | null): Promise<void> {
    if (!expectedTrackId || this.currentTrackId !== expectedTrackId) return;
    const token = ++this.playToken;
    try {
      await this.audio.play();
      if (token !== this.playToken) {
        // Another track selection superseded this play call
        return;
      }
      this.isPlaying = true;
      this.error = null;
      this.emit();
    } catch (err) {
      if (token !== this.playToken) return;
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('NotAllowedError') || msg.includes('interact')) {
        this.error = 'Tap Play to start audio playback.';
      } else if (msg && !msg.includes('AbortError')) {
        this.error = 'Unable to start playback for this audio file.';
      }
      this.isPlaying = false;
      this.emit();
    }
  }

  public async addFiles(fileList: FileList | File[]): Promise<{ addedCount: number; skippedCount: number }> {
    const files = Array.from(fileList);
    if (files.length === 0) {
      return { addedCount: 0, skippedCount: 0 };
    }

    this.activeImports += 1;
    this.error = null;
    this.emit();

    const newlyAdded: MusicTrack[] = [];
    let skippedCount = 0;

    try {
      for (const file of files) {
        const duplicate = this.tracks.find(
          (t) => t.fileName === file.name && t.sizeBytes === file.size
        ) || newlyAdded.find((t) => t.fileName === file.name && t.sizeBytes === file.size);
        if (duplicate) {
          continue;
        }

        const prepared = await preparePlayableTrackSource(file);
        if (!prepared.ok) {
          skippedCount += 1;
          continue;
        }

        const track: MusicTrack = {
          id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: stripExtension(file.name),
          fileName: file.name,
          sizeBytes: file.size,
          mimeType: prepared.mimeType,
          objectUrl: prepared.objectUrl,
          file,
          duration: prepared.duration,
        };
        newlyAdded.push(track);
        if (track.duration <= 0) {
          this.probeDuration(track);
        }
      }
    } finally {
      this.activeImports = Math.max(0, this.activeImports - 1);
    }

    if (newlyAdded.length > 0) {
      this.tracks = [...this.tracks, ...newlyAdded];
      if (skippedCount > 0) {
        this.error = `Added ${newlyAdded.length} track(s). ${skippedCount} unsupported file(s) were skipped.`;
      } else {
        this.error = null;
      }

      // Auto-select & start the first picked song if nothing is currently selected/playing
      if (!this.currentTrackId) {
        await this.selectAndPlayTrack(newlyAdded[0].id);
      } else {
        this.emit();
      }
    } else if (skippedCount > 0) {
      this.error = 'Some selected files were not supported audio formats.';
      this.emit();
    } else {
      this.emit();
    }

    return { addedCount: newlyAdded.length, skippedCount };
  }

  private probeDuration(track: MusicTrack): void {
    try {
      const probe = new Audio();
      probe.preload = 'metadata';
      probe.src = track.objectUrl;
      const cleanup = () => {
        probe.src = '';
      };
      probe.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(probe.duration) && probe.duration > 0) {
          this.tracks = this.tracks.map((t) =>
            t.id === track.id ? { ...t, duration: probe.duration } : t
          );
          if (this.currentTrackId === track.id && this.duration === 0) {
            this.duration = probe.duration;
          }
          this.emit();
        }
        cleanup();
      });
      probe.addEventListener('error', cleanup);
    } catch {
      // Ignore metadata probe errors
    }
  }

  public async selectAndPlayTrack(trackId: string): Promise<void> {
    const track = this.tracks.find((t) => t.id === trackId);
    if (!track) return;

    // Prevent restarting or duplicating if the exact same track is already active and playing
    if (this.currentTrackId === trackId && this.isPlaying) {
      return;
    }

    // If same track is loaded and paused, just resume it
    if (this.currentTrackId === trackId && this.audio.src) {
      await this.play();
      return;
    }

    this.playToken += 1;
    this.audio.pause();
    this.currentTrackId = track.id;
    this.currentTime = 0;
    this.duration = track.duration || 0;
    this.error = null;

    this.audio.src = track.objectUrl;
    this.audio.currentTime = 0;
    this.audio.volume = this.volume;
    this.emit();

    await this.safePlay(track.id);
  }

  public async play(): Promise<void> {
    if (this.tracks.length === 0) return;

    if (!this.currentTrackId) {
      await this.selectAndPlayTrack(this.tracks[0].id);
      return;
    }

    if (this.isPlaying && !this.audio.paused) {
      return;
    }

    const track = this.getCurrentTrack();
    if (!track) return;

    if (!this.audio.src) {
      this.audio.src = track.objectUrl;
    }

    await this.safePlay(track.id);
  }

  public pause(): void {
    this.playToken += 1;
    if (!this.audio.paused) {
      this.audio.pause();
    }
    this.isPlaying = false;
    this.emit();
  }

  public togglePlayPause(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      void this.play();
    }
  }

  public next(): void {
    if (this.tracks.length === 0) return;
    const currentIdx = this.tracks.findIndex((t) => t.id === this.currentTrackId);

    if (this.shuffle && this.tracks.length > 1) {
      const nextIdx = this.pickRandomIndex(currentIdx);
      this.forceSwitchTrack(this.tracks[nextIdx]);
      return;
    }

    const nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % this.tracks.length;
    this.forceSwitchTrack(this.tracks[nextIdx]);
  }

  public previous(): void {
    if (this.tracks.length === 0) return;
    if (this.audio.currentTime > 3) {
      this.seek(0);
      if (!this.isPlaying) {
        void this.play();
      }
      return;
    }

    const currentIdx = this.tracks.findIndex((t) => t.id === this.currentTrackId);
    const prevIdx =
      currentIdx <= 0 ? this.tracks.length - 1 : currentIdx - 1;
    this.forceSwitchTrack(this.tracks[prevIdx]);
  }

  private forceSwitchTrack(track: MusicTrack): void {
    this.playToken += 1;
    this.audio.pause();
    this.currentTrackId = track.id;
    this.currentTime = 0;
    this.duration = track.duration || 0;
    this.error = null;
    this.audio.src = track.objectUrl;
    this.audio.currentTime = 0;
    this.audio.volume = this.volume;
    this.emit();
    void this.safePlay(track.id);
  }

  public seek(seconds: number): void {
    if (!this.currentTrackId) return;
    const maxDur =
      Number.isFinite(this.audio.duration) && this.audio.duration > 0
        ? this.audio.duration
        : this.duration;
    const clamped = Math.max(0, Math.min(maxDur || 0, seconds));
    if (Number.isFinite(clamped)) {
      this.audio.currentTime = clamped;
      this.currentTime = clamped;
      this.emit();
    }
  }

  public setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.volume = clamped;
    this.audio.volume = clamped;
    savePrefs({
      volume: this.volume,
      repeatMode: this.repeatMode,
      shuffle: this.shuffle,
    });
    this.emit();
  }

  public cycleRepeatMode(): void {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    const idx = order.indexOf(this.repeatMode);
    this.repeatMode = order[(idx + 1) % order.length];
    savePrefs({
      volume: this.volume,
      repeatMode: this.repeatMode,
      shuffle: this.shuffle,
    });
    this.emit();
  }

  public toggleShuffle(): void {
    this.shuffle = !this.shuffle;
    savePrefs({
      volume: this.volume,
      repeatMode: this.repeatMode,
      shuffle: this.shuffle,
    });
    this.emit();
  }

  public removeTrack(trackId: string): void {
    const idx = this.tracks.findIndex((t) => t.id === trackId);
    if (idx < 0) return;

    const target = this.tracks[idx];
    const wasCurrent = this.currentTrackId === trackId;
    const wasPlaying = this.isPlaying;

    this.tracks = this.tracks.filter((t) => t.id !== trackId);
    try {
      URL.revokeObjectURL(target.objectUrl);
    } catch {
      // ignore
    }

    if (wasCurrent) {
      this.playToken += 1;
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
      this.isPlaying = false;
      this.currentTime = 0;
      this.duration = 0;

      if (this.tracks.length > 0) {
        const nextTrack = this.tracks[Math.min(idx, this.tracks.length - 1)];
        this.currentTrackId = nextTrack.id;
        this.duration = nextTrack.duration || 0;
        this.audio.src = nextTrack.objectUrl;
        if (wasPlaying) {
          this.emit();
          void this.safePlay(nextTrack.id);
          return;
        }
      } else {
        this.currentTrackId = null;
      }
    }

    this.emit();
  }

  public clearError(): void {
    if (this.error !== null) {
      this.error = null;
      this.emit();
    }
  }
}

export const musicPlayer = new MusicPlayerController();
