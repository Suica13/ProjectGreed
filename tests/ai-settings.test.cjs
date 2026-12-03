const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("AI movement setting defaults to three, persists, and only the host controls a live room", () => {
  const nodes = new Map();
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, {
      value: "", checked: false, style: {}, listeners: {},
      addEventListener(name, fn) { this.listeners[name] = fn; },
      before() {}, append() {}, showModal() { this.open = true; }, close() { this.open = false; },
    });
    return nodes.get(id);
  }
  const storage = new Map(), requests = [];
  const context = vm.createContext({
    document: { getElementById: node, createElement: () => node("link"), addEventListener() {} },
    window: { addEventListener() {}, dispatchEvent() {} },
    localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
    I18n: { language: "zh", text: value => value }, location: { protocol: "http:", pathname: "/" },
    CustomEvent: class {},
  });
  const source = fs.readFileSync("client/settings.js", "utf8").split("/* Replay lifecycle adapter:")[0];
  const net = { active: false, request: (...args) => requests.push(args) };
  context.testNetwork = net;
  vm.runInContext(source + "\nconst Net = globalThis.testNetwork;", context);
  assert.equal(vm.runInContext("ClientSettings.aiConcurrentMoves()", context), 3);
  const limit = node("settingsAIMovementLimit");
  limit.value = "1";
  limit.listeners.change({ target: limit });
  assert.equal(JSON.parse(storage.get("projectgreed.settings")).aiConcurrentMoves, 1);
  net.active = true; net.memberId = "guest"; net.snapshot = { hostId: "host", settings: { aiConcurrentMoves: 3 } };
  node("openClientSettings").onclick();
  assert.equal(limit.disabled, true);
  limit.value = "5"; limit.listeners.change({ target: limit });
  assert.equal(requests.length, 0);
  net.memberId = "host";
  node("openClientSettings").onclick();
  assert.equal(limit.disabled, false);
  limit.value = "5"; limit.listeners.change({ target: limit });
  assert.equal(requests[0][0], "set_ai_movement_limit");
  assert.equal(requests[0][1].limit, 5);
});
