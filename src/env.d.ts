/// <reference types="vite/client" />

/** Release this build ships: package.json's semantic version (e.g. "1.3.0"). */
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
