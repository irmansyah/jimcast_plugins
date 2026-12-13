#!/usr/bin/env bash
# Scaffold a working plugin in plugins/<name>.
# Usage: scripts/new-plugin.sh <name>        (lowercase letters, digits, dashes)
set -euo pipefail
name="${1:?usage: new-plugin.sh <name>}"
[[ "$name" =~ ^[a-z][a-z0-9-]*$ ]] || { echo "name must match ^[a-z][a-z0-9-]*$" >&2; exit 1; }
root="$(cd "$(dirname "$0")/.." && pwd)"
dest="$root/plugins/$name"
[ -e "$dest" ] && { echo "plugins/$name already exists" >&2; exit 1; }
id="com.jimcast.plugins.$name"
# item-id prefix: "ext" + initials, e.g. my-timer -> extmt
prefix="ext$(echo "$name" | tr '-' '\n' | cut -c1 | tr -d '\n')"
mkdir -p "$dest/src"

cat > "$dest/package.json" <<JSON
{
  "name": "$id",
  "version": "0.1.0",
  "private": true,
  "license": "MIT",
  "description": "$name plugin",
  "type": "module",
  "main": "dist/index.mjs",
  "scripts": { "build": "tsdown", "dev": "tsdown --watch", "typecheck": "tsc --noEmit" },
  "jimcast": { "capabilities": ["shell", "widget-cli"] },
  "devDependencies": {
    "@jimcast/protocol": "link:../../../jimcast-sdk/packages/protocol",
    "@jimcast/sdk": "link:../../../jimcast-sdk/packages/sdk",
    "@types/node": "^22.0.0",
    "tsdown": ">=0.15.0",
    "typescript": "^5.6.0"
  }
}
JSON

cat > "$dest/tsconfig.json" <<'JSON'
{
  "compilerOptions": {
    "target": "ES2022", "module": "ESNext", "moduleResolution": "Bundler", "lib": ["ES2022"],
    "types": ["node"], "strict": true, "skipLibCheck": true, "noEmit": true,
    "esModuleInterop": true, "isolatedModules": true
  },
  "include": ["src"]
}
JSON

cat > "$dest/tsdown.config.ts" <<'TS'
import { defineConfig } from "tsdown";

// Core copies only dist/ and package.json, so the SDK has to be bundled.
export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  platform: "node",
  target: "node20",
  outDir: "dist",
  clean: true,
  dts: false,
  deps: { alwaysBundle: [/^@jimcast\//] },
});
TS

cat > "$dest/src/index.ts" <<TS
import { createWidget, definePlugin } from "@jimcast/sdk";
import { bootstrapPlugin } from "@jimcast/sdk/runtime";

const OWNS = "$prefix";

export const widget = createWidget({
  section: { title: "$name" },
  cli: {
    owns: OWNS,
    commands: [{ id: "status", title: "Check the plugin", run: async () => "$name is running" }],
  },
  render: (ctx) => ({
    type: "list",
    datas: [{
      id: \`\${OWNS}-hello\`,
      pinned: true,
      attribute: { label1: "Say hello" },
      action: {
        run: async () => { await ctx.showToast("Hello from $name", { style: "success" }); },
        then: "refresh",
      },
    }],
  }),
});

export const plugin = definePlugin({ description: "$name plugin", widgets: [widget] });
export default plugin;
bootstrapPlugin(plugin);
TS

echo "created plugins/$name  (plugin id: $id)"
echo "next: pnpm install && ./scripts/install.sh $name"
