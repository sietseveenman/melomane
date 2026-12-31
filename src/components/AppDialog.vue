<script setup lang="ts">
// The app's modal dialog (see stores/dialog): a text prompt, a confirmation, or a form of its own.
import { nextTick, ref, watch } from "vue";
import CrtCaret from "@/components/CrtCaret.vue";
import Icon from "@/components/Icon.vue";
import { closeDialog, useDialog } from "@/stores/dialog";

const { state } = useDialog();
const text = ref("");
/** What the dialog's check said about the submitted text. */
const error = ref<string>();
const input = ref<HTMLInputElement | HTMLTextAreaElement>();
const confirmBtn = ref<HTMLButtonElement>();

watch(state, async (d) => {
  if (!d) return;
  text.value = d.value ?? "";
  error.value = undefined;
  await nextTick();
  if (d.value !== undefined) input.value?.select();
  else confirmBtn.value?.focus();
});

function submit() {
  const d = state.value;
  if (!d) return;
  error.value = d.value !== undefined ? d.check?.(text.value) : undefined;
  if (error.value) {
    input.value?.focus();
    return;
  }
  d.resolve(d.value !== undefined ? text.value : true);
}
</script>

<template>
  <Transition name="scrim">
    <div v-if="state" class="dialog-scrim" @click.self="closeDialog()">
      <component
        :is="state.form.component"
        v-if="state.form"
        v-bind="state.form.props"
        class="dialog chassis"
        role="dialog"
        aria-modal="true"
        :aria-label="state.title"
        @close="state?.resolve($event)"
      />
      <form
        v-else
        class="dialog chassis"
        role="dialog"
        aria-modal="true"
        :aria-label="state.title"
        @submit.prevent="submit"
      >
        <span class="micro ink">{{ state.title }}</span>
        <p v-if="state.text" class="text">{{ state.text }}</p>
        <!-- What you type shows on a small CRT display. -->
        <div v-if="state.value !== undefined" class="crt sm">
          <label class="crt-screen">
            <textarea
              v-if="state.multiline"
              ref="input"
              v-model="text"
              class="crt-input ph"
              :aria-label="state.title"
              :aria-invalid="!!error"
              :placeholder="state.placeholder"
              rows="8"
              spellcheck="false"
              autocapitalize="off"
              autocomplete="off"
              data-1p-ignore
              @input="error = undefined"
            ></textarea>
            <input
              v-else
              ref="input"
              v-model="text"
              class="crt-input ph"
              :aria-label="state.title"
              :placeholder="state.placeholder"
              maxlength="200"
              spellcheck="false"
              autocomplete="off"
              data-1p-ignore
              @input="error = undefined"
            />
            <CrtCaret :field="input" :text="text" />
          </label>
        </div>
        <p v-if="error" class="text" role="alert">{{ error }}</p>
        <div class="buttons">
          <button v-if="state.extra" type="button" class="pill extra" @click="state?.extra?.run()">
            <Icon v-if="state.extra.icon" :name="state.extra.icon" :size="15" />
            {{ state.extra.label }}
          </button>
          <button type="button" class="pill" @click="closeDialog()">Cancel</button>
          <button
            ref="confirmBtn"
            type="submit"
            class="pill hero"
            :disabled="state.value !== undefined && !text.trim()"
          >
            {{ state.confirm }}
          </button>
        </div>
      </form>
    </div>
  </Transition>
</template>

<style scoped>
.dialog-scrim {
  position: absolute;
  inset: 0;
  z-index: 40;
  background: rgba(0, 0, 0, 0.65);
  display: grid;
  backdrop-filter: blur(2px);
  place-items: center;
  padding: 16px;
}
/* The scrim fades, and the dialog on it. Clicks go through while it fades out: it's answered. */
.scrim-enter-active,
.scrim-leave-active {
  transition: opacity 0.2s ease;
}
.scrim-enter-from,
.scrim-leave-to {
  opacity: 0;
}
.scrim-leave-active {
  pointer-events: none;
}
@media (prefers-reduced-motion: reduce) {
  .scrim-enter-active,
  .scrim-leave-active {
    transition: none;
  }
}
.dialog {
  width: min(380px, 100%);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.text {
  margin: 0;
  font-size: 14px;
}
textarea.crt-input {
  resize: none;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.45;
  letter-spacing: 0;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--phosphor) 45%, transparent) transparent;
}
.buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}
/* Apart from Cancel and the confirmation. */
.extra {
  margin-right: auto;
}
</style>
