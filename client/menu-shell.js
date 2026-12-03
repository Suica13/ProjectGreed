/* Persistent pre-battle navigation. Pages share the existing room/socket and editors. */
window.MenuShell = (() => {
  const shell = byId("menuShell");
  const subnav = byId("shellSubnav");
  const sectionFor = (view) =>
    ({
      menu: "lobby",
      room: "lobby",
      formation: "hangar",
      warehouse: "hangar",
      itemStorage: "hangar",
      facilities: "hangar",
      production: "hangar",
      development: "catalog",
      encyclopedia: "catalog",
      contactTasks: "contact",
      contactMerchants: "contact",
      contactSupply: "contact",
      contactAchievements: "contact",
    })[view];
  let navigating = false;
  function leaveEditor() {
    if (pageView === "formation") byId("saveFormation").click();
  }
  function go(view) {
    if (navigating || (Net.started && Net.snapshot?.phase !== "assembly")) return;
    navigating = true;
    try {
      if (view === "pilots" || view === "formation") {
        if (pageView !== "formation") {
          leaveEditor();
          Formation.open(view === "pilots" ? "pilots" : "units");
        }
        if (pageView === "formation")
          byId(view === "pilots" ? "formationPilotsTab" : "formationUnitsTab").click();
      } else {
        if (pageView === view) return;
        leaveEditor();
        if (view === "facilities") BaseFacilitiesUI.open();
        else if (view === "warehouse") WarehouseUI.open();
        else if (view === "itemStorage") ItemStorageUI.open();
        else if (view === "production") byId("openProduction").click();
        else if (view === "development") byId("openDevelopment").click();
        else if (view === "encyclopedia") Encyclopedia.open();
        else if (["contactTasks", "contactMerchants", "contactSupply", "contactAchievements"].includes(view)) ContactUI.open(view);
        else {
          setPageView(view);
          if (view === "room" && Net.snapshot) RoomPanel.render(Net.snapshot);
        }
      }
      refresh();
    } finally {
      navigating = false;
    }
  }
  function tab(label, action, selected = false, disabled = false) {
    const button = element("button", "shell-subtab", label);
    button.type = "button";
    button.setAttribute("aria-pressed", String(selected));
    button.disabled = disabled;
    button.onclick = action;
    return button;
  }
  function refresh() {
    const contactTasks = Economy.snapshot().contactTasks;
    const missionUnlocked = Object.values(Rules.catalog.maps).some(map => MissionMode.commissions.unlocked(map, contactTasks));
    for (const id of ["newRoomMode", "roomBattleMode"]) {
      const select = byId(id), option = select?.querySelector('option[value="mission"]');
      if (!option) continue;
      option.disabled = !missionUnlocked;
      option.textContent = I18n.text(missionUnlocked ? "任务模式" : "任务模式（需任务解锁）");
      option.title = missionUnlocked ? "" : I18n.text("接取对应联络人任务后解锁");
      if (!missionUnlocked && id === "newRoomMode" && select.value === "mission") select.value = "sweep";
    }
    const inBattle =
      pageView === "game" ||
      (Net.started && Net.snapshot?.phase !== "assembly");
    shell.hidden = inBattle;
    byId("shellSidebar").hidden = inBattle;
    document.body.classList.toggle("menu-shell-active", !inBattle);
    document.body.dataset.page = pageView;
    if (inBattle) return;
    const section = sectionFor(pageView) || "lobby";
    byId("formationPageTitle").textContent = I18n.text(
      byId("formationMain").dataset.page === "pilots"
        ? "宿舍"
        : byId("formationEditorStyle").value === "free"
          ? "自由编组"
          : "常规编组",
    );
    byId("mainLobbyTitle").textContent = I18n.text(Lobby.endpoint() ? "服务器列表" : "大厅");
    for (const button of shell.querySelectorAll("[data-shell-section]"))
      button.setAttribute("aria-pressed", String(button.dataset.shellSection === section));
    const tabs = [];
    if (section === "lobby") {
      tabs.push(tab("作战大厅", () => go("menu"), pageView === "menu"));
      tabs.push(tab("当前房间", () => go("room"), pageView === "room", !Net.active));
      tabs.push(
        tab(
          "服务器活动",
          () => byId("openServerActivities").click(),
          false,
          byId("openServerActivities").disabled,
        ),
      );
      tabs.at(-1).id = "shellActivities";
      tabs
        .at(-1)
        .classList.toggle("has-unclaimed", Number(byId("openServerActivities").dataset.unread) > 0);
    } else if (section === "hangar") {
      const pilots = pageView === "formation" && byId("formationMain").dataset.page === "pilots";
      tabs.push(tab("设施", () => go("facilities"), pageView === "facilities"));
      tabs.at(-1).id = "shellFacilities";
      tabs.push(tab("编组", () => go("formation"), pageView === "formation" && !pilots));
      tabs.at(-1).id = "shellFormation";
      tabs.push(tab("机库", () => go("warehouse"), pageView === "warehouse"));
      tabs.at(-1).id = "shellWarehouse";
      tabs.push(tab("宿舍", () => go("pilots"), pilots));
      tabs.at(-1).id = "shellPilots";
      tabs.push(tab("仓库", () => go("itemStorage"), pageView === "itemStorage"));
      tabs.at(-1).id = "shellItemStorage";
      tabs.push(tab("生产", () => go("production"), pageView === "production"));
      tabs.at(-1).id = "shellProduction";
    } else if (section === "contact") {
      tabs.push(tab("任务", () => go("contactTasks"), pageView === "contactTasks"));
      tabs.at(-1).id = "shellContactTasks";
      tabs.push(tab("商人", () => go("contactMerchants"), pageView === "contactMerchants"));
      tabs.at(-1).id = "shellContactMerchants";
      tabs.push(tab("补给", () => go("contactSupply"), pageView === "contactSupply"));
      tabs.at(-1).id = "shellContactSupply";
      tabs.push(tab("成就", () => go("contactAchievements"), pageView === "contactAchievements"));
      tabs.at(-1).id = "shellContactAchievements";
    } else if (section === "catalog") {
      tabs.push(tab("开发", () => go("development"), pageView === "development"));
      tabs.at(-1).id = "shellDevelopment";
      tabs.push(tab("图鉴", () => go("encyclopedia"), pageView === "encyclopedia"));
      tabs.at(-1).id = "shellEncyclopedia";
    }
    subnav.replaceChildren(...tabs);
    const status = byId("shellRoomStatus");
    status.textContent = Net.active
      ? I18n.text("房间") +
        " " +
        Net.room +
        " · " +
        I18n.text(Net.snapshot?.phase === "assembly" ? "最终编组" : "已连接")
      : "";
    status.classList.toggle("connected", Net.active);
    status.disabled = !Net.active;
    status.hidden = !Net.active;
    byId("shellRoomControls").hidden = !Net.active;
    byId("shellLeaveRoom").hidden = !Net.active;
    byId("openSkirmish").textContent = I18n.text(Net.active ? "返回房间" : "开始战斗");
    byId("openSkirmish").disabled = !assetsReady || (!!Lobby.endpoint() && !Net.active);
    // Room identity is fixed at join time; keep account controls consistent with it.
    byId("menuFactionSelect").disabled = Net.active;
    byId("playerId").disabled = Net.active;
    byId("shellSettings").textContent = I18n.text("设置");
  }
  // Keep the battle-creation overlay outside the fixed, clipped lobby content pane.
  document.body.append(byId("skirmishSetup"));
  window.addEventListener("page-changing", () => {
    byId("skirmishSetup").hidden = true;
  });
  // Keep a single instance of editable profile controls and their existing handlers.
  const profileRow = byId("playerId").closest(".menu-profile-row");
  profileRow.prepend(byId("menuResources"));
  byId("shellProfile").append(profileRow);
  byId("shellIdentity").append(byId("menuFactionSelect").closest(".menu-faction"));
  const progressRow = element("div", "menu-faction-progress");
  progressRow.id = "menuFactionProgress";
  byId("menuTechProgress").before(progressRow);
  byId("shellIdentity").hidden = true;
  byId("menuTechProgress")
    .querySelector(".menu-tech-progress-title")
    .prepend(ProductionUI.resourceIcon("technology"));
  progressRow.append(byId("menuTechProgress"));
  byId("start").removeAttribute("aria-modal");
  byId("start").setAttribute("role", "region");
  byId("shellLobby").onclick = () => go(Net.active ? "room" : "menu");
  byId("shellHangar").onclick = () => go("warehouse");
  byId("shellCatalog").onclick = () => go("encyclopedia");
  byId("shellMissions").onclick = () => go("contactTasks");
  byId("shellSettings").onclick = () => byId("openClientSettings").click();
  byId("shellRoomStatus").onclick = () => go("room");
  byId("shellLeaveRoom").onclick = requestMenu;
  byId("openSkirmish").addEventListener(
    "click",
    (event) => {
      if (!Net.active) return;
      event.stopImmediatePropagation();
      go("room");
    },
    true,
  );
  for (const id of ["formationUnitsTab", "formationPilotsTab"])
    byId(id).addEventListener("click", refresh);
  for (const event of [
    "character-selected",
    "language-change",
    "economy-changed",
    "lobby-connection-changed",
    "server-activities-changed",
    "game-assets-ready",
  ])
    window.addEventListener(event, refresh);
  new MutationObserver(refresh).observe(byId("openServerActivities"), {
    attributes: true,
    attributeFilter: ["disabled"],
  });
  function updateShellMetrics() {
    if (shell.hidden) return;
    document.body.style.setProperty("--shell-height", shell.getBoundingClientRect().height + "px");
    const sidebar = byId("shellSidebar");
    const mobileHeight =
      window.matchMedia("(max-width: 720px)").matches && !sidebar.hidden
        ? sidebar.getBoundingClientRect().height
        : 0;
    document.body.style.setProperty("--shell-subnav-height", mobileHeight + "px");
  }
  const shellResizeObserver = new ResizeObserver(updateShellMetrics);
  shellResizeObserver.observe(shell);
  shellResizeObserver.observe(byId("shellSidebar"));
  window.addEventListener("resize", updateShellMetrics);
  // Size equal cards from the scroll panel, rather than a viewport preset.
  // Observing the panel also covers toolbar wrapping and switching roster tabs.
  const cardPanels = ["formationUnits", "productionList", "encyclopediaList"];
  function fitCards(list) {
    if (!list.clientHeight || !list.getClientRects().length) return;
    const style = getComputedStyle(list);
    const columns = style.gridTemplateColumns.split(" ").length;
    const desktop = matchMedia("(min-width:1101px)").matches;
    const count = desktop
      ? list.id === "productionList"
        ? 6
        : 8
      : list.id === "formationUnits" && matchMedia("(max-width:720px)").matches
        ? 6
        : 4;
    const rows = Math.ceil(count / columns);
    const rect = list.getBoundingClientRect();
    const clipped = Math.max(0, rect.bottom - innerHeight) + Math.max(0, -rect.top);
    const available =
      list.clientHeight - clipped - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const gap = parseFloat(style.rowGap) || 0;
    let height = Math.floor((available - gap * (rows - 1)) / rows);
    if (list.id === "formationUnits") {
      // Keep portrait sizing independent from the new, compact shared card slots.
      list.style.setProperty(
        "--roster-reference-height",
        height + "px",
      );
      // Minimum visible counts are a floor, not a reason to stretch every card.
      height = 116;
    }
    // A short phone viewport must scroll instead of squeezing four text rows together.
    if (list.id === "productionList" && matchMedia("(max-width:720px)").matches)
      height = Math.max(112, height);
    if (height > 0) list.style.setProperty("--fitted-card-height", height + "px");
  }
  const cardResizeObserver = new ResizeObserver((entries) => {
    for (const { target } of entries) fitCards(target);
  });
  for (const id of cardPanels) cardResizeObserver.observe(byId(id));
  window.addEventListener("resize", () => cardPanels.forEach((id) => fitCards(byId(id))));
  refresh();
  return {
    refresh,
    go,
    isPreparationView: (view) => Boolean(sectionFor(view)) || view === "records",
    returnView: () => (Net.active ? "room" : "menu"),
  };
})();
