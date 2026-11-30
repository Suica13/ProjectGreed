// Validate the packaged Windows page with isolated app data, never the player's save.
const fs = require('node:fs'), path = require('node:path'), net = require('node:net');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('@playwright/test');
const version = require('../project.json').version;
const output = path.resolve('tmp/verification/native');
fs.mkdirSync(output, { recursive: true });
const directory = fs.mkdtempSync(path.join(output, 'localization-'));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  const child = spawn(path.resolve(`build/${version}/ProjectGreed-${version}-windows-x64/ProjectGreed.exe`),
    ['--app-test-port', String(port), '--app-test-data', path.join(directory, 'data'), '--app-test-export', path.join(directory, 'exports')],
    { windowsHide: true, stdio: 'ignore' });
  let browser;
  try {
    for (let attempt = 0; attempt < 150; attempt++) {
      try { if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) break; } catch {}
      assert.equal(child.exitCode, null, 'native host must remain running');
      await delay(100);
    }
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
    let page;
    for (let attempt = 0; attempt < 300; attempt++) {
      page = browser.contexts().flatMap(c => c.pages()).find(p => p.url().includes('projectgreed.localhost'));
      if (page) break;
      await delay(100);
    }
    assert.ok(page, 'packaged native page: ' + browser.contexts().flatMap(c => c.pages()).map(p => p.url()).join(', '));
    await page.waitForFunction(() => typeof assetsReady !== 'undefined' && assetsReady);
    await page.locator('#profileCompanyName').fill('Native Audit');
    await page.locator('#profileOnboarding input[value="EFSF"]').check();
    await page.locator('#profileOnboardingConfirm').click();
    await page.evaluate(() => {
      const profile = ProfileSave.encodeData();
      profile.economy.contactTasks = ContactTasks.tasks.map(t => ({ id: t.id, status: 'accepted', progress: 0, progressVersion: t.progressVersion }));
      ProfileSave.importData(profile);
    });
    await page.reload();
    await page.waitForFunction(() => assetsReady);
    const results = [];
    for (const language of ['en', 'ja']) {
      const dictionary = JSON.parse(fs.readFileSync(`client/locales/${language}.json`, 'utf8'));
      const keys = [
        ...require('../shared/contact-tasks.js').tasks.flatMap(t => ['name', 'description', 'ending', 'objectiveText', 'rulesText'].map(f => t[f]).filter(Boolean)),
        ...require('../shared/pilot-talents.json').flatMap(t => [t.name, t.description]),
        ...require('../shared/unit-plugins.json').flatMap(t => [t.name, t.description]),
        '锁定手机屏幕旋转', '动态单位阴影（地图光照）', '隐藏驾驶员对话（包括提示音）',
      ].map(s => s.trim().replace(/\s+/g, ' '));
      const result = await page.evaluate(async ({ language, dictionary, keys }) => {
        I18n.setLanguage(language); ContactUI.open('contactTasks');
        const missing = [], normalize = s => s.trim().replace(/\s+/g, ' ');
        for (const key of keys)
          if (UI_LOCALES[language][key] !== dictionary[key]) missing.push('Packaged dictionary mismatch: ' + key);
        for (const task of ContactTasks.tasks) {
          document.querySelector(`#contactTasks [data-task-id="${task.id}"]`).click();
          I18n.refresh();
          const rendered = document.querySelector('#contactTasks .contact-task-description').textContent;
          if (normalize(rendered) !== normalize(dictionary[normalize(task.description)])) missing.push(task.id);
        }
        for (const id of ['shellLobby', 'shellHangar', 'shellFormation', 'shellWarehouse', 'shellPilots', 'shellFacilities', 'shellItemStorage', 'shellProduction', 'shellMissions', 'shellContactMerchants', 'shellContactSupply', 'shellCatalog', 'shellDevelopment', 'shellEncyclopedia', 'shellSettings']) {
          document.getElementById(id).click(); I18n.refresh();
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          let node;
          while ((node = walker.nextNode())) {
            if (node.parentElement.closest('script,style,input,textarea,[data-i18n-ignore]')) continue;
            const text = node.textContent.trim();
            const pattern = language === 'en' ? /[\u3400-\u9fff]/ : /[这该为从时个击军战舰驾驶员奖锁买发动伤强载队围级经验资阶设选闭开关护卫联络务]/;
            if (pattern.test(text)) missing.push(id + ': ' + text);
          }
        }
        return { language, tasks: ContactTasks.tasks.length, missing: [...new Set(missing)] };
      }, { language, dictionary, keys });
      results.push(result);
      await page.screenshot({ path: path.join(directory, `settings-${language}.png`) });
      await page.locator('#closeClientSettings').click();
    }
    fs.writeFileSync(path.join(directory, 'report.json'), JSON.stringify(results, null, 2));
    for (const result of results) assert.deepEqual(result.missing, [], result.language);
    console.log(JSON.stringify({ version, directory, results }, null, 2));
  } finally {
    await browser?.close();
    child.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
