// [plugin] widget-gallery/src/index.ts

import { createWidget, definePlugin } from "@jimcast/sdk";
import { bootstrapPlugin } from "@jimcast/sdk/runtime";   // Node only
import { CLI_COMMANDS, KEY_ACTIONS, OWNS } from "./commands.js";
import { renderGallery } from "./render.js";

// No id: this is the main widget, its full id is the plugin id (package.json "name").
export const galleryWidget = createWidget({
  section: { title: "Widget Gallery", titleShow: true, querySearchActive: true },
  repeat: { enable: true, seconds: 1 },   // the timer tab counts down by re-rendering

  cli:  { owns: OWNS, commands: CLI_COMMANDS },
  keys: { owns: OWNS, actions: KEY_ACTIONS },

  render: (ctx) => renderGallery(ctx),
});

export const plugin = definePlugin({
  description: "Widget gallery: list, rows, tiles, progress, grid-3, group, text, with CLI and keys.",
  widgets: [galleryWidget],
});

export default plugin;

bootstrapPlugin(plugin);
