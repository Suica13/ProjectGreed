/* Supply presentation consumes an already committed reward batch. It never rolls or grants rewards. */
// One cached container texture shared by map loot and the supply delivery animation.
window.ContainerTexture = (() => {
  const cache=new Map(), atlas=new Image();
  const ready=new Promise((resolve,reject)=>{
    atlas.onload=()=>{
      const width=atlas.width/2,height=atlas.height/2;
      for(const [index,id] of ["cargo-white","cargo-yellow","cargo-red","cargo-green"].entries()){
        const source=document.createElement("canvas");source.width=width;source.height=height;
        const ctx=source.getContext("2d",{willReadFrequently:true});
        ctx.drawImage(atlas,index%2*width,Math.floor(index/2)*height,width,height,0,0,width,height);
        const pixels=ctx.getImageData(0,0,width,height).data;
        let left=width,top=height,right=0,bottom=0;
        for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]>8){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+1);bottom=Math.max(bottom,y+1);}
        const texture=document.createElement("canvas");texture.width=256;texture.height=160;
        const scale=Math.min(252/(right-left),156/(bottom-top)),w=(right-left)*scale,h=(bottom-top)*scale;
        const output=texture.getContext("2d");output.imageSmoothingEnabled=false;
        output.drawImage(source,left,top,right-left,bottom-top,(256-w)/2,(160-h)/2,w,h);
        cache.set(id,texture);
      }
      resolve();
    };
    atlas.onerror=()=>reject(Error("Container texture could not be loaded"));
  });
  atlas.src="__CONTAINER_ATLAS__";
  ready.catch(error=>console.error(error));
  return {get:(color="cargo-yellow")=>cache.get(color.split("-").slice(0,2).join("-")),ready};
})();
window.SupplyDelivery = (() => {
  function sprite(modelId, { angle = 210, shooting = false, flying = false, pixelRatio = 1, worldScale = null } = {}) {
    const canvas = element("canvas", "supply-unit-preview");
    canvas.width = 480 * pixelRatio;
    canvas.height = 360 * pixelRatio;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", UnitModels[modelId].name);
    canvas.dataset.previewModel = modelId;
    canvas.dataset.previewAngle = String(angle);
    canvas.dataset.shooting = String(shooting);
    canvas.spriteReady = SpriteRenderer.ensureModels([modelId]).then(() => {
      const model = UnitModels[modelId], weapon = model.weapons[0];
      const clip = shooting ? weapon.clip : model.presentation.idle;
      const time = shooting ? Math.max(0, (weapon.attack?.shots?.[0] || .3) - .01) : .2;
      canvas.dataset.previewClip = clip;
      const raster = document.createElement("canvas");
      raster.width = raster.height = Math.ceil(Math.min(2048, Math.max(256, SpriteRenderer.radius(modelId) * 2 + 48)));
      const ctx = raster.getContext("2d", { willReadFrequently: true });
      const drawPose = (context, x, y, scale) => SpriteRenderer.draw(context, modelId, x, y, scale, angle, clip, time,
          weapon?.id, false, true, flying, {}, angle, shooting, false, "ground",
          shooting ? weapon : null, shooting ? weapon.attack?.steps?.find(step => step.weaponDisplayIndex !== undefined)?.weaponDisplayIndex : null,
          flying, null, false, false, [], 0, true, !flying);
      drawPose(ctx, raster.width / 2, raster.height / 2, 1);
      // Fit the actual visible pose, including its held weapon, without changing global camera zoom.
      const pixels = ctx.getImageData(0, 0, raster.width, raster.height).data;
      let left = raster.width, right = 0, top = raster.height, bottom = 0;
      for (let y = 0; y < raster.height; y++) for (let x = 0; x < raster.width; x++) {
        if (pixels[(y * raster.width + x) * 4 + 3] < 4) continue;
        left = Math.min(left, x); right = Math.max(right, x + 1);
        top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
      }
      if (right > left && bottom > top) {
        const width = right - left, height = bottom - top;
        const scale = worldScale ?? Math.min(canvas.width * .9 / width, canvas.height * .9 / height);
        if (worldScale !== null) {
          canvas.width = Math.ceil(width * scale + 12);
          canvas.height = Math.ceil(height * scale + 12);
        }
        const output = canvas.getContext("2d");
        output.imageSmoothingEnabled = false;
        // Render source layers directly at final resolution; never enlarge the measuring raster.
        drawPose(output, canvas.width / 2 - ((left + right) / 2 - raster.width / 2) * scale,
          canvas.height / 2 - ((top + bottom) / 2 - raster.height / 2) * scale, scale);
      }
      canvas.dataset.spriteReady = "true";
    }).catch(error => note(error.message));
    return canvas;
  }
  const groupCache = new Map();
  function groupPortrait(unitIds) {
    const canvas = element("canvas", "supply-group-art");
    canvas.width = 1000; canvas.height = 800;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", unitIds.map(id=>UnitModels[Economy.defaultModel(id)].name).join(" / "));
    const key = unitIds.join(",");
    if (!groupCache.has(key)) groupCache.set(key, (async()=>{
      const entries = unitIds.map((id,index)=>{
        const modelId=Economy.defaultModel(id),model=UnitModels[modelId],ship=model.unitTags?.includes("Ship");
        const angle=ship?180:[160,195,175,205][index%4];
        return {id,ship,angle,image:sprite(modelId,{angle,worldScale:2})};
      });
      await Promise.all(entries.map(e=>e.image.spriteReady));
      const ships=entries.filter(e=>e.ship), others=entries.filter(e=>!e.ship);
      const gap=24,rows=[];
      // Establish one native scale, then double the foreground against distant ships.
      for(let i=0;i<others.length;i+=8) rows.push(others.slice(i,i+8));
      const width=Math.max(...rows.map(row=>row.reduce((n,e)=>n+e.image.width+gap,0)),ships.reduce((n,e)=>n+e.image.width+gap,0));
      const heights=rows.map(row=>Math.max(...row.map(e=>e.image.height))+gap);
      const shipHeight=Math.max(0,...ships.map(e=>e.image.height));
      const height=heights.reduce((a,b)=>a+b,0)+shipHeight*.65;
      const scale=Math.min(940/width,720/height), result=document.createElement("canvas");result.width=1000;result.height=800;
      const ctx=result.getContext("2d");ctx.imageSmoothingEnabled=false;
      const draw=(row,y,layerScale=scale,centered=false)=>{
        const total=row.reduce((n,e)=>n+e.image.width+gap,0)-gap;
        let x=(1000-total*layerScale)/2;
        for(const e of row){e.bounds={x,y:centered?y-e.image.height*layerScale/2:y,width:e.image.width*layerScale,height:e.image.height*layerScale};e.renderScale=2*layerScale;ctx.drawImage(e.image,e.bounds.x,e.bounds.y,e.bounds.width,e.bounds.height);x+=(e.image.width+gap)*layerScale;}
      };
      ctx.globalAlpha=.65;
      draw(ships,760-shipHeight*scale);
      ctx.globalAlpha=1;
      for(let i=0;i<others.length;i+=4)draw(others.slice(i,i+4),130+i/4*175,scale*2,true);
      result.layout=entries.map(({id,ship,angle,bounds,renderScale})=>({id,ship,angle,scale:renderScale,...bounds}));
      return result;
    })());
    canvas.spriteReady=groupCache.get(key).then(result=>{
      canvas.getContext("2d").drawImage(result,0,0);canvas.dataset.spriteReady="true";
      canvas.dataset.layout=JSON.stringify(result.layout);
    }).catch(error=>{groupCache.delete(key);note(error.message);});
    return canvas;
  }
  function open(results, rewardCard, { revealOnly = false } = {}) {
    return new Promise(resolve => {
      const dialog = element("dialog", "supply-delivery"), heading = element("header"),
        title = element("h2", "", "补给运输中"), stage = element("div", "supply-delivery-stage"),
        status = element("p", "supply-delivery-status", "运输机正在接近投放区域…"),
        crate = element("button", "supply-crate"), ground = element("div", "supply-drop-zone"),
        aircraft = element("div", "supply-aircraft"), rewardPanel = element("section", "supply-reward-panel");
      const timers = new Set();
      let active = true, phase = "loading";
      const later = (callback, delay) => {
        const timer = setTimeout(() => { timers.delete(timer); if (active) callback(); }, delay);
        timers.add(timer);
      };
      const sound = async key => {
        const stamp = phase, cue = ART.presentation[key];
        try {
          await WeaponAudio.unlock();
          await WeaponAudio.prepare([cue]);
          if (active && phase === stamp && !document.hidden) WeaponAudio.play(cue, undefined, 1, "supply");
        } catch { /* Audio availability never blocks opening an already awarded supply. */ }
      };
      const setPhase = value => { phase = value; dialog.dataset.phase = value; };
      const close = element("button", "", "关闭演出");
      close.type = "button";
      close.onclick = () => dialog.close();
      dialog.setAttribute("aria-labelledby", "supplyDeliveryTitle");
      title.id = "supplyDeliveryTitle";
      status.setAttribute("aria-live", "polite");
      heading.append(title, close);
      const premium=results.some(result=>result.grade==="S");
      const transports=premium?["PegasusClass","ZanzibarClass"]:["Medea","FatUncle"];
      const transport=transports[Math.random()<.5?0:1];
      aircraft.classList.toggle("supply-carrier",premium);
      const image = sprite(Economy.defaultModel(transport), { angle: 90, flying: true });
      aircraft.dataset.transport = transport;
      aircraft.append(image);
      ground.append(element("span", "", "SUPPLY DROP ZONE"));
      crate.type = "button";
      crate.disabled = true;
      crate.id = "supplyOpenCrate";
      crate.setAttribute("aria-label", "打开补给箱");
      crate.dataset.buttonSound = "off";
      const texture=element("img","supply-container-texture");texture.alt="";ContainerTexture.ready.then(()=>{texture.src=ContainerTexture.get().toDataURL();}).catch(()=>{});
      const parachute=document.createElementNS("http://www.w3.org/2000/svg","svg");
      parachute.setAttribute("class","supply-parachute");parachute.setAttribute("viewBox","0 0 216 154");parachute.setAttribute("aria-hidden","true");
      parachute.innerHTML='<path d="M16 62L48 150M72 62L48 150M144 62L168 150M200 62L168 150" fill="none" stroke="#dce9df" stroke-width="2"/><path d="M16 62V42H24V26H40V14H64V6H152V14H176V26H192V42H200V62Z" fill="#d7e2d7" stroke="#263f3a" stroke-width="3"/><path d="M72 62V30H80V6M144 62V30H136V6" fill="none" stroke="#7c9b8c" stroke-width="8"/><path d="M16 62H200" stroke="#eef4e9" stroke-width="3"/>';
      crate.append(parachute,texture);
      const flash = element("div", "supply-open-flash");
      flash.setAttribute("aria-hidden", "true");
      stage.append(ground, aircraft, crate, flash);
      rewardPanel.hidden = true;
      rewardPanel.setAttribute("aria-label", "本次补给奖励");
      const cards = element("div", "supply-result-cards");
      cards.append(...results.map(rewardCard));
      const done = element("button", "primary", "收下补给");
      done.type = "button";
      done.onclick = () => dialog.close();
      rewardPanel.append(element("p", "", `已获得 ${results.length} 项奖励`), cards,
        element("p", "muted", "抽取的单位已送至保管库，请前往领取；零件与资源已存入仓库。"), done);
      const reveal = () => {
        setPhase("rewards");
        title.textContent = I18n.text("补给抵达");
        stage.hidden = status.hidden = true;
        rewardPanel.hidden = false;
        close.textContent = I18n.text("关闭");
        if (!revealOnly) sound(premium ? "supplyRareRewardSound" : "supplyRewardSound");
        done.focus({ preventScroll: true });
        dialog.scrollTop = 0;
      };
      crate.onclick = () => {
        if (phase !== "landed") return;
        crate.disabled = true;
        setPhase("opening");
        status.textContent = I18n.text("正在开启补给箱…");
        sound("changeEquipmentSound");
        later(reveal, 650);
      };
      const cleanup = () => {
        active = false;
        WeaponAudio.stopChannel?.("supply");
        for (const timer of timers) clearTimeout(timer);
        window.removeEventListener("page-changing", dismiss);
        window.removeEventListener("pagehide", dismiss);
        dialog.remove();
        resolve();
      };
      const dismiss = () => dialog.close();
      dialog.addEventListener("close", cleanup, { once: true });
      window.addEventListener("page-changing", dismiss);
      window.addEventListener("pagehide", dismiss);
      for (const type of ["keydown", "keyup"]) dialog.addEventListener(type, event => event.stopPropagation());
      dialog.append(heading, stage, status, rewardPanel);
      setPhase("loading");
      document.body.append(dialog);
      dialog.showModal();
      if (revealOnly) { reveal(); return; }
      Promise.all([image.spriteReady,ContainerTexture.ready]).then(() => {
        if (!active) return;
        setPhase("flying");
        dialog.classList.add("is-delivering");
        sound("supplyDrawSound");
        const dropAt = window.matchMedia("(max-width:720px)").matches ? 1320 : 1480;
        later(() => {
          setPhase("dropping");
          status.textContent = I18n.text("补给箱已投放，正在降落…");
        }, dropAt);
        later(() => {
          setPhase("landed");
          title.textContent = I18n.text("补给箱已抵达");
          status.textContent = I18n.text("点击补给箱打开本次全部奖励");
          crate.disabled = false;
          sound("deploymentSound");
          crate.focus();
        }, dropAt + 1400);
      });
    });
  }
  return { sprite, groupPortrait, open };
})();
