/* Lossless storage encoding. Runtime callers still work with ordinary objects. */
"use strict";
const SaveCodec = (() => {
  // Deduplicate exact chassis state without relying on mutable catalog defaults.
  function packStorage(store) {
    if (!store?.storage || store.storagePacked) return store;
    const fields = new Set(["unitId","kitId","unitGrowth","plugins","hp","en","destroyed","brokenParts","moduleHp","armorOrigin"]);
    const templates=[], indices=new Map(), storage={...store.storage};
    for (const kind of ["units","ships","deliveries"]) {
      if (!Array.isArray(storage[kind])) continue;
      storage[kind]=storage[kind].map(item=>{
        const common=Object.create(null), unique=Object.create(null);
        for (const [key,value] of Object.entries(item)) (fields.has(key)?common:unique)[key]=value;
        const key=JSON.stringify(common);
        if (!indices.has(key)) { indices.set(key,templates.length);templates.push(common); }
        return [indices.get(key),unique];
      });
    }
    const {storage:original,...rest}=store;
    const packed={...rest,storagePacked:{version:1,templates,storage}};
    return JSON.stringify(packed).length<JSON.stringify(store).length ? packed : store;
  }
  function unpackStorage(store) {
    if (!store || !Object.hasOwn(store,"storagePacked")) return store;
    const packed=store.storagePacked;
    if (store.storage!==undefined || packed?.version!==1 || !Array.isArray(packed.templates) ||
        packed.templates.length>20000 || !packed.storage || typeof packed.storage!=="object" || Array.isArray(packed.storage))
      throw Error("仓储压缩格式无效");
    const storage={...packed.storage};
    for (const kind of ["units","ships","deliveries"]) {
      const rows=storage[kind];
      if (rows===undefined) continue;
      if (!Array.isArray(rows) || rows.length>20000) throw Error("仓储压缩格式无效");
      storage[kind]=rows.map(row=>{
        if (!Array.isArray(row) || row.length!==2 || !Number.isInteger(row[0]) || row[0]<0 || row[0]>=packed.templates.length ||
            !row[1] || typeof row[1]!=="object" || Array.isArray(row[1])) throw Error("仓储压缩引用无效");
        const template=packed.templates[row[0]];
        if (!template || typeof template!=="object" || Array.isArray(template) || Object.keys(row[1]).some(k=>Object.hasOwn(template,k)))
          throw Error("仓储压缩引用无效");
        // Independent records: later damage or equipment changes must not share objects.
        return JSON.parse(JSON.stringify({...template,...row[1]}));
      });
    }
    const {storagePacked,...rest}=store;
    return {...rest,storage};
  }
  function packClaims(store) {
    const groups = new Map();
    for (const [id, match] of Object.entries(store.claimed || {})) {
      if (!groups.has(match)) groups.set(match, []);
      groups.get(match).push(id);
    }
    const { claimed, ...rest } = store;
    return {
      ...rest,
      claimedPacked: [...groups].map(([match, ids]) => {
        let prefix = ids[0];
        for (const id of ids) {
          let n = 0;
          while (n < prefix.length && prefix[n] === id[n]) n++;
          prefix = prefix.slice(0, n);
        }
        return [match, prefix, ids.map((id) => id.slice(prefix.length))];
      }),
    };
  }
  function unpackClaims(store) {
    if (!store || !Array.isArray(store.claimedPacked) || store.claimed !== undefined)
      throw Error("奖励记录压缩格式无效");
    const claimed = {};
    for (const group of store.claimedPacked) {
      if (!Array.isArray(group) || group.length !== 3) throw Error("奖励记录压缩格式无效");
      const [match, prefix, suffixes] = group;
      if (
        typeof match !== "string" ||
        match.length > 200 ||
        typeof prefix !== "string" ||
        prefix.length > 200 ||
        !Array.isArray(suffixes)
      )
        throw Error("奖励记录压缩格式无效");
      for (const suffix of suffixes) {
        if (typeof suffix !== "string" || prefix.length + suffix.length > 200)
          throw Error("奖励记录压缩格式无效");
        const id = prefix + suffix;
        if (!id || Object.hasOwn(claimed, id)) throw Error("奖励记录重复或无效");
        Object.defineProperty(claimed, id, {
          value: match,
          enumerable: true,
          configurable: true,
          writable: true,
        });
      }
    }
    const { claimedPacked, ...rest } = store;
    return unpackStorage({ ...rest, claimed });
  }
  function decodeRecord(value) {
    return value && Object.hasOwn(value, "claimedPacked") ? unpackClaims(value) : unpackStorage(value);
  }
  function stringify(value) {
    const raw = JSON.stringify(value);
    const compact=packStorage(value);
    const packed = JSON.stringify(value?.claimed && Object.keys(value.claimed).length ? packClaims(compact) : compact);
    return packed.length < raw.length ? packed : raw;
  }
  const parse = (text) => decodeRecord(JSON.parse(text));
  return { packClaims, unpackClaims, packStorage, unpackStorage, decodeRecord, stringify, parse };
})();
if (typeof module !== "undefined") module.exports = SaveCodec;
