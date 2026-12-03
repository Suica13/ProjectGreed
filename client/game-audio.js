/* 房间/回合提示与战斗演出音轨分开。只消费裁定后的新状态，重连不补播旧提示。 */
const GameAudio = (() => {
  let previous = null,
    generation = 0;
  const seen = new Set();
  function reset() {
    previous = null;
    seen.clear();
    generation++;
  }
  function play(key) {
    if (key === "sonarSound") return WeaponAudio.sonar();
    playSound(ART.presentation[key], "ui");
  }
  function actionAccepted(action, unit = null) {
    if (action === "deploy") return selectUnit(unit);
    const key = { campaign_produce: "productionSound", campaign_research: "researchSound",
      confirm_deployment: "deploymentSound", contract_extract: "extractionSound" }[action];
    if (key) play(key);
  }
  function selectUnit(unit) {
    const model = unit?.model ? Rules.modelOf(unit) : unit;
    const ms = model?.unitTags?.includes("MS");
    play(ms && model.faction === "EFSF" ? "selectEfsfMsSound" :
      ms && model.faction === "ZEON" ? "selectZeonMsSound" : "selectUnitSound");
  }
  function moveUnit(unit) {
    const presentation = Rules.modelOf(unit).presentation;
    const key = presentation.moveSoundKey;
    if (key) play(key);
  }
  function playSound(sound, channel = "map") {
    const stamp = generation;
    WeaponAudio.unlock().then(() => WeaponAudio.prepare?.([sound])).then(() => {
      if (stamp === generation) WeaponAudio.play(sound, undefined, 1, channel);
    });
  }
  function emit(key, sound) {
    if (seen.has(key)) return;
    seen.add(key);
    if (seen.size > 256) seen.delete(seen.values().next().value);
    playSound(sound);
  }
  function receive(snapshot, seat, live) {
    const last = previous;
    previous = {
      started: snapshot.started,
      matchId: snapshot.matchId,
      phase: snapshot.phase,
      round: snapshot.game.round,
      team: snapshot.game.team,
      seat,
      eventUnits: snapshot.game.units.filter(u=>u.contractObjectiveId || u.missionActor).map(u=>u.id),
      completed: snapshot.contract?.completed || 0,
      settled: !!snapshot.rewardsSettled,
      detected: (snapshot.game.intel?.detectedIds || []).filter(id =>
        !snapshot.game.units.some(u => u.id === id && u.team === snapshot.game.intel.team)),
    };
    if (!live || !last || !snapshot.started) return;
    const match = snapshot.matchId;
    if (last.phase === "assembly" && snapshot.phase === "deployment")
      emit(match + ":start", ART.presentation.gameStartSound);
    if (!snapshot.connected.every(Boolean)) return;
    const ownTeam = seat === null ? null : Rules.seatTeam(seat);
    if (last.matchId === match) {
      if (previous.eventUnits.some(id=>!last.eventUnits.includes(id)))
        emit(match + ":event:" + snapshot.revision, ART.presentation.eventSpawnSound);
      if (previous.completed > last.completed)
        emit(match + ":objective:" + previous.completed, ART.presentation.objectiveReadySound);
      if (snapshot.contract && previous.settled && !last.settled && seat !== null) {
        const escaped = snapshot.game.units.some(u=>Rules.ownerOf(u)===seat && u.contractExtracted && u.hp>0);
        emit(match + ":extraction-result:" + seat, ART.presentation[escaped ? "extractionSuccessSound" : "extractionFailureSound"]);
      }
    }
    if (seat !== null && last.seat === seat && last.matchId === match &&
        previous.detected.some(id => !last.detected.includes(id)))
      emit(match + ":detected:" + ownTeam + ":" + snapshot.revision, ART.presentation.detectedSound);
    const turnStarted =
      (last.phase === "deployment" && snapshot.phase === "idle") ||
      (last.matchId === match &&
        (last.round !== snapshot.game.round || last.team !== snapshot.game.team));
    if (turnStarted && ownTeam === snapshot.game.team)
      emit(match + ":turn:" + snapshot.game.round, ART.presentation.turnSound);
    const event = snapshot.lastEvent;
    const owner = (id) => {
      const unit = snapshot.game.units.find((unit) => unit.id === id);
      return unit ? Rules.ownerOf(unit) : null;
    };
    // 目标计划被接受时立即提示，不等到全队结束行动；同一快照只播一次。
    if (event?.type === "plan_attack" && seat !== null && owner(event.attacker) === seat)
      emit(match + ":lock:" + event.id, ART.presentation.lockonSound);
    if (snapshot.phase === "reaction" && event?.type === "attack") {
      const request = snapshot.pending || event;
      if (seat !== null && owner(request.target) === seat)
        emit(match + ":warning:" + request.id, ART.presentation.underAttackSound);
    }
  }
  if (typeof window !== "undefined") window.addEventListener("objectives-ready", () => play("objectiveReadySound"));
  return { receive, reset, play, playSound, selectUnit, moveUnit, actionAccepted };
})();
