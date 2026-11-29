/* GPU scene compositor. Simulation and animation sampling remain outside this module.
 * Canvas2D is used only to rasterize bounded glyph/path stamps, never a scene frame.
 * Texture batches retain painter order, including transparent sprites and fog. */
const SceneGraphics = (() => {
  const contexts = new WeakMap(),
    revisions = new WeakMap();
  const identity = () => [1, 0, 0, 1, 0, 0];
  const point = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const multiply = (a, b) => [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
  const fields = [
    "fillStyle",
    "strokeStyle",
    "globalAlpha",
    "globalCompositeOperation",
    "imageSmoothingEnabled",
    "lineWidth",
    "lineCap",
    "lineJoin",
    "miterLimit",
    "lineDashOffset",
    "font",
    "textAlign",
    "textBaseline",
    "direction",
    "shadowColor",
    "shadowBlur",
    "shadowOffsetX",
    "shadowOffsetY",
    "filter",
  ];
  function cacheSource(source) {
    revisions.set(source, (revisions.get(source) || 0) + 1);
    return source;
  }
  function surface(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  class Context {
    constructor(canvas, gl) {
      this.canvas = canvas;
      this.gl = gl;
      this.backend = "webgl";
      this.frame = 0;
      this.lost = false;
      this.textureBudget = 64 * 1024 * 1024;
      this.textureBytes = 0;
      this.textures = new Map();
      this.stamps = new Map();
      this.stampPixels = 0;
      this.colors = new Map();
      this.scratch = surface(1, 1).getContext("2d");
      this.clipCache = new WeakMap();
      this.largeSources = new WeakMap();
      this.largeTiles = new Map();
      this.largePixels = 0;
      this.vertices = new Float32Array(6 * 12 * 4096);
      this.count = 0;
      this.slots = [];
      this.pending = false;
      this.resetState();
      this.init();
      canvas.dataset.renderBackend = "webgl";
      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        this.lost = true;
        this.count = 0;
        this.slots = [];
        canvas.dataset.renderState = "lost";
      });
      canvas.addEventListener("webglcontextrestored", () => {
        this.textures.clear();
        this.textureBytes = 0;
        this.clipCache = new WeakMap();
        this.lost = false;
        this.init();
        canvas.dataset.renderState = "ready";
      });
    }
    resetState() {
      Object.assign(this, {
        fillStyle: "#000000",
        strokeStyle: "#000000",
        globalAlpha: 1,
        globalCompositeOperation: "source-over",
        imageSmoothingEnabled: true,
        lineWidth: 1,
        lineCap: "butt",
        lineJoin: "miter",
        miterLimit: 10,
        lineDashOffset: 0,
        font: "10px sans-serif",
        textAlign: "start",
        textBaseline: "alphabetic",
        direction: "ltr",
        shadowColor: "rgba(0,0,0,0)",
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        filter: "none",
      });
      this.matrix = identity();
      this.stack = [];
      this.stackDepth = 0;
      this.dash = [];
      this.clips = [];
      this.beginPath();
    }
    init() {
      const gl = this.gl;
      this.atlasPages = [];
      const precision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision
        ? "highp"
        : "mediump";
      this.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      this.slotLimit = Math.min(8, gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) - 1);
      const shader = (type, source) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
        return s;
      };
      const vs = shader(
        gl.VERTEX_SHADER,
        `precision ${precision} float; attribute vec2 a_position; attribute vec2 a_uv; attribute vec4 a_color; attribute vec4 a_effect; uniform vec2 u_size; varying vec2 v_uv; varying vec4 v_color; varying vec4 v_effect; void main(){gl_Position=vec4(a_position/u_size*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);v_uv=a_uv;v_color=a_color;v_effect=a_effect;}`,
      );
      const fs = shader(
        gl.FRAGMENT_SHADER,
        `precision ${precision} float; uniform sampler2D u_images[${this.slotLimit}]; uniform sampler2D u_mask; uniform vec2 u_size; uniform float u_clipped; varying vec2 v_uv; varying vec4 v_color; varying vec4 v_effect; void main(){vec4 c=vec4(1.); ${Array.from({ length: this.slotLimit }, (_, i) => `${i ? "else " : ""}if(v_effect.x<${i + 0.5})c=texture2D(u_images[${i}],v_uv);`).join(" ")} float grey=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=mix(c.rgb,vec3(grey),v_effect.y)*v_effect.z;c*=v_color; if(u_clipped>.5)c*=texture2D(u_mask,vec2(gl_FragCoord.x/u_size.x,1.-gl_FragCoord.y/u_size.y)).a; gl_FragColor=c;}`,
      );
      this.program = gl.createProgram();
      gl.attachShader(this.program, vs);
      gl.attachShader(this.program, fs);
      gl.linkProgram(this.program);
      if (!gl.getProgramParameter(this.program, gl.LINK_STATUS))
        throw Error(gl.getProgramInfoLog(this.program));
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.useProgram(this.program);
      this.buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.vertices.byteLength, gl.DYNAMIC_DRAW);
      for (const [name, size, offset] of [
        ["a_position", 2, 0],
        ["a_uv", 2, 8],
        ["a_color", 4, 16],
        ["a_effect", 4, 32],
      ]) {
        const index = gl.getAttribLocation(this.program, name);
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index, size, gl.FLOAT, false, 48, offset);
      }
      gl.uniform1iv(
        gl.getUniformLocation(this.program, "u_images"),
        Int32Array.from({ length: this.slotLimit }, (_, i) => i),
      );
      gl.uniform1i(gl.getUniformLocation(this.program, "u_mask"), this.slotLimit);
      this.sizeLocation = gl.getUniformLocation(this.program, "u_size");
      this.clipLocation = gl.getUniformLocation(this.program, "u_clipped");
      gl.enable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      this.white = surface(1, 1);
      this.white.getContext("2d").fillRect(0, 0, 1, 1); // replace black below
      this.white.getContext("2d").fillStyle = "white";
      this.white.getContext("2d").fillRect(0, 0, 1, 1);
      cacheSource(this.white);
      this.width = -1;
      this.height = -1;
      this.batchMode = null;
      this.batchClip = null;
    }
    beginFrame() {
      this.flush();
      this.frame++;
      this.stats = { drawCalls: 0, quads: 0, uploads: 0, uploadBytes: 0, pathRasters: 0 };
      if (this.width !== this.canvas.width || this.height !== this.canvas.height) {
        this.width = this.canvas.width;
        this.height = this.canvas.height;
        this.resetState();
        this.clipCache = new WeakMap();
      }
      if (this.lost) return;
      const gl = this.gl;
      gl.viewport(0, 0, this.width, this.height);
      gl.useProgram(this.program);
      gl.uniform2f(this.sizeLocation, this.width, this.height);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.batchMode = null;
      this.batchClip = null;
      this.evict();
    }
    endFrame() {
      this.flush();
      this.evict();
      this.canvas.dataset.renderState = this.lost ? "lost" : "ready";
    }
    evict() {
      for (const page of [...this.atlasPages])
        if (this.frame - page.seen > 180) this.releaseAtlas(page);
      for (const [source, entry] of this.textures) {
        if (
          (source.width === 0 ||
            source.height === 0 ||
            this.textureBytes > this.textureBudget ||
            this.frame - entry.seen > 180) &&
          entry.seen < this.frame
        ) {
          if (!entry.atlas) this.gl.deleteTexture(entry.texture);
          this.textureBytes -= entry.bytes;
          this.textures.delete(source);
        }
      }
    }
    releaseAtlas(page) {
      this.flush();
      this.gl.deleteTexture(page.texture);
      this.textureBytes -= page.size * page.size * 4;
      this.atlasPages = this.atlasPages.filter((p) => p !== page);
      for (const [source, entry] of this.textures)
        if (entry.atlas === page) this.textures.delete(source);
    }
    atlasTexture(source, w, h, version) {
      const gl = this.gl,
        size = Math.min(1024, this.maxTexture),
        rw = w + 2,
        rh = h + 2;
      let page = this.atlasPages.find(
        (p) => (p.x + rw <= size && p.y + rh <= size) || p.y + p.row + rh <= size,
      );
      if (!page) {
        while (
          this.atlasPages.length >= 8 ||
          (this.textureBytes + size * size * 4 > this.textureBudget && this.atlasPages.length)
        ) {
          this.releaseAtlas(this.atlasPages.reduce((a, b) => (a.seen <= b.seen ? a : b)));
        }
        page = { texture: gl.createTexture(), size, x: 0, y: 0, row: 0, seen: this.frame };
        this.atlasPages.push(page);
        this.textureBytes += size * size * 4;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, page.texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      if (page.x + rw > size || page.y + rh > size) {
        page.x = 0;
        page.y += page.row;
        page.row = 0;
      }
      const x = page.x,
        y = page.y;
      page.x += rw;
      page.row = Math.max(page.row, rh);
      page.seen = this.frame;
      // Extruded one-pixel gutters prevent bilinear sampling adjacent sprites.
      const padded = surface(rw, rh),
        c = padded.getContext("2d");
      c.drawImage(source, 1, 1);
      c.drawImage(source, 0, 0, w, 1, 1, 0, w, 1);
      c.drawImage(source, 0, h - 1, w, 1, 1, h + 1, w, 1);
      c.drawImage(source, 0, 0, 1, h, 0, 1, 1, h);
      c.drawImage(source, w - 1, 0, 1, h, w + 1, 1, 1, h);
      for (const px of [0, w + 1])
        for (const py of [0, h + 1])
          c.drawImage(source, px ? w - 1 : 0, py ? h - 1 : 0, 1, 1, px, py, 1, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, page.texture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, padded);
      const entry = {
        texture: page.texture,
        atlas: page,
        ax: x + 1,
        ay: y + 1,
        w,
        h,
        bytes: 0,
        version,
        seen: this.frame,
      };
      this.textures.set(source, entry);
      if (this.stats) {
        this.stats.uploads++;
        this.stats.uploadBytes += rw * rh * 4;
      }
      return entry;
    }
    texture(source) {
      const w = source.naturalWidth || source.videoWidth || source.width,
        h = source.naturalHeight || source.videoHeight || source.height;
      if (!w || !h) return null;
      const version = revisions.has(source)
        ? revisions.get(source)
        : source.getContext || source.videoWidth
          ? this.frame
          : 0;
      let e = this.textures.get(source);
      if (e && e.w === w && e.h === h && e.version === version) {
        e.seen = this.frame;
        if (e.atlas) e.atlas.seen = this.frame;
        return e;
      }
      // Uploads may change a texture already referenced by queued vertices.
      this.flush();
      const gl = this.gl;
      if (
        !source.getContext &&
        !source.videoWidth &&
        w <= 512 &&
        h <= 512 &&
        this.maxTexture >= 1024
      )
        return this.atlasTexture(source, w, h, version);
      if (!e) {
        e = { texture: gl.createTexture(), bytes: 0 };
        this.textures.set(source, e);
      }
      let upload = source,
        uw = w,
        uh = h;
      if (w > this.maxTexture || h > this.maxTexture) {
        const scale = Math.min(this.maxTexture / w, this.maxTexture / h);
        upload = surface(w * scale, h * scale);
        upload.getContext("2d").drawImage(source, 0, 0, upload.width, upload.height);
        uw = upload.width;
        uh = upload.height;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, e.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, upload);
      this.textureBytes += uw * uh * 4 - e.bytes;
      Object.assign(e, { w, h, bytes: uw * uh * 4, version, seen: this.frame });
      // Queued draws have been flushed above; even this frame's cold textures can
      // now be released safely. Allow one oversized source, not an unbounded army.
      if (this.textureBytes > this.textureBudget)
        for (const [other, old] of this.textures) {
          if (other !== source && !old.atlas && !this.clips.includes(old)) {
            gl.deleteTexture(old.texture);
            this.textureBytes -= old.bytes;
            this.textures.delete(other);
            if (this.textureBytes <= this.textureBudget) break;
          }
        }
      if (this.stats) {
        this.stats.uploads++;
        this.stats.uploadBytes += e.bytes;
      }
      return e;
    }
    color(style) {
      if (this.colors.has(style)) return this.colors.get(style);
      const c = this.scratch;
      c.fillStyle = style;
      const normalized = c.fillStyle;
      let value;
      if (/^#[0-9a-f]{6,8}$/i.test(normalized))
        value = [
          parseInt(normalized.slice(1, 3), 16) / 255,
          parseInt(normalized.slice(3, 5), 16) / 255,
          parseInt(normalized.slice(5, 7), 16) / 255,
          normalized.length === 9 ? parseInt(normalized.slice(7, 9), 16) / 255 : 1,
        ];
      else {
        const rgb = /^rgba?\(([^)]+)\)$/.exec(normalized);
        if (rgb) {
          const a = rgb[1].split(",").map(Number);
          value = [a[0] / 255, a[1] / 255, a[2] / 255, a[3] ?? 1];
        } else {
          c.clearRect(0, 0, 1, 1);
          c.fillRect(0, 0, 1, 1);
          const p = c.getImageData(0, 0, 1, 1).data;
          value = [p[0] / 255, p[1] / 255, p[2] / 255, p[3] / 255];
        }
      }
      if (this.colors.size > 1024) this.colors.clear();
      this.colors.set(style, value);
      return value;
    }
    flush() {
      if (!this.count || this.lost) {
        this.count = 0;
        return;
      }
      const gl = this.gl;
      gl.useProgram(this.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      for (let i = 0; i < this.slots.length; i++) {
        const s = this.slots[i];
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, s.entry.texture);
        const filter = s.smooth ? gl.LINEAR : gl.NEAREST;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      }
      if (this.batchClip) {
        gl.activeTexture(gl.TEXTURE0 + this.slotLimit);
        gl.bindTexture(gl.TEXTURE_2D, this.batchClip.texture);
      }
      gl.uniform1f(this.clipLocation, this.batchClip ? 1 : 0);
      const modes = {
        "source-over": [gl.ONE, gl.ONE_MINUS_SRC_ALPHA],
        lighter: [gl.ONE, gl.ONE],
        "destination-out": [gl.ZERO, gl.ONE_MINUS_SRC_ALPHA],
        "source-in": [gl.DST_ALPHA, gl.ZERO],
        copy: [gl.ONE, gl.ZERO],
      };
      const blend = modes[this.batchMode] || modes["source-over"];
      gl.blendFunc(...blend);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.vertices.subarray(0, this.count * 12));
      gl.drawArrays(gl.TRIANGLES, 0, this.count);
      if (this.stats) this.stats.drawCalls++;
      this.count = 0;
      this.slots = [];
    }
    quad(
      source,
      sx,
      sy,
      sw,
      sh,
      x,
      y,
      w,
      h,
      color = [1, 1, 1, 1],
      matrix = this.matrix,
      filter = this.filter,
    ) {
      if (this.lost || !sw || !sh || !w || !h || this.globalAlpha <= 0) return;
      const px = matrix[0] * x + matrix[2] * y + matrix[4],
        py = matrix[1] * x + matrix[3] * y + matrix[5],
        xx = matrix[0] * w,
        xy = matrix[1] * w,
        yx = matrix[2] * h,
        yy = matrix[3] * h;
      if (
        px + Math.max(0, xx) + Math.max(0, yx) < 0 ||
        px + Math.min(0, xx) + Math.min(0, yx) > this.width ||
        py + Math.max(0, xy) + Math.max(0, yy) < 0 ||
        py + Math.min(0, xy) + Math.min(0, yy) > this.height
      )
        return;
      const entry = this.texture(source);
      if (!entry) return;
      const clip = this.clips.at(-1) || null,
        mode = this.globalCompositeOperation;
      if (this.batchMode !== mode || this.batchClip !== clip) {
        this.flush();
        this.batchMode = mode;
        this.batchClip = clip;
      }
      let slot = this.slots.findIndex(
        (s) => s.entry.texture === entry.texture && s.smooth === this.imageSmoothingEnabled,
      );
      // A texture cannot have two filtering modes in the same batch.
      if (
        slot < 0 &&
        (this.slots.length === this.slotLimit ||
          this.slots.some((s) => s.entry.texture === entry.texture))
      ) {
        this.flush();
      }
      if (slot < 0) {
        slot = this.slots.length;
        this.slots.push({ entry, smooth: this.imageSmoothingEnabled });
      }
      if ((this.count + 6) * 12 > this.vertices.length) {
        this.flush();
        slot = 0;
        this.slots.push({ entry, smooth: this.imageSmoothingEnabled });
      }
      let grayAmount = 0,
        brightness = 1;
      if (filter && filter !== "none") {
        const grey = /grayscale\(([^)]+)\)/.exec(filter),
          bright = /brightness\(([^)]+)\)/.exec(filter);
        if (grey) grayAmount = parseFloat(grey[1]) / (grey[1].includes("%") ? 100 : 1);
        if (bright) brightness = parseFloat(bright[1]) / (bright[1].includes("%") ? 100 : 1);
      }
      const tw = entry.atlas?.size || entry.w,
        th = entry.atlas?.size || entry.h,
        u = ((entry.ax || 0) + sx) / tw,
        v = ((entry.ay || 0) + sy) / th,
        du = sw / tw,
        dv = sh / th;
      const alpha = Math.max(0, Math.min(1, this.globalAlpha)) * color[3],
        data = this.vertices,
        red = color[0] * alpha,
        green = color[1] * alpha,
        blue = color[2] * alpha;
      for (let i = 0; i < 6; i++) {
        const right = i === 1 || i === 2 || i === 4,
          bottom = i === 2 || i === 4 || i === 5;
        let o = this.count++ * 12;
        data[o++] = px + (right ? xx : 0) + (bottom ? yx : 0);
        data[o++] = py + (right ? xy : 0) + (bottom ? yy : 0);
        data[o++] = u + (right ? du : 0);
        data[o++] = v + (bottom ? dv : 0);
        data[o++] = red;
        data[o++] = green;
        data[o++] = blue;
        data[o++] = alpha;
        data[o++] = slot;
        data[o++] = grayAmount;
        data[o++] = brightness;
        data[o] = 0;
      }
      if (this.stats) this.stats.quads++;
    }
    drawImage(source, ...a) {
      const iw = source.naturalWidth || source.videoWidth || source.width,
        ih = source.naturalHeight || source.videoHeight || source.height;
      if (!iw || !ih) return;
      let sx = 0,
        sy = 0,
        sw = iw,
        sh = ih,
        x,
        y,
        w,
        h;
      if (a.length === 2) {
        [x, y] = a;
        w = iw;
        h = ih;
      } else if (a.length === 4) [x, y, w, h] = a;
      else [sx, sy, sw, sh, x, y, w, h] = a;
      if (sw < 0) {
        sx += sw;
        sw = -sw;
      }
      if (sh < 0) {
        sy += sh;
        sh = -sh;
      }
      if (w < 0) {
        x += w;
        w = -w;
      }
      if (h < 0) {
        y += h;
        h = -h;
      }
      const left = Math.max(0, -sx),
        top = Math.max(0, -sy),
        right = Math.max(0, sx + sw - iw),
        bottom = Math.max(0, sy + sh - ih);
      if (left + right >= sw || top + bottom >= sh) return;
      if (iw > this.maxTexture || ih > this.maxTexture) {
        this.drawLargeImage(
          source,
          sx + left,
          sy + top,
          sw - left - right,
          sh - top - bottom,
          x + (w * left) / sw,
          y + (h * top) / sh,
          w * (1 - (left + right) / sw),
          h * (1 - (top + bottom) / sh),
        );
        return;
      }
      this.quad(
        source,
        sx + left,
        sy + top,
        sw - left - right,
        sh - top - bottom,
        x + (w * left) / sw,
        y + (h * top) / sh,
        w * (1 - (left + right) / sw),
        h * (1 - (top + bottom) / sh),
      );
    }
    drawLargeImage(source, sx, sy, sw, sh, x, y, w, h) {
      const size = Math.min(2048, this.maxTexture) - 2,
        iw = source.naturalWidth || source.width,
        ih = source.naturalHeight || source.height;
      let tiles = this.largeSources.get(source);
      if (!tiles) this.largeSources.set(source, (tiles = new Map()));
      const version = revisions.has(source)
        ? revisions.get(source)
        : source.getContext
          ? this.frame
          : 0;
      for (let row = Math.floor(sy / size); row <= Math.floor((sy + sh - 1e-7) / size); row++)
        for (let col = Math.floor(sx / size); col <= Math.floor((sx + sw - 1e-7) / size); col++) {
          const key = col + ":" + row,
            bx = col * size,
            by = row * size,
            bw = Math.min(size, iw - bx),
            bh = Math.min(size, ih - by);
          let entry = tiles.get(key);
          if (!entry) {
            entry = { canvas: surface(bw + 2, bh + 2), key, tiles, version: null };
            tiles.set(key, entry);
            this.largePixels += entry.canvas.width * entry.canvas.height;
          }
          if (entry.version !== version) {
            const c = entry.canvas.getContext("2d");
            c.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
            c.drawImage(source, bx - 1, by - 1, bw + 2, bh + 2, 0, 0, bw + 2, bh + 2);
            cacheSource(entry.canvas);
            entry.version = version;
          }
          this.largeTiles.delete(entry);
          this.largeTiles.set(entry, true);
          while (this.largePixels > 8 * 1024 * 1024 && this.largeTiles.size > 1) {
            const old = this.largeTiles.keys().next().value;
            this.largeTiles.delete(old);
            old.tiles.delete(old.key);
            this.largePixels -= old.canvas.width * old.canvas.height;
            old.canvas.width = old.canvas.height = 0;
          }
          const lx = Math.max(sx, bx),
            ly = Math.max(sy, by),
            rx = Math.min(sx + sw, bx + bw),
            ry = Math.min(sy + sh, by + bh);
          this.quad(
            entry.canvas,
            lx - bx + 1,
            ly - by + 1,
            rx - lx,
            ry - ly,
            x + ((lx - sx) * w) / sw,
            y + ((ly - sy) * h) / sh,
            ((rx - lx) * w) / sw,
            ((ry - ly) * h) / sh,
          );
        }
    }
    fillRect(x, y, w, h) {
      if (this.fillStyle?.image) {
        const image = this.fillStyle.image,
          iw = image.naturalWidth || image.width,
          ih = image.naturalHeight || image.height;
        if (!iw || !ih) return;
        for (let py = y; py < y + h; py += ih)
          for (let px = x; px < x + w; px += iw) {
            const cw = Math.min(iw, x + w - px),
              ch = Math.min(ih, y + h - py);
            this.quad(image, 0, 0, cw, ch, px, py, cw, ch);
          }
        return;
      }
      if (typeof this.fillStyle !== "string" || this.shadowBlur) {
        this.beginPath();
        this.rect(x, y, w, h);
        this.fill();
        return;
      }
      this.quad(this.white, 0, 0, 1, 1, x, y, w, h, this.color(this.fillStyle));
    }
    clearRect(x, y, w, h) {
      const mode = this.globalCompositeOperation,
        alpha = this.globalAlpha;
      this.globalCompositeOperation = "destination-out";
      this.globalAlpha = 1;
      this.quad(this.white, 0, 0, 1, 1, x, y, w, h);
      this.flush();
      this.globalCompositeOperation = mode;
      this.globalAlpha = alpha;
    }
    strokeRect(x, y, w, h) {
      if (typeof this.strokeStyle === "string" && !this.shadowBlur && !this.dash.length) {
        const left = Math.min(x, x + w), top = Math.min(y, y + h),
          width = Math.abs(w), height = Math.abs(h), line = this.lineWidth,
          half = line / 2, color = this.color(this.strokeStyle);
        // Non-overlapping strips preserve alpha at corners and require no
        // raster allocation or texture upload when the camera zoom changes.
        const rect = (rx, ry, rw, rh) => {
          if (rw > 0 && rh > 0) this.quad(this.white, 0, 0, 1, 1, rx, ry, rw, rh, color);
        };
        if (width < line || height < line) {
          rect(left - half, top - half, width + line, height + line);
        } else {
          rect(left - half, top - half, width + line, line);
          rect(left - half, top + height - half, width + line, line);
          rect(left - half, top + half, line, height - line);
          rect(left + width - half, top + half, line, height - line);
        }
        return;
      }
      const path = this.path;
      this.beginPath();
      this.rect(x, y, w, h);
      this.stroke();
      this.path = path;
    }
    save() {
      const index = this.stackDepth++,
        s = this.stack[index] || (this.stack[index] = { values: [] });
      for (let i = 0; i < fields.length; i++) s.values[i] = this[fields[i]];
      s.matrix = this.matrix;
      s.dash = this.dash;
      s.clips = this.clips;
    }
    restore() {
      if (!this.stackDepth) return;
      const s = this.stack[--this.stackDepth];
      for (let i = 0; i < fields.length; i++) this[fields[i]] = s.values[i];
      this.matrix = s.matrix;
      this.dash = s.dash;
      this.clips = s.clips;
    }
    translate(x, y) {
      this.matrix = multiply(this.matrix, [1, 0, 0, 1, x, y]);
    }
    scale(x, y) {
      this.matrix = multiply(this.matrix, [x, 0, 0, y, 0, 0]);
    }
    rotate(a) {
      this.matrix = multiply(this.matrix, [
        Math.cos(a),
        Math.sin(a),
        -Math.sin(a),
        Math.cos(a),
        0,
        0,
      ]);
    }
    transform(...m) {
      this.matrix = multiply(this.matrix, m);
    }
    setTransform(...m) {
      this.matrix = m.length === 1 ? [m[0].a, m[0].b, m[0].c, m[0].d, m[0].e, m[0].f] : m;
    }
    resetTransform() {
      this.matrix = identity();
    }
    getTransform() {
      return new DOMMatrix(this.matrix);
    }
    setLineDash(a) {
      this.dash = a.slice();
    }
    getLineDash() {
      return this.dash.slice();
    }
    beginPath() {
      this.path = [];
    }
    command(name, args) {
      this.path.push({ name, args, m: this.matrix.slice() });
    }
    moveTo(...a) {
      this.command("moveTo", a);
    }
    lineTo(...a) {
      this.command("lineTo", a);
    }
    rect(...a) {
      this.command("rect", a);
    }
    arc(...a) {
      this.command("arc", a);
    }
    ellipse(...a) {
      this.command("ellipse", a);
    }
    quadraticCurveTo(...a) {
      this.command("quadraticCurveTo", a);
    }
    bezierCurveTo(...a) {
      this.command("bezierCurveTo", a);
    }
    closePath() {
      this.command("closePath", []);
    }
    replay(c, path, dx = 0, dy = 0) {
      c.beginPath();
      for (const p of path) {
        const m = p.m.slice();
        m[4] -= dx;
        m[5] -= dy;
        c.setTransform(...m);
        c[p.name](...p.args);
      }
      c.setTransform(
        this.matrix[0],
        this.matrix[1],
        this.matrix[2],
        this.matrix[3],
        this.matrix[4] - dx,
        this.matrix[5] - dy,
      );
    }
    style(c) {
      for (const k of fields)
        if (!["globalAlpha", "globalCompositeOperation", "filter"].includes(k)) c[k] = this[k];
      c.setLineDash(this.dash);
    }
    bounds() {
      const pts = [];
      for (const p of this.path) {
        const a = p.args,
          m = p.m;
        if (p.name === "rect") {
          pts.push(
            point(m, a[0], a[1]),
            point(m, a[0] + a[2], a[1]),
            point(m, a[0], a[1] + a[3]),
            point(m, a[0] + a[2], a[1] + a[3]),
          );
        } else if (p.name === "arc" || p.name === "ellipse") {
          const r = p.name === "arc" ? a[2] : Math.max(a[2], a[3]);
          for (const x of [-r, r]) for (const y of [-r, r]) pts.push(point(m, a[0] + x, a[1] + y));
        } else for (let i = 0; i < a.length; i += 2) pts.push(point(m, a[i], a[i + 1]));
      }
      if (!pts.length) return null;
      const scale = Math.max(
          Math.hypot(...this.matrix.slice(0, 2)),
          Math.hypot(...this.matrix.slice(2, 4)),
        ),
        pad =
          3 +
          (this.lineWidth * this.miterLimit +
            this.shadowBlur * 3 +
            Math.abs(this.shadowOffsetX) +
            Math.abs(this.shadowOffsetY)) *
            scale;
      return [
        Math.floor(Math.min(...pts.map((p) => p[0])) - pad),
        Math.floor(Math.min(...pts.map((p) => p[1])) - pad),
        Math.ceil(Math.max(...pts.map((p) => p[0])) + pad),
        Math.ceil(Math.max(...pts.map((p) => p[1])) + pad),
      ];
    }
    stamp(key, w, h, paint) {
      let c = this.stamps.get(key);
      if (c) {
        this.stamps.delete(key);
        this.stamps.set(key, c);
        return c;
      }
      c = surface(w, h);
      paint(c.getContext("2d"));
      cacheSource(c);
      this.stamps.set(key, c);
      this.stampPixels += c.width * c.height;
      while (this.stamps.size > 1024 || this.stampPixels > 4 * 1024 * 1024) {
        const k = this.stamps.keys().next().value,
          old = this.stamps.get(k);
        this.stamps.delete(k);
        this.stampPixels -= old.width * old.height;
        if (old !== c) {
          this.flush();
          const texture = this.textures.get(old);
          if (texture) {
            this.gl.deleteTexture(texture.texture);
            this.textureBytes -= texture.bytes;
            this.textures.delete(old);
          }
        }
      }
      if (this.stats) this.stats.pathRasters++;
      return c;
    }
    paintPath(kind, rule = "nonzero") {
      const bounds = this.bounds();
      if (!bounds) return;
      let [x, y, right, bottom] = bounds;
      x = Math.max(0, x);
      y = Math.max(0, y);
      right = Math.min(this.width, right);
      bottom = Math.min(this.height, bottom);
      if (right <= x || bottom <= y) return;
      const key = JSON.stringify([
        kind,
        rule,
        this.path.map((p) => [p.name, p.args, [...p.m.slice(0, 4), p.m[4] - x, p.m[5] - y]]),
        fields
          .filter((k) => !["globalAlpha", "globalCompositeOperation", "filter"].includes(k))
          .map((k) => this[k]),
        this.dash,
        right - x,
        bottom - y,
      ]);
      const c = this.stamp(key, right - x, bottom - y, (ctx) => {
        this.style(ctx);
        this.replay(ctx, this.path, x, y);
        kind === "fill" ? ctx.fill(rule) : ctx.stroke();
      });
      this.quad(
        c,
        0,
        0,
        c.width,
        c.height,
        x,
        y,
        c.width,
        c.height,
        [1, 1, 1, 1],
        identity(),
        "none",
      );
    }
    solidPath(stroke = false) {
      const style = stroke ? this.strokeStyle : this.fillStyle;
      if (
        typeof style !== "string" ||
        this.shadowBlur ||
        this.dash.length ||
        (this.path.length !== 1 &&
          !(
            this.path.length === 2 &&
            this.path[0].name === "moveTo" &&
            this.path[1].name === "lineTo"
          ))
      )
        return false;
      if (stroke && this.path.length === 2) {
        const [a, b] = this.path,
          p = point(a.m, ...a.args),
          q = point(b.m, ...b.args),
          dx = q[0] - p[0],
          dy = q[1] - p[1],
          length = Math.hypot(dx, dy);
        if (!length) return true;
        const width = this.lineWidth * Math.hypot(b.m[0], b.m[1]),
          angle = Math.atan2(dy, dx),
          m = [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), p[0], p[1]];
        if (this.lineCap !== "butt") return false;
        this.quad(this.white, 0, 0, 1, 1, 0, -width / 2, length, width, this.color(style), m);
        return true;
      }
      const p = this.path[0];
      if (stroke && p.name === "arc" && Math.abs(p.args[4] - p.args[3]) >= Math.PI * 2 - 1e-6) {
        const [x, y, r] = p.args,
          pad = this.lineWidth / 2 + 2,
          extent = r + pad,
          scale = Math.min(4, Math.max(1, Math.hypot(p.m[0], p.m[1]))),
          size = Math.ceil(extent * 2 * scale);
        if (size > 1024) return false;
        const key = JSON.stringify(["ring", r, this.lineWidth, scale]),
          c = this.stamp(key, size, size, (ctx) => {
            ctx.scale(scale, scale);
            ctx.strokeStyle = "white";
            ctx.lineWidth = this.lineWidth;
            ctx.beginPath();
            ctx.arc(extent, extent, r, 0, Math.PI * 2);
            ctx.stroke();
          });
        this.quad(
          c,
          0,
          0,
          c.width,
          c.height,
          x - extent,
          y - extent,
          c.width / scale,
          c.height / scale,
          this.color(style),
          p.m,
        );
        return true;
      }
      if (stroke || p.name !== "arc" || Math.abs(p.args[4] - p.args[3]) < Math.PI * 2 - 1e-6)
        return false;
      // A circle is a small cached coverage texture, positioned and scaled on the GPU.
      // Unlike a screen-space path stamp its key never varies with particle position.
      const [x, y, r] = p.args;
      const screenRadius = r * Math.max(Math.hypot(p.m[0], p.m[1]), Math.hypot(p.m[2], p.m[3]));
      const diameter = Math.min(
          1024,
          Math.max(32, 2 ** Math.ceil(Math.log2(Math.max(1, screenRadius * 2 + 2)))),
        ),
        key = "circle-coverage:" + diameter,
        c = this.stamp(key, diameter, diameter, (ctx) => {
          ctx.fillStyle = "white";
          ctx.beginPath();
          ctx.arc(diameter / 2, diameter / 2, diameter / 2 - 1, 0, Math.PI * 2);
          ctx.fill();
        });
      const extent = (r * diameter) / (diameter - 2),
        smoothing = this.imageSmoothingEnabled;
      this.imageSmoothingEnabled = true;
      this.quad(
        c,
        0,
        0,
        diameter,
        diameter,
        x - extent,
        y - extent,
        extent * 2,
        extent * 2,
        this.color(style),
        p.m,
      );
      this.imageSmoothingEnabled = smoothing;
      return true;
    }
    fill(rule) {
      if (!this.solidPath()) this.paintPath("fill", rule);
    }
    stroke() {
      if (!this.solidPath(true)) this.paintPath("stroke");
    }
    measureText(text) {
      this.scratch.font = this.font;
      this.scratch.textAlign = this.textAlign;
      this.scratch.textBaseline = this.textBaseline;
      return this.scratch.measureText(text);
    }
    text(kind, text, x, y, maxWidth) {
      const metrics = this.measureText(text),
        pad = Math.ceil(this.lineWidth + this.shadowBlur * 3 + 4),
        left = metrics.actualBoundingBoxLeft || 0,
        right = metrics.actualBoundingBoxRight || metrics.width,
        up = metrics.actualBoundingBoxAscent || parseFloat(this.font) || 16,
        down = metrics.actualBoundingBoxDescent || 4;
      const width = Math.ceil(left + right + pad * 2),
        height = Math.ceil(up + down + pad * 2);
      const key = JSON.stringify([
        kind,
        String(text),
        this.font,
        this.textAlign,
        this.textBaseline,
        this.fillStyle,
        this.strokeStyle,
        this.lineWidth,
        this.shadowColor,
        this.shadowBlur,
      ]);
      const c = this.stamp(key, width, height, (ctx) => {
        this.style(ctx);
        ctx[kind](text, left + pad, up + pad);
      });
      const sx = maxWidth && metrics.width > maxWidth ? maxWidth / metrics.width : 1;
      this.quad(
        c,
        0,
        0,
        c.width,
        c.height,
        x - (left + pad) * sx,
        y - up - pad,
        c.width * sx,
        c.height,
      );
    }
    fillText(...a) {
      this.text("fillText", ...a);
    }
    strokeText(...a) {
      this.text("strokeText", ...a);
    }
    createPattern(image, repeat) {
      return { image, repeat };
    }
    createLinearGradient(...a) {
      return this.scratch.createLinearGradient(...a);
    }
    createRadialGradient(...a) {
      return this.scratch.createRadialGradient(...a);
    }
    clip(path, rule = "nonzero") {
      this.flush();
      const key = path || this.path;
      let entries = this.clipCache.get(key);
      if (!entries) this.clipCache.set(key, (entries = new Map()));
      const id = JSON.stringify([this.matrix, this.width, this.height, rule]);
      let canvas = entries.get(id);
      if (!canvas) {
        canvas = surface(this.width, this.height);
        const c = canvas.getContext("2d");
        c.fillStyle = "white";
        if (path) {
          c.setTransform(...this.matrix);
          c.fill(path, rule);
        } else {
          this.replay(c, this.path);
          c.fill(rule);
        }
        cacheSource(canvas);
        entries.clear();
        entries.set(id, canvas);
      }
      // Nested clips intersect in a bounded mask texture, preserving Canvas semantics.
      if (this.clips.length) {
        const merged = surface(this.width, this.height),
          c = merged.getContext("2d");
        c.drawImage(this.clips.at(-1).source, 0, 0);
        c.globalCompositeOperation = "destination-in";
        c.drawImage(canvas, 0, 0);
        canvas = cacheSource(merged);
      }
      const entry = this.texture(canvas);
      if (entry) {
        entry.source = canvas;
        this.clips = [...this.clips, entry];
      }
    }
    getImageData(x, y, w, h) {
      this.flush();
      const bytes = new Uint8Array(w * h * 4);
      this.gl.readPixels(
        x,
        this.canvas.height - y - h,
        w,
        h,
        this.gl.RGBA,
        this.gl.UNSIGNED_BYTE,
        bytes,
      );
      const out = new Uint8ClampedArray(bytes.length);
      for (let row = 0; row < h; row++)
        for (let col = 0; col < w; col++) {
          const src = ((h - row - 1) * w + col) * 4,
            dst = (row * w + col) * 4,
            a = bytes[src + 3];
          for (let k = 0; k < 3; k++)
            out[dst + k] = a ? Math.min(255, Math.round((bytes[src + k] * 255) / a)) : 0;
          out[dst + 3] = a;
        }
      return new ImageData(out, w, h);
    }
    clearResources() {
      this.flush();
      for (const e of this.textures.values()) if (!e.atlas) this.gl.deleteTexture(e.texture);
      for (const p of this.atlasPages) this.gl.deleteTexture(p.texture);
      this.atlasPages = [];
      this.textures.clear();
      this.stamps.clear();
      this.textureBytes = this.stampPixels = 0;
      for (const entry of this.largeTiles.keys()) entry.canvas.width = entry.canvas.height = 0;
      this.largeSources = new WeakMap();
      this.largeTiles.clear();
      this.largePixels = 0;
      this.clipCache = new WeakMap();
      this.clips = [];
      this.batchClip = null;
      this.slots = [];
      this.stack = [];
      this.stackDepth = 0;
    }
    dispose() {
      this.clearResources();
      this.gl.deleteBuffer(this.buffer);
      this.gl.deleteProgram(this.program);
    }
  }
  function context(canvas) {
    if (contexts.has(canvas)) return contexts.get(canvas);
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      depth: false,
      stencil: false,
    });
    const value = gl ? new Context(canvas, gl) : canvas.getContext("2d");
    if (!value) throw Error("Unable to initialize scene renderer");
    if (!gl) canvas.dataset.renderBackend = "canvas2d-unavailable-webgl";
    contexts.set(canvas, value);
    return value;
  }
  function begin(canvas) {
    const ctx = context(canvas);
    ctx.beginFrame?.();
    return ctx;
  }
  function end(canvas) {
    contexts.get(canvas)?.endFrame?.();
  }
  // Hundreds of inventory cards share one GPU context; allocating one context per
  // card would exceed browser limits and evict the live battle context.
  let previewCanvas = null;
  function preview(canvas, paint) {
    previewCanvas ||= surface(canvas.width, canvas.height);
    if (previewCanvas.width !== canvas.width) previewCanvas.width = canvas.width;
    if (previewCanvas.height !== canvas.height) previewCanvas.height = canvas.height;
    const ctx = begin(previewCanvas);
    try {
      return paint(ctx);
    } finally {
      end(previewCanvas);
      const target = canvas.getContext("2d");
      target.clearRect(0, 0, canvas.width, canvas.height);
      target.drawImage(previewCanvas, 0, 0);
      canvas.dataset.renderBackend = ctx.backend || "canvas2d-unavailable-webgl";
    }
  }
  return {
    context,
    begin,
    end,
    preview,
    cacheSource,
    releaseBattleResources() {
      for (const canvas of [
        document.getElementById("map"),
        document.getElementById("battleCanvas"),
        previewCanvas,
      ])
        contexts.get(canvas)?.clearResources?.();
    },
    stats: (canvas) => {
      const c = contexts.get(canvas);
      return c?.backend === "webgl"
        ? {
            ...c.stats,
            textureBytes: c.textureBytes,
            textures: c.textures.size,
            stampPixels: c.stampPixels,
            lost: c.lost,
          }
        : null;
    },
  };
})();
