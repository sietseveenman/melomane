<script setup lang="ts">
// Settings: device settings (playback, quality, a link to the equaliser), theme; at the bottom the
// account (who's logged in, log out), downloads and server info.
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import Cover from "@/components/Cover.vue";
import Icon from "@/components/Icon.vue";
import Knob from "@/components/Knob.vue";
import Scope from "@/components/now/Scope.vue";
import Slider from "@/components/Slider.vue";
import StopSwitch from "@/components/StopSwitch.vue";
import { feedback } from "@/feedback";
import { SOUND_LEVEL_NAMES } from "@/feedback/levels";
import { formatBytes } from "@/format";
import type { Pin } from "@/offline";
import { confirmAction } from "@/stores/dialog";
import { syncCatalog, useCatalog } from "@/stores/catalog";
import { unpin, useDownloads } from "@/stores/downloads";
import { knowsConnection, useNetwork } from "@/stores/network";
import { useApi } from "@/composables/useApi";
import { useSession } from "@/stores/session";
import { QUALITIES, type Quality } from "@/audio";
import { eqPreset } from "@/audio/equaliser";
import { REPLAY_GAIN_MODES } from "@/audio/replaygain";
import { HAPTIC_LEVELS, hapticsSupported } from "@/feedback/haptics";
import { SHORTCUTS } from "@/keyboard/keymap";
import { useSettings } from "@/stores/settings";
import { resetTheme, setTheme, useTheme } from "@/stores/theme";
import { release } from "@/release";
import { toast } from "@/stores/toast";
import {
  ACCENTS,
  fromKnob,
  GRAIN_BLENDS,
  KNOBS,
  SWATCHES,
  TONES,
  toKnob,
  type NumberKey,
} from "@/theme/theme";

const { session, client, logout } = useSession();
const {
  turntable,
  uiSounds,
  streamQuality,
  cellularQuality,
  downloadQuality,
  equaliser,
  replayGain,
  haptics,
  keepPlaying,
  keyboardShortcuts,
} = useSettings();

const downloads = useDownloads();
const { catalog, syncing, lastError: syncError } = useCatalog();
const { online, cellular } = useNetwork();
/** "12 albums · synced 5 min ago". */
const libraryStatus = computed(() => {
  const c = catalog.value;
  if (!c.syncedAt) return syncing.value ? "Syncing for the first time…" : "Not synced yet";
  const min = Math.round((Date.now() - c.syncedAt) / 60_000);
  const ago = min < 1 ? "just now" : min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`;
  const albums = `${c.albums.length} ${c.albums.length === 1 ? "album" : "albums"}`;
  return `${albums} · ${syncing.value ? "syncing…" : `synced ${ago}`}`;
});
const storedBytes = computed(() =>
  [...downloads.stored.value.values()].reduce((n, s) => n + s.size, 0),
);
const activePercent = computed(() => {
  const a = downloads.active.value;
  return a?.total ? Math.min(99, Math.round((a.received / a.total) * 100)) : 0;
});
const kindLabel = {
  song: "Song",
  album: "Album",
  playlist: "Playlist",
} as const;
function pinSub(p: Pin) {
  const { done, total } = downloads.progress(p);
  const count =
    done < total ? `${done} of ${total} songs` : `${total} ${total === 1 ? "song" : "songs"}`;
  return `${kindLabel[p.kind]} · ${count}`;
}
/** Albums and playlists open their page; a single song opens its album. */
function pinLink(p: Pin) {
  if (p.kind !== "song") return `/${p.kind}/${p.id}`;
  const album = p.songs[0]?.albumId;
  return album ? `/album/${album}` : "/";
}
async function removePin(p: Pin) {
  const ok = await confirmAction({
    title: "Remove download",
    text: `Remove “${p.name}” from this device? Songs that are also in another download stay.`,
    confirm: "Remove",
  });
  if (ok) await unpin(p.kind, p.id);
}

/** "· in use now" after the stream setting for the connection we're on. */
const inUse = (onCellular: boolean) => (cellular.value === onCellular ? " In use now." : "");
// Where the browser tells Wi-Fi from mobile data (Chrome on Android), one stream quality for
// each; elsewhere just the one.
const qualitySettings = computed(() => [
  ...(knowsConnection
    ? [
        {
          label: "Stream on Wi-Fi",
          hint: `Applies from the next song.${inUse(false)}`,
          model: streamQuality,
        },
        {
          label: "Stream on mobile data",
          hint: `Lower saves data. Applies from the next song.${inUse(true)}`,
          model: cellularQuality,
        },
      ]
    : [
        {
          label: "Stream quality",
          hint: "Lower saves mobile data. Applies from the next song.",
          model: streamQuality,
        },
      ]),
  {
    label: "Download quality",
    hint: "For songs stored on this device.",
    model: downloadQuality,
  },
]);
/** Short labels so four fit on a phone: "Original", then Opus bitrates. */
const shortLabel = (q: Quality) => (q === "original" ? "Original" : q.split("-")[1]!);
const qualityOptions = QUALITIES.map((q) => ({
  value: q.value,
  label: shortLabel(q.value),
  ariaLabel: q.label,
}));
// Picking a level clicks at it (StopSwitch), so you hear how loud it is.
const soundOptions = SOUND_LEVEL_NAMES.map((l) => ({ value: l, label: l }));
const replayGainOptions = REPLAY_GAIN_MODES.map((m) => ({
  value: m,
  label: m,
}));
const hapticOptions = HAPTIC_LEVELS.map((l) => ({ value: l, label: l }));
const canBuzz = hapticsSupported();
const router = useRouter();

// ---- equaliser (its own page; this row links there) ----
const eqSummary = computed(() => {
  if (!equaliser.value.on) return "Off";
  return `${eqPreset(equaliser.value.gains) ?? "Custom"} · on`;
});

// ---- theme ----
const theme = useTheme();
const tones = Object.keys(TONES) as (keyof typeof TONES)[];
const accents = Object.keys(ACCENTS) as (keyof typeof ACCENTS)[];
const pots = Object.keys(KNOBS) as (keyof typeof KNOBS)[];
/** The preview module's pot: turnable, but it sets nothing. */
const potPreview = ref(0.62);
/** The preview module's other controls: they move, but set nothing either. */
const PREVIEW_SEG = ["Bars", "Wave", "Meter"];
const previewSeg = ref("Bars");
const previewSlider = ref(0.4);
const previewSwitch = ref(true);
const previewAlt = ref(true);
const PREVIEW_STOPS = ["off", "low", "high"].map((v) => ({
  value: v,
  label: v,
}));
const previewStop = ref("low");
/** v-model for a theme knob: 0..1 in, the key's range out. */
const knob = (key: NumberKey) =>
  computed({
    get: () => toKnob(key, theme.value[key]),
    set: (k: number) => setTheme({ [key]: fromKnob(key, k) }),
  });
const knobs = {
  relief: knob("relief"),
  radius: knob("radius"),
  grain: knob("grain"),
  grainSize: knob("grainSize"),
};
const times = (v: number) => `×${v.toFixed(2)}`;
const percent = (v: number) => `${Math.round(v * 100)}%`;
const texture = (v: number) => (v < 0.6 ? "Coarse" : v < 1.1 ? "Medium" : "Fine");
function factory() {
  resetTheme();
  toast("THEME // FACTORY");
}

const server = useApi(
  () => "server",
  async (c, signal) => {
    const [info, extensions] = await Promise.all([
      c.ping({ signal }),
      c.getOpenSubsonicExtensions({ signal }),
    ]);
    return { ...info, extensions };
  },
);

async function signOut() {
  logout();
  await router.replace({ name: "login" });
}
</script>

<template>
  <div class="page">
    <div>
      <div class="micro">This device</div>
      <h1 class="title-xl">Settings</h1>
    </div>

    <!-- Playback and keyboard side by side on wide screens. -->
    <div class="pair">
      <div class="module">
        <span class="micro ink">Playback</span>
        <label class="check">
          <span>
            <b>Turntable</b>
            <span class="micro xs">Play and pause spin up and down like a record player</span>
          </span>
          <input
            v-model="turntable"
            type="checkbox"
            role="switch"
            class="switch"
            :class="{ 'is-on': turntable }"
            @change="feedback.toggle(turntable)"
          />
        </label>
        <label class="check">
          <span>
            <b>Keep playing</b>
            <span class="micro xs">Add similar songs when the queue runs out</span>
          </span>
          <input
            v-model="keepPlaying"
            type="checkbox"
            role="switch"
            class="switch"
            :class="{ 'is-on': keepPlaying }"
            @change="feedback.toggle(keepPlaying)"
          />
        </label>
        <div class="choice">
          <span>
            <b>UI sounds</b>
            <span class="micro xs">Knobs and switches click when you use them.</span>
          </span>
          <StopSwitch
            v-model="uiSounds"
            label="UI sounds"
            :options="soundOptions"
            :on="uiSounds !== 'off'"
          />
        </div>
        <div class="choice">
          <span>
            <b>Haptics</b>
            <span class="micro xs">
              {{
                canBuzz
                  ? "Knobs, switches and buttons pulse when you use them."
                  : "This device can't vibrate."
              }}
            </span>
          </span>
          <StopSwitch
            v-model="haptics"
            label="Haptics"
            :options="hapticOptions"
            :on="canBuzz && haptics !== 'off'"
          />
        </div>
        <div class="choice">
          <span>
            <b>Volume levelling</b>
            <span class="micro xs">
              ReplayGain from your server: Track evens out every song, Album keeps an album's own
              quiet and loud parts. Only turns songs down.
            </span>
          </span>
          <StopSwitch
            v-model="replayGain"
            label="Volume levelling"
            :options="replayGainOptions"
            :on="replayGain !== 'off'"
          />
        </div>
        <div v-for="s in qualitySettings" :key="s.label" class="choice">
          <span>
            <b>{{ s.label }}</b>
            <span class="micro xs">{{ s.hint }} Opus, kbps.</span>
          </span>
          <StopSwitch v-model="s.model.value" :label="s.label" :options="qualityOptions" />
        </div>
        <div class="choice">
          <span>
            <b>Equaliser</b>
            <span class="micro xs">{{ eqSummary }} · balance and mono</span>
          </span>
          <RouterLink to="/equaliser" class="pill sm eq-open">
            <span class="led" :class="{ on: equaliser.on }"></span>
            <Icon name="eq" :size="14" />
            Open
          </RouterLink>
        </div>
      </div>

      <div class="module keyboard">
        <span class="micro ink">Keyboard</span>
        <label class="check">
          <span>
            <b>Keyboard shortcuts</b>
            <span class="micro xs">Control playback from a keyboard, on any page</span>
          </span>
          <input
            v-model="keyboardShortcuts"
            type="checkbox"
            role="switch"
            class="switch"
            :class="{ 'is-on': keyboardShortcuts }"
            @change="feedback.toggle(keyboardShortcuts)"
          />
        </label>
        <dl class="facts shortcuts" :class="{ off: !keyboardShortcuts }">
          <template v-for="s in SHORTCUTS" :key="s.does">
            <dt>
              <kbd v-for="k in s.keys" :key="k">{{ k }}</kbd>
            </dt>
            <dd class="micro">{{ s.does }}</dd>
          </template>
        </dl>
      </div>
    </div>

    <section class="theme" aria-labelledby="theme-title">
      <div class="theme-head">
        <div class="">
          <div id="theme-title" class="micro ink">Theme</div>
          <div class="micro xs">These setting are stored on this device</div>
        </div>
        <button class="pill sm" @click="factory">Reset Theme</button>
      </div>
      <div class="theme-grid">
        <div class="module">
          <div class="mod-head">
            <span class="micro">01 // Chassis</span
            ><span class="micro">Tone · relief · corners</span>
          </div>
          <div class="swatches" role="radiogroup" aria-label="Chassis tone">
            <button
              v-for="t in tones"
              :key="t"
              role="radio"
              class="tile swatch"
              :class="{ 'is-on': theme.tone === t }"
              :aria-checked="theme.tone === t"
              @click="setTheme({ tone: t })"
            >
              <span class="chip" :style="{ background: SWATCHES.tone[t] }"></span>
              <span class="micro">{{ t }}</span>
            </button>
          </div>
          <div class="knob-row">
            <div class="well knob-unit">
              <span class="micro">Relief</span>
              <Knob v-model="knobs.relief.value" label="Relief" />
              <span class="val">{{ times(theme.relief) }}</span>
            </div>
            <div class="well knob-unit">
              <span class="micro">Corners</span>
              <Knob v-model="knobs.radius.value" label="Corners" />
              <span class="val">{{ times(theme.radius) }}</span>
            </div>
          </div>
        </div>

        <div class="module">
          <div class="mod-head">
            <span class="micro">02 // Hero accent</span
            ><span class="micro">Keys · sliders · LEDs</span>
          </div>
          <div class="swatches four" role="radiogroup" aria-label="Hero accent">
            <button
              v-for="a in accents"
              :key="a"
              role="radio"
              class="tile swatch"
              :class="{ 'is-on': theme.accent === a }"
              :aria-checked="theme.accent === a"
              @click="setTheme({ accent: a })"
            >
              <span class="chip" :style="{ background: SWATCHES.accent[a] }"></span>
              <span class="micro">{{ a }}</span>
            </button>
          </div>
        </div>

        <div class="module">
          <div class="mod-head">
            <span class="micro">03 // Second accent</span
            ><span class="micro">Favorites · fills · covers</span>
          </div>
          <div class="swatches four" role="radiogroup" aria-label="Second accent">
            <button
              v-for="a in accents"
              :key="a"
              role="radio"
              class="tile swatch"
              :class="{ 'is-on': theme.second === a }"
              :aria-checked="theme.second === a"
              @click="setTheme({ second: a })"
            >
              <span class="chip" :style="{ background: SWATCHES.accent[a] }"></span>
              <span class="micro">{{ a }}</span>
            </button>
          </div>
        </div>

        <div class="module">
          <div class="mod-head">
            <span class="micro">04 // Film grain</span><span class="micro">Whole app</span>
          </div>
          <div class="knob-row">
            <div class="well knob-unit">
              <span class="micro">Amount</span>
              <Knob v-model="knobs.grain.value" label="Grain amount" />
              <span class="val">{{ percent(theme.grain) }}</span>
            </div>
            <div class="well knob-unit">
              <span class="micro">Texture</span>
              <Knob v-model="knobs.grainSize.value" label="Grain texture" />
              <span class="val"
                >{{ texture(theme.grainSize) }} {{ theme.grainSize.toFixed(2) }}</span
              >
            </div>
          </div>
          <div>
            <div class="micro blend-label">Blend</div>
            <div
              class="seg blend"
              role="radiogroup"
              aria-label="Grain blend"
              :style="{ '--i': GRAIN_BLENDS.indexOf(theme.grainBlend) }"
            >
              <i class="puck"></i>
              <button
                v-for="b in GRAIN_BLENDS"
                :key="b"
                role="radio"
                :aria-checked="theme.grainBlend === b"
                :class="{ 'is-on': theme.grainBlend === b }"
                @click="setTheme({ grainBlend: b })"
              >
                {{ b === "soft-light" ? "soft" : b }}
              </button>
            </div>
          </div>
        </div>

        <div class="module">
          <div class="mod-head">
            <span class="micro">05 // Knobs</span><span class="micro">Pot · cap · pointer</span>
          </div>
          <div class="swatches four" role="radiogroup" aria-label="Knob colour">
            <button
              v-for="k in pots"
              :key="k"
              role="radio"
              class="tile swatch"
              :class="{ 'is-on': theme.knob === k }"
              :aria-checked="theme.knob === k"
              @click="setTheme({ knob: k })"
            >
              <span class="chip" :style="{ background: SWATCHES.knob[k] }"></span>
              <span class="micro">{{ k }}</span>
            </button>
          </div>
        </div>

        <div class="module">
          <div class="mod-head">
            <span class="micro">06 // Preview</span
            ><span class="micro">Display · keys · fills</span>
          </div>
          <Scope demo minimal class="preview-scope" />
          <div class="preview-keys">
            <button class="tile">
              <span class="disc"><Icon name="prev" :size="17" /></span
              ><span class="micro">Prev</span>
            </button>
            <button class="tile hero">
              <span class="disc"><Icon name="play" :size="20" /></span
              ><span class="micro">Play</span>
            </button>
            <button class="tile">
              <span class="disc"><Icon name="next" :size="17" /></span
              ><span class="micro">Next</span>
            </button>
            <div class="preview-knob">
              <Knob v-model="potPreview" label="Knob preview" />
            </div>
          </div>
          <div class="chips">
            <button class="pill sm" @click="toast('TOAST // PREVIEW')">Toast</button>
            <button class="pill sm hero">Hero</button>
            <button class="pill sm second">Second</button>
            <button class="pill sm is-on">Pressed</button>
            <button class="pill sm mono">Mono</button>
            <button class="pill sm" disabled>Disabled</button>
          </div>
          <div
            class="seg preview-seg"
            role="radiogroup"
            aria-label="Segmented preview"
            :style="{ '--i': PREVIEW_SEG.indexOf(previewSeg) }"
          >
            <i class="puck"></i>
            <button
              v-for="o in PREVIEW_SEG"
              :key="o"
              role="radio"
              :aria-checked="previewSeg === o"
              :class="{ 'is-on': previewSeg === o }"
              @click="previewSeg = o"
            >
              {{ o }}
            </button>
          </div>
          <div class="well preview-slider">
            <Slider
              label="Slider preview"
              :value="previewSlider"
              @input="previewSlider = $event"
              @change="previewSlider = $event"
            />
          </div>
          <div class="well preview" aria-hidden="true">
            <span class="led" :class="{ on: previewSwitch }"></span>
            <div class="preview-toggles">
              <input
                v-model="previewSwitch"
                type="checkbox"
                role="switch"
                class="switch"
                :class="{ 'is-on': previewSwitch }"
                aria-label="Switch preview"
                @change="feedback.toggle(previewSwitch)"
              />
              <input
                v-model="previewAlt"
                type="checkbox"
                role="switch"
                class="switch alt"
                :class="{ 'is-on': previewAlt }"
                aria-label="Second accent switch preview"
                @change="feedback.toggle(previewAlt)"
              />
              <StopSwitch
                v-model="previewStop"
                label="Multistep switch preview"
                bare
                :options="PREVIEW_STOPS"
                :on="previewStop !== 'off'"
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="module account" aria-labelledby="account-title">
      <div v-if="session" class="sub">
        <span id="account-title" class="micro ink">Account</span>
        <dl class="facts">
          <dt class="micro">User</dt>
          <dd>{{ session.credentials.username }}</dd>
          <dt class="micro">Mode</dt>
          <dd>
            {{
              session.personal ? "Personal — stays logged in" : "Public — logged out when closed"
            }}
          </dd>
          <dt class="micro">Client</dt>
          <dd>
            <code>{{ client?.clientName }}</code>
          </dd>
        </dl>
        <button class="pill" @click="signOut">Log out</button>
      </div>

      <div v-if="session" class="sub">
        <span class="micro ink">Downloads</span>
        <p v-if="!session.personal" class="micro">
          Downloads are off on public devices: music only streams here.
        </p>
        <p v-else-if="!downloads.enabled.value" class="micro">
          This browser can't store music (private browsing?).
        </p>
        <template v-else>
          <dl class="facts">
            <dt class="micro">Library</dt>
            <dd>
              {{ libraryStatus }}
              <span v-if="syncError" class="micro xs hot"> · last sync failed</span>
              <button class="pill sm sync" :disabled="syncing || !online" @click="syncCatalog()">
                Sync now
              </button>
            </dd>
            <dt class="micro">Stored</dt>
            <dd>
              {{ downloads.stored.value.size }}
              {{ downloads.stored.value.size === 1 ? "song" : "songs" }} ·
              {{ formatBytes(storedBytes) }}
            </dd>
            <template v-if="downloads.usage.value?.quota">
              <dt class="micro">Device</dt>
              <dd>
                {{ formatBytes(downloads.usage.value.used) }} used of
                {{ formatBytes(downloads.usage.value.quota) }} available to melomane
                <span v-if="!downloads.usage.value.persisted" class="micro xs">
                  · the browser may clear it when space runs low
                </span>
              </dd>
            </template>
            <template v-if="downloads.active.value">
              <dt class="micro">Now</dt>
              <dd class="ellipsis">{{ downloads.active.value.title }} · {{ activePercent }}%</dd>
            </template>
          </dl>
          <p v-if="!downloads.pins.value.length" class="micro">
            Nothing downloaded yet. Use Download on an album or playlist, or in a song's menu.
          </p>
          <ul v-else class="pins">
            <li v-for="p in downloads.pins.value" :key="`${p.kind}:${p.id}`">
              <RouterLink class="pin" :to="pinLink(p)">
                <Cover :id="p.coverArt" :size="80" />
                <span class="t">
                  <b class="ellipsis">{{ p.name }}</b>
                  <span class="micro xs">{{ pinSub(p) }}</span>
                </span>
              </RouterLink>
              <button class="more" :aria-label="`Remove download: ${p.name}`" @click="removePin(p)">
                <Icon name="close" :size="14" />
              </button>
            </li>
          </ul>
        </template>
      </div>

      <div class="sub">
        <span class="micro ink">Server</span>
        <p v-if="server.error.value" class="micro hot">
          {{ server.error.value }}
        </p>
        <dl v-else class="facts">
          <dt v-if="session" class="micro">Address</dt>
          <dd v-if="session">{{ session.serverUrl || "this origin" }}</dd>
          <template v-if="server.data.value">
            <dt class="micro">Software</dt>
            <dd>
              {{ server.data.value.type ?? "subsonic" }}
              {{ server.data.value.serverVersion }}
            </dd>
            <dt class="micro">API</dt>
            <dd>
              {{ server.data.value.version }}
              {{ server.data.value.openSubsonic ? "· OpenSubsonic" : "" }}
            </dd>
            <template v-if="server.data.value.extensions.length">
              <dt class="micro">Extensions</dt>
              <dd>
                {{ server.data.value.extensions.map((e) => e.name).join(", ") }}
              </dd>
            </template>
          </template>
        </dl>
      </div>

      <div class="sub">
        <span class="micro ink">App</span>
        <dl class="facts">
          <dt class="micro">Release</dt>
          <dd>{{ release }}</dd>
          <dt class="micro">Source</dt>
          <dd>
            <a href="https://github.com/sietseveenman/melomane" target="_blank" rel="noopener">
              github.com/sietseveenman/melomane
            </a>
          </dd>
        </dl>
      </div>
    </section>
  </div>
</template>

<style scoped>
.module {
  max-width: 560px;
}
/* Account, downloads, server and app share one module, split by rules. */
.account {
  gap: 18px;
}
.sub {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sub + .sub {
  border-top: 1px solid var(--rule);
  padding-top: 18px;
}
.facts {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 8px 16px;
  margin: 0;
  align-items: baseline;
}
.facts dd {
  margin: 0;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.facts a {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.module .pill {
  align-self: start;
}
.check {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  cursor: pointer;
}
.check b {
  display: block;
  font-size: 13px;
}
.sync {
  margin-left: 8px;
}
.pins {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pins li {
  display: flex;
  align-items: center;
  gap: 8px;
}
.pin {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
}
.pin .cover {
  width: 40px;
  border-radius: 6px;
}
.pin .t {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.pin b {
  font-size: 13px;
}
.more {
  border: 0;
  background: none;
  padding: 8px;
  color: var(--muted);
  cursor: pointer;
}
/* Settings with a stop switch: the label left, the switch at the right, like .check. */
.choice {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.choice > span {
  min-width: 0;
}
.choice b {
  display: block;
  font-size: 13px;
}
.choice .stop-switch {
  flex: none;
}
.check .switch {
  appearance: none;
  margin: 0;
}
.check .switch:focus-visible {
  outline: 2px solid var(--hero);
  outline-offset: 2px;
}
/* Playback and keyboard: stacked, then two columns of a module's width each. */
.pair {
  display: grid;
  grid-template-columns: minmax(0, 560px);
  gap: 18px;
  align-items: start;
}
@container dev (min-width: 900px) {
  .pair {
    grid-template-columns: repeat(2, minmax(0, 560px));
  }
}
/* Touch-only devices (phones, tablets without a trackpad) have no keyboard to speak of: no
   shortcuts module. The shortcuts stay on, so a paired keyboard still works. */
@media not (any-pointer: fine) {
  .keyboard {
    display: none;
  }
}
/* The keyboard shortcuts: keycaps left, what they do right. Faded while off. */
.shortcuts {
  align-items: center;
  transition: opacity 0.2s ease;
}
.shortcuts.off {
  opacity: 0.45;
}
.shortcuts dt {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.shortcuts dd {
  font-size: 12px;
}
kbd {
  min-width: 24px;
  padding: 3px 7px;
  border: 1px solid var(--edge);
  border-radius: 6px;
  background: linear-gradient(155deg, var(--tile-a), var(--tile-b));
  box-shadow: var(--raise-sm);
  font-family: var(--font-mono);
  font-size: 11px;
  text-align: center;
  color: var(--charcoal);
}
/* The button that opens the equaliser page; its LED shows whether the EQ is on. */
.choice .eq-open {
  flex: none;
  align-self: center;
  gap: 6px;
  text-decoration: none;
}
/* ---- theme ---- */
.theme {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.theme-head,
.mod-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 1em;
}
.theme-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
}
.theme-grid .module {
  max-width: none;
}
@container dev (min-width: 640px) {
  .theme-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container dev (min-width: 1150px) {
  .theme-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.swatches {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}
.swatches.four {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.swatch {
  padding: 8px 4px;
  gap: 6px;
}
.swatch .chip {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.6);
  box-shadow:
    inset 0 -3px 6px rgba(0, 0, 0, 0.12),
    0 2px 4px rgba(0, 0, 0, 0.15);
}
.swatch .micro {
  font-size: 9px;
}
.knob-unit.center {
  justify-content: center;
}
.preview {
  padding: 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.preview .led {
  margin-inline: 5px;
}
/* Preview controls: they work, but change nothing. */
.preview-keys {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-block: 6px;
}
.preview-keys .tile {
  padding: 10px 4px;
  gap: 6px;
}
.preview-knob {
  display: flex;
  align-items: center;
  justify-content: center;
}
.preview-toggles {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.preview-toggles .switch {
  appearance: none;
  margin: 0;
  cursor: pointer;
}
.preview-toggles .switch:focus-visible {
  outline: 2px solid var(--hero);
  outline-offset: 2px;
}
.preview-seg .puck {
  left: calc(4px + var(--i) * (100% - 8px) / 3);
  width: calc((100% - 8px) / 3);
}
.preview-slider {
  padding: 14px 18px;
}
/* The display, just the screen: shorter than on the equaliser page. */
.preview-scope :deep(.screen) {
  height: 140px;
}
/* The fill gradient: second accent into hero. */
.preview .fill-preview {
  flex: 1;
  min-width: 60px;
  height: 8px;
}
.blend-label {
  margin-bottom: 8px;
}
.blend > button {
  padding: 8px 6px;
}
.blend .puck {
  left: calc(4px + var(--i) * (100% - 8px) / 4);
  width: calc((100% - 8px) / 4);
}
</style>
