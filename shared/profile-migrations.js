/* One-way conversions at storage and import boundaries, never live gameplay APIs. */
"use strict";
const ProfileMigrations = (() => {
  function licensesFromInventory(inventory) {
    if (!inventory || typeof inventory !== "object" || Array.isArray(inventory))
      throw Error("旧库存存档格式无效");
    const licenses = {};
    for (const [id, count] of Object.entries(inventory)) {
      if (!Number.isSafeInteger(count) || count < 0) throw Error("旧库存数量无效：" + id);
      if (count > 0)
        Object.defineProperty(licenses, id.split("__")[0], {
          value: true,
          enumerable: true,
          configurable: true,
        });
    }
    return licenses;
  }
  const retiredUnit = id => id === "HFA_78_3";
  function retireStock(value) {
    if (!value || typeof value !== "object") return value;
    const items = ["units", "ships", "deliveries"].flatMap(k => Array.isArray(value.storage?.[k]) ? value.storage[k] : []);
    const retiredKey = key => retiredUnit(key.split("__")[0]);
    if (!items.some(item => retiredUnit(item.unitId)) &&
        !["inventory", "licenses", "kits"].some(k => Object.keys(value[k] || {}).some(retiredKey))) return value;
    const next = structuredClone(value);
    // Inventory totals include fitted parts. Preserve them when their chassis is retired.
    if (next.pluginInventory === undefined) {
      next.pluginInventory = {};
      for (const item of items) for (const id of item.plugins || [])
        if (id) next.pluginInventory[id] = (next.pluginInventory[id] || 0) + 1;
    }
    for (const kind of ["units", "ships", "deliveries"])
      if (Array.isArray(next.storage?.[kind])) next.storage[kind] = next.storage[kind].filter(item => !retiredUnit(item.unitId));
    for (const key of ["inventory", "licenses", "kits"])
      if (next[key]) for (const id of Object.keys(next[key])) if (retiredKey(id)) delete next[key][id];
    return next;
  }
  function formationUnits(entries) {
    if (!Array.isArray(entries) || !entries.some(e => retiredUnit(e?.unitId))) return entries;
    const indices = new Map(), kept = [];
    entries.forEach((entry,index) => { if (!retiredUnit(entry?.unitId)) { indices.set(index,kept.length); kept.push(entry); } });
    return kept.map(entry => {
      if (!entry.preload) return entry;
      const copy = {...entry}, index = indices.get(entry.preload.carrierIndex);
      if (index === undefined) delete copy.preload;
      else copy.preload = {...entry.preload,carrierIndex:index};
      return copy;
    });
  }
  function economy(value) {
    if (!value || typeof value !== "object") return value;
    value = retireStock(value);
    if (value.schemaVersion >= 3) return value;
    const { inventory, kits, ...current } = value;
    if (current.licenses === undefined && inventory !== undefined)
      current.licenses = licensesFromInventory(inventory);
    // Existing permits remain owned. No legacy permit grants physical stock.
    return { ...current, schemaVersion: 3, inventory: {}, kits: {} };
  }
  function activityStore(state) {
    function rewards(value) {
      if (!value || typeof value !== "object") return value;
      const { inventory, ...current } = value;
      if (current.licenses === undefined)
        current.licenses = inventory === undefined ? {} : licensesFromInventory(inventory);
      return current;
    }
    for (const activity of state.activities || []) activity.rewards = rewards(activity.rewards);
    for (const player of Object.values(state.players || {}))
      for (const mail of player.mail || []) mail.rewards = rewards(mail.rewards);
    return state;
  }
  function battleGame(game) {
    for (const unit of game?.units || []) {
      if (unit.inventoryUnitId !== undefined) unit.deploymentUnitId ??= unit.inventoryUnitId;
      if (unit.inventoryModel !== undefined) unit.deploymentModel ??= unit.inventoryModel;
      delete unit.inventoryUnitId;
      delete unit.inventoryModel;
      // Retired action-point balances are not part of current battle state.
      delete unit.actionPoints;
      delete unit.counterActionPoints;
      delete unit.apPenaltyNextTurn;
    }
    return game;
  }
  return { economy, retireStock, formationUnits, activityStore, battleGame };
})();
if (typeof module !== "undefined") module.exports = ProfileMigrations;
