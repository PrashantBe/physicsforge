'use strict';
// CSS pixels per world unit. The oblique projection is inverted for pointer forces.
function transform(w, h, scene, zoom) {
  const p = Math.min(w / 3.32, h / 1.98) * zoom;
  const tilt = scene === 'galaxy' ? -0.31 : 0;
  const squeeze = scene === 'galaxy' ? 0.53 : scene === 'binary' ? 0.76 : scene === 'wave' ? 0.86 : 0.71;
  return { p, c: Math.cos(tilt), s: Math.sin(tilt), squeeze };
}
function fromScreen(x, y, w, h, scene, zoom) {
  const { p, c, s, squeeze } = transform(w, h, scene, zoom);
  x = (x - w / 2) / p;
  y = (y - h / 2) / p;
  return { x: c * x + s * y, y: (-s * x + c * y) / squeeze };
}
const palettes = [
  ['#ffda8b', '#ff6940', '#f73682', '#a144fa', '#3978ff', '#50faff'],
  ['#c1faff', '#1cfbea', '#009cff', '#3546ff', '#8b3dff', '#ee76ff'],
  ['#f9ffb4', '#ffbe26', '#ff7415', '#ff3425', '#eb156c', '#8004bd'],
  ['#ebfff3', '#aefe39', '#00eea5', '#00bdd8', '#1f81ff', '#a0fff8'],
  ['#ffffff', '#dce2f1', '#aeb8ca', '#8796b6', '#dde5f7', '#ffffff'],
];
const ramps = palettes.map((colors) => {
  const rgb = colors.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
  const table = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * 5,
      k = Math.min(4, t | 0);
    for (let j = 0; j < 3; j++) table[4 * i + j] = rgb[k][j] * (1 - t + k) + rgb[k + 1][j] * (t - k);
    table[4 * i + 3] = 255;
  }
  return table;
});
function renderer(canvas) {
  const gl = canvas.getContext('webgl2', {
    failIfMajorPerformanceCaveat: true,
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
    depth: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) return fallback(canvas);
  const vertex = `#version 300 es
 precision highp float;
 layout(location=0) in float x;
 layout(location=1) in float y;
 uniform vec2 size;
 uniform vec4 geom;
 uniform float dots;
 uniform sampler2D palette;
 out vec3 color;
 out float lum;
 float hash(uint h){
   h ^= h >> 16u;h *= 0x7feb352du;h ^= h >> 15u;h *= 0x846ca68bu;h ^= h >> 16u;
   return float(h)/4294967295.;
 }
 void main(){
   float rand=hash(uint(gl_VertexID));
   float rad=length(vec2(x,y));
   vec2 q=vec2(x,y*geom.w);
   q=mat2(geom.y,geom.z,-geom.z,geom.y)*q*geom.x;
   gl_Position=vec4(q*vec2(2.,-2.)/size,0,1);
   float band=rad*.69+.105*sin(atan(y,x)*3.+rad*2.)+.14*(rand-.5);
   color=pow(texture(palette,vec2(clamp(band,0.,1.),.5)).rgb,vec3(1.65));
   lum=.15+.75*rand*rand;
   float star=step(.991,rand);
   color=mix(color,vec3(1.),star*.48);
   gl_PointSize=dots*(.72+rand*.6+1.7*star);
 }`;
  const particle = `#version 300 es
 precision highp float;
 in vec3 color;
 in float lum;
 uniform float light;
 out vec4 outColor;
 void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float glow=pow(max(0.,1.-dot(p,p)),2.);
    outColor=vec4(color*lum*light*glow,1.);
 }`;
  const screen = `#version 300 es
 void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`;
  const fade = `#version 300 es
 precision highp float;
 uniform float persistence;
 out vec4 outColor;
 void main(){outColor=vec4(.009,.012,.029,1.-persistence);}`;
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    return p;
  }
  const points = program(vertex, particle),
    quad = program(screen, fade);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(0);
  gl.enableVertexAttribArray(1);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.enable(gl.BLEND);
  let last = -1;
  const loc = (p, s) => gl.getUniformLocation(p, s);
  return {
    name: 'WebGL 2',
    draw(data, settings, clear) {
      const { width: w, height: h } = canvas,
        { scene, zoom, trail, palette } = settings,
        n = data.length / 2;
      const { p, c, s, squeeze } = transform(w, h, scene, zoom);
      if (last !== palette) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, ramps[palette]);
        last = palette;
        clear = true;
      }
      gl.viewport(0, 0, w, h);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
      gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0);
      gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, n * 4);
      gl.useProgram(quad);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(loc(quad, 'persistence'), clear ? 0 : trail);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(points);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform2f(loc(points, 'size'), w, h);
      gl.uniform4f(loc(points, 'geom'), p, c, s, squeeze);
      const dots = Math.max(
        1.45,
        Math.min(4.5, 2.25 * Math.pow(200000 / n, 0.21) * Math.pow((w * h) / 500000, 0.35)),
      );
      const strength =
        Math.min(1.8, Math.pow(200000 / n, 0.49) * Math.pow((w * h) / 500000, 0.32)) *
        (clear ? 0.84 : Math.pow(1 - trail, 0.77));
      gl.uniform1f(loc(points, 'dots'), dots);
      gl.uniform1f(loc(points, 'light'), strength);
      gl.drawArrays(gl.POINTS, 0, n);
    },
  };
}
// If WebGL is disabled, rasterize every point into a persistent RGBA buffer.
function fallback(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let image;
  return {
    name: 'Canvas 2D',
    draw(data, settings, clear) {
      const { width: w, height: h } = canvas,
        n = data.length / 2;
      const { scene, zoom, trail, palette } = settings;
      const { p, c, s, squeeze } = transform(w, h, scene, zoom);
      if (!image || image.width !== w || image.height !== h) {
        image = ctx.createImageData(w, h);
        clear = true;
      }
      const d = image.data,
        fade = clear ? 0 : trail;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = d[i] * fade + 3 * (1 - fade);
        d[i + 1] = d[i + 1] * fade + 4 * (1 - fade);
        d[i + 2] = d[i + 2] * fade + 9 * (1 - fade);
        d[i + 3] = 255;
      }
      const ramp = ramps[palette],
        light = Math.min(1, Math.sqrt(220000 / n)) * (clear ? 0.95 : Math.pow(1 - trail, 0.75));
      for (let i = 0; i < n; i++) {
        const x = data[i],
          y = data[i + n];
        const X = (w / 2 + p * (x * c - y * s * squeeze)) | 0,
          Y = (h / 2 + p * (x * s + y * c * squeeze)) | 0;
        if (X < 0 || X >= w || Y < 0 || Y >= h) continue;
        const k = (X + Y * w) * 4,
          j = Math.min(255, (Math.sqrt(x * x + y * y) * 174) | 0) * 4;
        const a = (0.27 + ((i * 73) & 255) / 320) * light;
        d[k] += ramp[j] * a;
        d[k + 1] += ramp[j + 1] * a;
        d[k + 2] += ramp[j + 2] * a;
      }
      ctx.putImageData(image, 0, 0);
    },
  };
}
