/* Weapon inspection uses the same compiled attack steps and target modifiers as combat. */
"use strict";
const WeaponInfo = (() => {
  function pluginBaseline(source, unit) {
    if (typeof UnitPlugins === "undefined") return null;
    let base = UnitPlugins.baseOf(source);
    if (base === source && unit?.plugins?.some(Boolean) && typeof UnitModels !== "undefined") {
      const model = UnitModels[unit.model];
      if (model) {
        const modified = UnitPlugins.apply(model, unit.plugins,unit.unitGrowth);
        const weapon = [...modified.weapons, ...modified.skills].find(weapon => weapon.id === source.id);
        if (weapon) base = UnitPlugins.baseOf(weapon);
        if (!weapon || base === weapon) return null;
      }
    }
    if (base === source) return null;
    return unit ? Rules.weaponStats(base, unit) : base;
  }
  function damageSignature(weapon) {
    return JSON.stringify((weapon.attack?.strikes || []).map(strike => {
      const components = strike.damageComponents || weapon.damageComponents;
      return Rules.roundDamage((components ? Object.values(components).reduce((sum, value) => sum + value, 0) : weapon.damagePerShot || 0) * (strike.damageMultiplier ?? 1));
    }));
  }
  const environmentLabels = {
    ground: "对地",
    air: "对空",
    water: "对水",
    space: "对宇宙",
  };
  const sizeLabels = { small: "对小型", medium: "对中型", large: "对大型" };
  const componentLabels = {
    beam: "光束",
    shell: "实弹",
    melee: "格斗",
    meleeBeam: "格斗光束",
    meleeShell: "格斗实弹",
    meleeAP: "格斗穿甲",
    beamAP: "光束穿甲",
    shellAP: "实弹穿甲",
    meleeBeamAP: "格斗光束穿甲",
    meleeShellAP: "格斗实弹穿甲",
  };
  const partLabels = {
    head: "头部",
    backpack: "背包",
    leftArm: "左臂",
    rightArm: "右臂",
    LegL: "左腿",
    LegR: "右腿",
    leftLeg: "左腿",
    rightLeg: "右腿",
  };
  const node = (tag, className = "", label = "") => {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (label) item.textContent = label;
    return item;
  };
  const amount = (value) => (Number.isFinite(value) ? Math.round(value) : 0);
  const percent = (factor) => Math.round((factor ?? 1) * 100) + "%";
  function badge(label, factors) {
    const damage = factors.damage ?? 1;
    const accuracy = factors.accuracy ?? 1;
    const compact = damage === accuracy;
    const text = compact
      ? label + " 伤/命 " + percent(damage)
      : label + " 伤" + percent(damage) + " 命" + percent(accuracy);
    const tone =
      damage > 1 || accuracy > 1 ? " bonus" : damage < 1 || accuracy < 1 ? " penalty" : "";
    const item = node("span", "weapon-effect-tag" + tone, text);
    item.title = compact
      ? "伤害与命中均为基础值的 " + percent(damage)
      : "伤害为基础值的 " + percent(damage) + "，命中为基础值的 " + percent(accuracy);
    return item;
  }
  function effects(weapon, extended = false) {
    const tags = node("div", "weapon-effect-tags");
    if (WeaponClasses.shipCannon(weapon, weapon.shipWeapon))
      tags.append(badge("舰炮", { damage: 1, accuracy: Rules.catalog.conversionRules.weapons.shipCannonAccuracy ?? 0.85 }));
    const environments = extended ? ["ground", "air", "water", "space"] : ["ground", "air"];
    for (const key of environments) {
      const factor =
        key === "air" && ["bomb", "mortar", "nuke"].includes(weapon.special?.type)
          ? 0
          : (weapon.targetModifiers?.[key] ?? 1);
      tags.append(badge(environmentLabels[key], { damage: factor, accuracy: factor }));
    }
    const sizes = extended ? ["small", "medium", "large"] : ["small", "large"];
    for (const key of sizes) {
      tags.append(badge(sizeLabels[key], weapon.antiSize?.[key] || { damage: 1, accuracy: 1 }));
    }
    return tags;
  }
  function flow(weapon) {
    const list = node("ol", "weapon-flow");
    let time = 0;
    const start = weapon.attack?.startAnimation ?? weapon.clip;
    if (start) {
      const item = node("li");
      item.append(node("time", "", "0.00s"), node("span", "", "起手动作 · " + start));
      list.append(item);
    }
    for (const step of weapon.attack?.steps || []) {
      const repeat = step.repeat ?? 1;
      for (let i = 0; i < repeat; i++) {
        time = Math.round((time + step.delay) * 1000000) / 1000000;
        const item = node("li");
        item.append(node("time", "", time.toFixed(2) + "s"));
        const parts = [];
        if (step.animation) parts.push("动作 " + step.animation);
        if (step.weaponDisplayIndex !== undefined)
          parts.push("武器显示状态 " + step.weaponDisplayIndex);
        if (step.shots) {
          parts.push("发射 " + step.shots + " 发");
          if (step.muzzleIndex !== undefined) parts.push("炮口 " + (step.muzzleIndex + 1));
          const damage = step.damageComponents || weapon.damageComponents || {};
          const multiplier = step.damageMultiplier ?? 1;
          const channels = Object.entries(WeaponSequence.roundComponents(damage, multiplier))
            .map(([key, value]) => (componentLabels[key] || key) + " " + amount(value))
            .join(" + ");
          if (channels) parts.push("单发 " + channels);
          if (weapon.hitsPerShot > 1) parts.push("每发 " + weapon.hitsPerShot + " 段");
          if (step.accuracy !== undefined) parts.push("原始命中 " + amount(step.accuracy) + "%");
          if (step.moduleId) parts.push("模块 " + step.moduleId);
          if (step.requiredParts?.length)
            parts.push(
              "需要 " + step.requiredParts.map((part) => partLabels[part] || part).join(" / "),
            );
        }
        if (parts.length) item.append(node("span", "", parts.join(" · ")));
        else item.append(node("span", "", "间隔"));
        list.append(item);
      }
    }
    if (!list.children.length) list.append(node("li", "", "无攻击步骤数据"));
    return list;
  }
  // All weapon surfaces use the compiled strikes, including multi-hit and mixed payloads.
  const roundsFor = (weapon, unit) =>
    unit && Rules.attackRounds
      ? Rules.attackRounds(typeof game !== "undefined" && game ? game : { round: 0, units: [] }, unit, weapon)
      : WeaponClasses.rounds(weapon);
  function icon(weapon) {
    const kind = WeaponClasses.classify(weapon), image = node("img", "weapon-type-icon");
    const source = weapon.sourceName || weapon.sourceWeapon || weapon.id || "",
      effects = [...(weapon.muzzleEffects || []), weapon.projectile?.texture || "", weapon.sound?.file || ""].join(" "),
      variant = weapon.remote?.kind === "incom" || /(?:^|_)Incom(?:_|$)/i.test(source) ? "incom" :
        kind === "sniper" && weapon.type === "shell" ? "sniper" :
        kind === "bazooka" && (/Shotgun|Scatter/i.test(source) || /散弹|霰弹|扩散/.test(weapon.name) || /ShotGunMode/i.test(weapon.hitEffect || "")) ? "shell_scatter_bazooka" :
        /Railgun|RailShell/i.test(effects) || /磁轨炮|电磁炮/.test(weapon.name) ? "railgun" :
          WeaponClasses.wristWeapon(weapon) || /(?:^|_)Arm_(?:BR|BSG|BMG|MG|GL|MS)(?:_|$)/i.test(source) ? "wrist" : kind;
    image.src = ART.assets[ART.weaponIcons[variant]];
    image.alt = I18n.text(WeaponClasses.labels[kind]);
    image.dataset.weaponClass = kind;
    image.dataset.weaponIcon = variant;
    image.width = image.height = 48;
    return image;
  }
  function summary(source, options = {}) {
    const { unit, target, response = "counter", isCounter = false } = options;
    const weapon = unit ? Rules.weaponStats(source, unit) : source;
    const baseline = pluginBaseline(source, unit);
    const strikes = unit
      ? Rules.availableStrikes(unit, weapon, target)
      : weapon.attack?.strikes || [];
    const pilotModel = unit ? Rules.modelOf(unit) : null;
    const pilotDamage = (1 + (pilotModel?.attackBonuses?.[weapon.type === "melee" ? "melee" : "shooting"] || 0) / 100) * PilotSystem.weaponDamageModifier(pilotModel?.pilotModifiers, weapon) * (1 + (pilotModel?.talentEffects?.[weapon.type === "melee" ? "melee" : "shooting"] || 0)) * (1 + (pilotModel?.talentEffects?.damage || 0));
    const pilotAccuracy = pilotModel?.pilotModifiers?.accuracy ?? 1;
    const groups = new Map(),
      attributes = new Set();
    let total = 0;
    for (const strike of strikes) {
      const components = strike.damageComponents || weapon.damageComponents;
      const damage = Rules.roundDamage(
        (components
          ? Object.values(components).reduce((sum, value) => sum + value, 0)
          : weapon.damagePerShot || 0) * (strike.damageMultiplier ?? 1) * pilotDamage,
      );
      const key = Number(damage.toFixed(6));
      groups.set(key, (groups.get(key) || 0) + 1);
      total += damage;
      for (const [channel, value] of Object.entries(components || {}))
        if (value > 0) attributes.add(componentLabels[channel] || channel);
    }
    if (!attributes.size) attributes.add(Rules.typeNames[weapon.type] || weapon.type);
    const number = (value) => Math.round(value).toLocaleString();
    const root = node("div", "weapon-summary weapon-layout");
    const heading = node("div", "weapon-summary-heading");
    heading.append(node("strong", "weapon-name", weapon.name));
    const tags = node("div", "weapon-attributes");
    for (const attribute of attributes) tags.append(node("span", "weapon-attribute", attribute));
    if (!options.compact) for (const kind of WeaponClasses.tags(weapon)) tags.prepend(classBadge(weapon, kind));
    heading.append(tags);
    const visual = node("div", "weapon-visual-row"), energy = node("div", "weapon-energy");
    energy.append(node("span", "weapon-stat-label", "EN"), node("strong", "weapon-en-cost", number(weapon.en || 0)));
    energy.append(node("span", "weapon-stat-label weapon-range-label", "射程"), node("strong", "weapon-range", weapon.min + "–" + weapon.max));
    const identity = node("div", "weapon-identity");
    identity.append(heading, energy);
    visual.append(icon(weapon), identity);
    const damageLine = node("div", "weapon-damage-line");
    const formula = node("div", "weapon-damage-formula");
    for (const [damage, count] of groups) {
      if (formula.childElementCount) formula.append(node("span", "weapon-math-symbol", "+"));
      const term = node("span", "weapon-damage-term");
      term.append(
        node("span", "weapon-hit-count", String(count)),
        node("span", "weapon-math-symbol", "×"),
        node("b", "", number(damage)),
      );
      formula.append(term);
    }
    if (!groups.size) formula.append(node("span", "", "0 × 0"));
    formula.append(
      node("span", "weapon-math-symbol", "="),
      node("strong", "weapon-total-damage", number(total)),
    );
    damageLine.append(formula);
    const forecast =
      unit && target ? attackForecast(unit, target, weapon, response, isCounter) : null;
    const accuracy = node("div", "weapon-accuracy");
    accuracy.append(
      node("span", "weapon-stat-label", "命中率"),
      node("strong", "weapon-hit-rate", number(forecast?.hit ?? weapon.hit * pilotAccuracy) + "%"),
    );
    accuracy.append(
      node("span", "weapon-stat-label", "攻击轮数"),
      node("strong", "weapon-rounds", String(options.rounds ?? roundsFor(weapon, unit))),
    );
    if (forecast) {
      accuracy.classList.add("attack-forecast");
      accuracy.dataset.damage = forecast.damage;
      accuracy.dataset.hit = forecast.hit;
    }
    const statistics = node("div", "weapon-statistics-row");
    statistics.append(damageLine, accuracy);
    root.append(visual, statistics);
    if (baseline) {
      const mark = selector => root.querySelectorAll(selector).forEach(value => value.classList.add("plugin-modified-value"));
      if (weapon.min !== baseline.min || weapon.max !== baseline.max) mark(".weapon-range");
      if (weapon.en !== baseline.en) mark(".weapon-en-cost");
      if (weapon.hit !== baseline.hit) mark(".weapon-hit-rate");
      if (roundsFor(weapon, unit) !== roundsFor(baseline, unit)) mark(".weapon-rounds");
      if (damageSignature(weapon) !== damageSignature(baseline)) mark(".weapon-damage-term b, .weapon-total-damage");
    }
    if (unit?.pilot) {
      if (pilotDamage !== 1) root.querySelectorAll(".weapon-damage-term b, .weapon-total-damage").forEach(n => n.classList.add("plugin-modified-value"));
      if (pilotAccuracy !== 1) root.querySelector(".weapon-hit-rate").classList.add("plugin-modified-value");
      root.querySelector(".weapon-rounds").classList.add("plugin-modified-value");
      root.append(node("small", "weapon-pilot-effects", "已计入驾驶员属性与常驻天赋：伤害 ×" + pilotDamage.toFixed(3) + "，命中 ×" + pilotAccuracy.toFixed(3) + "，轮数按当前机动及射击／格斗计算。实际命中与伤害另受目标、地形和条件技能影响。"));
    }
    if (options.compact) {
      root.classList.add("weapon-summary-compact");
    }
    for (const requirement of weapon.pilotRequirements || []) {
      const label = I18n.text(PilotSystem.labels[requirement.stat] || requirement.stat);
      const current = unit ? PilotSystem.of(unit).stats[requirement.stat] : null;
      const hint =
        I18n.text("驾驶员要求") +
        " · " +
        label +
        " " +
        requirement.operator +
        " " +
        requirement.value +
        (current === null ? "" : " · " + I18n.text("当前") + " " + current);
      root.append(
        node(
          "div",
          unit && !Rules.pilotWeaponAllowed(unit, weapon)
            ? "weapon-unavailable"
            : "weapon-pilot-requirement",
          hint,
        ),
      );
    }
    if (Number.isInteger(weapon.maxUsesPerTurn))
      root.append(
        node(
          "div",
          "weapon-pilot-requirement",
          I18n.text("每回合使用上限") + " " + weapon.maxUsesPerTurn,
        ),
      );
    if (weapon.onHitAPLoss)
      root.append(
        node(
          "div",
          "weapon-pilot-requirement",
          I18n.text("原效果：下回合AP减少25%（AP机制未启用）"),
        ),
      );
    if (weapon.burn)
      root.append(
        node(
          "div",
          "weapon-pilot-requirement",
          I18n.text("命中附加燃烧，持续3回合；每回合结算一次，重复命中刷新时长"),
        ),
      );
    if (weapon.requiresSfsMS)
      root.append(node("div", "weapon-pilot-requirement", I18n.text("需要搭载至少1台MS才能开火")));
    if (weapon.requiresShield)
      root.append(
        node(
          "div",
          unit && !(unit.shield > 0) ? "weapon-unavailable" : "weapon-pilot-requirement",
          I18n.text("需要有效护盾"),
        ),
      );

    if (unit) {
      const broken = Rules.brokenWeaponParts(unit, weapon);
      if (broken.length) root.append(node("div", "weapon-unavailable", "部位损坏，无法使用"));
      else if (Rules.weaponCooldown(unit, weapon))
        root.append(node("div", "weapon-unavailable", "冷却中"));
    }
    return root;
  }
  function inspector(source, options = {}) {
    const details = node("details", "weapon-inspector");
    details.append(node("summary", "", "详细"));
    let rendered = false;
    details.ensureContent = () => {
      if (!details.open || rendered) return;
      const { unit, target, response = "counter", isCounter = false } = options;
      const weapon = unit ? Rules.weaponStats(source, unit) : source;
      const baseline = pluginBaseline(source, unit);
      const body = node("div", "weapon-inspector-body");
      const stats = node("dl", "weapon-detail-stats");
      const rows = [
        ["射程", weapon.min + "–" + weapon.max],
        ["攻击轮数", roundsFor(weapon, unit)],
        ["EN", amount(weapon.en)],
      ];
      if (unit) rows.push(["剩余 EN", amount(unit.en)]);
      if (weapon.pilotRequirements?.length)
        rows.push([
          "本回合可用次数",
          unit ? (unit.pilotWeaponTurnUses?.[weapon.id] ? "0/1" : "1/1") : "1",
        ]);
      if (Number.isInteger(weapon.maxUsesPerTurn))
        rows.push([
          "本回合可用次数",
          unit
            ? Math.max(0, weapon.maxUsesPerTurn - (unit.weaponTurnUses?.[weapon.id] || 0)) +
              "/" +
              weapon.maxUsesPerTurn
            : weapon.maxUsesPerTurn,
        ]);
      if (Number.isInteger(weapon.maxUses))
        rows.push([
          unit ? "剩余次数" : "使用次数",
          unit
            ? Math.max(0, weapon.maxUses - (unit.weaponUses?.[weapon.id] || 0)) + "/" + weapon.maxUses
            : weapon.maxUses,
        ]);
      if (["mortar", "snipe"].includes(weapon.special?.type))
        rows.push(["冷却", "1 " + I18n.text("回合")]);
      if ([weapon, ...(weapon.attack.steps || [])].some(payload => Object.entries(payload.damageComponents || {}).some(([key,value])=>key.endsWith("AP") && value>0)))
        rows.push(["穿甲无视抗性", Math.round((weapon.armorPiercingIgnore ?? Rules.catalog.conversionRules.weapons.armorPiercingIgnore) * 100) + "%"]);
      if (weapon.nativePayload?.DpDamage) rows.push(["DP", amount(weapon.nativePayload.DpDamage)]);
      for (const [label, value] of rows) {
        const modified = baseline && (label === "射程" ? weapon.min !== baseline.min || weapon.max !== baseline.max :
          label === "EN" ? weapon.en !== baseline.en : label === "攻击轮数" ? roundsFor(weapon, unit) !== roundsFor(baseline, unit) : false);
        stats.append(node("dt", "", label), node("dd", modified ? "plugin-modified-value" : "", String(value)));
      }
      body.append(stats);
      if (unit && target)
        body.append(
          node(
            "p",
            "weapon-target-forecast",
            attackForecastText(attackForecast(unit, target, weapon, response, isCounter)),
          ),
        );
      body.append(
        node("p", "weapon-detail-note", "伤害未计入目标防护与条件战斗加成；有驾驶员时包含属性与常驻天赋，次数包含多段命中。"),
      );
      if (weapon.description) body.append(node("p", "", I18n.localized(weapon, "description")));
      const all = (weapon.requiredParts || [])
        .map((part) => I18n.text(partLabels[part] || part))
        .join(" / ");
      const any = (weapon.anyParts || [])
        .map((part) => I18n.text(partLabels[part] || part))
        .join(" / ");
      if (all || any)
        body.append(
          node(
            "p",
            "",
            I18n.text("安装部位：") +
              (all || any) +
              (any ? " · " + I18n.text("任一部位完好即可") : ""),
          ),
        );
      if (weapon.partBreakModifier !== undefined)
        body.append(node("p", "", I18n.text("部位破坏系数") + " " + weapon.partBreakModifier));
      body.append(node("strong", "", "目标倍率（100% 为无修正）"), effects(weapon, true));
      const duration = amount(weapon.attack?.duration ?? 0);
      const timeline = node("details", "weapon-timeline");
      timeline.append(
        node("summary", "", I18n.text("攻击流程") + " · " + duration + "s"),
        flow(weapon),
      );
      body.append(timeline);
      if (weapon.nativeTiming)
        body.append(
          node(
            "small",
            "",
            I18n.text("原 MOD 演出：") +
              amount(weapon.nativeTiming.duration) +
              "s · " +
              I18n.text("原CD") +
              " " +
              amount(weapon.nativeTiming.cooldown) +
              "s",
          ),
        );
      body.append(conversionRules(weapon));
      details.append(body);
      rendered = true;
    };
    details.addEventListener("toggle", details.ensureContent);
    return details;
  }
  function classBadge(weapon, kind = WeaponClasses.classify(weapon)) {
    const badge = node("span", "weapon-class-tag", I18n.text(WeaponClasses.labels[kind]));
    badge.dataset.weaponClass = kind;
    return badge;
  }
  function conversionRules(weapon) {
    const panel = node("details", "weapon-conversion-rules");
    panel.append(node("summary", "", I18n.text("分类与换算规则")));
    const body = node("div", "weapon-rule-body");
    panel.addEventListener("toggle", () => {
      if (!panel.open || body.childElementCount) return;
      const config = Rules.catalog.conversionRules;
      if (config) {
        const table = node("dl", "weapon-rule-grid");
        for (const row of WeaponClasses.rules(weapon, config).filter(row => window.CatalogDeveloper || !/AP/.test(row.label)))
          table.append(node("dt", "", I18n.text(row.label)), node("dd", "", I18n.text(row.value)));
        body.append(table);
      }
      for (const text of [
        "分类只控制数值换算，不改变伤害属性、枪口或发射演出。",
        "AP按武器类型换算，腕部和头部使用专门费用；舰炮保留原费用。通用射程加值只增加最大射程。",
        "光束步枪伤害×1.5，其他光束武器按各自类型规则计算。战舰与MA保留排除规则，战舰不重复叠加机枪减伤。",
        "AP按0.5点四舍五入，伤害按25点取整；EN倍率不为1时向上取整。人工数值差值在换算后应用。",
      ].filter(text => window.CatalogDeveloper || !/^AP/.test(text)))
        body.append(node("p", "", I18n.text(text)));
    });
    panel.append(body);
    return panel;
  }
  function encyclopediaLink(weapon) {
    const link = node("a", "weapon-encyclopedia-link", I18n.text("查看图鉴"));
    link.href = "#" + Encyclopedia.weaponAnchor(weapon);
    link.onclick = (event) => {
      event.preventDefault();
      Encyclopedia.openWeapon(weapon);
    };
    return link;
  }
  function card(weapon, content = null, options = {}) {
    const wrapper = node("article", "weapon-card");
    wrapper.dataset.weaponId = weapon.id;
    if (content) {
      const rounds = node("div", "weapon-accuracy");
      rounds.append(
        node("span", "weapon-stat-label", "攻击轮数"),
        node("strong", "weapon-rounds", String(options.rounds ?? roundsFor(weapon, options.unit))),
      );
      content.append(rounds);
    }
    wrapper.append(content || summary(weapon, options));
    const details = inspector(weapon, options);
    if (options.encyclopediaLink || options.users) {
      const footer = node("div", "weapon-card-footer");
      const references = node("div", "weapon-reference-actions");
      if (options.encyclopediaLink) references.append(encyclopediaLink(weapon));
      references.append(Encyclopedia.usersButton(weapon));
      footer.append(details, references);
      wrapper.append(footer);
    } else wrapper.append(details);
    if (window.CatalogDeveloper)
      window.CatalogDeveloper.decorateWeapon(wrapper, weapon, !!options.encyclopediaLink);
    return wrapper;
  }
  return { effects, summary, inspector, card, encyclopediaLink, conversionRules, classBadge };
})();
