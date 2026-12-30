<script setup lang="ts">
// Settings: device settings (playback, quality, a link to the equaliser), theme (ThemeSettings);
// at the bottom the account (who's logged in, log out), downloads (the songs are on /downloads)
// and server info.
import { computed } from "vue";
import { useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import ThemeSettings from "@/components/settings/ThemeSettings.vue";
import StopSwitch from "@/components/StopSwitch.vue";
import { feedback } from "@/feedback";
import { SOUND_LEVEL_NAMES } from "@/feedback/levels";
import { formatBytes } from "@/format";
import { syncCatalog, useCatalog } from "@/stores/catalog";
import { shuffleDownloads, useDownloaded } from "@/stores/downloaded";
import { useDownloads } from "@/stores/downloads";
import { knowsConnection, useNetwork } from "@/stores/network";
import { useApi } from "@/composables/useApi";
import { useSession } from "@/stores/session";
import { QUALITIES, type Quality } from "@/audio";
import { eqPreset } from "@/audio/equaliser";
import { REPLAY_GAIN_MODES } from "@/audio/replaygain";
import { HAPTIC_LEVELS, hapticsSupported } from "@/feedback/haptics";
import { SHORTCUTS } from "@/keyboard/keymap";
import { useSettings } from "@/stores/settings";
import { release } from "@/release";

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
const { songs: downloaded } = useDownloaded();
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
    <!-- Playback and keyboard side by side on wide screens. -->
    <div class="pair">
      <div class="module">
        <div class="plate-head"><span class="micro ink">Playback</span></div>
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
        <div v-if="canBuzz" class="choice">
          <span>
            <b>Haptics</b>
            <span class="micro xs">Knobs, switches and buttons pulse when you use them.</span>
          </span>
          <StopSwitch
            v-model="haptics"
            label="Haptics"
            :options="hapticOptions"
            :on="haptics !== 'off'"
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
            <Icon name="eq" :size="14" />
            Open
          </RouterLink>
        </div>
      </div>

      <div class="module keyboard">
        <div class="plate-head"><span class="micro ink">Keyboard</span></div>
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

    <ThemeSettings />

    <section class="module account" aria-labelledby="account-title">
      <div v-if="session" class="sub">
        <div class="plate-head"><span id="account-title" class="micro ink">Account</span></div>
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
                <span class="micro xs">
                  · includes songs, cached cover art, library data and the app itself
                </span>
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
          <div v-else class="chips">
            <RouterLink to="/downloads" class="pill sm">View all</RouterLink>
            <button class="pill sm" :disabled="!downloaded.length" @click="shuffleDownloads">
              <Icon name="shuffle" :size="14" /> Shuffle
            </button>
          </div>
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
  outline: 2px solid var(--hero-mark);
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
/* The button that opens the equaliser page. */
.choice .eq-open {
  flex: none;
  align-self: center;
  gap: 6px;
  text-decoration: none;
}
</style>
