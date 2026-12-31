<script setup lang="ts">
// The dialog for a radio station: a new one, or `station`'s details. Admins only. The test plays
// the address through the radio's own engine, on audio elements of its own, so it says what the
// Radio page will do with it. Closes with "saved", or "delete" to have the caller ask for that.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import type { RadioStation } from "@/api";
import { canTap, tapAudio } from "@/audio/analyser";
import { createRadio, isOn, SIGNAL } from "@/radio/radio";
import { checkStation, checkStreamUrl, testResult, tidyStation } from "@/radio/station";
import { usePlayer } from "@/stores/player";
import { useRadio } from "@/stores/radio";
import { saveStation } from "@/stores/stations";
import CrtInput from "./CrtInput.vue";
import ScopeView from "./now/ScopeView.vue";
import PowerKnob from "./PowerKnob.vue";

const { station, taken } = defineProps<{
  station?: RadioStation;
  /** The other stations' names. */
  taken: readonly string[];
}>();
const emit = defineEmits<{ close: [answer?: "saved" | "delete"] }>();

const fields = ref({
  name: station?.name ?? "",
  streamUrl: station?.streamUrl ?? "",
  homePageUrl: station?.homePageUrl ?? "",
});
const problem = ref<string>();
const busy = ref(false);

const form = ref<HTMLFormElement>();
const focus = (name: string) =>
  form.value?.querySelector<HTMLInputElement>(`[name=${name}]`)?.focus();
onMounted(() => focus("name"));

// --- The test -------------------------------------------------------------------------

const { player, state: playerState } = usePlayer();
const radio = useRadio();
const audio = new Audio();
const tester = createRadio({
  audio,
  plainAudio: new Audio(),
  securePage: location.protocol === "https:",
});
const trial = shallowRef(tester.state);
const openTap = () => tapAudio(() => audio);
tester.subscribe((s) => (trial.value = s));
watch(
  () => playerState.value.volume,
  (v) => tester.setVolume(v),
  { immediate: true },
);
onBeforeUnmount(() => tester.stop());

const readable = canTap();
const testing = computed({
  get: () => isOn(trial.value.status),
  set(on) {
    if (!on) return tester.stop();
    const { streamUrl } = tidyStation(fields.value);
    problem.value = checkStreamUrl(streamUrl);
    if (problem.value) return focus("streamUrl");
    // You want to hear this one.
    player.pause();
    radio.powered.value = false;
    tester.tune({ id: "test", name: "Test", streamUrl });
    tester.play();
  },
});
// Another address needs another test; and one thing plays at a time (a media key, say).
watch(
  () => fields.value.streamUrl,
  () => tester.stop(),
);
watch([radio.on, () => playerState.value.playing], ([a, b]) => (a || b) && tester.stop());

const signal = computed(() => SIGNAL[trial.value.status]);
/** The visualizer: real or not there, like the radio's. */
const visualized = computed(() => readable && !trial.value.plain);
const says = computed(() => problem.value ?? testResult(trial.value, readable));
const bad = computed(() => !!problem.value || trial.value.status === "error");

// --- Saving ---------------------------------------------------------------------------

async function submit() {
  const tidy = tidyStation(fields.value);
  const wrong = checkStation(tidy, taken);
  problem.value = wrong?.message;
  if (wrong) return focus(wrong.field);
  busy.value = true;
  try {
    await saveStation(tidy, station?.id);
    emit("close", "saved");
  } catch (e) {
    problem.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <!-- novalidate: the form says what's wrong, not the browser. -->
  <form ref="form" novalidate @submit.prevent="submit" @input="problem = undefined">
    <span class="micro ink">{{ station ? "Edit station" : "New station" }}</span>
    <div class="crt xs">
      <div class="crt-screen">
        <CrtInput
          v-model="fields.name"
          label="Name"
          name="name"
          maxlength="200"
          autocomplete="off"
          spellcheck="false"
          data-1p-ignore
        />
        <CrtInput
          v-model="fields.streamUrl"
          label="Stream address"
          name="streamUrl"
          placeholder="https://"
          inputmode="url"
          autocapitalize="off"
          autocomplete="off"
          spellcheck="false"
          data-1p-ignore
        />
        <CrtInput
          v-model="fields.homePageUrl"
          label="Homepage (optional)"
          name="homePageUrl"
          placeholder="https://"
          inputmode="url"
          autocapitalize="off"
          autocomplete="off"
          spellcheck="false"
          data-1p-ignore
        />
        <!-- Always there, so the dialog keeps its height. -->
        <p class="says micro" :class="{ bad, ph: bad }" role="status">{{ says }}</p>
      </div>
    </div>
    <div class="test">
      <span class="micro">Test</span>
      <div class="crt xs strip-crt">
        <div class="crt-screen">
          <span class="micro signal" :class="trial.status === 'live' ? 'ph2' : 'ph'">
            {{ signal }}
          </span>
          <ScopeView
            v-if="visualized"
            :open="openTap"
            :playing="trial.status === 'live'"
            :noise="trial.status === 'connecting'"
            real
            compact
          />
        </div>
      </div>
      <PowerKnob v-model="testing" label="Test" small />
    </div>
    <div class="buttons">
      <button
        v-if="station"
        type="button"
        class="pill delete"
        :disabled="busy"
        @click="emit('close', 'delete')"
      >
        Delete
      </button>
      <button type="button" class="pill" @click="emit('close')">Cancel</button>
      <button type="submit" class="pill hero" :disabled="busy">
        {{ busy ? "Saving…" : station ? "Save" : "Add" }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.says {
  box-sizing: content-box;
  min-height: 3lh;
  margin: 0;
  padding: 10px 14px 12px;
  line-height: 1.4;
  cursor: default;
}
/* Red in every theme, like the login's. */
.says.bad {
  --phosphor: #ff5247;
}
.test {
  display: flex;
  align-items: center;
  gap: 12px;
}
.strip-crt {
  flex: 1;
  height: 54px;
}
.strip-crt .crt-screen {
  flex: 1;
  display: flex;
  align-items: center;
  min-height: 0;
  cursor: default;
}
.strip-crt .view {
  align-self: stretch;
}
.signal {
  flex: none;
  width: 8em; /* the longest signal, so the drawing beside it doesn't move */
  padding-left: 12px;
}
.buttons {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
/* Apart from the others. */
.delete {
  margin-right: auto;
}
</style>
