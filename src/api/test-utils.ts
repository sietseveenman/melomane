import { vi } from "vite-plus/test";
import { ApiError } from "./client";

/** A fetch stub that answers with the given JSON body (wrapped as a Subsonic response unless raw). */
export function stubFetch(
  body: unknown,
  init: { status?: number; raw?: boolean } = {},
): ReturnType<typeof vi.fn<typeof fetch>> {
  return vi.fn<typeof fetch>(async () => {
    const payload = init.raw ? body : { "subsonic-response": body };
    return new Response(typeof payload === "string" ? payload : JSON.stringify(payload), {
      status: init.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  });
}

export function ok(extra: object = {}) {
  return { status: "ok", version: "1.16.1", type: "navidrome", openSubsonic: true, ...extra };
}

export function failed(code: number, message = "error") {
  return { status: "failed", version: "1.16.1", error: { code, message } };
}

/** In-memory Storage for tests (Vitest runs in Node, without localStorage). */
export class MemoryStorage implements Storage {
  #items = new Map<string, string>();
  get length() {
    return this.#items.size;
  }
  clear() {
    this.#items.clear();
  }
  getItem(key: string) {
    return this.#items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.#items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.#items.delete(key);
  }
  setItem(key: string, value: string) {
    this.#items.set(key, String(value));
  }
}

/** Awaits a promise that must reject with an ApiError, and returns that error. */
export async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error("Expected the promise to reject");
}
