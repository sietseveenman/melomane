/// <reference types="vite/client" />

/** Release this build ships (major.minor, e.g. "1.0"), from RELEASE (scripts/deploy.sh). */
declare const __RELEASE__: string;

interface ImportMetaEnv {
  /** Prefills the login form's server field (e.g. https://music.example.com). */
  readonly VITE_DEFAULT_SERVER_URL?: string;
}
declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<{}, {}, unknown>;
  export default component;
}
