"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  root = __dirname;
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
require("./tools/compile-contract-force-pools.cjs").generate();
const zlib = require("node:zlib");
const json = (value) => JSON.stringify(value).replace(/</g, "\\u003c");
// HTML 解析器会把字符串里的 </script> 也当作脚本结束符。
// Only remove whitespace/comments: retain global names shared by separate script tags.
const inlineScript = (source) => require("esbuild").transformSync(source, {
  loader: "js",
  target: "esnext",
  minifyWhitespace: true,
  charset: "utf8",
  legalComments: "inline",
}).code.replace(/<\/script/gi, "<\\/script");
if (process.argv.includes("--developer")) {
  require("./tools/build-developer.cjs").buildDeveloper(root);
  process.exit(0);
}
let html = read("client/template.html").replace(
  "__BATTLE_HUD_CSS__",
  () => read("client/battle-hud.css") + "\n" + read("client/mobile-layout.css"),
);
html = html.replace("__LANDSCAPE_VIEWPORT__", () => inlineScript(read("client/landscape-viewport.js")));
html = html.replace("__BATTLEFIELD_CLIMATE__", () => inlineScript(read("shared/battlefield-climate.js")));
html = html.replace("__CLIMATE_EFFECT_PRESETS__", () => {
  const presets = JSON.parse(read("client/climate-effects.json"));
  for (const [name, asset] of Object.entries(presets.assets || {})) {
    if (!asset || asset.startsWith("data:image/")) continue;
    if (!/^assets\/[a-zA-Z0-9_./-]+\.(png|webp)$/i.test(asset) || asset.includes(".."))
      throw Error("Invalid climate asset path: " + name);
    const extension = asset.endsWith(".webp") ? "webp" : "png";
    presets.assets[name] = "data:image/" + extension + ";base64," +
      fs.readFileSync(path.join(root, asset)).toString("base64");
  }
  return "const CLIMATE_EFFECT_PRESETS = " + json(presets) + ";";
});
html = html.replace("__UNIT_SENSORS__", () => inlineScript(read("shared/unit-sensors.js")));
const project = JSON.parse(read("project.json"));
const developmentTree = JSON.parse(read("shared/development-tree.json"));
html = html.replace("__FACTION_DATA__", () => json(JSON.parse(read("shared/factions.json"))));
const pilotData = require("./tools/display-localization.cjs")
  .createLocalizer()
  .pilotCatalog(JSON.parse(read("shared/pilots.json")));
for (const pilot of [
  ...pilotData.named,
  ...pilotData.portraits,
  ...(pilotData.aces || []),
  ...(pilotData.customSkills || []),
  ...(pilotData.aces || []).flatMap((p) => p.skills).filter((s) => s.icon),
]) {
  if (!/^assets\/pilots\/[\w-]+\.png$/.test(pilot.icon))
    throw Error("Invalid pilot icon: " + pilot.id);
  pilot.icon =
    "data:image/png;base64," + fs.readFileSync(path.join(root, pilot.icon)).toString("base64");
}
for (const nodes of Object.values(developmentTree))
  for (const node of nodes) {
    if (!/^assets\/tech-icons\/[\w-]+\.png$/.test(node.icon))
      throw Error("Invalid technology icon: " + node.id);
    node.icon =
      "data:image/png;base64," + fs.readFileSync(path.join(root, node.icon)).toString("base64");
  }
const clientConfig = JSON.parse(read("client/config.json"));
if (typeof clientConfig.defaultServerAddress !== "string")
  throw Error(
    "client/config.json: defaultServerAddress must be a string (empty means manual input)",
  );
if (
  !Array.isArray(clientConfig.presetServers) ||
  clientConfig.presetServers.length < 1 ||
  new Set(clientConfig.presetServers.map((server) => server.id)).size !== clientConfig.presetServers.length ||
  clientConfig.presetServers.some(
    (server) =>
      !/^[a-z][a-z0-9_-]*$/.test(server.id) ||
      typeof server.name !== "string" ||
      !server.name.trim() ||
      typeof server.address !== "string" ||
      !server.address.trim(),
  )
)
  throw Error("client/config.json: at least one valid named presetServer with a unique ID is required");
html = html
  .replaceAll("__PROJECT_NAME__", project.name)
  .replaceAll("__PROJECT_VERSION__", project.version)
  .replace("__PROJECT_META__", json(project))
  .replace("__STARTER_PROFILE__", json(require("./shared/starter-profile.json")))
  .replace("__PRODUCTION_CATALOG__", json(require("./shared/production-data.cjs")))
  .replace("__AI_UNIT_BANS__", json(require("./shared/ai-unit-bans.json")))
  .replace("__CLIENT_CONFIG__", json(clientConfig));
html = html.replace(
  "__UI_LOCALES__",
  json({
    en: JSON.parse(read("client/locales/en.json")),
    ja: JSON.parse(read("client/locales/ja.json")),
  }),
);
function clientCatalogData() {
  const catalog = require("./tools/load-catalog.cjs").loadCatalog({ embedMusic: true });
  catalog.clientData = { developmentTree, pilotData };
  require("./tools/export-combat-rules.cjs").writeReport(catalog);
  const data=Buffer.from(JSON.stringify(require("./shared/asset-pool.js").pack(catalog)));
  return JSON.stringify({catalogEncoding:"gzip-base64",uncompressedBytes:data.length,payload:zlib.gzipSync(data,{level:9}).toString("base64")});
}
require("./tools/build-save-editor.cjs").buildSaveEditor(root);
for (const [key, file] of [
  ["BIOME_TILES", "shared/biome-tiles.js"],
  ["TILEMAP_VIEW", "shared/tilemap-view.js"],
  ["TILEMAP_RENDERER", "client/tilemap-renderer.js"],
  ["MENU_SHELL", "client/menu-shell.js"],
  ["DATA", null],
  ["I18N", "client/i18n.js"],
  ["ASSET_POOL", "shared/asset-pool.js"],
  ["DIALOG", "client/dialog.js"],
  ["FORMATION", "client/formation.js"],
  ["PILOT_DIALOGUE_EDITOR", "client/pilot-dialogue-editor.js"],
  ["UNIT_PREVIEW", "client/unit-preview.js"],
  ["UNIT_CATALOG", "client/unit-catalog.js"],
  ["WEAPON_INFO", "client/weapon-info.js"],
  ["PILOT_REWARDS", "client/pilot-rewards.js"],
  ["REWARD_NOTIFICATIONS", "client/reward-notifications.js"],
  ["PROFILE_SAVE", "client/profile-save.js"],
  ["PROFILE_STORAGE", "client/profile-storage.js"],
  ["SAVE_CODEC", "shared/save-codec.js"],
  ["PROFILE_IDENTITY", "client/profile-identity.js"],
  ["SERVER_ACTIVITIES", "client/server-activities.js"],
  ["DEVELOPMENT_UI", "client/development.js"],
  ["PRODUCTION_UI", "client/production.js"],
  ["ENCYCLOPEDIA", "client/encyclopedia.js"],
  ["IRRADIATION_FX", "client/irradiation-fx.js"],
  ["SPECIAL_TRANSFORMS", "client/special-transforms.js"],
  ["PROFILE_MIGRATIONS", "shared/profile-migrations.js"],
  ["PROFILE_RESET", "shared/profile-reset.js"],
  ["ECONOMY", "shared/economy.js"],
  ["BATTLE_ECONOMY", "shared/battle-economy.js"],
  ["UNIT_PARTS", "shared/unit-parts.js"],
  ["UNIT_SKILLS", "shared/unit-skills.js"],
  ["UNIT_HANGARS", "shared/hangars.js"],
  ["PILOTS", "shared/pilots.js"],
  ["TECHNOLOGY_ERAS", "shared/technology-eras.js"],
  ["DEVELOPMENT", "shared/development.js"],
  ["HANGAR_UI", "client/hangar-ui.js"],
  ["SFS_UI", "client/sfs-ui.js"],
  ["AI_TACTICS", "shared/ai-tactics.js"],
  ["BATTLEFIELD_MODE", "shared/battlefield-mode.js"],
  ["SWEEP_MODE", "shared/contract-mode.js"],
  ["MISSION_MODE", "shared/mission-mode.js"],
  ["MISSION_UI", "client/mission-ui.js"],
  ["NORMAL_FORMS", "shared/normal-forms.js"],
  ["BRIEFING_UI", "client/briefing-ui.js"],
  ["SWEEP_UI", "client/contract-ui.js"],
  ["BATTLEFIELD_UI", "client/battlefield-ui.js"],
  ["SITE_CONTROL", "shared/site-control.js"],
  ["AUTOMATIC_FIRE", "shared/automatic-fire.js"],
  ["ARMOR_COATINGS", "shared/armor-coatings.js"],
  ["CORE", "shared/rules.js"],
  ["WEAPON_SEQUENCE", "shared/weapon-sequence.js"],
  ["WEAPON_CLASSES", "shared/weapon-classes.js"],
  ["MAP_SHADOW_LIGHTING", "client/map-shadow-lighting.js"],
  ["SCENE_GRAPHICS", "client/scene-graphics.js"],
  ["RENDERER", "client/renderer.js"],
  ["SPRITE_EFFECTS", "client/sprite-effects.js"],
  ["DIALOGUE_RANGE", "shared/dialogue-range.js"],
  ["BATTLE_DIALOGUE", "client/battle-dialogue.js"],
  ["DIALOGUE_AUDIO", "client/dialogue-audio.js"],
  ["BATTLEFIELD_WEATHER", "client/battlefield-weather.js"],
  ["BATTLE_SCENE", "client/battle-scene.js"],
  ["BATTLE_WINDOW", "client/battle-window.js"],
  ["WEAPON_EFFECTS", "client/weapon-effects.js"],
  ["CLIENT_SETTINGS", "client/settings.js"],
  ["WEAPON_AUDIO", "client/weapon-audio.js"],
  ["GAME_AUDIO", "client/game-audio.js"],
  ["MUSIC", "client/music.js"],
  ["SKILL_CONTROLS", "client/skill-controls.js"],
  ["APP", "client/app.js"],
  ["BATTLE_ASSETS", "client/battle-assets.js"],
  ["BATTLE_HUD", "client/battle-hud.js"],
  ["BATTLE_PROMPTS", "client/battle-prompts.js"],
  ["STARTUP_LOADING", "client/startup-loading.js"],
  ["UNIT_IDENTITY", "client/unit-identity.js"],
  ["TURN_FLOW", "client/turn-flow.js"],
  ["MAP_CAMERA", "client/map-camera.js"],
  ["PLAYER_PROFILE", "client/player-profile.js"],
  ["CHAT_CHANNELS", "shared/chat-channels.js"],
  ["CHAT", "client/chat.js"],
  ["TEAM_MARKERS", "client/team-markers.js"],
  ["MATCH_RESULTS", "client/match-results.js"],
  ["ATTACK_PLANS", "shared/attack-plans.js"],
  ["MATCH_RECORDS", "shared/match-records.js"],
  ["REPLAY_PLAYER", "client/replay-player.js"],
  ["BATTLE_TASK_LIST", "client/battle-task-list.js"],
  ["LOCAL_RECORDS", "client/local-records.js"],
  ["SETTINGS_LAYOUT", "client/settings-layout.js"],
  ["MOVEMENT_TIMING", "shared/movement-timing.js"],
  ["ROOM_ENGINE", "shared/room-engine.js"],
  ["PLANNING_UI", "client/planning-ui.js"],
  ["MAP_COMBAT", "client/map-combat.js"],
  ["COMBAT_PLAYBACK", "client/combat-playback.js"],
  ["NETWORK", "client/network.js"],
  ["STATE_WIRE", "shared/state-wire.js"],
  ["LOCAL_ROOM", "client/local-room.js"],
  ["LOBBY", "client/lobby.js"],
  ["BASE_PAGE_CONTROLS", "client/base-page-controls.js"],
  ["ROOM", "client/room.js"],
])
  html = html.replace("__" + key + "__", () =>
    key === "DATA"
      ? clientCatalogData()
      : key === "ASSET_POOL" ? inlineScript(require("esbuild").buildSync({
          stdin:{contents:'export { gunzipSync } from "fflate";',resolveDir:root},bundle:true,write:false,
          platform:"browser",format:"iife",globalName:"CatalogInflate",target:"chrome80",minify:true,legalComments:"eof"
        }).outputFiles[0].text + "\n/*! " + read("node_modules/fflate/LICENSE") + " */\n" + read(file))
      : inlineScript((key === "ECONOMY" ? read("shared/contact-zeon.js")+"\n"+read("shared/contact-anaheim.js")+"\n"+read("shared/contact-ce.js")+"\n"+'const EFSF_CONTACT_DATA = '+read("shared/contact-efsf.json")+';\n'+read("shared/contact-tasks.js")+"\n"+'const SUPPLY_POOL_DATA = '+read("shared/supply-pools.json")+';\n'+'const MERCHANT_DATA = '+read("shared/merchant-catalog.json")+';\nconst UNIT_PLUGIN_DATA = '+read("shared/unit-plugins.json")+';\n'+read("shared/unit-growth.js")+"\n"+read("shared/unit-plugins.js")+'\nconst BASE_FACILITY_TYPES = '+read("shared/base-facility-types.json")+';\n'+read("shared/base-facilities.js")+'\n'+read("shared/warehouse.js") + "\n" + read("shared/achievements.js") + "\n" : key === "MISSION_MODE" ? read("shared/mission-commissions.js")+'\n' : key === "SWEEP_MODE" ? "const CONTRACT_FORCE_POOLS = " + read("shared/contract-force-pools.json") + ";\n" + read("shared/contract-forces.js") + "\n" : key === "PILOTS" ? "const PILOT_TALENT_DATA = " + read("shared/pilot-talents.json") + ";\n" + read("shared/pilot-talents.js") + "\n" : key === "PROFILE_SAVE" ? read("client/profile-save-core.js") + "\n" + read("client/profile-onboarding.js") + "\n" : "") + read(file)),
  );
html = html.replace("</body>", () => `<style>${read("client/warehouse.css")}\n${read("client/unit-panels.css")}\n${read("client/base-facilities.css")}\n${read("client/base-pages.css")}\n${read("client/contact.css")}\n${read("client/supply.css")}\n${read("client/supply-delivery.css")}\n${read("client/item-storage.css")}\n${read("client/catalog-filters.css")}</style><script>${inlineScript(read("client/warehouse.js"))}\n${inlineScript(read("client/base-facilities.js"))}\n${inlineScript(read("client/supply-delivery.js").replace("__CONTAINER_ATLAS__","data:image/png;base64,"+fs.readFileSync(path.join(root,"assets/ui/supply-containers.png")).toString("base64")))}\n${inlineScript(read("client/supply.js"))}\n${inlineScript(read("client/contact.js"))}\n${inlineScript(read("client/item-storage.js"))}</script></body>`);
const layout = JSON.parse(read("client/ui-layout.json"));
html = html.replace(
  "</body>",
  () =>
    `<script type="application/json" id="ui-layout-data">${json(layout)}</script><script id="ui-layout-runtime">${inlineScript(read("client/ui-layout.js"))}</script></body>`,
);
html = html
  .replace("__MENU_SHELL_CSS__", () => read("client/menu-shell.css"))
  .replace("__BLUE_THEME_CSS__", () => read("client/blue-theme.css") + "\n" + read("client/contract-ui.css") + "\n" + read("client/briefing-ui.css"));
// Fixed virtual game dimensions keep viewport-sized panels inside landscape black bars.
// Use supported vh/vw fallbacks; CSS selects dynamic units only after feature detection.
// Keep feature queries and the unit definitions themselves intact (no recursive variables).
html = html.replace("__LANDSCAPE_VIEWPORT_CSS__", () => read("client/landscape-viewport.css"));
html = html.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (_, attrs, css) =>
  `<style${attrs}>${css.replace(/(@supports\s*\([^{}]*\))|(--game-v[hw]\s*:[^;{}]+)|(\d*\.?\d+)(dvh|svh|lvh|vh|dvw|svw|lvw|vw)\b/g,
    (match, support, definition, n, unit) => support || definition ||
      `calc(var(--game-v${unit.endsWith("h") ? "h" : "w"}, 1v${unit.endsWith("h") ? "h" : "w"}) * ${n})`)}</style>`);
// Explicit local-only profile grant. Normal builds never embed personal grants.
const grantFlag = process.argv.indexOf("--local-profile-grant");
if (grantFlag >= 0) {
  const grant = JSON.parse(
    fs.readFileSync(path.resolve(root, process.argv[grantFlag + 1]), "utf8"),
  );
  if (typeof grant.playerName !== "string" || !grant.playerName || !grant.award?.id)
    throw Error("Invalid local profile grant");
  const script = `(() => {
    const grant = ${json(grant)};
    if (localStorage.getItem("projectgreed.playerId") !== grant.playerName) return;
    if (Economy.creditActivity(grant.award)) console.info("Local profile inventory grant saved.");
  })();`;
  html = html.replace(
    "</body>",
    () => `<script id="local-profile-grant">${inlineScript(script)}</script></body>`,
  );
}
for (const asset of ["warehouse-unit-topdown.webp", "warehouse-ship-topdown.webp", "contact-ae.png", "contact-efsf.png", "contact-zeon.png", "contact-omni.png", "contact-zaft.png"]) {
  const name = "assets/ui/" + asset;
  const mime = asset.endsWith(".png") ? "image/png" : "image/webp";
  html = html.replaceAll(name, "data:" + mime + ";base64," + fs.readFileSync(path.join(root, name)).toString("base64"));
}
const outputs = [["client.html", html]];
fs.mkdirSync(path.join(root, "public"), { recursive: true });
for (const [name, content] of outputs) {
  const target = path.join(root, "public", name);
  fs.writeFileSync(target, content);
  if (process.argv.includes("--compressed")) {
    fs.writeFileSync(target + ".gz", zlib.gzipSync(content, { level: 6 }));
    fs.writeFileSync(
      target + ".br",
      zlib.brotliCompressSync(content, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }),
    );
  } else {
    // Remove previous generated copies so the default output contains only HTML.
    fs.rmSync(target + ".gz", { force: true });
    fs.rmSync(target + ".br", { force: true });
  }
}
fs.rmSync(path.join(root, "public/index.html"), { force: true });
for (const [name, content] of outputs)
  console.log("Built " + name + ": " + Buffer.byteLength(content) + " bytes");

require("./tools/build-map-editor.cjs").buildMapEditor(root);
require("./tools/build-task-editor.cjs").buildTaskEditor(root);
require("./tools/build-contract-editor.cjs").buildContractEditor(root);

require("./tools/build-unit-editor.cjs").buildUnitEditor(root);

// Keep the distributable HTML beside the other artifacts for this version.
if (grantFlag < 0) {
  const releaseDirectory = path.join(root, "build", project.version);
  fs.mkdirSync(releaseDirectory, { recursive: true });
  // Standalone HTML and its offline management tools keep the same relative paths.
  fs.cpSync(path.join(root, "admin"), path.join(releaseDirectory, "admin"), {
    recursive: true,
    filter: (source) => fs.statSync(source).isDirectory() || source.endsWith(".html"),
  });
  fs.copyFileSync(path.join(root, "public/client.html"),
    path.join(releaseDirectory, `${project.name}-${project.version}.html`));
}
