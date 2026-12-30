<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { getLastServerUrl } from "@/api";
import CrtInput from "@/components/CrtInput.vue";
import Icon from "@/components/Icon.vue";
import { describeError } from "@/errors";
import { feedback } from "@/feedback";
import { useSession } from "@/stores/session";
import { release } from "@/release";

const { login } = useSession();
const router = useRouter();
const route = useRoute();

const serverUrl = ref(getLastServerUrl() ?? import.meta.env.VITE_DEFAULT_SERVER_URL ?? "");
const username = ref("");
const password = ref("");
const showPassword = ref(false);
// Pre-checked when running as an installed app.
const personal = ref(window.matchMedia("(display-mode: standalone)").matches);
const busy = ref(false);
const error = ref("");

function flipShowPassword() {
  showPassword.value = !showPassword.value;
  feedback.toggle(showPassword.value);
}

/** What's still to be filled in. The server may be empty: that's the app's own address. */
function missing() {
  const fields = [!username.value && "username", !password.value && "password"].filter(Boolean);
  return fields.length ? `Enter your ${fields.join(" and ")}.` : "";
}

async function submit(e: Event) {
  error.value = missing();
  if (error.value) {
    (e.currentTarget as HTMLFormElement).querySelector<HTMLInputElement>("input:invalid")?.focus();
    return;
  }
  busy.value = true;
  try {
    await login({
      serverUrl: serverUrl.value,
      username: username.value,
      password: password.value,
      personal: personal.value,
    });
    password.value = "";
    const redirect = route.query.redirect;
    await router.replace(typeof redirect === "string" && redirect.startsWith("/") ? redirect : "/");
  } catch (e) {
    error.value = describeError(e, serverUrl.value);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="page login">
    <!-- novalidate: the display shows what's missing, not the browser. -->
    <form class="module" novalidate @submit.prevent="submit">
      <div class="plate-head">
        <div>
          <div class="micro xs">Melomane // personal DAP-PWA</div>
          <div class="micro xs">Model {{ release }}</div>
        </div>
      </div>
      <!-- What you type shows on a CRT display. -->
      <div class="crt xs">
        <div class="crt-screen" @input="error = ''">
          <CrtInput
            v-model="serverUrl"
            label="Server"
            inputmode="url"
            autocomplete="url"
            autocapitalize="off"
            spellcheck="false"
            placeholder="music.example.com"
          />
          <CrtInput
            v-model="username"
            label="Username"
            autocomplete="username"
            autocapitalize="off"
            spellcheck="false"
            required
          />
          <CrtInput
            v-model="password"
            label="Password"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="current-password"
            autocapitalize="off"
            spellcheck="false"
            required
          >
            <!-- A shortcut to the switch below, which is there for keyboards and screen readers.
                 Pressing it leaves the focus in the field. -->
            <button
              type="button"
              class="reveal ph"
              tabindex="-1"
              aria-hidden="true"
              data-sfx="off"
              @mousedown.prevent
              @click="flipShowPassword"
            >
              <Icon :name="!showPassword ? 'eyeOff' : 'eye'" :size="18" />
            </button>
          </CrtInput>
          <!-- Always there, so the display keeps its height when an error appears. -->
          <p class="error micro ph" role="alert">{{ error }}</p>
        </div>
      </div>
      <label class="show">
        <input
          v-model="showPassword"
          type="checkbox"
          role="switch"
          class="switch sm"
          :class="{ 'is-on': showPassword }"
          @change="feedback.toggle(showPassword)"
        />
        <span class="micro xs">Show password</span>
      </label>
      <label class="check">
        <span>
          <b>This is my device</b>
          <span class="micro xs">Stay logged in</span>
        </span>
        <!-- A real checkbox, drawn as the kit's switch. -->
        <input
          v-model="personal"
          type="checkbox"
          role="switch"
          class="switch alt"
          :class="{ 'is-on': personal }"
          @change="feedback.toggle(personal)"
        />
      </label>
      <button class="pill hero" :disabled="busy">{{ busy ? "Connecting…" : "Log in" }}</button>
    </form>
  </div>
</template>

<style scoped>
.login {
  max-width: 420px;
  justify-content: center;
  min-height: 100%;
}
/* A key as tall as its line, for thumbs; the padding puts the icon level with the text. */
.reveal {
  align-self: stretch;
  display: grid;
  place-items: center;
  margin-top: -14px;
  padding: 8px 14px 0;
  border: 0;
  background: none;
  cursor: pointer;
}
/* Red in every theme, glow included. Room for two lines; a longer message makes it grow. */
.error {
  --phosphor: #ff5247;
  box-sizing: content-box;
  min-height: 2lh;
  margin: 0;
  padding: 10px 14px 12px;
  line-height: 1.4;
  cursor: default;
}
.show {
  display: flex;
  align-items: center;
  align-self: flex-start;
  gap: 10px;
  padding: 0 14px;
  cursor: pointer;
}
.check {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  cursor: pointer;
}
.check b {
  display: block;
  font-size: 13px;
}
.switch {
  appearance: none;
  margin: 0;
}
.switch:focus-visible {
  outline: 2px solid var(--hero-mark);
  outline-offset: 2px;
}
</style>
