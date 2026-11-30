/* 显示文字本地化。单位和武器 ID、战斗结果始终保持原值。 */
const I18n = (() => {
  const normalize = (value) => typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value;
  // JSON descriptions and dialogue use both LF and CRLF. Index the same keys
  // used by text(), including data registered later by bindCatalog().
  for (const dictionary of Object.values(UI_LOCALES))
    for (const [key, value] of Object.entries(dictionary))
      dictionary[normalize(key)] ??= value;
  const supported = ["zh", "ja", "en"],
    storageKey = "projectgreed.language";
  function detect(languages) {
    for (const value of languages || []) {
      const language = String(value).toLowerCase().split(/[-_]/)[0];
      if (supported.includes(language)) return language;
    }
    return "en";
  }
  let language = detect(navigator.languages?.length ? navigator.languages : [navigator.language]);
  try {
    const saved = window.CATALOG_DEVELOPER_MODE ? null : localStorage.getItem(storageKey);
    if (supported.includes(saved)) language = saved;
  } catch {}
  const boundFields = new WeakMap();
  // UI builders sometimes pass an already-translated string into a new node.
  // Retain its unambiguous Chinese source for later language changes. User input
  // and explicitly ignored identity/chat nodes never go through this path.
  const renderedSources = new Map();
  function rememberSource(original, rendered) {
    if (typeof original !== "string" || typeof rendered !== "string") return;
    original = normalize(original);
    if (original !== rendered) {
      if (!renderedSources.has(rendered)) renderedSources.set(rendered, original);
      else if (renderedSources.get(rendered) !== original) renderedSources.set(rendered, null);
      if (renderedSources.size > 8192) renderedSources.delete(renderedSources.keys().next().value);
    }
  }
  const textSources = new WeakMap(),
    attributeSources = new WeakMap(),
    cache = new Map();
  const escape = (value) => value.replace(/[.$*+?^{}()|[\]\\]/g, "\\$&");
  const patterns = Object.keys(UI_LOCALES.en)
    .filter((key) => key.includes("{"))
    .sort((a, b) => b.replace(/\{\w+\}/g, "").length - a.replace(/\{\w+\}/g, "").length)
    .map((key) => {
      const names = [];
      const source = key
        .split(/(\{\w+\})/)
        .map((part) => {
          if (!/^\{\w+\}$/.test(part)) return escape(part);
          names.push(part.slice(1, -1));
          return "(.+?)";
        })
        .join("");
      return { key, names, regex: new RegExp("^" + source + "$") };
    });
  const fragments = Object.keys(UI_LOCALES.en)
    .filter((key) => !key.includes("{"))
    .sort((a, b) => b.length - a.length);
  let fragmentRegex = new RegExp(fragments.map(escape).join("|"), "g");
  function text(value) {
    if (typeof value === "string") value = renderedSources.get(value) ?? value;
    if (language === "zh" && ["LegR", "LegL"].includes(value))
      return value === "LegR" ? "右腿" : "左腿";
    if (
      typeof value !== "string" ||
      language === "zh" ||
      (!/[\u3400-\u9fff]/.test(value) && !Object.hasOwn(UI_LOCALES.en, value.trim()))
    )
      return value;
    const key = normalize(value);
    if (cache.has(key)) return cache.get(key);
    const dictionary = UI_LOCALES[language] || UI_LOCALES.en;
    let translated = dictionary[key] ?? UI_LOCALES.en[key];
    if (translated === undefined) {
      for (const pattern of patterns) {
        const match = pattern.regex.exec(key);
        if (!match) continue;
        const values = Object.fromEntries(
          pattern.names.map((name, index) => [name, text(match[index + 1])]),
        );
        translated = (dictionary[pattern.key] || UI_LOCALES.en[pattern.key]).replace(
          /\{(\w+)\}/g,
          (_, name) => values[name],
        );
        break;
      }
    }
    translated ??= key.replace(fragmentRegex, (key) => dictionary[key] ?? UI_LOCALES.en[key]);
    if (cache.size > 4096) cache.clear();
    cache.set(key, translated);
    rememberSource(key, translated);
    return translated;
  }
  function localized(record, field = "name") {
    if (language === "zh") return record.localization?.zh?.[field] ?? record[field] ?? "";
    const original = record.localization?.zh?.[field] ?? record[field] ?? "";
    const result = (
      record.localization?.[language]?.[field] ??
      UI_LOCALES[language]?.[normalize(original)] ??
      record.localization?.en?.[field] ??
      text(original)
    );
    rememberSource(original, result);
    return result;
  }
  function pilotName(pilot) {
    const profile = typeof PilotSystem !== "undefined" ? PilotSystem.aceProfile(pilot) : null;
    return profile ? localized(profile) : pilot?.custom ? pilot.name : text(pilot?.name || "");
  }
  function bind(record, field = "name", localization = record.localization) {
    let fields = boundFields.get(record);
    if (!fields) boundFields.set(record, (fields = new Set()));
    if (fields.has(field)) return;
    fields.add(field);
    const original = record[field],
      key = field === "kitName" ? "name" : field;
    if (["标准套件", "复合发射器套件"].includes(original)) localization = undefined;
    if (typeof original === "string" && localization) {
      for (const locale of ["en", "ja"])
        if (localization[locale]?.[key]) UI_LOCALES[locale][normalize(original)] = localization[locale][key];
    }
    Object.defineProperty(record, field, {
      enumerable: true,
      configurable: true,
      get() {
        if (language === "zh") return localization?.zh?.[key] ?? original;
        const result = (
          localization?.[language]?.[key] ??
          UI_LOCALES[language]?.[normalize(original)] ??
          localization?.en?.[key] ??
          text(original)
        );
        rememberSource(original, result);
        return result;
      },
    });
  }
  function bindCatalog(catalog) {
    for (const map of Object.values(catalog.maps || {})) {
      bind(map);
      bind(map, "description");
    }
    for (const prefab of catalog.prefabs) {
      bind(prefab);
      bind(prefab, "description");
      for (const kit of prefab.weaponKits) bind(kit);
      for (const weapon of Object.values(prefab.weapons)) bind(weapon);
      for (const skill of prefab.skills || []) {
        bind(skill);
        bind(skill, "description");
      }
    }
    for (const model of Object.values(catalog.models)) {
      bind(model);
      bind(model, "description");
      bind(model, "kitName", model.kitLocalization);
      for (const weapon of model.weapons) bind(weapon);
      for (const skill of model.skills || []) {
        bind(skill);
        bind(skill, "description");
      }
    }
    rebuildFragments();
    cache.clear();
  }
  function rebuildFragments() {
    fragmentRegex = new RegExp(
      Object.keys(UI_LOCALES.en)
        .filter((key) => !key.includes("{"))
        .sort((a, b) => b.length - a.length)
        .map(escape)
        .join("|"),
      "g",
    );
  }
  const ignored = (element) =>
    element?.closest('script,style,[contenteditable="true"],[data-i18n-ignore]');
  function translateNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (ignored(node.parentElement) || node.parentElement?.closest("input,textarea")) return;
      let source = textSources.get(node);
      if (!source || node.nodeValue !== source.rendered)
        source = { original: renderedSources.get(node.nodeValue) ?? node.nodeValue };
      source.rendered = text(source.original);
      textSources.set(node, source);
      if (node.nodeValue !== source.rendered) node.nodeValue = source.rendered;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || ignored(node)) return;
    for (const key of ["title", "aria-label", "placeholder", ...(node.tagName === "OPTGROUP" ? ["label"] : [])]) {
      if (!node.hasAttribute(key)) continue;
      const entries = attributeSources.get(node) || {};
      let source = entries[key];
      if (!source || node.getAttribute(key) !== source.rendered)
        source = {
          original: renderedSources.get(node.getAttribute(key)) ?? node.getAttribute(key),
        };
      source.rendered = text(source.original);
      entries[key] = source;
      attributeSources.set(node, entries);
      if (node.getAttribute(key) !== source.rendered) node.setAttribute(key, source.rendered);
    }
    // Translate form hints, never player-entered values or textarea contents.
    if (["INPUT", "TEXTAREA"].includes(node.tagName)) return;
    for (const child of node.childNodes) translateNode(child);
  }
  let observer;
  const observe = () =>
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["aria-label", "title", "placeholder", "label"],
    });
  function refresh() {
    observer?.disconnect();
    translateNode(document.body);
    document.documentElement.lang = language === "zh" ? "zh-CN" : language;
    for (const button of document.querySelectorAll("[data-language]")) {
      const selected = button.dataset.language === language;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("active", selected);
    }
    if (observer) observe();
  }
  function setLanguage(value) {
    if (!supported.includes(value)) return;
    language = value;
    cache.clear();
    try {
      if (!window.CATALOG_DEVELOPER_MODE) localStorage.setItem(storageKey, language);
    } catch {}
    window.dispatchEvent(new CustomEvent("language-change", { detail: language }));
    refresh();
  }
  function start() {
    observer = new MutationObserver((records) => {
      observer.disconnect();
      const roots = new Set();
      for (const record of records)
        for (const node of record.type === "childList" ? record.addedNodes : [record.target])
          if (node.isConnected) roots.add(node);
      for (const node of roots) {
        let parent = node.parentNode;
        while (parent && !roots.has(parent)) parent = parent.parentNode;
        if (!parent) translateNode(node);
      }
      observe();
    });
    for (const button of document.querySelectorAll("[data-language]"))
      button.onclick = () => setLanguage(button.dataset.language);
    refresh();
  }
  return {
    detect,
    text,
    localized,
    pilotName,
    bindCatalog,
    start,
    setLanguage,
    refresh,
    get language() {
      return language;
    },
  };
})();
