import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { defineConfig, lazyPlugins, loadEnv, type Plugin } from "vite-plus";
import vue from "@vitejs/plugin-vue";
import svgLoader from "vite-svg-loader";

/**
 * Emits sw.js (src/pwa/sw.js) with this build's version and the list of files to
 * precache: everything Vite outputs plus the public folder.
 */
/**
 * The release this build ships: package.json's semantic version (e.g. 1.3.0), set with
 * `pnpm version patch|minor|major`. "?" when it is missing or not a semantic version.
 */
function release() {
  try {
    const { version } = JSON.parse(
      readFileSync(new URL("./package.json", import.meta.url), "utf8"),
    ) as { version?: unknown };
    return typeof version === "string" && /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)
      ? version
      : "?";
  } catch {
    return "?";
  }
}

function serviceWorker(): Plugin {
  return {
    name: "melomane-service-worker",
    apply: "build",
    generateBundle(_, bundle) {
      const files = new Set(["index.html", ...Object.keys(bundle), ...readdirSync("public")]);
      // The wood scans are big, and at most one is in use: sw.js caches them when used.
      const precache = [...files]
        .filter((f) => !f.endsWith(".map") && !f.includes("assets/wood-"))
        .sort();
      const source = readFileSync(
        fileURLToPath(new URL("./src/pwa/sw.js", import.meta.url)),
        "utf8",
      );
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source:
          `self.VERSION = ${Date.now()};\n` +
          `self.PRECACHE = ${JSON.stringify(precache)};\n` +
          source,
      });
    },
  };
}

/**
 * Dev only: GET /__dev/login gives dev/devices.html the credentials to log its devices in
 * with: DEV_USERNAME and DEV_PASSWORD, which scripts/devices.sh (`pnpm dev:devices`) asks
 * for. Answers only this machine (the dev server listens on the network with --host), and
 * 204 when either is missing.
 */
function devLogin(): Plugin {
  return {
    name: "melomane-dev-login",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__dev/login", (req, res) => {
        const { DEV_USERNAME: username, DEV_PASSWORD: password } = process.env;
        const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
          req.socket.remoteAddress ?? "",
        );
        if (!local || !username || !password) {
          res.statusCode = 204;
          res.end();
          return;
        }
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify({ username, password }));
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Optional: proxy `/rest/` to a Navidrome server in dev, to test a same-origin setup with an
  // empty server field. Not needed normally: Navidrome allows cross-origin requests.
  const { NAVIDROME_URL } = loadEnv(mode, process.cwd(), "NAVIDROME_");

  return {
    define: {
      __RELEASE__: JSON.stringify(release()),
    },
    fmt: {},
    lint: {
      jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
      rules: { "vite-plus/prefer-vite-plus-imports": "error" },
      options: { typeAware: true, typeCheck: true },
    },
    test: {
      include: ["src/**/*.test.ts"],
      passWithNoTests: true,
    },
    plugins: lazyPlugins(() => [
      vue(),
      serviceWorker(),
      devLogin(),
      svgLoader({
        // Bare `*.svg` imports resolve to a URL (matching the `vite/client` types).
        // Use `?component` for an inline Vue component, `?raw` for the markup string,
        // and `?skipsvgo` for an unoptimized component.
        defaultImport: "url",
        svgoConfig: {
          multipass: true,
          plugins: [
            {
              name: "preset-default",
              params: {
                overrides: {
                  // Keep viewBox so icons scale with CSS width/height.
                  removeViewBox: false,
                },
              },
            },
            // Avoid id collisions (gradients, clipPaths, masks) when several inline SVGs share a page.
            "prefixIds",
          ],
        },
      }),
    ]),
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      proxy: NAVIDROME_URL
        ? { "/rest/": { target: NAVIDROME_URL, changeOrigin: true, secure: true } }
        : undefined,
    },
  };
});
