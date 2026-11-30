const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const normalize = s => s.trim().replace(/\s+/g, ' ');
function translator() {
  const context = {
    navigator: { languages: ['en'] }, localStorage: { getItem: () => null, setItem() {} },
    document: { body: { nodeType: 0 }, documentElement: {}, querySelectorAll: () => [] },
    window: { dispatchEvent() {} }, CustomEvent: class {}, Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    UI_LOCALES: Object.fromEntries(['en', 'ja'].map(l => [l, JSON.parse(fs.readFileSync(`client/locales/${l}.json`, 'utf8'))])),
  };
  vm.runInNewContext(fs.readFileSync('client/i18n.js', 'utf8') + ';globalThis.api=I18n;', context);
  return context.api;
}
test('HTML labels, all shared display records and map event text have English output without Chinese fragments', () => {
  const api = translator(), missing = [];
  function check(source, label) {
    if (typeof source !== 'string' || !/[\u3400-\u9fff]/.test(source)) return;
    const rendered = api.text(source).replaceAll('【玩家公司名】', 'Company');
    if (/[\u3400-\u9fff]/.test(rendered)) missing.push({ label, source, rendered });
  }
  function walk(value, label, all = false) {
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      if (['localization', 'notes', 'source'].includes(key)) continue;
      if (item && typeof item === 'object') walk(item, label + '/' + key, all);
      else if (all || /^(name|description|title|text|message|objective|objectiveText|eventName|rulesText|ending|label|hint|tokenName|machineName|targetName)$/.test(key)) {
        if (value.localization?.en?.[key]) assert.doesNotMatch(value.localization.en[key], /[\u3400-\u9fff]/, label);
        else check(item, label + '/' + key);
      }
    }
  }
  for (const name of fs.readdirSync('shared').filter(n => n.endsWith('.json'))) {
    let data = JSON.parse(fs.readFileSync('shared/' + name, 'utf8'));
    if (name === 'pilots.json') data = require('../tools/display-localization.cjs').createLocalizer().pilotCatalog(data);
    walk(data, name);
  }
  for (const task of require('../shared/contact-tasks.js').tasks) walk(task, task.id);
  for (const ref of require('../assets/unit-catalog.json').maps)
    walk(JSON.parse(fs.readFileSync('assets/' + ref, 'utf8')), ref, true);
  const html = fs.readFileSync('client/template.html', 'utf8')
    .replace(/<select\b[^>]*data-i18n-ignore[^>]*>[\s\S]*?<\/select>/g, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/g, '');
  for (const match of html.matchAll(/>([^<>]+)</g))
    if (!match[1].includes('{')) check(match[1].trim(), 'HTML text');
  for (const match of html.matchAll(/(?:title|placeholder|aria-label)="([^"]+)"/g)) check(match[1], 'HTML attribute');
  assert.deepEqual(missing, []);
});
test('pilot talent names and effects have explicit English and Japanese translations', () => {
  const api = translator();
  for (const language of ['en', 'ja']) {
    api.setLanguage(language);
    const d = require('../client/locales/' + language + '.json');
    for (const record of require('../shared/pilot-talents.json'))
      for (const field of ['name', 'description']) {
        const expected = d[normalize(record[field])];
        assert.ok(expected, language + '/' + record.id + '/' + field);
        assert.equal(api.text(record[field]), expected);
      }
  }
});
test('localized multiline records and rendered Japanese retain their source through language changes', () => {
  const api = translator();
  const source = require('../shared/contact-tasks.js').byId.get('efsf-29').description;
  const english = api.text(source);
  assert.equal(api.localized({ description: source.replaceAll('\n', '\r\n') }, 'description'), english);
  api.setLanguage('ja');
  const japanese = api.text(source);
  assert.equal(api.text(japanese), japanese);
  api.setLanguage('en');
  assert.equal(api.text(japanese), english);
  api.setLanguage('zh');
  assert.equal(normalize(api.text(english)), normalize(source));
});
test('Japanese dictionaries contain neither simplified Chinese fragments nor English paragraph fallbacks', () => {
  const en = require('../client/locales/en.json'), ja = require('../client/locales/ja.json');
  const simplified = /[这该为从时个击军战舰驾驶员奖锁买发动伤强载队围级经验资阶设选闭开关护卫联络务]/;
  for (const [source, value] of Object.entries(ja)) {
    assert.doesNotMatch(value, simplified, source);
    if (value === en[source] && value.split(/\s+/).length >= 8)
      assert.doesNotMatch(value, /[A-Za-z][.!?]$/, source);
  }
});
