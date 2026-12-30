// One modal dialog at a time: a text prompt or a confirmation. Callers await the answer;
// App renders <AppDialog>.

import { readonly, shallowRef } from "vue";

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
  resolve(answer: string | boolean | undefined): void;
}

const state = shallowRef<DialogState>();

function open(d: Omit<DialogState, "resolve">) {
  state.value?.resolve(undefined); // a new dialog cancels the open one
  return new Promise<string | boolean | undefined>((resolve) => {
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

export function closeDialog() {
  state.value?.resolve(undefined);
}

export function useDialog() {
  return { state: readonly(state) };
}
