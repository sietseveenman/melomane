// Taps the playing <audio> for the now-playing scope without rerouting its sound: a
// captureStream() copy feeds an AnalyserNode that leads nowhere. The player swaps between
// two elements at track changes (src/audio/player.ts), so the tap follows whichever one
// is playing. Routing the element
// itself through Web Audio (createMediaElementSource) is permanent and ties playback to
// an AudioContext, which mobile browsers suspend in the background. Browsers without
// captureStream (Safari) get no tap; the scope then simulates a signal.
//
// A cross-origin stream only shows up in the tap when the element loads it in CORS mode
// (src/stores/player.ts sets crossOrigin); otherwise the copy is silent.

type Capturable = HTMLMediaElement & { captureStream?: () => MediaStream };

export interface AudioTap {
  /** Spectrum, fftSize / 2 bins of 0..255 (-100..-30 dB). */
  readonly freq: Uint8Array<ArrayBuffer>;
  /** Waveform, fftSize samples of 0..255 (128 = silence). */
  readonly time: Uint8Array<ArrayBuffer>;
  readonly sampleRate: number;
  /** Fills freq and time with the latest audio; false when nothing came through. */
  read(): boolean;
  close(): void;
}

/** Whether this browser can tap playing audio; Safari can't. */
export const canTap = () =>
  typeof AudioContext !== "undefined" &&
  typeof HTMLMediaElement !== "undefined" &&
  "captureStream" in HTMLMediaElement.prototype;

/**
 * Each element's capture, shared by its taps. Chrome gives an element one capture at a time: a
 * second one takes over from the first, and stopping either silences both. So taps that
 * overlap (a page's visualizer closing while the player bar's opens) have to use the same one.
 */
const captures = new Map<HTMLMediaElement, { stream: MediaStream; taps: number }>();

function capture(el: HTMLMediaElement): MediaStream | undefined {
  let c = captures.get(el);
  if (!c) {
    try {
      c = { stream: (el as Capturable).captureStream!(), taps: 0 };
    } catch {
      return;
    }
    captures.set(el, c);
  }
  c.taps++;
  return c.stream;
}

function release(el: HTMLMediaElement) {
  const c = captures.get(el);
  if (!c || --c.taps > 0) return;
  captures.delete(el);
  for (const t of c.stream.getTracks()) t.stop();
}

export function tapAudio(playing: () => HTMLMediaElement, fftSize = 2048): AudioTap | undefined {
  if (
    typeof (playing() as Capturable).captureStream !== "function" ||
    typeof AudioContext === "undefined"
  )
    return;
  /** The captures this tap uses, one per element, from when it first plays while tapped. */
  const streams = new Map<HTMLMediaElement, MediaStream | undefined>();
  function streamOf(el: HTMLMediaElement) {
    if (!streams.has(el)) streams.set(el, capture(el));
    return streams.get(el);
  }
  if (!streamOf(playing())) return;

  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = fftSize;
  analyser.smoothingTimeConstant = 0.75;
  const freq = new Uint8Array(analyser.frequencyBinCount);
  const time = new Uint8Array(fftSize);

  // A new src ends the captured track and adds another; a swap moves to the other
  // element's capture: follow the live one.
  let source: MediaStreamAudioSourceNode | undefined;
  let trackId = "";
  function follow() {
    const track = streamOf(playing())
      ?.getAudioTracks()
      .filter((t) => t.readyState === "live")
      .at(-1);
    if (!track || track.id === trackId) return;
    source?.disconnect();
    source = ctx.createMediaStreamSource(new MediaStream([track]));
    source.connect(analyser);
    trackId = track.id;
  }

  return {
    freq,
    time,
    sampleRate: ctx.sampleRate,
    read() {
      // Created outside a user gesture the context starts suspended; resume when allowed.
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      follow();
      analyser.getByteFrequencyData(freq);
      analyser.getByteTimeDomainData(time);
      return freq.some((v) => v > 0);
    },
    close() {
      source?.disconnect();
      for (const [el, stream] of streams) if (stream) release(el);
      streams.clear();
      void ctx.close().catch(() => {});
    },
  };
}
