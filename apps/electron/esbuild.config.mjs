import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { config } from "dotenv";

config({
  path: "../../.env",
  quiet: true,
});

import { TsconfigPathsPlugin } from "@esbuild-plugins/tsconfig-paths";
import { sentryEsbuildPlugin } from "@sentry/esbuild-plugin";
import esbuild from "esbuild";

const ENV_WHITELIST = [
  "NODE_ENV",
  "DESKTOP_URL",
  "API_URL",
  "CLOUD_URL",
  "WEB_URL",
  "SENTRY_DESKTOP_DSN",
];

const env = {};
for (const key of ENV_WHITELIST) {
  env[`process.env.${key}`] = `"${process.env[key]}"`;
}

const isDev = process.argv[2] === "development";

// Build with the same toolchains as the core. Keep executables out of app.asar.
if (process.platform === "darwin") {
  mkdirSync("binaries", { recursive: true });
  execFileSync(
    "xcrun",
    [
      "clang",
      "-arch",
      "x86_64",
      "-arch",
      "arm64",
      "-mmacosx-version-min=11.0",
      "-fblocks",
      "-Os",
      "-framework",
      "Network",
      "src/network-cost/macos.c",
      "-o",
      "binaries/network-cost",
    ],
    { stdio: "inherit" },
  );
  // Keep the permission request inside the signed BlinkDisk process. The
  // stable Node-API only needs the headers shipped with the build host's Node.
  if (!isDev) {
    execFileSync(
      "xcrun",
      [
        "clang",
        "-arch",
        "x86_64",
        "-arch",
        "arm64",
        "-mmacosx-version-min=11.0",
        "-bundle",
        "-undefined",
        "dynamic_lookup",
        "-fobjc-arc",
        "-fblocks",
        "-Os",
        "-DNAPI_VERSION=8",
        "-I",
        join(dirname(process.execPath), "../include/node"),
        "-framework",
        "Foundation",
        "-framework",
        "UserNotifications",
        "src/notification-permission/macos.m",
        "-o",
        "binaries/notification-permission.node",
      ],
      { stdio: "inherit" },
    );
  }
} else if (process.platform === "win32") {
  mkdirSync("binaries", { recursive: true });
  execFileSync(
    "go",
    [
      "build",
      "-trimpath",
      "-ldflags",
      "-s -w",
      "-o",
      "binaries/network-cost.exe",
      "./src/network-cost/windows.go",
    ],
    {
      stdio: "inherit",
      env: { ...process.env, GOARCH: "amd64", CGO_ENABLED: "0" },
    },
  );
}

const base = {
  minify: !isDev,
  entryPoints: ["./src/index.ts", "./src/preload.ts"],
  bundle: true,
  outdir: "build",
  target: "node16",
  sourcemap: true,
  plugins: [
    TsconfigPathsPlugin({ tsconfig: "./tsconfig.json" }),
    ...(!isDev
      ? [
          sentryEsbuildPlugin({
            org: process.env.SENTRY_ORGANIZATION,
            project: process.env.SENTRY_DESKTOP_PROJECT,
            authToken: process.env.SENTRY_AUTH_TOKEN,
            sourcemaps: {
              // Removing to reduce bundle size
              filesToDeleteAfterUpload: [
                "./**/*.map",
                ".*/**/public/**/*.map",
                "./dist/**/client/**/*.map",
              ],
            },
          }),
        ]
      : []),
  ],
  external: ["electron"],
  define: env,
};

const index = {
  ...base,
  banner: {
    js:
      "import { createRequire } from 'module';\n" +
      "const require = createRequire(import.meta.url);",
  },
  entryPoints: ["./src/index.ts"],
  format: "esm",
  platform: "node",
};

const preload = {
  ...base,
  entryPoints: ["./src/preload.ts"],
  format: "cjs",
  platform: "browser",
};

if (isDev) {
  await Promise.all([
    (await esbuild.context(index)).watch(),
    (await esbuild.context(preload)).watch(),
  ]);
} else {
  await Promise.all([esbuild.build(index), esbuild.build(preload)]);
}
