/* Presentation only: strength, capture sites and authoritative reinforcement arrivals. */
const BattlefieldUI = (() => {
  const hud = element("section", "battlefield-status");
  hud.id = "battlefieldStatus";
  hud.hidden = true;
  hud.setAttribute("aria-label", "雇佣兵战争模式战况");
  const topLine = byId("mapWrap").querySelector(".hud-top-line");
  topLine.append(hud);
  const rounds = element("strong", "battlefield-rounds");
  rounds.id = "battlefieldRounds";
  const bars = [0, 1].map((team) => {
    const bar = element("div", "battlefield-strength team-" + team);
    const fill = element("span", "battlefield-strength-fill");
    const text = element("strong", "battlefield-strength-text");
    bar.append(fill, text);
    hud.append(bar);
    return { bar, fill, text };
  });
  hud.prepend(rounds);
  const style = document.createElement("style");
  style.textContent = `
    .battlefield-status{position:relative;z-index:8;grid-column:1/-1;grid-row:2;justify-self:center;display:grid;grid-template-columns:1fr auto 1fr;gap:7px;align-items:center;width:min(680px,100%);box-sizing:border-box;padding:6px 9px;background:#102332ed;border:1px solid #7898aa;border-radius:5px;pointer-events:none;font-size:12px}
    .battlefield-status[hidden]{display:none}
    .battlefield-rounds{grid-column:2;grid-row:1;white-space:pre-line;text-align:center;color:#f0e1ab}
    .battlefield-strength{height:29px;position:relative;overflow:hidden;background:#101920;border:1px solid #518ab1}
    .battlefield-strength.team-0{grid-column:1;grid-row:1}.battlefield-strength.team-1{grid-column:3;grid-row:1;border-color:#bf786d}
    .battlefield-strength-fill{position:absolute;inset:0 auto 0 0;background:#246e9b;width:100%}.team-1 .battlefield-strength-fill{background:#9e5045}
    .battlefield-strength-text{font-variant-numeric:tabular-nums;position:relative;display:flex;align-items:center;justify-content:center;height:100%;white-space:nowrap;text-shadow:0 1px 2px #000}
    @media(max-width:760px){.battlefield-status{font-size:11px;padding:4px;gap:4px}.battlefield-strength{height:25px}}
  `;
  document.head.append(style);
  function click() { return false; }
  let pointSource = "";
  let identity = "",
    arrivals = new Map();
  const pointIcon = new Image(),
    pointHighlight = new Image();
  let pointGlows = [];
  const teamColors = ["#73caf7", "#fb9688"];
  // Build the capture perimeter once; drawing must not rebuild geometry each frame.
  const captureEdges = (() => {
    const radius = Rules.battlefieldMode.captureRadius,
      area = new Set(),
      edges = [];
    for (let dy = -radius; dy <= radius; dy++)
      for (let dx = -radius; dx <= radius; dx++)
        if (Math.max(Math.abs(dx), Math.abs(dy)) <= radius) area.add(dx + "," + dy);
    for (const cell of area) {
      const [dx, dy] = cell.split(",").map(Number);
      for (const [nx, ny, ax, ay, bx, by] of [
        [0, -1, 0, 0, 1, 0],
        [1, 0, 1, 0, 1, 1],
        [0, 1, 1, 1, 0, 1],
        [-1, 0, 0, 1, 0, 0],
      ])
        if (!area.has(dx + nx + "," + (dy + ny)))
          edges.push([dx - 0.5 + ax, dy - 0.5 + ay, dx - 0.5 + bx, dy - 0.5 + by]);
    }
    return edges;
  })();
  pointHighlight.onload = () => {
    pointGlows = teamColors.map((color) => {
      const canvas = document.createElement("canvas");
      canvas.width = pointHighlight.naturalWidth;
      canvas.height = pointHighlight.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(pointHighlight, 0, 0);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas;
    });
  };
  function preparePoints(config) {
    if (pointSource === config.pointIcon) return;
    pointSource = config.pointIcon;
    pointIcon.src = config.pointIcon || "";
    pointGlows = [];
    pointHighlight.src = config.pointHighlight || "";
  }
  // Shared by contract objectives and battlefield facilities: one-cell artwork.
  function facilityMapScale(modelId, tile, scale) {
    if (!modelId.startsWith("Facility_HQ__")) return scale;
    return Math.min(scale, tile * 0.9 / Math.max(1, SpriteRenderer.radius(modelId) * 2));
  }
  function drawCampaignObjective(ctx, node, team, x, y, tile) {
    preparePoints(Rules.getMap(Rules.battlefieldMode.defaultMapId).battlefield);
    if (node.kind === "base") {
      const model = Rules.models.Facility_HQ__standard;
      const scale =
        (tile / Rules.mapCellPixels) * ART.presentation.unitMapScale * model.presentation.mapScale;
      SpriteRenderer.draw(ctx, "Facility_HQ__standard", x, y, facilityMapScale("Facility_HQ__standard", tile, scale), 0, "Common_Idle", 0);
    } else if (pointIcon.complete && pointIcon.naturalWidth) {
      const scale = (tile * 0.9) / Math.max(pointIcon.naturalWidth, pointIcon.naturalHeight);
      ctx.drawImage(
        pointIcon,
        x - (pointIcon.naturalWidth * scale) / 2,
        y - (pointIcon.naturalHeight * scale) / 2,
        pointIcon.naturalWidth * scale,
        pointIcon.naturalHeight * scale,
      );
      const glow = pointGlows[team];
      if (glow)
        ctx.drawImage(
          glow,
          x - (glow.width * scale) / 2,
          y - (glow.height * scale) / 2,
          glow.width * scale,
          glow.height * scale,
        );
    }
  }
  function refresh() {
    const state = game?.battlefield;
    hud.hidden = !state || !Net.started || pageView !== "game";
    topLine.classList.toggle("battlefield-top-line", !hud.hidden);
    if (!state) {
      if (game?.contract && identity !== Net.snapshot?.matchId) {
        identity=Net.snapshot?.matchId;arrivals.clear();
      }
      return;
    }
    const key = Net.snapshot?.matchId || game;
    if (key !== identity) {
      identity = key;
      arrivals.clear();
      const config = Rules.getMap(game.mapId).battlefield;
      pointIcon.src = config.pointIcon || "";
      pointGlows = [];
      pointHighlight.src = config.pointHighlight || "";
    }
    rounds.textContent = state.completed + "/" + state.maxRounds + "\nHQ " + [0, 1].map(team => (state.basesAlive?.[team] ?? 3) + "/" + (state.basesTotal?.[team] ?? 3)).join(" : ");
    for (const team of [0, 1]) {
      bars[team].fill.style.width = (100 * state.strength[team] / state.maximum[team]) + "%";
      bars[team].text.textContent = state.strength[team].toLocaleString() + "/" + state.maximum[team].toLocaleString();
      bars[team].bar.title = "队伍" + (team + 1) + " · " + state.teams[team].faction;
    }
  }
  function dropHeight(unit, now) {
    if ((!game.battlefield && !game.contract) || unit.airdropRound !== game.round) return 0;
    if (!arrivals.has(unit.id)) arrivals.set(unit.id, now);
    return Math.max(0, 1 - (now - arrivals.get(unit.id)) / 1400) * 5;
  }
  function draw(ctx, ox, oy, tile) {
    if (!game.battlefield) return;
    const battleSettings = BattleScene.settings();
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${Math.max(10, Math.min(15, tile * 0.5))}px system-ui`;
    for (const unit of game.units) {
      if (!unit.facility) continue;
      const center = Rules.center(unit),
        x = ox + (center.x + 0.5) * tile,
        y = oy + (center.y + 0.5) * tile;
      if (unit.facility.type === "base" && unit.hp > 0) {
        ctx.strokeStyle = teamColors[unit.team];
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, Rules.battlefieldMode.baseRadius * tile, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (unit.hp > 0 || unit.facility.type === "base") continue;
      const model = Rules.modelOf(unit),
        scale =
          (tile / Rules.mapCellPixels) *
          ART.presentation.unitMapScale *
          (battleSettings.mapScale / (ART.presentation.mapCellScale || 1)) *
          model.presentation.mapScale;
      ctx.save();
      ctx.filter = "grayscale(1) brightness(0.28)";
      SpriteRenderer.draw(ctx, unit.model, x, y, scale, unit.angle, model.presentation.idle, 0);
      ctx.restore();
    }
    for (const point of game.battlefield.points) {
      const x = ox + (point.x + 0.5) * tile,
        y = oy + (point.y + 0.5) * tile;
      ctx.strokeStyle = teamColors[point.owner] || "#b8c6cd";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [ax, ay, bx, by] of captureEdges) {
        ctx.moveTo(x + ax * tile, y + ay * tile);
        ctx.lineTo(x + bx * tile, y + by * tile);
      }
      ctx.stroke();
      if (pointIcon.complete && pointIcon.naturalWidth) {
        // Preserve the SL artwork's aspect ratio, including matching light layers.
        const scale = (tile * 0.9) / Math.max(pointIcon.naturalWidth, pointIcon.naturalHeight);
        const width = pointIcon.naturalWidth * scale,
          height = pointIcon.naturalHeight * scale;
        ctx.drawImage(pointIcon, x - width / 2, y - height / 2, width, height);
        const glow = pointGlows[point.owner];
        if (glow)
          ctx.drawImage(
            glow,
            x - (glow.width * scale) / 2,
            y - (glow.height * scale) / 2,
            glow.width * scale,
            glow.height * scale,
          );
      }
      ctx.fillStyle = "#fff4d4";
      ctx.fillText(point.name, x, y + tile * 0.8);
    }
    ctx.restore();
  }
  return { refresh, draw, dropHeight, click, drawCampaignObjective, facilityMapScale };
})();
window.BattlefieldUI = BattlefieldUI;
