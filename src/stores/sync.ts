// Cross-device playback. One queue per user on the server; the device that
// pressed play last owns it.
//
// - Open: the server queue is restored, paused.
// - Press play: this device becomes active and claims the queue (saves it), every time.
// - Active: saves on track change, pause and seek, every 20 s while playing (after
//   checking nobody else saved since: that check is the poll), and when hidden.
// - Another device saved: this one pauses, adopts that queue, and shows "Playing on X"
//   with Take over. A device that played offline yields the same way on reconnect.
// - Paused and shown again: a newer queue from another device is adopted quietly.
// - Radio: a station that starts playing claims the queue too, unchanged (src/sync/radio.ts),
//   and stops when another device saves. The other device only sees that this one took over,
//   not which station plays: the server's queue holds nothing but songs.

import { computed, shallowRef, watch } from "vue";
import { ApiError, type PlayQueue, parseClientName, type Song } from "@/api";
import { currentItem } from "@/queue";
import { fromServer, radioClaim, sameQueue, savedElsewhere, takenFromRadio, toSave } from "@/sync";
import { useNetwork } from "./network";
import { usePlayer } from "./player";
import { useRadio } from "./radio";
import { useSession } from "./session";
import { toast } from "./toast";

const SAVE_EVERY_MS = 20_000;
/** Group bursts (a seek drag, skipping several tracks) into one save. */
const SAVE_DEBOUNCE_MS = 1000;

const { client } = useSession();
const { player, state } = usePlayer();
const { online } = useNetwork();
const radio = useRadio();

/** This device pressed play last: it saves the queue and checks for takeovers. */
let active = false;
/**
 * The radio's claim on the queue, from the moment the user starts a station: "waiting" until
 * it's heard (a dead station shouldn't stop the other device), then "due" until the server
 * has it. Until then another device's save is older than our start, so it isn't a takeover.
 */
let claim: "none" | "waiting" | "due" = "none";
/** Set when another device took over playback. */
const elsewhere = shallowRef<{ label: string; changed: string }>();

const ours = () => client.value?.clientName ?? "";

/** Sync decisions in the console (dev builds); failures are always reported. */
const log = import.meta.env.DEV
  ? (...args: unknown[]) => console.debug("[sync]", ...args)
  : () => {};

function local() {
  const q = state.value.queue;
  return {
    tracks: q.items.map((i) => i.track),
    index: q.index,
    position: state.value.position,
  };
}

async function serverQueue(): Promise<PlayQueue | undefined> {
  return (await client.value?.getPlayQueue()) ?? undefined;
}

/** Load a server queue here, paused. */
function adopt(pq: PlayQueue) {
  const saved = fromServer<Song>(pq);
  if (!saved) return;
  if (state.value.queue.items.length && sameQueue(local(), saved)) return;
  player.restore(saved.tracks, saved.index, saved.position);
}

function yieldTo(pq: PlayQueue) {
  log("yield to", pq.changedBy, "saved", pq.changed);
  active = false;
  player.pause();
  radio.leave();
  adopt(pq);
  const label = parseClientName(pq.changedBy).label;
  elsewhere.value = { label, changed: pq.changed };
  toast(`Now playing on ${label}`, 3500);
}

// --- Saving ----------------------------------------------------------------------

let saving = false;
/** Asked to save while saving: once more after it, as a claim (no check) when one asked for that. */
let again: { check: boolean } | undefined;

/** The station that plays claims the queue: false when there's none to save. */
async function claimForRadio() {
  const pq = await serverQueue();
  if (claim !== "due") return false; // switched off meanwhile
  const how = radioClaim(pq, ours(), !!state.value.queue.items.length);
  log("radio claims the queue:", how, "· saved by", pq?.changedBy);
  if (pq && how === "adopt") adopt(pq);
  return how !== "nothing";
}

/**
 * Save the queue if this device is active. `check` first asks the server whether another
 * device saved since (then this one yields instead). A claim skips the check. With
 * `write: false` it only checks.
 */
async function save({ check = true, keepalive = false, write = true } = {}) {
  const c = client.value;
  if (!c || !online.value || claim === "waiting" || (!active && claim === "none")) return;
  if (saving) {
    again = { check: check && again?.check !== false };
    return;
  }
  saving = true;
  try {
    const claiming = claim === "due";
    if (claiming) {
      if (!(await claimForRadio())) {
        if (claim === "due") claimed();
        return;
      }
    } else if (check) {
      const pq = await serverQueue();
      log("check: server queue saved by", pq?.changedBy, "at", pq?.changed, "· we are", ours());
      if (claim !== "none") {
        again ??= { check: true }; // a station started meanwhile: its claim comes first
        return;
      }
      const taken = radio.on.value ? takenFromRadio : savedElsewhere;
      if (pq && taken(pq, ours())) {
        yieldTo(pq);
        return;
      }
      if (!write) return;
    }
    const { tracks, index, position } = local();
    const s = toSave(tracks, index, position);
    await c.savePlayQueue(s.ids, s.current, s.position, { keepalive });
    if (claiming && claim === "due") claimed();
    log(
      check && !claiming ? "saved" : "claimed",
      `${s.ids.length} tracks`,
      "current",
      s.current,
      "at",
      s.position,
      "ms",
    );
  } catch (e) {
    // Offline or server down: the next save (or reconnect) tries again.
    if (!(e instanceof ApiError)) throw e;
    console.warn("[sync] saving the play queue failed:", e);
  } finally {
    saving = false;
    if (again) {
      const next = again;
      again = undefined;
      void save(next);
    }
  }
}

function claimed() {
  claim = "none";
  active = true;
}

let debounce: ReturnType<typeof setTimeout> | undefined;
function saveSoon() {
  if (!active) return;
  clearTimeout(debounce);
  debounce = setTimeout(() => void save(), SAVE_DEBOUNCE_MS);
}

// Every press of play claims the queue, even on a device that was active before:
// pausing doesn't make a device inactive, and another device may have claimed the
// queue since. (Claiming only when inactive left a resumed device unclaimed, so the
// other device kept playing and this one yielded to it instead.) Pausing saves.
watch(
  () => state.value.playing,
  (playing, was) => {
    if (playing && !was) {
      log("play pressed: claiming the queue");
      active = true;
      elsewhere.value = undefined;
      clearTimeout(debounce);
      void save({ check: false });
    } else if (!playing && was) {
      saveSoon();
    }
  },
);

// The user starts a station, or switches to another: a claim, once it's heard. Not when the
// same one comes back after buffering or a dropped connection.
watch(
  () => (radio.on.value ? radio.station.value?.id : undefined),
  (id) => {
    const unclaimed = claim !== "none";
    claim = id === undefined ? "none" : "waiting";
    // It never got to claim: the pause it caused is still to be saved.
    if (id === undefined && unclaimed) saveSoon();
  },
);
watch(
  () => radio.state.value.status,
  (status) => {
    if (status !== "live" || claim !== "waiting") return;
    claim = "due";
    elsewhere.value = undefined;
    void save();
  },
);

// Track changes and seeks (the position jumping more than playback explains).
watch(() => currentItem(state.value.queue)?.key, saveSoon);
let lastPosition = 0;
let lastAt = Date.now();
watch(
  () => state.value.position,
  (position) => {
    const now = Date.now();
    const expected = lastPosition + (state.value.playing ? (now - lastAt) / 1000 : 0);
    if (Math.abs(position - expected) > 3) saveSoon();
    lastPosition = position;
    lastAt = now;
  },
);

// Every 20 s while playing: save, which also notices a takeover. The radio leaves the queue
// as it is, so it only checks (or claims again, when that failed).
setInterval(() => {
  if (state.value.playing) void save();
  else if (radio.on.value) void save({ write: false });
}, SAVE_EVERY_MS);

// Back online after playing offline: the server wins if it's newer (the check in save).
watch(online, (on) => on && void save());

// --- Restoring and adopting --------------------------------------------------------

const busy = () => state.value.playing || radio.on.value;

/** When not playing here: take the server's queue if another device saved it. */
async function refresh({ always = false } = {}) {
  if (!client.value || busy() || !online.value) return;
  try {
    const pq = await serverQueue();
    if (!pq || busy()) return;
    log("refresh: server queue saved by", pq.changedBy, "· we are", ours());
    if (always || savedElsewhere(pq, ours())) {
      active = false;
      adopt(pq);
    }
  } catch (e) {
    // Offline: keep what's here.
    console.warn("[sync] loading the play queue failed:", e);
  }
}

// Open (or log in): restore the server queue, paused.
watch(
  client,
  (c) => {
    active = false;
    elsewhere.value = undefined;
    if (c) void refresh({ always: true });
  },
  { immediate: true },
);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    if (radio.on.value) return; // the queue isn't moving
    clearTimeout(debounce);
    void save({ keepalive: true });
  } else {
    void refresh();
  }
});

/** Take playback back from the other device: continue where it is, here. */
export async function takeOver() {
  try {
    const pq = await serverQueue();
    if (pq) adopt(pq);
  } catch {
    // Can't reach the server: continue from what's here.
  }
  elsewhere.value = undefined;
  player.play();
}

export function useSync() {
  return { elsewhere: computed(() => elsewhere.value) };
}
