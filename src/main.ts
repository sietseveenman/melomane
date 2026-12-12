import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./router";
// Applies the saved theme before the first paint.
import "./stores/theme";
// Records plays from the start, whichever page is open.
import "./stores/history";
// Keeps the local catalog in sync, and answers views from it while offline.
import "./stores/catalog";
// Cross-device playback: restores the queue, saves it, notices takeovers.
import "./stores/sync";
// Keep playing: adds similar songs at the end of the queue.
import "./stores/autoplay";
// Favorites: fetches them, and sends changes made offline once back online.
import "./stores/favorites";
import "./styles/tactile.css";
import { installButtonSounds } from "./feedback";

createApp(App).use(router).mount("#app");
// A navigation in flight, so a header link's up sound can wait to see it latch (.is-on).
let navigation: Promise<void> = Promise.resolve();
let navigated = () => {};
router.beforeEach(() => {
  navigation = new Promise((r) => (navigated = r));
});
router.afterEach(() => navigated());
router.onError(() => navigated());
// Buttons click like keys (src/feedback); knobs and switches make their own sounds.
installButtonSounds(document, { settled: () => navigation });

// App shell cache for offline starts (src/pwa/sw.js). Builds only: in dev it would
// serve stale modules.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
}
