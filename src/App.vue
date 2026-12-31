<script setup lang="ts">
// App shell: header, routed page (now playing is one, /now),
// player dock/bar, track menu, dialog and toast, inside the .device size container the design CSS keys off.
import { ref, watch, watchEffect } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppDialog from "@/components/AppDialog.vue";
import AppHeader from "@/components/AppHeader.vue";
import PlayerBar from "@/components/PlayerBar.vue";
import ScrollThumb from "@/components/ScrollThumb.vue";
import TrackMenu from "@/components/TrackMenu.vue";
import { closeDialog, useDialog } from "@/stores/dialog";
import { usePlayer } from "@/stores/player";
import { useRadio } from "@/stores/radio";
import { useSession } from "@/stores/session";
import { useTheme } from "@/stores/theme";
import { useToast } from "@/stores/toast";
import { installKeyboardShortcuts } from "@/stores/keyboard";
import { useSettings } from "@/stores/settings";
import { closeTrackMenu, useTrackMenu } from "@/stores/trackMenu";

const { isLoggedIn } = useSession();
const { player, state, current } = usePlayer();
const radioActive = useRadio().active;
const { message, visible } = useToast();
const router = useRouter();
const route = useRoute();
const dialog = useDialog();
const theme = useTheme();
const trackMenu = useTrackMenu();
const { keyboardShortcuts } = useSettings();

// The playing song's LED (tactile.css) keys off html.is-playing: the music, not the radio.
watchEffect(() => document.documentElement.classList.toggle("is-playing", state.value.playing));

// The record's speed (0..1; ramps with the turntable setting) as --playback-speed, and
// html.is-spinning while it turns. The platters' spin animation follows it through its
// playback rate: changing animation-duration instead would make the record jump.
player.onSpeed((speed) => {
  const root = document.documentElement;
  root.style.setProperty("--playback-speed", String(speed));
  root.classList.toggle("is-spinning", speed > 0);
  if (speed === 0) return; // paused by html:not(.is-spinning); keep the last rate
  for (const a of document.getAnimations()) {
    if (a instanceof CSSAnimation && a.animationName === "spin") a.updatePlaybackRate(speed);
  }
});

// Logged out (button, or the server rejected our credentials): back to the login page.
watch(isLoggedIn, (on) => {
  if (!on) void router.replace({ name: "login" });
});

// Overlays close on navigation.
router.afterEach(() => {
  closeDialog();
  closeTrackMenu();
});

// Scroll restoration. Pages scroll inside <main>, not the window, so the router's
// scrollBehavior doesn't apply: save positions per path, restore them on back/forward
// (waiting for async content to be tall enough), otherwise start at the top.
const scroller = ref<HTMLElement>();
const positions = new Map<string, number>();
let popped = false;
window.addEventListener("popstate", () => (popped = true));
router.beforeEach((_to, from) => {
  if (scroller.value) positions.set(from.fullPath, scroller.value.scrollTop);
});
router.afterEach((to, from) => {
  const restore = popped ? (positions.get(to.fullPath) ?? 0) : 0;
  popped = false;
  // Query-only changes (library filters, search typing) keep the scroll position.
  if (to.path === from.path && !restore) return;
  const el = scroller.value;
  if (!el) return;
  const until = performance.now() + 1500;
  const apply = () => {
    if (el.scrollHeight - el.clientHeight >= restore || performance.now() > until) {
      el.scrollTop = restore;
    } else requestAnimationFrame(apply);
  };
  requestAnimationFrame(apply);
});

// Each hover draws the keys' and pills' outline from a different point (tactile.css).
document.addEventListener("pointerover", (e) => {
  const el = (e.target as Element).closest<HTMLElement>(".tile, .pill");
  if (!el || el.contains(e.relatedTarget as Node | null)) return; // moved within it
  el.style.setProperty("--start", `${Math.round(Math.random() * 360)}deg`);
});

// Escape closes the dialog or track menu; playback keys work while neither is open.
installKeyboardShortcuts({
  active: () =>
    keyboardShortcuts.value &&
    isLoggedIn.value &&
    route.name !== "login" &&
    !dialog.state.value &&
    !trackMenu.state.value,
});
</script>

<template>
  <svg class="grain-defs" aria-hidden="true">
    <defs>
      <filter id="film-grain" x="0%" y="0%" width="100%" height="100%">
        <feTurbulence
          type="fractalNoise"
          :baseFrequency="theme.grainSize"
          numOctaves="3"
          stitchTiles="stitch"
        />
        <feColorMatrix type="saturate" values="0" />
      </filter>
    </defs>
  </svg>
  <div class="film-grain" aria-hidden="true"></div>

  <div class="device" :class="{ 'has-player': radioActive || (current && route.name !== 'now') }">
    <main ref="scroller" class="scroll">
      <ScrollThumb />
      <AppHeader v-if="isLoggedIn && route.name !== 'login'" />
      <RouterView />
    </main>
    <PlayerBar v-if="isLoggedIn && route.name !== 'login'" />
    <TrackMenu />
    <AppDialog />
    <div class="toast" :class="{ 'is-on': visible }" role="status" aria-live="polite">
      {{ message }}
    </div>
  </div>
</template>
