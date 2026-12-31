// One modal dialog at a time: a text prompt, a confirmation or a form. Callers await the answer;
// App renders <AppDialog>.

import { type Component, markRaw, readonly, shallowRef } from "vue";

/** A prompt's second way to answer, as a button. It leaves the dialog open: `run` closes it. */
export interface DialogExtra {
  label: string;
  /** An icon before the label (a name from Icon.vue, whose type a .ts file can't import). */
  icon?: "upload";
  run(): void;
}

export interface DialogState {
  title: string;
  text?: string;
  /** Present for a prompt: the field's initial value. */
  value?: string;
  placeholder?: string;
  /** A prompt for a longer text, over several lines. */
  multiline?: boolean;
  /** What's wrong with the text, or undefined when it can be submitted. */
  check?(text: string): string | undefined;
  extra?: DialogExtra;
  confirm: string;
  /** A component to show instead of all that, with its props; its "close" event is the answer. */
  form?: { component: Component; props: object };
  resolve(answer: unknown): void;
}

const state = shallowRef<DialogState>();

function open(d: Omit<DialogState, "resolve">) {
  state.value?.resolve(undefined); // a new dialog cancels the open one
  return new Promise<unknown>((resolve) => {
    state.value = {
      ...d,
      resolve: (a) => {
        state.value = undefined;
        resolve(a);
      },
    };
  });
}

/** Ask for a name or other text; resolves to the trimmed text, or undefined when cancelled or empty. */
export async function promptText(d: {
  title: string;
  text?: string;
  value?: string;
  placeholder?: string;
  multiline?: boolean;
  check?(text: string): string | undefined;
  extra?: DialogExtra;
  confirm?: string;
}): Promise<string | undefined> {
  const a = await open({ ...d, value: d.value ?? "", confirm: d.confirm ?? "OK" });
  return typeof a === "string" && a.trim() ? a.trim() : undefined;
}

export async function confirmAction(d: {
  title: string;
  text?: string;
  confirm: string;
}): Promise<boolean> {
  return (await open(d)) === true;
}

/** Show `component` as the dialog; resolves to what it emits with "close", undefined when cancelled. */
export async function openForm<T>(title: string, component: Component, props: object) {
  const form = { component: markRaw(component), props };
  return (await open({ title, confirm: "", form })) as T | undefined;
}

export function closeDialog() {
  state.value?.resolve(undefined);
}

export function useDialog() {
  return { state: readonly(state) };
}
