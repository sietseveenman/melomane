<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { getLastServerUrl } from "@/api";
import { describeError } from "@/errors";
import { feedback } from "@/feedback";
import { useSession } from "@/stores/session";

const { login } = useSession();
const router = useRouter();
const route = useRoute();

const serverUrl = ref(getLastServerUrl() ?? import.meta.env.VITE_DEFAULT_SERVER_URL ?? "");
const username = ref("");
const password = ref("");
// Pre-checked when running as an installed app.
const personal = ref(window.matchMedia("(display-mode: standalone)").matches);
const busy = ref(false);
const error = ref("");

async function submit() {
  busy.value = true;
  error.value = "";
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
    <div class="brand">
      <div class="brand-mark"><span></span><span></span><span></span><span></span></div>
      <div>
        <div class="wordmark">melomane</div>
        <div class="micro xs">personal DAP-PWA</div>
      </div>
    </div>

    <form class="module" @submit.prevent="submit">
      <span class="micro ink">Log in</span>
      <label class="lbl">
        <span class="micro">Server</span>
        <span class="field">
          <input
            v-model="serverUrl"
            type="text"
            inputmode="url"
            autocomplete="url"
            autocapitalize="off"
            spellcheck="false"
            placeholder="music.example.com"
          />
        </span>
      </label>
      <label class="lbl">
        <span class="micro">Username</span>
        <span class="field">
          <input v-model="username" autocomplete="username" autocapitalize="off" required />
        </span>
      </label>
      <label class="lbl">
        <span class="micro">Password</span>
        <span class="field">
          <input v-model="password" type="password" autocomplete="current-password" required />
        </span>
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
      <p v-if="error" class="micro hot">{{ error }}</p>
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
.lbl {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field input {
  flex: 1;
  min-width: 0;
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
.check .switch {
  appearance: none;
  margin: 0;
}
.check .switch:focus-visible {
  outline: 2px solid var(--hero);
  outline-offset: 2px;
}
</style>
