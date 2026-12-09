<script setup lang="ts">
// The app's modal dialog (see stores/dialog): a name prompt or a confirmation.
import { nextTick, ref, watch } from "vue";
import { closeDialog, useDialog } from "@/stores/dialog";

const { state } = useDialog();
const text = ref("");
const input = ref<HTMLInputElement>();
const confirmBtn = ref<HTMLButtonElement>();

watch(state, async (d) => {
  if (!d) return;
  text.value = d.value ?? "";
  await nextTick();
  if (d.value !== undefined) input.value?.select();
  else confirmBtn.value?.focus();
});

function submit() {
  const d = state.value;
  if (!d) return;
  d.resolve(d.value !== undefined ? text.value : true);
}
</script>

<template>
  <div v-if="state" class="dialog-scrim" @click.self="closeDialog()">
    <form
      class="dialog chassis"
      role="dialog"
      aria-modal="true"
      :aria-label="state.title"
      @submit.prevent="submit"
    >
      <span class="micro ink">{{ state.title }}</span>
      <p v-if="state.text" class="text">{{ state.text }}</p>
      <label v-if="state.value !== undefined" class="field">
        <input
          ref="input"
          v-model="text"
          :aria-label="state.title"
          :placeholder="state.placeholder"
          maxlength="200"
          autocomplete="off"
          data-1p-ignore
        />
      </label>
      <div class="buttons">
        <button type="button" class="pill" @click="closeDialog()">Cancel</button>
        <button
          ref="confirmBtn"
          type="submit"
          class="pill primary"
          :disabled="state.value !== undefined && !text.trim()"
        >
          {{ state.confirm }}
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.dialog-scrim {
  position: absolute;
  inset: 0;
  z-index: 40;
  background: rgba(28, 27, 25, 0.3);
  display: grid;
  place-items: center;
  padding: 16px;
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
.buttons {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.primary:not(:disabled) {
  background: linear-gradient(155deg, var(--hero-hi), var(--hero));
  border-color: var(--hero-dark);
  color: var(--hero-ink);
}
</style>
