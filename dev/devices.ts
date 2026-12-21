// Dev-only bench (dev/devices.html): the app in up to three form factors side by side.
//
// - Each form factor is a same-origin iframe of the dev server, scaled down to fit. The app's
//   layout follows its own width (container queries on .device), so the iframe width is all
//   it takes to get the phone, tablet or desktop layout.
// - Routes stay in sync: a navigation in one frame (its history.pushState/replaceState, or
//   back/forward) makes the others navigate with their own router. Nothing reloads.
// - This page's hash holds the route (devices.html#/album/123), so a reload or a bookmark
//   comes back to the same screen.
// - Pressing play in one frame pauses the others, as if their headphones were unplugged.
// - Phones get their system bars (status bar with the camera cutout, gesture bar), which
//   take their height from the app's viewport as on the real thing. Phones and tablets hide
//   scrollbars, as touch screens do, and answer pointer/hover media queries as one would.
//
// It reaches into the frames from outside, so the app needs no changes for it.

import type { App } from "vue";
import type { Router } from "vue-router";

type FormFactorId = "phone" | "tablet" | "desktop";

/** A device's screen in CSS px, not physical pixels. Its system bars take their share. */
interface Model {
  name: string;
  width: number;
  height: number;
  bars?: Bars;
}

/** A phone's system bars, outside the app's viewport (as in an installed PWA). */
interface Bars {
  /** Android: punch-hole camera, gesture bar. iOS: Dynamic Island, home indicator. */
  os: "android" | "ios";
  /** Status bar and gesture bar (home indicator) heights, in CSS px. */
  status: number;
  nav: number;
}

interface FormFactor {
  id: FormFactorId;
  label: string;
  /** The first is the default. More than one gets a picker next to the form factor. */
  models: Model[];
}

const FORM_FACTORS: FormFactor[] = [
  {
    id: "phone",
    label: "Phone",
    models: [
      // Fairphone publishes no viewport: 1116×2484 px at Android's usual 2.625 density.
      // The bars are measured on a screenshot of the installed app: 110 and 61 px.
      {
        name: "Fairphone (Gen. 6+)",
        width: 425,
        height: 946,
        bars: { os: "android", status: 42, nav: 24 },
      },
      {
        name: "iPhone 17",
        width: 402,
        height: 874,
        bars: { os: "ios", status: 62, nav: 34 },
      },
      {
        name: "Pixel 10",
        width: 412,
        height: 923,
        bars: { os: "android", status: 42, nav: 24 },
      },
      {
        name: "Galaxy S25",
        width: 360,
        height: 780,
        bars: { os: "android", status: 38, nav: 24 },
      },
    ],
  },
  { id: "tablet", label: "Tablet", models: [{ name: "Tablet", width: 820, height: 1180 }] },
  { id: "desktop", label: "Desktop", models: [{ name: "Desktop", width: 1440, height: 900 }] },
];

/** Bezel and browser chrome around the screen, in unscaled px (see devices.html). */
const BEZEL: Record<FormFactorId, { x: number; y: number }> = {
  phone: { x: 28, y: 28 },
  tablet: { x: 48, y: 48 },
  desktop: { x: 0, y: 40 },
};

const ENABLED_KEY = "melomane:devices";
const MODELS_KEY = "melomane:devices:models";
const LABEL_SPACE = 28;

interface Frame {
  factor: FormFactor;
  slot: HTMLElement;
  box: HTMLElement;
  device: HTMLElement;
  screen: HTMLElement;
  status: HTMLElement;
  nav: HTMLElement;
  iframe: HTMLIFrameElement;
  /** The theme-color the bars were last painted with. */
  painted?: string;
  label: HTMLElement;
  address?: HTMLElement;
  /** The frame's media elements that have played: the app's are detached `new Audio()`s. */
  media: Set<HTMLMediaElement>;
  /** Where the frame was at its last history call, to tell navigations from state updates. */
  at?: string;
}

const stage = document.querySelector<HTMLElement>(".stage")!;
const pickers = document.querySelector<HTMLElement>(".pickers")!;
const routeInput = document.querySelector<HTMLInputElement>(".route")!;
const reloadButton = document.querySelector<HTMLButtonElement>(".reload")!;

const frames = new Map<FormFactorId, Frame>();

/** The route every frame shows (or is on its way to). */
let route = routeFromHash();

function routeFromHash() {
  const hash = decodeURI(location.hash.slice(1));
  return hash.startsWith("/") ? hash : "/";
}

function loadEnabled(): Set<FormFactorId> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(ENABLED_KEY) ?? "null");
    if (Array.isArray(saved)) {
      return new Set(FORM_FACTORS.map((f) => f.id).filter((id) => saved.includes(id)));
    }
  } catch {
    // Fall back to the default.
  }
  return new Set(["phone", "desktop"]);
}

const enabled = loadEnabled();

/** The chosen model of each form factor, by name. */
const chosen: Partial<Record<FormFactorId, string>> = (() => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(MODELS_KEY) ?? "null");
    if (saved && typeof saved === "object") return saved as Partial<Record<FormFactorId, string>>;
  } catch {
    // Fall back to the defaults.
  }
  return {};
})();

function modelOf(factor: FormFactor): Model {
  return factor.models.find((m) => m.name === chosen[factor.id]) ?? factor.models[0];
}

/** The app's viewport: the screen less its system bars. */
function viewportOf(model: Model) {
  const bars = model.bars ? model.bars.status + model.bars.nav : 0;
  return { width: model.width, height: model.height - bars };
}

// --- Reaching into a frame -----------------------------------------------------------

function windowOf(frame: Frame) {
  return frame.iframe.contentWindow as (Window & typeof globalThis) | null;
}

/** The app's router, once the frame's app has mounted. */
function routerOf(frame: Frame): Router | undefined {
  const root = windowOf(frame)?.document.querySelector("#app") as
    | (Element & { __vue_app__?: App })
    | null
    | undefined;
  return root?.__vue_app__?.config.globalProperties.$router as Router | undefined;
}

function locationOf(frame: Frame) {
  const win = windowOf(frame);
  if (!win) return undefined;
  const { pathname, search, hash } = win.location;
  return pathname + search + hash;
}

/** Runs on every document load in the frame (first load and reloads). */
function instrument(frame: Frame) {
  const win = windowOf(frame);
  if (!win) return;
  frame.media = new Set();
  frame.at = undefined;
  frame.painted = undefined;

  // Touch screens show no scrollbars (they only flash one while scrolling).
  if (frame.factor.id !== "desktop") {
    const style = win.document.createElement("style");
    style.textContent = "* { scrollbar-width: none !important; }";
    win.document.head.append(style);
    emulateTouch(win);
  }

  // vue-router calls history.pushState/replaceState on the History object it took from the
  // window, so own-property wrappers on that object see every navigation.
  const history = win.history;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = history[method];
    history[method] = function (this: History, ...args: Parameters<History["pushState"]>) {
      original.apply(this, args);
      followed(frame, method === "pushState" ? "push" : "replace");
    };
  }
  win.addEventListener("popstate", () => followed(frame, "replace"));

  // The prototype, not the elements: the app creates them detached, out of reach.
  const proto = win.HTMLMediaElement.prototype;
  const play = Object.getOwnPropertyDescriptor(proto, "play")!.value as (
    this: HTMLMediaElement,
  ) => Promise<void>;
  proto.play = function (this: HTMLMediaElement) {
    frame.media.add(this);
    const started = play.call(this);
    pauseOthers(frame);
    return started;
  };

  followed(frame, "replace");
}

// --- Touch -----------------------------------------------------------------------------

/**
 * A pointer/hover media query as a touch screen would answer it, written so this (mouse)
 * machine answers it that way: fine ↔ coarse, hover ↔ none. An iframe can't be given its
 * own media features, so the queries change instead.
 */
function touchQuery(query: string) {
  return query.replace(
    /\(\s*(any-pointer|pointer|any-hover|hover)\s*(?::\s*(fine|coarse|hover|none)\s*)?\)/g,
    (all, feature: string, value?: string) => {
      if (feature.endsWith("pointer")) {
        if (value === "fine") return `(${feature}: coarse)`;
        if (value === "coarse") return `(${feature}: fine)`;
        return all; // (pointer), (pointer: none): the same on both
      }
      if (value === "none") return `(${feature})`;
      return `(${feature}: none)`; // (hover), (hover: hover)
    },
  );
}

/**
 * Make the frame's pointer and hover media queries answer as on a touch screen: in its
 * stylesheets (again whenever Vite adds or hot-updates one) and in matchMedia.
 */
function emulateTouch(win: Window & typeof globalThis) {
  const done = new WeakSet<CSSRule>();
  const rewrite = (rules: CSSRuleList) => {
    for (const rule of rules) {
      if (rule instanceof win.CSSMediaRule && !done.has(rule)) {
        done.add(rule);
        const touched = touchQuery(rule.media.mediaText);
        if (touched !== rule.media.mediaText) rule.media.mediaText = touched;
      }
      if ("cssRules" in rule) rewrite((rule as CSSGroupingRule).cssRules);
    }
  };
  const sweep = () => {
    for (const sheet of win.document.styleSheets) {
      try {
        rewrite(sheet.cssRules);
      } catch {
        // a cross-origin sheet: out of reach
      }
    }
  };
  sweep();
  new win.MutationObserver(sweep).observe(win.document.head, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  const matchMedia = win.matchMedia.bind(win);
  win.matchMedia = (query: string) => matchMedia(touchQuery(query));
}

// --- Route sync ----------------------------------------------------------------------

/** A frame navigated (or loaded): the others follow it. */
function followed(source: Frame, mode: "push" | "replace") {
  const at = locationOf(source);
  // vue-router also calls replaceState on the current entry (to save the scroll position,
  // e.g. right before a push): the location stays, so it isn't a navigation. Following it
  // would send the others back to where this frame is about to leave.
  if (at === source.at) return;
  source.at = at;
  showLocation(source, at);
  // The others' own navigations, set off below, land here too: same route, nothing to do.
  if (!at || at === route) return;
  route = at;
  for (const frame of frames.values()) {
    if (frame !== source) go(frame, mode);
  }
  showRoute();
}

/** Bring a frame to `route`. */
function go(frame: Frame, mode: "push" | "replace" = "push") {
  if (locationOf(frame) === route) return;
  const router = routerOf(frame);
  // Still loading: it picks up `route` once instrumented, or loads at it (see src below).
  if (!router) return;
  void router[mode](route);
}

function navigateAll(to: string) {
  route = to.startsWith("/") ? to : `/${to}`;
  for (const frame of frames.values()) go(frame);
  showRoute();
}

function showRoute() {
  if (document.activeElement !== routeInput) routeInput.value = route;
  const hash = `#${encodeURI(route)}`;
  if (location.hash !== hash) history.replaceState(null, "", hash);
}

function showLocation(frame: Frame, at: string | undefined) {
  if (frame.address && at) frame.address.textContent = `${location.host}${at}`;
}

routeInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    navigateAll(routeInput.value.trim() || "/");
    routeInput.blur();
  } else if (e.key === "Escape") {
    routeInput.value = route;
    routeInput.blur();
  }
});
routeInput.addEventListener("blur", () => (routeInput.value = route));

// Edits to this page's own address bar.
window.addEventListener("hashchange", () => {
  const to = routeFromHash();
  if (to !== route) navigateAll(to);
});

// --- Playback --------------------------------------------------------------------------

/** Pressing play in one frame stops the others; their players see an outside pause. */
function pauseOthers(source: Frame) {
  for (const frame of frames.values()) {
    if (frame === source) continue;
    for (const el of frame.media) if (!el.paused) el.pause();
  }
}

// --- Frames ----------------------------------------------------------------------------

function createFrame(factor: FormFactor): Frame {
  const slot = document.createElement("div");
  slot.className = "slot";
  const box = document.createElement("div");
  box.className = "box";
  const device = document.createElement("div");
  device.className = `device ${factor.id}`;

  let address: HTMLElement | undefined;
  if (factor.id === "desktop") {
    const chrome = document.createElement("div");
    chrome.className = "chrome";
    chrome.innerHTML = "<i></i><i></i><i></i>";
    address = document.createElement("span");
    chrome.append(address);
    device.append(chrome);
  }

  const screen = document.createElement("div");
  screen.className = "screen";
  const status = document.createElement("div");
  status.className = "status";
  const nav = document.createElement("div");
  nav.className = "nav";
  const iframe = document.createElement("iframe");
  iframe.title = `melomane on a ${factor.label.toLowerCase()}`;
  iframe.allow = "autoplay; fullscreen";
  screen.append(status, iframe, nav);
  device.append(screen);
  box.append(device);

  const label = document.createElement("div");
  label.className = "label";
  slot.append(box, label);

  const frame: Frame = {
    factor,
    slot,
    box,
    device,
    screen,
    status,
    nav,
    iframe,
    label,
    address,
    media: new Set(),
  };
  applyModel(frame);
  iframe.addEventListener("load", () => {
    instrument(frame);
    // Loaded at an older route (the others moved on while it loaded): catch up.
    go(frame, "replace");
  });
  iframe.src = route;
  return frame;
}

/**
 * Size the screen and its bars for the form factor's model. In place: the app reflows to
 * the new viewport without reloading.
 */
function applyModel(frame: Frame) {
  const model = modelOf(frame.factor);
  const { bars } = model;
  const viewport = viewportOf(model);
  frame.iframe.width = String(viewport.width);
  frame.iframe.height = String(viewport.height);

  frame.device.className = `device ${frame.factor.id}`;
  if (bars) frame.device.classList.add(bars.os);
  frame.status.hidden = !bars?.status;
  frame.status.style.height = `${bars?.status ?? 0}px`;
  frame.status.innerHTML = bars ? statusBar(bars) : "";
  frame.nav.hidden = !bars?.nav;
  frame.nav.style.height = `${bars?.nav ?? 0}px`;
  frame.painted = undefined;
  paintBars(frame);
  tick();
}

// --- System bars -----------------------------------------------------------------------

const BATTERY = 86;
const ICONS = {
  bluetooth: `<svg width="12" height="18" viewBox="0 0 12 18" style="fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round"><path d="M1.5 5l9 8L6 17V1l4.5 4-9 8"/></svg>`,
  androidSignal: `<svg width="19" height="16" viewBox="0 0 19 16"><rect x="0" y="11" width="3.4" height="5" rx="1"/><rect x="5" y="8" width="3.4" height="8" rx="1"/><rect x="10" y="4" width="3.4" height="12" rx="1"/><rect x="15" y="0" width="3.4" height="16" rx="1" opacity=".35"/></svg>`,
  iosSignal: `<svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="7.5" width="3" height="4.5" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2.5" width="3" height="9.5" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>`,
  wifi: `<svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 2.2c2.4 0 4.6.9 6.3 2.5l1.2-1.3A10.6 10.6 0 0 0 8 .4 10.6 10.6 0 0 0 .5 3.4l1.2 1.3A9 9 0 0 1 8 2.2zm0 3.6c1.4 0 2.7.5 3.7 1.5l1.2-1.3A7 7 0 0 0 8 4a7 7 0 0 0-4.9 2l1.2 1.3c1-1 2.3-1.5 3.7-1.5zm0 3.5c.5 0 1 .2 1.3.5L8 11.6 6.7 9.8c.3-.3.8-.5 1.3-.5z"/></svg>`,
};

function statusBar(bars: Bars) {
  const battery = `<span class="battery" style="--charge:${BATTERY}%"><span>${BATTERY}</span></span>`;
  const icons =
    bars.os === "android"
      ? `${ICONS.bluetooth}<span class="net">5G</span>${ICONS.androidSignal}${battery}`
      : `${ICONS.iosSignal}${ICONS.wifi}${battery}`;
  return `<span class="clock"></span><div class="cutout"></div><div class="icons">${icons}</div>`;
}

/** The clocks in the status bars: the real time, as 15:33. */
function tick() {
  const now = new Date();
  const time = `${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`;
  for (const clock of stage.querySelectorAll(".clock")) clock.textContent = time;
}

/** Android paints the gesture bar of an installed app in the manifest's background_color. */
let manifestBackground: string | undefined;
void fetch("/manifest.webmanifest")
  .then((r) => r.json() as Promise<{ background_color?: string }>)
  .then((m) => {
    manifestBackground = m.background_color;
    for (const frame of frames.values()) {
      frame.painted = undefined;
      paintBars(frame);
    }
  })
  .catch(() => {});

const probe = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
/** Whether a CSS colour is dark, for the bar's icons: light on dark, dark on light. */
function isDark(color: string) {
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#fff";
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140;
}

/** The status bar takes the app's theme-color, which follows its theme. */
function paintBars(frame: Frame) {
  const bars = modelOf(frame.factor).bars;
  if (!bars) return;
  const meta = windowOf(frame)?.document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const color = meta?.content || "#000";
  if (color === frame.painted) return;
  frame.painted = color;
  const nav = bars.os === "android" ? (manifestBackground ?? color) : color;
  const style = frame.device.style;
  style.setProperty("--status-bg", color);
  style.setProperty("--status-fg", isDark(color) ? "#fff" : "#000");
  style.setProperty("--nav-bg", nav);
  style.setProperty("--nav-fg", isDark(nav) ? "#fff" : "#000");
}

setInterval(() => {
  for (const frame of frames.values()) paintBars(frame);
}, 300);
setInterval(tick, 5000);

function render() {
  for (const factor of FORM_FACTORS) {
    const on = enabled.has(factor.id);
    const frame = frames.get(factor.id);
    if (on && !frame) frames.set(factor.id, createFrame(factor));
    if (!on && frame) {
      frame.slot.remove(); // removing the iframe ends that app, and its playback
      frames.delete(factor.id);
    }
  }
  stage.querySelector(".empty")?.remove();
  // In FORM_FACTORS order. Only new slots are inserted: moving an iframe reloads it.
  const slots = FORM_FACTORS.flatMap((f) => frames.get(f.id)?.slot ?? []);
  for (const [i, slot] of slots.entries()) {
    if (!slot.isConnected) stage.insertBefore(slot, stage.children[i] ?? null);
  }
  if (!frames.size) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Pick a form factor above.";
    stage.append(empty);
  }
  for (const button of pickers.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(enabled.has(button.dataset.id as FormFactorId)));
  }
  layout();
}

/**
 * Scale each device to fit the stage's height (never above 1), then all of them alike if
 * together they're wider than the stage.
 */
function layout() {
  const style = getComputedStyle(stage);
  const gap = parseFloat(style.getPropertyValue("--gap"));
  const pad = parseFloat(style.getPropertyValue("--pad"));
  const width = stage.clientWidth - 2 * pad;
  const height = stage.clientHeight - 2 * pad - LABEL_SPACE;

  const list = [...frames.values()];
  const sizes = list.map(({ factor }) => {
    const model = modelOf(factor);
    return { w: model.width + BEZEL[factor.id].x, h: model.height + BEZEL[factor.id].y };
  });
  const scales = sizes.map(({ h }) => Math.min(1, height / h));
  const total = sizes.reduce((sum, { w }, i) => sum + w * scales[i], 0);
  const room = width - gap * Math.max(0, list.length - 1);
  const shrink = total > room ? room / total : 1;

  for (const [i, frame] of list.entries()) {
    const scale = Math.max(0.05, scales[i] * shrink);
    frame.box.style.width = `${sizes[i].w * scale}px`;
    frame.box.style.height = `${sizes[i].h * scale}px`;
    frame.device.style.transform = `scale(${scale})`;
    const model = modelOf(frame.factor);
    const { width: w, height: h } = viewportOf(model);
    const size = model.bars ? `viewport ${w}×${h}` : `${w}×${h}`;
    frame.label.innerHTML = `<b>${model.name}</b> · ${size} · ${Math.round(scale * 100)}%`;
  }
}

for (const factor of FORM_FACTORS) {
  const button = document.createElement("button");
  button.dataset.id = factor.id;
  button.textContent = factor.label;
  button.addEventListener("click", () => {
    if (enabled.has(factor.id)) enabled.delete(factor.id);
    else enabled.add(factor.id);
    localStorage.setItem(ENABLED_KEY, JSON.stringify([...enabled]));
    render();
  });
  pickers.append(button);
  if (factor.models.length < 2) {
    const { width, height } = factor.models[0];
    button.title = `${width}×${height}`;
    continue;
  }

  const select = document.createElement("select");
  select.setAttribute("aria-label", `${factor.label} model`);
  for (const model of factor.models) {
    select.add(new Option(`${model.name} · ${model.width}×${model.height}`, model.name));
  }
  select.value = modelOf(factor).name;
  select.addEventListener("change", () => {
    chosen[factor.id] = select.value;
    localStorage.setItem(MODELS_KEY, JSON.stringify(chosen));
    enabled.add(factor.id); // picking a model shows it
    localStorage.setItem(ENABLED_KEY, JSON.stringify([...enabled]));
    const frame = frames.get(factor.id);
    if (frame) applyModel(frame);
    render();
  });
  pickers.append(select);
}

reloadButton.addEventListener("click", () => {
  for (const frame of frames.values()) windowOf(frame)?.location.reload();
});

// --- Auto-login --------------------------------------------------------------------------

/**
 * With the username and password `pnpm dev:devices` asked for (scripts/devices.sh), logs in on
 * VITE_DEFAULT_SERVER_URL (or the last server used), before the frames load; the dev server
 * hands over the credentials (devLogin in vite.config.ts). The frames share this page's
 * origin, so its stored session is theirs too. No password, or already logged in: no login.
 */
async function autoLogin() {
  const session = await import("@/api/session");
  if (session.restoreSession()) {
    console.info("[devices] auto-login: already logged in");
    return;
  }
  const res = await fetch("/__dev/login", { cache: "no-store" }).catch(() => undefined);
  if (res?.status !== 200) {
    console.info(
      "[devices] auto-login: no credentials from the dev server. Needs a username and " +
        "password given to `pnpm dev:devices`, and this page opened on localhost.",
    );
    return;
  }
  const { username, password } = (await res.json()) as { username: string; password: string };
  const serverUrl = session.getLastServerUrl() ?? import.meta.env.VITE_DEFAULT_SERVER_URL ?? "";
  try {
    await session.login({ serverUrl, username, password, personal: true });
  } catch (e) {
    console.warn("[devices] auto-login failed", e);
    const { ApiError } = await import("@/api/client");
    if (e instanceof ApiError && e.isAuthError) {
      alert(`Auto-login failed: wrong username or password ("${username}").`);
    }
  }
}

await autoLogin();

new ResizeObserver(layout).observe(stage);
showRoute();
render();
