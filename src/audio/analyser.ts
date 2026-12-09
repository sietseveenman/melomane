// Taps the playing <audio> for the now-playing scope without rerouting its sound: a
// captureStream() copy feeds an AnalyserNode that leads nowhere. Routing the element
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

export function tapAudio(audio: HTMLMediaElement, fftSize = 2048): AudioTap | undefined {
  const el = audio as Capturable;
  if (typeof el.captureStream !== "function" || typeof AudioContext === "undefined") return;
  let stream: MediaStream;
  try {
    stream = el.captureStream();
  } catch {
    return;
  }
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = fftSize;
  analyser.smoothingTimeConstant = 0.75;
  const freq = new Uint8Array(analyser.frequencyBinCount);
  const time = new Uint8Array(fftSize);

  // A new src ends the captured track and adds another: follow the live one.
  let source: MediaStreamAudioSourceNode | undefined;
  let trackId = "";
  function follow() {
    const track = stream
      .getAudioTracks()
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
      for (const t of stream.getTracks()) t.stop();
      void ctx.close().catch(() => {});
    },
  };
}
