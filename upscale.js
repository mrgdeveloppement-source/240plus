/* 240+ — agrandissement de la vidéo sur le téléphone (WebGL).
   Utilisé quand on a accès aux images de la vidéo (Twitch en différé via le serveur 240+).
   Passe 1 : agrandissement bicubique Catmull-Rom (plus net que l'agrandissement standard du navigateur).
   Passe 2 : netteté adaptative à l'échelle de la vidéo d'origine, limitée par le minimum et le
             maximum locaux pour éviter les halos (même principe que AMD FidelityFX CAS). */
(() => {
'use strict';
const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';

const FS_UP = `precision highp float;
uniform sampler2D t; uniform vec2 srcSize; varying vec2 v;
void main(){
  vec2 uv = vec2(v.x, 1.0 - v.y);
  vec2 sp = uv * srcSize; vec2 t1 = floor(sp - 0.5) + 0.5; vec2 f = sp - t1;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 t0 = (t1 - 1.0) / srcSize, t3 = (t1 + 2.0) / srcSize, t12 = (t1 + w2 / w12) / srcSize;
  vec3 c = texture2D(t, vec2(t0.x, t0.y)).rgb * w0.x * w0.y
         + texture2D(t, vec2(t12.x, t0.y)).rgb * w12.x * w0.y
         + texture2D(t, vec2(t3.x, t0.y)).rgb * w3.x * w0.y
         + texture2D(t, vec2(t0.x, t12.y)).rgb * w0.x * w12.y
         + texture2D(t, vec2(t12.x, t12.y)).rgb * w12.x * w12.y
         + texture2D(t, vec2(t3.x, t12.y)).rgb * w3.x * w12.y
         + texture2D(t, vec2(t0.x, t3.y)).rgb * w0.x * w3.y
         + texture2D(t, vec2(t12.x, t3.y)).rgb * w12.x * w3.y
         + texture2D(t, vec2(t3.x, t3.y)).rgb * w3.x * w3.y;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

const FS_SHARP = `precision highp float;
uniform sampler2D t; uniform vec2 d; uniform float sharp; varying vec2 v;
vec3 px(vec2 o){ return texture2D(t, v + o).rgb; }
void main(){
  vec3 c = px(vec2(0.0));
  vec3 n = px(vec2(0.0, d.y)), s = px(vec2(0.0, -d.y)), e = px(vec2(d.x, 0.0)), w = px(vec2(-d.x, 0.0));
  vec3 n2 = px(d), s2 = px(-d), e2 = px(vec2(d.x, -d.y)), w2 = px(vec2(-d.x, d.y));
  vec3 mn = min(min(min(n, s), min(e, w)), c);
  vec3 mx = max(max(max(n, s), max(e, w)), c);
  mn = min(mn, min(min(n2, s2), min(e2, w2))) * 0.5 + mn * 0.5;
  mx = max(mx, max(max(n2, s2), max(e2, w2))) * 0.5 + mx * 0.5;
  vec3 amp = sqrt(clamp(min(mn, 2.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
  vec3 wt = amp * (-1.0 / mix(8.0, 4.2, sharp));
  vec3 r = (c + (n + s + e + w) * wt) / (1.0 + 4.0 * wt);
  r = clamp(r, mn, mx);                       // anti-halo
  float l = dot(r, vec3(0.299, 0.587, 0.114)); // léger contraste local
  r = mix(r, r + (r - vec3(l)) * 0.06 + (l - 0.5) * 0.05 * sharp, sharp);
  gl_FragColor = vec4(clamp(r, 0.0, 1.0), 1.0);
}`;

function create(canvas, source, opts) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: false, alpha: false, antialias: false, preserveDrawingBuffer: !!(opts && opts.keep) });
  if (!gl) return null;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const prog = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const pUp = prog(FS_UP), pSh = prog(FS_SHARP);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const srcTex = tex(), midTex = tex();
  const fb = gl.createFramebuffer();
  let strength = opts && opts.strength != null ? opts.strength : 0.7, midW = 0, midH = 0, alive = true, handle = 0;

  function bindQuad(p) {
    gl.useProgram(p); const loc = gl.getAttribLocation(p, 'p');
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  }
  function draw() {
    const sw = source.videoWidth || source.naturalWidth || source.width, shh = source.videoHeight || source.naturalHeight || source.height;
    if (!sw || !shh) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (W > 2560) { H = Math.round(H * 2560 / W); W = 2560; }
    // on garde les proportions de la vidéo (bandes noires si besoin)
    const ar = sw / shh; let vw = W, vh = Math.round(W / ar);
    if (vh > H) { vh = H; vw = Math.round(H * ar); }
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    if (midW !== vw || midH !== vh) {
      midW = vw; midH = vh; gl.bindTexture(gl.TEXTURE_2D, midTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, vw, vh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); } catch (e) { return; }
    // passe 1 : agrandissement
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, midTex, 0);
    gl.viewport(0, 0, vw, vh); bindQuad(pUp);
    gl.uniform1i(gl.getUniformLocation(pUp, 't'), 0); gl.uniform2f(gl.getUniformLocation(pUp, 'srcSize'), sw, shh);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // passe 2 : netteté (voisins à environ 1 pixel de la vidéo d'origine)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.viewport(Math.round((W - vw) / 2), Math.round((H - vh) / 2), vw, vh);
    bindQuad(pSh); gl.bindTexture(gl.TEXTURE_2D, midTex);
    gl.uniform1i(gl.getUniformLocation(pSh, 't'), 0);
    gl.uniform2f(gl.getUniformLocation(pSh, 'd'), 0.75 / sw, 0.75 / shh);
    gl.uniform1f(gl.getUniformLocation(pSh, 'sharp'), strength);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // Nouvelle image de la vidéo -> on dessine au prochain rafraîchissement de l'écran
  let raf = 0;
  function loop() {
    if (!alive) return;
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (alive) draw(); });
    if (source.requestVideoFrameCallback) handle = source.requestVideoFrameCallback(loop);
    else handle = requestAnimationFrame(loop);
  }
  if (source.tagName === 'VIDEO') loop(); else draw();
  return {
    draw,
    setStrength(s) { strength = s; if (source.paused !== false) draw(); },
    destroy() { alive = false; try { source.cancelVideoFrameCallback ? source.cancelVideoFrameCallback(handle) : cancelAnimationFrame(handle); } catch (e) { /* ignore */ } },
  };
}
window.Upscale240 = { create };
})();
