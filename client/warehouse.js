/* Stored units use paginated icon cards; actions open in a modal. */
window.WarehouseUI = (() => {
  const screen = element("section", "warehouse-screen");
  screen.id = "warehouseScreen";
  screen.hidden = true;
  screen.innerHTML = `<section class="warehouse-main"><header><div class="warehouse-tabs">
    <button id="warehouseUnits" aria-pressed="true">单位</button><button id="warehouseShips" aria-pressed="false">舰船</button></div>
    <button id="warehouseDeliveries">保管库</button><strong id="warehouseCapacity"></strong></header>
    <div class="base-page-toolbar" id="warehouseToolbar"><label for="warehouseSearch"><span>搜索</span><input id="warehouseSearch" type="search" placeholder="搜索" /></label><label for="warehouseFaction"><span>阵营筛选</span><select id="warehouseFaction" aria-label="阵营筛选"></select></label><div id="warehouseSortControl"></div></div>
    <div class="warehouse-yard" id="warehouseYard"><div id="warehouseBays"></div></div>
    <footer><button id="warehouseRepairAll">一键修复</button><div class="warehouse-pagination"><button id="warehousePrevious">上一页</button><span id="warehousePage"></span><button id="warehouseNext">下一页</button></div><button id="warehouseSquadBonuses">编组加成</button></footer></section>`;
  const dialog = element("dialog", "warehouse-dialog");
  dialog.id = "warehouseDialog";
  dialog.setAttribute("aria-labelledby", "warehouseDialogTitle");
  dialog.innerHTML = `<header><div class="warehouse-dialog-heading"><h2 id="warehouseDialogTitle"></h2><div id="warehouseDialogTags" hidden></div></div><button id="warehouseClose" aria-label="关闭">关闭</button></header><div id="warehouseDialogBody"></div>`;
  document.body.append(screen, dialog);
  let kind = "units",
    page = 0, externalReturn = null, panelReturn = null, attributePage = "warehousePrimaryAttributes";
  const defaultScale = UnitPreview.storageScale;
  const cardsPerPage = () => window.matchMedia("(max-width:720px)").matches ? 4 : 10;
  const storedItems = () => [...Economy.snapshot().storage.units, ...Economy.snapshot().storage.ships];
  const currentItem = (item) => storedItems().find((record) => record.id === item.id) || item;
  const statusNames = { destroyed: "完全损毁", damaged: "需要修理", healthy: "状态良好" };
  let repairPending = false;
  byId("warehouseRepairAll").onclick = async () => {
    if (Net.started || repairPending) return;
    repairPending = true;render();
    try {
      const scope = await GameDialog.scope("一键修复");
      if (!scope || Net.started) return;
      const ids = scope === "page" ? [...byId("warehouseBays").querySelectorAll("[data-stock-id]")].map(node=>node.dataset.stockId) : null;
      const quote = Economy.repairQuote(ids);
      if (!quote.items.length) return await GameDialog.alert("没有需要修复的单位");
      const confirmed = await GameDialog.confirm(I18n.text("修复机库单位：{count}台，消耗物资 {supplies}。是否继续？")
        .replace("{count}",quote.items.length).replace("{supplies}",formatNumber(quote.supplies)),{title:I18n.text("一键修复")});
      if (confirmed && !Net.started && Economy.repairAllStoredUnits(quote)) note("全部单位已修复");
    } catch (error) { note(error.message); }
    finally { repairPending = false;render(); }
  };
  byId("warehouseSquadBonuses").onclick = () => {
    const body = openPanel("编组加成");
    body.append(element("p","muted","同一单元格内，由同一玩家控制的四台存活单位按类型组成小队时自动生效；封闭格纳库内的单位不计入。主射击武器额外轮次仍消耗EN，并遵守武器可用次数。"));
    for (const rule of Rules.squadBonusDefinitions) {
      const row = element("article","warehouse-bonus-row");
      row.append(element("strong","",rule.name),element("p","",rule.description)); body.append(row);
    }
  };
  function populateFactions() {
    const select=byId("warehouseFaction"), selected=select.value || "all";
    select.replaceChildren(new Option(I18n.text("全部阵营"),"all"), ...[...new Set(["PMC",...Rules.factions])]
      .map(faction=>new Option(PlayerProfile.displayFaction(faction),faction)));
    select.value=selected;
  }
  populateFactions();
  window.addEventListener("language-change",populateFactions);
  for(const id of ["warehouseSearch","warehouseFaction"]) byId(id)[id==="warehouseSearch"?"oninput":"onchange"]=()=>{page=0;render();};
  BasePageControls.sortMenu("warehouseSortControl",[["name","名称排序"],["era","年代排序"],["cost","COST排序"]],rule=>{
    const records=Economy.snapshot().storage[kind];
    const model=item=>UnitPlugins.apply(UnitModels[item.unitId+"__"+item.kitId],item.plugins,item.unitGrowth);
    const era=item=>Math.min(...(model(item).tags || []).filter(tag=>Rules.eras.includes(tag)).map(Rules.technologyWeight),Infinity);
    records.sort((a,b)=>(rule==="cost"?model(a).cost-model(b).cost:rule==="era"?era(a)-era(b):0) ||
      model(a).name.localeCompare(model(b).name,I18n.language) || a.slot-b.slot);
    Economy.reorderStoredUnits(kind,records.map(item=>item.id));page=0;render();
  });
  function finishExternal() { const callback = externalReturn; externalReturn = null; callback?.(); }
  byId("warehouseClose").onclick = () => {
    if (panelReturn) return panelReturn();
    dialog.close(); finishExternal();
  };
  dialog.addEventListener("cancel", event => {
    if (panelReturn) { event.preventDefault(); panelReturn(); }
    else finishExternal();
  });
  function openPanel(title) {
    panelReturn = null;
    dialog.classList.remove("is-unit-details");
    byId("warehouseDialogTitle").textContent = title;
    byId("warehouseDialogTags").replaceChildren();
    byId("warehouseDialogTags").hidden = true;
    const body = byId("warehouseDialogBody");
    body.replaceChildren();
    if (!dialog.open) dialog.showModal();
    return body;
  }
  function growthChoices(item){
    const box=element("section","unit-growth-choices"),g=UnitGrowth.normalize(item.unitGrowth);
    for(const [kind,list,level,title] of [["trait",UnitGrowth.traits,2,"单位特性"],["elite",UnitGrowth.elites,6,"精英技能"]]){
      box.append(element("h3","",I18n.text(title)));
      if(g[kind]){const selected=list.find(t=>t.id===g[kind]);box.append(element("p","",I18n.text(selected.name)+" · "+UnitPreview.growthDescription(selected,kind,g)));continue;}
      if(g.level<level){box.append(element("p","","Lv"+level+" · "+I18n.text("升级后解锁")));continue;}
      const select=element("select","unit-growth-choice");select.dataset.growthKind=kind;
      for(const feature of list){const option=element("option","",I18n.text(feature.name)+" — "+UnitPreview.growthDescription(feature,kind,g));option.value=feature.id;select.append(option);}
      const button=element("button","",I18n.text("选择并固定"));button.disabled=Net.started;
      button.onclick=async()=>{
        if(Net.started)return;
        if(!await GameDialog.confirm(I18n.text("选定后不可更换，是否确认？")))return;
        if(Net.started)return;
        try{if(Economy.chooseUnitGrowth(item.id,kind,select.value)){render();showUnit(currentItem(item));}}catch(error){note(error.message);}
      };box.append(select,button);
    }return box;
  }
  function resourcesPanel(item, model, detail=false) {
    const resources = element("div", "warehouse-card-resources");
    for (const [key, label] of (detail?[["hp","HP"],["en","EN"]]:[["hp","HP"]])) {
      const bar = element("div", "warehouse-resource " + key), fill = element("span", "warehouse-resource-fill"),
        value = Math.max(0, Math.min(model[key], item[key] ?? model[key]));
      fill.style.width = (value / Math.max(1, model[key])) * 100 + "%";
      bar.setAttribute("role", "meter");
      bar.setAttribute("aria-label", label);
      bar.setAttribute("aria-valuemin", "0");
      bar.setAttribute("aria-valuemax", String(model[key]));
      bar.setAttribute("aria-valuenow", String(value));
      const text = element("span", "warehouse-resource-label", `${label} ${formatNumber(value)} / `),
        maximum = element("span", UnitPlugins.baseOf(model)[key] !== model[key] ? "plugin-modified-value" : "", formatNumber(model[key]));
      text.append(maximum);
      bar.append(fill, text);
      resources.append(bar);
    }
    resources.append(UnitPreview.growthBar(item,model));
    const state = Warehouse.status(item, model), status = element("span", "warehouse-condition " + state, I18n.text(statusNames[state]));
    if (item.rentalUses) {
      status.classList.add("rental");
      status.textContent = I18n.text("剩余次数:{count}次").replace("{count}", item.rentalUses);
      resources.append(status);
      return resources;
    }
    status.setAttribute("role","button");status.tabIndex=0;
    status.onclick = event => { event.stopPropagation();showRepair(item); };
    status.onkeydown = event => { if (["Enter"," "].includes(event.key)) {event.preventDefault();event.stopPropagation();showRepair(item);} };
    resources.append(status);
    return resources;
  }
  async function showRepair(item) {
    if (Net.started || repairPending) return;
    const quote=Economy.repairQuote([item.id]);
    const title=I18n.text("单位修复");
    if (!quote.items.length) return GameDialog.alert("状态良好，无需修复",{title});
    repairPending=true;
    try {
      const confirm=await GameDialog.confirm(I18n.text("修复机库单位：{count}台，消耗物资 {supplies}。是否继续？").replace("{count}",1).replace("{supplies}",formatNumber(quote.supplies)),{title,confirmText:"修复"});
      if(confirm && !Net.started && Economy.repairAllStoredUnits(quote)) {
        render();if(dialog.open)showUnit(currentItem(item));note("单位已修复");
      }
    } catch(error){note(error.message);} finally {repairPending=false;render();}
  }
  function assignedPilot(item) {
    if (Object.hasOwn(item, "pilotId")) return Formation.storedPilot(item);
    if (item.destroyed) return null;
    try {
      const bound = Formation.current().find(entry => entry.stockId === item.id);
      if (bound) return (bound.customPilot && !bound.customPilot.hired ? bound.customPilot : null) || Formation.storedPilot(item);
      const siblings = storedItems().filter((record) => !record.destroyed && record.unitId === item.unitId && record.kitId === item.kitId).sort((a, b) => a.slot - b.slot),
        entries = Formation.current().filter((entry) => !entry.stockId && entry.unitId === item.unitId && entry.kitId === item.kitId);
      const assigned = entries[siblings.findIndex((record) => record.id === item.id)]?.customPilot;
      return (assigned && !assigned.hired ? assigned : null) || Formation.storedPilot(item);
    } catch { return Formation.storedPilot(item); }
  }
  function showPilotPicker(item) {
    item = currentItem(item);
    const model = UnitModels[item.unitId + "__" + item.kitId], body = openPanel("配属驾驶员"),
      search = element("input"), list = element("div", "warehouse-pilot-list"), back = element("button", "", "取消");
    search.type = "search";
    search.placeholder = I18n.text("搜索");
    search.setAttribute("aria-label", search.placeholder);
    back.onclick = () => showUnit(item);
    body.append(search, list, back);
    function draw() {
      list.replaceChildren();
      const profiles = [PilotSystem.generalPMC("pmc-general-"+item.id,PilotSystem.commandUnit(model)),
        ...Formation.availablePilots({includeUnavailable:true}).filter(profile=>PilotSystem.canAssign(profile,PlayerProfile.faction()))];
      for (const profile of profiles) {
        const id = profile?.hired ? "crew:" + profile.grade : profile?.id || null,
          name = profile ? I18n.pilotName(profile) : PilotSystem.defaultName(model),
          query = search.value.trim().toLocaleLowerCase();
        if (query && !name.toLocaleLowerCase().includes(query)) continue;
        const card = element("button", "warehouse-pilot-choice"), image = element("img"), text = element("span");
        card.type = "button";
        card.dataset.pilotId = profile?.pmcGeneral ? "general" : id || "general";
        image.src = PilotSystem.portrait(profile || { faction: model.faction });
        image.alt = "";
        text.append(element("strong", "", name + (profile && !profile.hired && !profile.pmcGeneral ? " Lv." + profile.level : "")));
        const stats = profile?.stats;
        if (stats) text.append(element("small", "", Object.entries(PilotSystem.labels).map(([key, label]) => I18n.text(label) + " " + stats[key]).join(" · ")));
        if (profile && !profile.hired) text.append(SkillControls.pilotSummary(profile));
        const occupied = storedItems().filter((record) => record.id !== item.id && record.pilotId === id);
        for (const record of occupied) {
          const owner = UnitModels[record.unitId + "__" + record.kitId];
          text.append(element("small", "pilot-assignment-location", I18n.text("目前配属：{unit}").replace("{unit}",
            (record.slot + 1) + ". " + I18n.text(owner?.name || record.unitId))));
        }
        card.disabled = !!profile?.needsRecruitment || (profile?.hired && occupied.length >= (Economy.snapshot().crewStock[profile.grade] || 0));
        if (profile?.needsRecruitment) text.append(element("small", "pilot-recovery-pending", "等待复归"));
        else if (card.disabled) text.append(element("small", "", "驾驶员库存不足"));
        card.onclick = () => {
          try { if (Economy.setStoredPilot(item.id, id, profile)) showUnit(currentItem(item)); }
          catch (error) { note(error.message); }
        };
        card.append(image, text);
        list.append(card);
      }
    }
    search.oninput = draw;
    draw();
  }
  function availableForms(item) {
    if (item.destroyed || (Net.started && Net.snapshot?.phase !== "assembly")) return [];
    const oldKind = Warehouse.category(UnitModels[item.unitId + "__" + item.kitId]);
    return NormalForms.options(ART, item.unitId, item.armorOrigin).filter((form) => {
      const kit = NormalForms.kit(ART, item.unitId, form.unitId, item.kitId, Economy.defaultKit(form.unitId)),
        model = UnitModels[form.unitId + "__" + kit];
      if (!model) return false;
      const needed = { units: 0, ships: 0 };
      needed[oldKind]--;
      needed[Warehouse.category(model)]++;
      return Object.entries(needed).every(([kind, extra]) => {
        const usage = Economy.storageUsage(kind);
        return usage.count + extra <= usage.slots;
      });
    });
  }
  function showTransforms(item, type, title) {
    const body = openPanel(title);
    for (const form of availableForms(item).filter((form) => form.type === type && form.name === title)) {
      const target = ART.prefabs.find((prefab) => prefab.id === form.unitId),
        kitId = NormalForms.kit(ART, item.unitId, form.unitId, item.kitId, Economy.defaultKit(form.unitId)),
        button = element("button", "warehouse-form-choice"), image = element("img");
      image.src = unitIcon(form.unitId + "__" + kitId);
      image.alt = "";
      const targetRow = element("span", "warehouse-form-target");
      targetRow.append(image, element("strong", "", target.name));
      button.append(targetRow);
      button.type = "button";
      button.dataset.formId = form.unitId;
      button.onclick = () => {
        try {
          Economy.transformStock(item.unitId, form.unitId, item.id);
          const updated = currentItem(item);
          kind = Warehouse.category(UnitModels[updated.unitId + "__" + updated.kitId]);
          page = Math.floor(updated.slot / cardsPerPage());
          render();
          showUnit(updated);
        } catch (error) { note(error.message); }
      };
      body.append(button);
    }
    const back = element("button", "", "取消");
    back.onclick = () => showUnit(item);
    body.append(back);
  }
  function showUnit(item) {
    item = currentItem(item);
    const modelId = item.unitId + "__" + item.kitId,
      model = UnitPlugins.apply(UnitModels[modelId],item.plugins,item.unitGrowth);
    const body = openPanel(model.name),
      info = element("div", "warehouse-unit-details"),
      preview = element("div", "warehouse-detail-preview"),
      canvas = element("canvas", "warehouse-detail-sprite warehouse-sprite");
    dialog.classList.add("is-unit-details");
    byId("warehouseDialogTitle").append(UnitPreview.roleIcon(model));
    byId("warehouseDialogTags").append(UnitPreview.unitTags(model, { limit: Infinity }));
    byId("warehouseDialogTags").hidden = false;
    canvas.width = 480;
    canvas.height = 400;
    canvas.dataset.cardZoom = String(defaultScale(model));
    canvas.previewParts = item.brokenParts;
    canvas.dataset.previewParked = "true";
    UnitPreview.renderPreview(modelId, canvas, 180, "card");
    preview.dataset.condition = Warehouse.status(item,model);
    preview.append(UnitPreview.levelBadge(item),UnitPreview.growthTags(item),canvas, element("span", "warehouse-preview-cost unit-summary-tag cost", model.cost + "C"));
    if (Economy.isContactLoan(item)) {
      preview.classList.add("has-task-unit");
      preview.append(element("span", "warehouse-task-unit", "任务单位"));
    }
    if (item.destroyed || item.hp === 0) preview.append(element("div","warehouse-wreck-warning","机体大破，需要维修（0耐久）"));
    const catalog = element("button", "warehouse-preview-catalog", "图鉴");
    catalog.id = "warehouseOpenCatalog";
    catalog.type = "button";
    catalog.onclick = () => {
      dialog.close();
      if (!Formation.previewUnit(item.unitId, catalog, { kitId: item.kitId, onClose: () => {
        showUnit(currentItem(item));
        byId("warehouseOpenCatalog").focus();
      } })) showUnit(item);
    };
    preview.append(catalog);
    info.append(preview);
    const stats = element("div", "warehouse-detail-status");
    stats.append(resourcesPanel(item, model,true));
    const parts = element("section", "warehouse-detail-parts" + (Warehouse.category(model) === "ships" ? " is-ship" : "")),
      partList = element("div", "warehouse-parts-grid");
    parts.append(element("h3", "", "部位状态"));
    const definitions = model.modules?.length ? model.modules.map((part) => [part.id, part.name, part.hp]) :
      model.partsBreakable === false ? [] : ["head", "backpack", "leftArm", "rightArm", "leftLeg", "rightLeg"].map((id) => [id, Rules.partNames[id]]);
    for (const [id, name, max] of definitions) {
      const broken = item.destroyed || item.brokenParts?.[id], row = element("div", "warehouse-part " + (broken ? "is-broken" : ""));
      row.dataset.partId = id;
      row.append(element("span", "", name), element("strong", "", broken ? "损毁" : max ? `${formatNumber(item.moduleHp?.[id] ?? max)} / ${formatNumber(max)}` : "完好"));
      partList.append(row);
    }
    if (!definitions.length) partList.append(element("p", "", "无可破坏部位"));
    partList.classList.toggle("is-empty", !definitions.length);
    parts.append(partList);
    stats.append(parts);
    const pilot = assignedPilot(item), pilotRow = element("div", "warehouse-detail-pilot"), portrait = element("img"),
      pilotInfo = element("div", "warehouse-detail-pilot-info"), pilotName = element("div", "warehouse-pilot-name");
    portrait.src = PilotSystem.portrait(pilot || { faction: model.faction });
    portrait.alt = "";
    pilotName.append(element("strong", "", pilot ? I18n.pilotName(pilot) : PilotSystem.defaultName(model)));
    pilotName.title = pilotName.textContent;
    pilotInfo.append(pilotName);
    if (pilot) pilotInfo.append(element("span", "unit-summary-tag cost", "COST " + PilotSystem.cost(pilot)));
    pilotRow.append(portrait, pilotInfo);
    const actions = element("div", "warehouse-detail-actions"), assign = element("button", "", "配属驾驶员"),
      formActions = element("div", "warehouse-form-actions"),
      busy = Net.started && Net.snapshot?.phase !== "assembly";
    assign.type = "button";
    assign.id = "warehouseAssignPilot";
    assign.disabled = busy || !!item.destroyed;
    assign.onclick = () => showPilotPicker(item);
    pilotRow.append(assign);
    const groups = new Set(), ids = { transform: "warehouseTransform", armor_purge: "warehouseArmorPurge", deployment: "warehouseDeployment" };
    for (const form of availableForms(item)) {
      const key = form.type + "/" + form.name;
      if (groups.has(key)) continue;
      groups.add(key);
      const button = element("button", "", form.name);
      button.type = "button";
      button.id = [...formActions.children].some((child) => child.id === ids[form.type]) ? ids[form.type] + "-" + groups.size : ids[form.type];
      button.dataset.formType = form.type;
      button.onclick = () => showTransforms(item, form.type, form.name);
      formActions.append(button);
    }
    if (!formActions.querySelector('[data-form-type="transform"]')) {
      const transform = element("button", "", "变形");
      transform.id = "warehouseTransform";
      transform.type = "button";
      transform.dataset.formType = "transform";
      transform.disabled = true;
      formActions.prepend(transform);
    }
    const sale = Economy.saleOffer(item.unitId), discard = !!item.rentalUses || !!item.destroyed || !sale,
      relocate = element("button", "", "调动位置"), sell = element("button", "danger", discard ? "销毁" : "出售");
    relocate.id = "warehouseRelocate";
    relocate.type = "button";
    relocate.onclick = () => showRelocatePicker(item);
    sell.id = "warehouseSellUnit";
    sell.type = "button";
    sell.disabled = Net.started || Economy.isContactLoan(item);
    sell.hidden = Economy.isContactLoan(item);
    if (discard) sell.title = I18n.text("销毁不返还资金或物资");
    if(Economy.isContactLoan(item))sell.title=I18n.text("任务借用机体不能出售或删除，完成任务后自动回收");
    sell.onclick = async () => {
      if (sell.disabled) return;
      sell.disabled = true;
      dialog.close();
      try {
        const confirmed = await GameDialog.confirm(discard
          ? I18n.text("销毁这台库存单位，不返还资金或物资，且无法撤销。是否继续？")
          : I18n.text(`出售1台库存单位，获得资金 ${formatNumber(sale.money)}、物资 ${formatNumber(sale.supplies)}，是否继续？`), { title: I18n.text(discard ? "销毁库存单位" : "出售库存单位") });
        if (!confirmed || Net.started) return showUnit(currentItem(item));
        if (discard ? Economy.discardStoredUnit(item.id) : Economy.sellUnit(item.unitId, item.id)) { render(); finishExternal(); note(discard ? "库存单位已销毁" : "库存单位已出售"); }
        else showUnit(currentItem(item));
      } catch (error) { note(error.message); showUnit(currentItem(item)); }
    };
    actions.append(relocate, sell);
    const prefab=ART.prefabs.find(p=>p.id===item.unitId);
    if(prefab.weaponKits.length>1){
      const kitButton=element("button","","武器套件");
      kitButton.id="warehouseChangeKit";kitButton.disabled=busy;
      kitButton.onclick=()=>{
        const panel=openPanel("武器套件"),select=element("select");
        select.id="warehouseKitSelect";
        for(const kit of prefab.weaponKits){const option=element("option","",UnitModels[item.unitId+"__"+kit.id].kitName);option.value=kit.id;select.append(option);}
        select.value=item.kitId;
        const apply=element("button","","确认"),back=element("button","","取消");
        apply.onclick=()=>{try{if(Economy.changeStoredKit(item.id,select.value)){render();showUnit(currentItem(item));}}catch(error){note(error.message);}};
        back.onclick=()=>showUnit(currentItem(item));panel.append(select,apply,back);
      };
      formActions.prepend(kitButton);
    }
    stats.append(formActions, pilotRow, actions);
    info.append(stats);
    const basic = UnitPreview.attributePages(model, "warehouse", pilot ? { model: item.unitId + "__" + item.kitId, pilot, unitGrowth:item.unitGrowth,plugins:item.plugins } : null, {
      selectedPage: attributePage,
      onPageChange: id => { attributePage = id; },
    });
    const bottom = element("div", "warehouse-detail-bottom"), slots = element("section", "warehouse-part-slots");
    const slotHeading=element("div","warehouse-plugin-heading"),capacity=element("div","warehouse-plugin-capacity"),
      caps=UnitGrowth.categoryCaps(model.combatRole),used={};
    for(const id of item.plugins||[]){const part=UnitPlugins.byId.get(id);if(part)used[part.category]=(used[part.category]||0)+1;}
    capacity.setAttribute("aria-label",I18n.text("剩余可装 / 分类上限"));
    for(const [category,limit] of Object.entries(caps)){
      const remaining=Math.max(0,limit-(used[category]||0)),badge=element("span","plugin-category-badge",I18n.text(category)+" "+remaining+"/"+limit);
      badge.dataset.category=category;badge.dataset.remaining=remaining;badge.dataset.limit=limit;
      badge.title=I18n.text("剩余可装 / 分类上限");capacity.append(badge);
    }
    slotHeading.append(element("h3","","零件槽位"),capacity);slots.append(slotHeading);
    const grid=element("div","warehouse-plugin-slots");
    UnitPlugins.normalize(item.plugins,model).slice(0,6).forEach((id,index)=>{
      const button=element("button","warehouse-plugin-slot"),part=UnitPlugins.byId.get(id);
      button.type="button";button.dataset.pluginSlot=index;button.disabled=index>=UnitGrowth.slotCount(item.unitGrowth) || busy || !!item.rentalUses;
      if(item.rentalUses)button.title=I18n.text("租赁单位不能调整零件");
      if(part)button.append(pluginCard(part));
      else button.append(element("span","plugin-slot-plus",index>=UnitGrowth.slotCount(item.unitGrowth)?"Lv"+UnitGrowth.slotLevel(index):"+"));
      button.onclick=()=>showPluginPicker(item,index);grid.append(button);
    });
    slots.append(grid);
    const removeAll = element("button", "", "一键卸除零件");
    removeAll.id = "warehouseRemoveAllPlugins";
    removeAll.disabled = busy || !!item.rentalUses || !item.plugins?.some(Boolean);
    removeAll.onclick = () => {
      if (Net.started && Net.snapshot?.phase !== "assembly") return;
      try {
        if (Economy.clearStoredPlugins(item.id)) { render(); showUnit(currentItem(item)); }
      } catch (error) { note(error.message); }
    };
    slots.append(removeAll);
    bottom.append(basic, slots);
    body.append(info, growthChoices(item), bottom);
    requestAnimationFrame(refreshPilotName);
  }
  function pluginCard(part) {
    return UnitPreview.pluginCard(part);
  }
  function showPluginPicker(item,slot) {
    item=currentItem(item);
    const body=openPanel("选择零件"),model=UnitModels[item.unitId+"__"+item.kitId],
      list=element("div","warehouse-plugin-picker"),back=element("button","","取消"),slots=UnitPlugins.normalize(item.plugins,model);
    panelReturn=()=>showUnit(currentItem(item));
    function equip(id){
      if(Net.started&&Net.snapshot?.phase!=="assembly")return;
      try{if(Economy.setStoredPlugin(item.id,slot,id)){render();showUnit(currentItem(item));}}catch(error){note(error.message);}
    }
    if(slots[slot]){const remove=element("button","danger","卸下零件");remove.onclick=()=>equip(null);body.append(remove);}
    body.append(UnitPreview.pluginCategoryFilter(category=>{
      for(const button of list.children)button.hidden=!!category&&UnitPlugins.byId.get(button.dataset.pluginId).category!==category;
    }));
    for(const part of UnitPlugins.catalog){
      const button=element("button","plugin-picker-choice");button.type="button";button.dataset.pluginId=part.id;
      const quantity = Economy.pluginQuantity(part.id);
      button.disabled=!UnitPlugins.allowed(part,model)||slots.some((id,index)=>index!==slot&&id===part.id)||quantity<1;
      try{const proposed=[...slots];proposed[slot]=part.id;UnitPlugins.normalize(proposed,model,item.unitGrowth);}catch(error){button.disabled=true;button.title=I18n.text(error.message);}
      button.append(pluginCard(part),element("small","plugin-stock-count",`可用 ${quantity} 件`));
      if (quantity < 1) button.title = I18n.text("零件库存不足，请前往联络商人购买");
      button.onclick=()=>equip(part.id);list.append(button);
    }
    back.onclick=()=>showUnit(currentItem(item));body.append(list,back);dialog.scrollTop=0;
  }
  function refreshPilotName() {
    for (const name of dialog.querySelectorAll(".warehouse-pilot-name, .warehouse-kit-name, .warehouse-relocate-text")) {
      const overflow = Math.max(0, name.firstElementChild.scrollWidth - name.clientWidth);
      name.classList.toggle("is-scrolling", overflow > 1);
      name.style.setProperty("--name-overflow", -overflow + "px");
      name.style.setProperty("--name-duration", Math.max(5, overflow / 24 + 3) + "s");
    }
  }
  function showRelocatePicker(item) {
    item = currentItem(item);
    const itemKind = Warehouse.category(UnitModels[item.unitId + "__" + item.kitId]),
      body = openPanel("调动位置"), list = element("div", "warehouse-relocate-grid"),
      limit = Economy.storageUsage(itemKind).slots, size = cardsPerPage(), pages = Math.ceil(limit / size);
    panelReturn = () => showUnit(currentItem(item));
    let targetPage = Math.floor(item.slot / size);
    const footer = element("div", "warehouse-relocate-pages"), previous = element("button", "", "上一页"),
      pageLabel = element("span"), next = element("button", "", "下一页");
    previous.id = "warehouseRelocatePrevious";
    next.id = "warehouseRelocateNext";
    pageLabel.id = "warehouseRelocatePage";
    previous.type = next.type = "button";
    footer.append(previous, pageLabel, next);
    function draw() {
      list.replaceChildren();
      const items = Economy.snapshot().storage[itemKind], start = targetPage * size;
      previous.disabled = targetPage === 0;
      next.disabled = targetPage === pages - 1;
      pageLabel.textContent = (targetPage + 1) + " / " + pages + " " + I18n.text("页");
      for (let slot = start; slot < Math.min(start + size, limit); slot++) {
        const target = items.find((entry) => entry.slot === slot), card = element("button", "warehouse-relocate-choice");
        card.type = "button";
        card.dataset.slot = slot;
        card.disabled = target?.id === item.id;
        if (target) {
          const model = UnitPlugins.apply(UnitModels[target.unitId + "__" + target.kitId], target.plugins,target.unitGrowth), icon = element("img");
          icon.src = unitIcon(target.unitId + "__" + target.kitId);
          icon.alt = "";
          const iconFrame=element("span","warehouse-relocate-icon");iconFrame.append(icon,UnitPreview.levelBadge(target));
          const scrollingText = (text, extra = "") => {
            const label = element("span", "warehouse-relocate-text " + extra);
            label.title = text;
            label.append(element("span", "", text));
            return label;
          };
          const tags = element("span", "warehouse-relocate-tags");
          tags.append(element("span", "plugin-cost", model.cost + "C"));
          for (const [key, label] of [["ground", "地面"], ["space", "宇宙"]]) {
            const tag = element("span", "warehouse-environment", label);
            tag.dataset.environment = key;
            tag.classList.toggle("is-active", (model.adaptability?.[key] ?? 0) > 90);
            tags.append(tag);
          }
          card.append(scrollingText((slot + 1) + ". " + model.name, "relocate-unit-name"), iconFrame, tags, scrollingText(model.kitName, "relocate-kit-name"));
          const pilot = assignedPilot(target), pilotRow = element("span", "warehouse-relocate-pilot"), portrait = element("img");
          portrait.src = PilotSystem.portrait(pilot || { faction: model.faction });
          portrait.alt = "";
          const pilotName = pilot ? I18n.pilotName(pilot) : PilotSystem.defaultName(model);
          pilotRow.title = pilotName;
          const pilotInfo = element("span", "warehouse-relocate-pilot-info");
          pilotInfo.append(scrollingText(pilotName), element("span", "plugin-cost", PilotSystem.cost(pilot) + "C"));
          pilotRow.append(portrait, pilotInfo);
          card.append(pilotRow);
        } else card.append(element("span", "bay-empty", "+"), element("strong", "", (slot + 1) + ". " + I18n.text("空格纳库")));
        card.onclick = () => {
          try {
            if (Economy.moveStoredUnit(item.id, slot, true)) {
              kind = itemKind;
              page = Math.floor(slot / cardsPerPage());
              render();
              showUnit(currentItem(item));
            }
          } catch (error) { note(error.message); }
        };
        list.append(card);
      }
      requestAnimationFrame(refreshPilotName);
    }
    previous.onclick = () => { targetPage--; draw(); };
    next.onclick = () => { targetPage++; draw(); };
    body.append(list, footer);
    draw();
  }
  function showEmptySlot(slot) {
    const body = openPanel("空格纳库"), actions = element("div", "warehouse-empty-actions"),
      move = element("button", "", "移动已有单位到此处"), produce = element("button", "primary", "生产新单位");
    move.id = "warehouseMoveHere";
    produce.id = "warehouseProduceNew";
    move.type = produce.type = "button";
    move.disabled = !Economy.snapshot().storage[kind].length;
    move.onclick = () => showMovePicker(slot);
    produce.onclick = () => {
      dialog.close();
      ProductionUI.openUnit(null, { returnView: "warehouse", storageTarget: { kind, slot }, onReturn: render });
    };
    actions.append(move, produce);
    body.append(actions);
  }
  function showMovePicker(slot) {
    const body = openPanel("移动已有单位到此处"), selector = element("select"), list = element("div", "warehouse-move-list"),
      back = element("button", "", "返回");
    selector.id = "warehouseMovePage";
    selector.setAttribute("aria-label", I18n.text("来源页"));
    const size = cardsPerPage();
    for (let i = 0; i < Math.ceil(Economy.storageUsage(kind).slots / size); i++) {
      const option = element("option", "", (i + 1) + " / " + Math.ceil(Economy.storageUsage(kind).slots / size) + " " + I18n.text("页"));
      option.value = i;
      selector.append(option);
    }
    selector.value = page;
    function draw() {
      list.replaceChildren();
      for (const item of Economy.snapshot().storage[kind].filter((item) => Math.floor(item.slot / size) === Number(selector.value)).sort((a, b) => a.slot - b.slot)) {
        const model = UnitModels[item.unitId + "__" + item.kitId], card = element("button", "warehouse-move-choice"), image = element("img"), text = element("span");
        card.type = "button";
        card.dataset.stockId = item.id;
        image.src = unitIcon(item.unitId + "__" + item.kitId);
        image.alt = "";
        text.append(element("strong", "", (item.slot + 1) + ". " + model.name), element("small", "", model.kitName),
          element("small", "", I18n.text(statusNames[Warehouse.status(item,model)])));
        card.append(image, text);
        card.onclick = () => {
          try { if (Economy.moveStoredUnit(item.id, slot)) { dialog.close(); render(); } }
          catch (error) { note(error.message); }
        };
        list.append(card);
      }
      if (!list.children.length) list.append(element("p", "", "本页没有单位"));
    }
    selector.onchange = draw;
    back.onclick = () => showEmptySlot(slot);
    body.append(selector, list, back);
    draw();
  }
  function render() {
    if (pageView !== "warehouse") {
      if (!externalReturn && dialog.open) dialog.close();
      return;
    }
    const storage = Economy.snapshot().storage,
      used = Economy.storageUsage(kind);
    byId("warehouseUnits").setAttribute("aria-pressed", String(kind === "units"));
    byId("warehouseShips").setAttribute("aria-pressed", String(kind === "ships"));
    byId("warehouseRepairAll").disabled = Net.started || repairPending || !Economy.repairQuote().items.length;
    byId("warehouseCapacity").textContent =
      `${I18n.text(kind === "units" ? "单位库存" : "战舰库存")} ${used.count} / ${used.slots}`;
    byId("warehouseDeliveries").hidden = false;
    byId("warehouseDeliveries").classList.toggle("has-deliveries", storage.deliveries.length > 0);
    byId("warehouseDeliveries").textContent =
      `${I18n.text("保管库")} (${storage.deliveries.length}/${Warehouse.deliveryLimit})`;
    const query=byId("warehouseSearch").value.trim().toLocaleLowerCase(), faction=byId("warehouseFaction").value;
    const filtering=!!query || faction!=="all";
    const matching=storage[kind].filter(item=>{
      const model=UnitModels[item.unitId+"__"+item.kitId];
      return (!query || [model.name,model.code,item.unitId,model.kitName].join(" ").toLocaleLowerCase().includes(query)) &&
        (faction==="all" || [model.faction,...(model.availableFactions || []),...(model.tags || [])].includes(faction));
    }).sort((a,b)=>a.slot-b.slot);
    const slots = cardsPerPage(), displayCount=filtering?matching.length:used.slots,
      pageCount = Math.max(1,Math.ceil(displayCount / slots)),
      bays = byId("warehouseBays");
    bays.className = "warehouse-bays";
    page = Math.min(page, pageCount - 1);
    let entries = [];
    try { entries = [...Formation.current()]; } catch {}
    const assigned = new Map();
    for (const stored of [...storage[kind]].sort((a, b) => a.slot - b.slot)) {
      if (stored.destroyed) continue;
      let index = entries.findIndex((entry) => entry.stockId === stored.id);
      if (index < 0) index = entries.findIndex((entry) => !entry.stockId && entry.unitId === stored.unitId && entry.kitId === stored.kitId);
      if (index >= 0) assigned.set(stored.id, entries.splice(index, 1)[0]);
    }
    bays.replaceChildren();
    if(!displayCount)bays.append(element("p","warehouse-empty-results","没有符合条件的单位。"));
    for (let i = 0; i < slots && page * slots + i < displayCount; i++) {
      const item = filtering?matching[page*slots+i]:storage[kind].find(item=>item.slot===page*slots+i),
        slot = filtering?item.slot:page*slots+i,
        button = element("article", "warehouse-bay");
      button.tabIndex = 0;
      button.setAttribute("role", "button");
      button.onkeydown = (event) => {
        if (event.target === button && ["Enter", " "].includes(event.key)) { event.preventDefault(); button.click(); }
      };
      button.dataset.slot = String(slot);
      if(item)button.dataset.stockId=item.id;
      button.dataset.storageKind = kind;
      button.setAttribute(
        "aria-label",
        item ? UnitModels[item.unitId + "__" + item.kitId].name : I18n.text("空格纳库"),
      );
      const heading = element("div", "warehouse-card-heading");
      heading.append(element("span", "bay-number", String(slot + 1) + "."));
      button.append(heading);
      if (item) {
        const modelId = item.unitId + "__" + item.kitId,
          model = UnitPlugins.apply(UnitModels[modelId],item.plugins,item.unitGrowth),
          image = element("canvas", "warehouse-card-icon warehouse-sprite"),
          imageFrame = element("div", "warehouse-icon-frame"),
          footer = element("div", "warehouse-card-footer"),
          pilot = element("div", "warehouse-card-pilot"),
          profile = !item.destroyed && (Object.hasOwn(item, "pilotId") ? Formation.storedPilot(item) :
            (assigned.get(item.id)?.customPilot?.hired ? null : assigned.get(item.id)?.customPilot) || Formation.storedPilot(item)),
          portrait = element("img"),
          name = element("span", "", profile ? I18n.pilotName(profile) : PilotSystem.defaultName(model));

        image.width = 360;
        image.height = 320;
        image.previewParts = item.brokenParts;
        image.dataset.cardZoom = String(defaultScale(model));
        image.dataset.previewParked = "true";
        UnitPreview.renderPreview(modelId, image, 180, "card");
        image.dataset.cardReady = "true";
        portrait.src = PilotSystem.portrait(profile || { faction: model.faction });
        portrait.alt = "";
        pilot.append(portrait, name);
        pilot.title = name.textContent;
        const resources = resourcesPanel(item, model);
        const title = element("span", "bay-unit-name"), titleText = element("strong", "", model.name);
        title.append(titleText);
        title.title = model.name;
        heading.append(title, UnitPreview.roleIcon(model), element("span", "unit-summary-tag cost", model.cost + "C"));
        imageFrame.append(UnitPreview.levelBadge(item),UnitPreview.growthTags(item),image, UnitPreview.identityTags(model));
        if (Economy.isContactLoan(item)) imageFrame.append(element("span", "warehouse-task-unit", "任务单位"));
        const environments = element("div", "warehouse-environments");
        for (const [key, label] of [["ground", "地面"], ["space", "宇宙"]]) {
          const tag = element("span", "warehouse-environment", label);
          tag.dataset.environment = key;
          tag.classList.toggle("is-active", (model.adaptability?.[key] ?? 0) > 90);
          environments.append(tag);
        }
        imageFrame.append(environments);
        if (item.destroyed || item.hp === 0) imageFrame.append(element("div","warehouse-wreck-warning","机体大破，需要维修（0耐久）"));
        footer.append(resources, pilot);
        button.append(imageFrame, footer);
        button.dataset.condition = Warehouse.status(item,model);
        requestAnimationFrame(() => {
          if (!title.isConnected) return;
          const overflow = titleText.scrollWidth - title.clientWidth;
          if (overflow > 1) {
            title.classList.add("is-scrolling");
            title.style.setProperty("--name-overflow", -overflow + "px");
            title.style.setProperty("--name-duration", Math.max(5, overflow / 24 + 3) + "s");
          }
        });
        button.onclick = () => showUnit(item);
      } else {
        const frame = element("div", "warehouse-icon-frame warehouse-empty-preview");
        frame.append(element("span", "bay-empty", "+"));
        const footer = element("div", "warehouse-card-footer");
        footer.setAttribute("aria-hidden", "true");
        button.append(frame, footer);
        button.onclick = () => showEmptySlot(slot);
      }
      BasePageControls.dragSwap(item ? button.querySelector(".warehouse-card-icon") : null, button, {
        group: "warehouse-" + kind, id: String(slot), canDrag: () => !Net.started,
        onSwap: targetSlot => {
          if (Economy.moveStoredUnit(item.id, Number(targetSlot), true)) render();
        },
      });
      bays.append(button);
    }
    byId("warehousePage").textContent = `${page + 1} / ${pageCount} ${I18n.text("页")}`;
    byId("warehousePrevious").disabled = page === 0;
    byId("warehouseNext").disabled = page + 1 >= pageCount;
  }
  for (const [id, value] of [
    ["warehouseUnits", "units"],
    ["warehouseShips", "ships"],
  ])
    byId(id).onclick = () => {
      kind = value;
      page = 0;
      render();
    };
  byId("warehousePrevious").onclick = () => {
    page--;
    render();
  };
  byId("warehouseNext").onclick = () => {
    page++;
    render();
  };
  function showDeliveries() {
    const body=openPanel(I18n.text("保管库")), list=element("div","warehouse-delivery-list");
    const deliveries=Economy.snapshot().storage.deliveries;
    const removeRentals = element("button","danger","一键移除租赁机体");
    removeRentals.id = "warehouseDiscardRentals";
    const count = deliveries.filter(item=>item.rentalUses && !Economy.isContactLoan(item)).length;
    removeRentals.disabled = Net.started || !count;
    removeRentals.onclick = async () => {
      if (Net.started || removeRentals.disabled) return;
      removeRentals.disabled = true;
      try {
        if (await GameDialog.confirm("将移除保管库中的全部租赁机体（"+count+"台），无法撤销。是否继续？",{title:"移除租赁机体"}) && !Net.started) {
          Economy.discardRentalDeliveries(deliveries); showDeliveries();
        }
      } catch(error) { note(error.message); }
      finally { removeRentals.disabled = Net.started || !count; }
    };
    body.append(removeRentals);
    deliveries.forEach((item,index)=>{
      const id=item.unitId+"__"+item.kitId,model=UnitModels[id],row=element("article","warehouse-delivery-card"),
        image=element("img"),text=element("div"),accept=element("button","primary","接受");
      row.dataset.deliveryIndex=index;image.src=unitIcon(id);image.alt="";
      text.append(element("strong","",model.name),element("small","",model.cost+"C · "+model.kitName));
      if(item.rentalUses)text.append(element("small","",I18n.text("剩余次数:{count}次").replace("{count}",item.rentalUses)));
      accept.disabled=Net.started || !Warehouse.fits(Economy.snapshot().storage,model,UnitModels);
      if(accept.disabled)accept.title=I18n.text(Net.started?"对局进行中不能领取":"对应机库已满");
      accept.onclick=()=>{try{if(!Net.started){Economy.receiveDeliveries(index);showDeliveries();}}catch(error){note(error.message);}};
      const remove=element("button","danger","移除"),actions=element("div","warehouse-depot-actions");
      remove.disabled=Net.started || Economy.isContactLoan(item);
      remove.hidden=Economy.isContactLoan(item);
      if(Economy.isContactLoan(item))remove.title=I18n.text("任务借用机体不能出售或删除，完成任务后自动回收");
      remove.onclick=async()=>{
        if(Net.started || remove.disabled)return;
        remove.disabled=true;
        try {
          if(!await GameDialog.confirm(I18n.text("确定移除保管库中的「{name}」？此操作无法撤销。").replace("{name}",I18n.text(model.name)),{title:I18n.text("移除单位")}) || Net.started)return;
          Economy.discardDelivery(index,item);showDeliveries();
        } catch(error){note(error.message);}
        finally {remove.disabled=Net.started || Economy.isContactLoan(item);}
      };
      actions.append(accept,remove);row.append(image,text,actions);list.append(row);
    });
    if(!deliveries.length)list.append(element("p","muted","保管库为空"));
    body.append(element("p","muted","活动、任务与补给获得的单位保存在这里，可逐个接受到机库。"),list);
  }
  byId("warehouseDeliveries").onclick=showDeliveries;
  for (const event of ["economy-changed", "game-assets-ready", "language-change"])
    window.addEventListener(event, render);
  let resizeFrame;
  window.addEventListener("resize", () => {
    if (pageView !== "warehouse" && !externalReturn) return;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => { render(); refreshPilotName(); });
  });
  return {
    render,
    openItem(id, onClose) {
      const item = storedItems().find((item) => item.id === id);
      if (!item) { note("库存单位不存在"); return false; }
      externalReturn = onClose || null;
      showUnit(item);
      return true;
    },
    open() {
      setPageView("warehouse");
      render();
    },
  };
})();
