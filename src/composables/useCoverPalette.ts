// Jog-stage colors from a cover (src/color/palette.ts), as CSS variables for the stage:
// bind the result as a style. Reads a small copy of the cover through a canvas, so the
// cover must come with CORS headers (Navidrome sends them); otherwise the stage keeps
// its default yellow and orange. Results are cached per cover.

import { computed, shallowRef, watch, type StyleValue } from "vue";
import { type StagePalette, stagePalette } from "@/color/palette";
import { useSession } from "@/stores/session";

const SIZE = 64;
const cache = new Map<string, Promise<StagePalette | undefined>>();
const { client } = useSession();

async function extract(url: string): Promise<StagePalette | undefined> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return undefined;
  ctx.drawImage(img, 0, 0, 32, 32);
  return stagePalette(ctx.getImageData(0, 0, 32, 32).data);
}

function paletteFor(id: string): Promise<StagePalette | undefined> {
  let p = cache.get(id);
  if (!p) {
    const url = client.value?.coverArtUrl(id, SIZE);
    p = url ? extract(url).catch(() => undefined) : Promise.resolve(undefined);
    cache.set(id, p);
  }
  return p;
}

export function useCoverPalette(coverArt: () => string | undefined) {
  const palette = shallowRef<StagePalette>();
  watch(
    coverArt,
    (id, _, onCleanup) => {
      let stale = false;
      onCleanup(() => (stale = true));
      // Keep the previous colors until the new ones are known: they fade, not flash.
      if (!id) {
        palette.value = undefined;
        return;
      }
      void paletteFor(id).then((p) => {
        if (!stale) palette.value = p;
      });
    },
    { immediate: true },
  );
  return computed<StyleValue>(() => {
    const p = palette.value;
    if (!p) return {};
    return {
      "--stage-top": p.top,
      "--stage-top-end": p.topEnd,
      "--stage-bottom": p.bottom,
      "--stage-bottom-end": p.bottomEnd,
    };
  });
}
