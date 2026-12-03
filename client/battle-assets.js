/* Keep playback clocks and ready acknowledgements behind actual resource readiness. */
window.BattleAssets = (() => {
  let generation = 0,
    loading = false,
    preparing = false,
    sceneKey = null,
    backgroundTimer = null,
    backgroundKey = null;
  function beginPreparation() {
    preparing = true;
    StartupLoading.begin("正在准备战场…", { indeterminate: true });
  }
  function cancelPreparation() {
    if (!preparing) return;
    preparing = false;
    if (!loading) StartupLoading.finish();
  }
  function cancel() {
    generation++;
    clearTimeout(backgroundTimer);
    backgroundTimer = null;
    backgroundKey = null;
    if (loading || preparing) {
      preparing = false;
      loading = false;
      StartupLoading.finish();
    }
  }
  function release() {
    cancel();
    if (sceneKey !== null) {
      sceneKey = null;
      resetMapPresentation();
    }
  }
  function prepareBackground(snapshot) {
    const key = JSON.stringify([sceneKey, snapshot.game?.units?.map(unit => unit.model)]);
    if (backgroundKey === key) return;
    clearTimeout(backgroundTimer);
    backgroundKey = key;
    const stamp = generation;
    // Give the deployment/map and input a chance to paint on slower devices.
    backgroundTimer = setTimeout(() => {
      backgroundTimer = null;
      if (stamp !== generation) return;
      WeaponAudio.prepareBattle?.(snapshot);
      SpriteRenderer.ensureAssets(SpriteRenderer.battleKeys(snapshot)).catch(() => {
        // The foreground playback guard reports errors if these assets are needed.
        if (stamp === generation) backgroundKey = null;
      });
    }, 100);
  }
  function guard(snapshot, resume) {
    if (["waiting", "assembly"].includes(snapshot.phase)) {
      release();
      return false;
    }
    // Settlement can reveal actors that were never visible in battle. Their
    // textures must not delay extraction rewards or returning to the room.
    if (snapshot.phase === "finished" || snapshot.returnCountdown) {
      cancel();
      return false;
    }
    const playback = snapshot.phase === "playback" || !!snapshot.effectEvent || !!snapshot.playback;
    const keys = SpriteRenderer.battleKeys(snapshot, { mapOnly: !playback });
    const nextKey = JSON.stringify([snapshot.room, snapshot.matchId, snapshot.game?.mapId, snapshot.game?.campaignBattlefield?.regionId]);
    if (sceneKey !== nextKey) {
      cancel();
      sceneKey = nextKey;
      resetMapPresentation(keys);
    }
    if (SpriteRenderer.readyAssets(keys)) {
      if (loading) cancel();
      prepareBackground(snapshot);
      return false;
    }
    const stamp = ++generation;
    loading = true;
    if (battleView?.mapBattle) MapCombat.suspend(battleView);
    WeaponAudio.stopBattle();
    StartupLoading.begin("正在加载战斗资源…");
    SpriteRenderer.ensureAssets(keys, (count, total) => {
      if (stamp === generation) StartupLoading.progress(count, total);
    })
      .then(() => {
        if (stamp !== generation) return;
        loading = false;
        StartupLoading.finish();
        prepareBackground(snapshot);
        resume();
      })
      .catch((error) => {
        if (stamp === generation) StartupLoading.fail(error);
      });
    return true;
  }
  return {
    beginPreparation,
    cancelPreparation,
    guard,
    cancel,
    release,
    get loading() {
      return loading;
    },
  };
})();
