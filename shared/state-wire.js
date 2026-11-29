"use strict";
// Optional, per-connection snapshot compression. Operates only AFTER privacy filtering.
const StateWire = (() => {
  const blocked = new Set(["__proto__", "prototype", "constructor"]);
  const copy = (value) => JSON.parse(JSON.stringify(value));
  const equal = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  function delta(before = {}, after = {}, omit = []) {
    const set = Object.create(null),
      remove = [];
    for (const key of Object.keys(before))
      if (!omit.includes(key) && !Object.hasOwn(after, key)) remove.push(key);
    for (const [key, value] of Object.entries(after))
      if (!omit.includes(key) && !equal(before[key], value)) set[key] = value;
    return { set, remove };
  }
  function apply(before, change) {
    if (!change || !change.set || !Array.isArray(change.remove)) throw Error("Invalid state patch");
    const result = { ...before };
    for (const [key, value] of Object.entries(change.set)) {
      if (blocked.has(key)) throw Error("Unsafe state key");
      result[key] = value;
    }
    for (const key of change.remove) {
      if (blocked.has(key)) throw Error("Unsafe state key");
      delete result[key];
    }
    return result;
  }
  function pack(before, after) {
    const previous = new Map(before.game.units.map((unit) => [unit.id, unit])),
      updates = [];
    for (const unit of after.game.units) {
      const change = delta(previous.get(unit.id), unit);
      if (change.remove.length || Object.keys(change.set).length) updates.push([unit.id, change]);
    }
    const ids = after.game.units.map((unit) => unit.id),
      oldIds = before.game.units.map((unit) => unit.id),
      present = new Set(ids);
    return {
      fields: delta(before, after, ["game"]),
      game: delta(before.game, after.game, ["units"]),
      units: updates,
      removed: oldIds.filter((id) => !present.has(id)),
      ...(!equal(ids, oldIds) ? { order: ids } : {}),
    };
  }
  function unpack(before, patch) {
    const units = new Map(before.game.units.map((unit) => [unit.id, unit]));
    for (const id of patch.removed) units.delete(id);
    for (const [id, change] of patch.units) units.set(id, apply(units.get(id), change));
    const game = apply(before.game, patch.game);
    game.units = patch.order
      ? patch.order.map((id) => {
          if (!units.has(id)) throw Error("Missing patch unit");
          return units.get(id);
        })
      : [...units.values()];
    return { ...apply(before, patch.fields), game };
  }
  function identity(state) {
    return JSON.stringify([
      state.room,
      state.matchId,
      state.viewTeam,
      state.you?.id,
      state.you?.seat,
    ]);
  }
  function createEncoder() {
    let before = null,
      sequence = 0;
    return {
      reset() {
        before = null;
      },
      encode(state, batchCache) {
        // Immutable JSON field strings freeze mutable engine actors without
        // parsing a full snapshot, then serializing both sides of every field.
        const fields = serializeFields(state, ["game"], batchCache),
          game = serializeFields(state.game, ["units"], batchCache),
          units = new Map(
            state.game.units.map((unit) => {
              const json = cachedJSON(unit, batchCache),
                previous = before?.units.get(unit.id);
              return [unit.id, previous?.json === json ? previous : { json, fields: null }];
            }),
          ),
          order = JSON.stringify(state.game.units.map((unit) => unit.id)),
          current = { fields, game, units, order, identity: identity(state) },
          next = ++sequence;
        // Compare encoded lengths without allocating a complete board for each
        // tiny delta. Terrain and unchanged armies can dominate the full frame.
        const unitLength = 2 + Math.max(0, units.size - 1) + [...units.values()].reduce((n, unit) => n + unit.json.length, 0);
        const boardLength = jsonObjectLength([...game].map(([key, value]) => [key, value.length]).concat([["units", unitLength]]));
        const fullLength = jsonObjectLength([...fields].map(([key, value]) => [key, value.length]).concat([["game", boardLength], ["wireSequence", String(next).length]]));
        let encoded;
        // Ordered WebSockets retain every delta baseline; explicit sync and identity changes still force a full state.
        const keyframeInterval = units.size >= 48 ? 512 : 128;
        if (before && sequence % keyframeInterval !== 0 && before.identity === current.identity) {
          const updates = [];
          for (const [id, unit] of units) {
            const old = before.units.get(id);
            if (old === unit) continue;
            if (old && !old.fields) old.fields = serializeFields(JSON.parse(old.json));
            if (!unit.fields) unit.fields = serializeFields(JSON.parse(unit.json));
            const change = serializedDelta(old?.fields, unit.fields);
            if (change) updates.push("[" + JSON.stringify(id) + "," + change + "]");
          }
          const patch = jsonObject([
            ["fields", serializedDelta(before.fields, fields) || '{"set":{},"remove":[]}'],
            ["game", serializedDelta(before.game, game) || '{"set":{},"remove":[]}'],
            ["units", "[" + updates.join(",") + "]"],
            ["removed", JSON.stringify([...before.units.keys()].filter((id) => !units.has(id)))],
            ...(order !== before.order ? [["order", order]] : []),
          ]);
          const message = `{"type":"state_delta","sequence":${next},"baseSequence":${next - 1},"patch":${patch}}`;
          if (message.length < fullLength * 0.9) encoded = message;
        }
        if (!encoded) {
          const board = jsonObject([...game, ["units", "[" + [...units.values()].map(unit => unit.json).join(",") + "]"]]);
          encoded = jsonObject([...fields, ["game", board], ["wireSequence", String(next)]]);
        }
        before = current;
        return encoded;
      },
    };
  }
  function cachedJSON(value, cache) {
    if (!cache || !value || typeof value !== "object") return JSON.stringify(value);
    if (!cache.has(value)) cache.set(value, JSON.stringify(value));
    return cache.get(value);
  }
  function serializeFields(value, omit = [], cache) {
    const fields = new Map();
    for (const [key, field] of Object.entries(value)) {
      if (omit.includes(key)) continue;
      const encoded = cachedJSON(field, cache);
      if (encoded !== undefined) fields.set(key, encoded);
    }
    return fields;
  }
  function jsonObjectLength(fields) {
    return 2 + Math.max(0, fields.length - 1) + fields.reduce((n, [key, length]) => n + JSON.stringify(key).length + 1 + length, 0);
  }
  function jsonObject(fields) {
    return (
      "{" + [...fields].map(([key, value]) => JSON.stringify(key) + ":" + value).join(",") + "}"
    );
  }
  function serializedDelta(before = new Map(), after) {
    const set = [],
      remove = [];
    for (const [key, value] of after) if (before.get(key) !== value) set.push([key, value]);
    for (const key of before.keys()) if (!after.has(key)) remove.push(key);
    return set.length || remove.length
      ? `{"set":${jsonObject(set)},"remove":${JSON.stringify(remove)}}`
      : null;
  }
  function createDecoder() {
    let before = null,
      sequence = 0;
    return {
      decode(message) {
        if (message.type === "state_delta") {
          if (!before || message.baseSequence !== sequence || message.sequence !== sequence + 1)
            throw Error("State patch baseline mismatch");
          before = unpack(before, message.patch);
          sequence = message.sequence;
          return copy(before); // Client animation must not mutate the transport baseline.
        }
        if (message.type === "state") {
          const { wireSequence, ...state } = message;
          before = Number.isSafeInteger(wireSequence) ? copy(state) : null;
          sequence = wireSequence || 0;
          return state;
        }
        return message;
      },
    };
  }
  return { createEncoder, createDecoder };
})();
if (typeof module !== "undefined") module.exports = StateWire;
