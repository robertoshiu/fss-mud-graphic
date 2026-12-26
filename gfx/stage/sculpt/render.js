// 打光：把捏好的人物用 WebGL 算成一張圖，貼進水墨場景。
// 光分三路：主光（隨場景的燈與天色）、環境光、背側的輪廓光；邊緣留一道墨線，暗部帶筆觸。
import { STRIDE } from './mesh.js';

const VS = `attribute vec3 p,n,c;attribute vec2 t;attribute vec3 m;uniform vec4 view;uniform vec4 cam;uniform float dir;varying vec3 N,C,W;varying vec2 T;varying vec3 M;
vec3 look(vec3 q){float x=q.x*cam.x-q.z*cam.y,z=q.x*cam.y+q.z*cam.x;return vec3(x*dir,q.y*cam.z-z*cam.w,q.y*cam.w+z*cam.z);}
void main(){vec3 w=look(p);N=look(n);C=c;T=t;M=m;W=p;gl_Position=vec4(w.x*view.x+view.z,w.y*view.y+view.w,-w.z*.004,1.);}`;
const FS = `precision highp float;varying vec3 N,C,W;varying vec2 T;varying vec3 M;
uniform vec3 key,keyC,amb,rimC,ink;uniform float rimS,flash,age,fem,px;uniform vec4 eye;uniform vec3 lip,brow;
float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=b-a;return length(p-a-q*clamp(dot(p-a,q)/dot(q,q),0.,1.));}
void main(){
 float mat=floor(M.x+.5),pat=floor(M.z+.5),alpha=1.;vec3 n=normalize(N);if(n.z<0.)n=-n;vec3 col=C;float ao=M.y,spec=0.,gloss=20.;
 float grain=vn(W.xy*1.1+W.z*.7)*.6+vn(vec2(W.x+W.z,W.y*.35)*3.1)*.4;
 if(mat<.5){ // 布：細褶、織紋、暗花
  float w=vn(vec2((W.x-W.z)*.36+vn(W.xy*.1)*2.6,W.y*.1+3.)*1.5)-.5;n=normalize(n+vec3(w*.7,w*.2,0.));
  if(pat>.5&&pat<1.5){vec2 g=vec2(T.x*5.,T.y*5.5);g.x+=mod(floor(g.y),2.)*.5;vec2 q=fract(g)-.5;q.x*=1.1;float r=length(q),an=atan(q.y,q.x);float f=smoothstep(.022,.008,abs(r-.3))+smoothstep(.02,.004,abs(r-.17-.06*cos(an*5.)))+smoothstep(.06,.04,r);col=mix(col,col*1.22+.035,clamp(f,0.,1.)*.5);}
  if(pat>2.5&&pat<3.5){col*=.92+.16*step(.5,fract(W.y*1.5))*step(.5,fract((W.x+W.z)*1.5));}
  if(pat>3.5){vec2 g=vec2(T.x*26.,T.y*3.);float f=smoothstep(.2,.1,abs(abs(fract(g.x)-.5)-.25*abs(sin(g.y*3.1))));col=mix(col,col*1.35+.06,f*.55);}
  if(pat>1.5&&pat<2.5){vec2 g=vec2(T.x*26.,T.y*13.);g.x+=mod(floor(g.y),2.)*.5;vec2 q=fract(g)-vec2(.5,.95);float r=length(q*vec2(1.,.85));col*=mix(.45,1.1,smoothstep(.82,.55,r));n=normalize(n+vec3((fract(g.x)-.5)*.7,(.5-fract(g.y))*.8,0.));spec=.55;gloss=26.;}
 }else if(mat<1.5){spec=.08;gloss=12.;col=mix(col,col*vec3(1.05,.88,.82),1.-ao);}
 else if(mat<2.5){spec=1.;gloss=38.;if(pat>1.5){vec2 g=vec2(T.x*22.,T.y*9.);g.x+=mod(floor(g.y),2.)*.5;vec2 q=fract(g)-vec2(.5,.95);col*=mix(.4,1.1,smoothstep(.85,.55,length(q*vec2(1.,.85))));n=normalize(n+vec3((fract(g.x)-.5)*.6,(.5-fract(g.y))*.9,0.));}}
 else if(mat<3.5){float s=vn(vec2(T.x*70.,T.y*3.))-.5;n=normalize(n+vec3(s*.8,0.,0.));col*=.86+.4*vn(vec2(T.x*46.,T.y*2.));spec=.42;gloss=14.;}
 else if(mat<4.5){ // 臉：T 為臉上的座標（x 左右、y 上下，±1）
  vec2 q=vec2(abs(T.x),T.y);float s=1.;
  col=mix(col,col*vec3(1.06,.82,.76),.38*smoothstep(.34,.0,length((q-vec2(.44,-.2))*vec2(1.,1.3)))*(.5+fem*.7));
  float sock=smoothstep(.3,.02,length((q-vec2(.34,.1))*vec2(.9,1.6)));col*=1.-.2*sock*(1.-fem*.3);
  float lid=seg(q,vec2(.17,.055),vec2(.36,.105))*1.;lid=min(lid,seg(q,vec2(.36,.105),vec2(.55,.09+eye.y)));col*=.93+.1*smoothstep(-.5,.7,T.y);
  float open=smoothstep(.012,.0,length((q-vec2(.355,.06))/vec2(.185,.062*eye.x+.0001))-1.);
  if(eye.x>.1){col=mix(col,vec3(.93,.91,.87),open);float ir=length((q-vec2(.36,.065))/vec2(.078,.085));col=mix(col,eye.z>.5?vec3(1.,.62,.2):vec3(.1,.07,.07),open*smoothstep(1.05,.85,ir));col=mix(col,vec3(1.),open*smoothstep(.028,.012,length(q-vec2(.33,.09)))*.9);}
  col=mix(col,vec3(.09,.06,.07),smoothstep(.034+fem*.008,.012,lid));
  float br=min(seg(q,vec2(.15,.235-eye.w),vec2(.42,.31)),seg(q,vec2(.42,.31),vec2(.64,.235)));col=mix(col,brow,smoothstep(mix(.05,.032,fem),.016,br)*.92);
  float m=seg(q,vec2(0.,-.475),vec2(.17,-.462));col=mix(col,lip,smoothstep(.075,.03,length((q-vec2(0.,-.475))*vec2(.36,1.)))*(.35+fem*.6));col=mix(col,vec3(.28,.1,.1),smoothstep(.022,.006,m)*.85);
  col*=1.-.35*smoothstep(.05,.0,length((q-vec2(.075,-.23))*vec2(1.,1.5)));
  if(age>.5){float wr=min(seg(q,vec2(.2,-.2),vec2(.33,-.46)),min(seg(vec2(q.x,abs(q.y-.52)),vec2(.0,.05),vec2(.36,.03)),seg(q,vec2(.24,-.04),vec2(.5,-.06))));col*=1.-.3*smoothstep(.03,.0,wr);}
  spec=.1;gloss=14.;}
 else if(mat<5.5){float s=vn(vec2(T.x*90.,T.y*16.));n=normalize(n+vec3(s-.5,s*.5-.2,0.));col*=.62+.62*s;}
 else if(mat<6.5){gl_FragColor=vec4(C*(1.+.3*n.z),1.);return;}
 else if(mat<7.5){col*=.82+.36*vn(vec2(T.x*5.,T.y*34.));spec=.2;gloss=20.;}
 else{alpha=.5+.4*(1.-n.z);}
 float d=dot(n,key),wrap=d*.5+.5;
 float ramp=smoothstep(.34,.98,wrap+(grain-.5)*.12);ramp=mix(ramp,smoothstep(.5,.64,wrap+(grain-.5)*.14)*.86,.42); // 半寫實半筆觸
 vec3 sh=amb*(.62+.38*(n.y*.5+.5));vec3 L=sh*ao+keyC*ramp*(.35+.65*ao);
 vec3 o=col*L;vec3 H=normalize(key+vec3(0.,0.,1.));o+=keyC*spec*pow(max(dot(n,H),0.),gloss)*ao*(mat>1.5&&mat<2.5?1.2:.5);
 if(mat>1.5&&mat<2.5)o+=col*.35*smoothstep(.2,.9,n.y)*amb;
 float e=1.-n.z;o+=rimC*pow(e,2.6)*smoothstep(-.1,.8,n.x*rimS+n.y*.35)*ao*.95;
 float line=smoothstep(.17,.05,n.z)*(mat>5.5&&mat<6.5?0.:1.);o=mix(o,ink,line*.72*alpha);
 o=o/(1.+max(vec3(0.),o-.62)*.9);float lum=dot(o,vec3(.3,.59,.11));o=mix(vec3(lum),o,.86);o*=mix(.6,1.,smoothstep(-4.,34.,W.y)); // 腳邊沉進地面
 o=mix(o,o*1.7+vec3(.3,.26,.2),flash);gl_FragColor=vec4(o*alpha,alpha);}`;

// 浮雕：平面的畫（野獸、擺設、地標）依輪廓與明暗推出起伏，再用同一盞燈打光
const RVS = `attribute vec3 p;varying vec2 T;void main(){T=p.xy*.5+.5;gl_Position=vec4(p.xy,0.,1.);}`;
const RFS = `precision highp float;varying vec2 T;uniform sampler2D s;uniform vec2 px,part;uniform vec3 key,keyC,rimC;uniform float rad,deep;
vec4 at(vec2 o){return texture2D(s,(T+o*px)*part);}
float ht(vec2 o){vec4 c=at(o);return c.a*.72+dot(c.rgb,vec3(.3,.59,.11))*.55;}
void main(){vec4 c=at(vec2(0.));if(c.a<.004){gl_FragColor=vec4(0.);return;}
 vec2 g=vec2(0.);float near=0.;for(int i=0;i<14;i++){float a=float(i)*.4488;vec2 d=vec2(cos(a),sin(a));g+=d*ht(d*rad*.16)*1.1;g+=d*ht(d*rad*.45);g+=d*ht(d*rad)*.8;near+=at(d*rad*.8).a;}
 vec3 n=normalize(vec3(-g*deep,1.6));float w=dot(n,key)*.5+.5;float r=mix(smoothstep(.36,.95,w),smoothstep(.52,.66,w),.35);
 vec3 L=mix(vec3(.55,.58,.66),keyC*1.2,r);vec3 o=c.rgb*L*(.72+.28*near/14.);
 o+=rimC*c.a*pow(1.-n.z,2.)*smoothstep(0.,.8,-n.x*sign(key.x)+n.y*.4)*.4;gl_FragColor=vec4(o,c.a);}`;

// strict：只接受有硬體加速的環境
export function createKiln(strict = false) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const gl = cv.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: strict });
  if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); return o; };
  let U, vb, ib, main, flat, FU, quad, tex, ok = false;
  const init = () => {
    const P = main = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS));
    ['p', 'n', 'c', 't', 'm'].forEach((k, i) => gl.bindAttribLocation(P, i, k)); gl.linkProgram(P);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P));
    gl.useProgram(P); U = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (o[k] = gl.getUniformLocation(P, k))) });
    vb = gl.createBuffer(); ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 2, 9], [4, 3, 11]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, o * 4); });
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); flat = null; ok = true;
  };
  const layout = () => { [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 2, 9], [4, 3, 11]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, o * 4); }); };
  const initFlat = () => {
    flat = gl.createProgram(); gl.attachShader(flat, sh(gl.VERTEX_SHADER, RVS)); gl.attachShader(flat, sh(gl.FRAGMENT_SHADER, RFS)); gl.bindAttribLocation(flat, 0, 'p'); gl.linkProgram(flat);
    if (!gl.getProgramParameter(flat, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(flat));
    const P = flat; FU = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (o[k] = gl.getUniformLocation(P, k))) });
    quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), gl.STATIC_DRAW);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  };
  init();
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ok = false; });
  cv.addEventListener('webglcontextrestored', init);
  return {
    canvas: cv,
    get ready() { return ok; },
    // 把一張透明底的畫做成浮雕；src 的左上 w×h 為畫的範圍
    relief(src, w, h, { rad, deep = 0.9, light }) {
      if (w > 4096 || h > 4096) return null;
      if (!flat) initFlat();
      if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
      gl.useProgram(flat); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.viewport(0, cv.height - h, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, cv.height - h, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      const L = Math.hypot(...light.dir); gl.uniform3f(FU.key, light.dir[0] / L, light.dir[1] / L, light.dir[2] / L); gl.uniform3fv(FU.keyC, light.tone || [1, 0.97, 0.9]); gl.uniform3fv(FU.rimC, light.rim);
      gl.uniform2f(FU.px, 1 / w, 1 / h); gl.uniform2f(FU.part, 1, 1); gl.uniform1f(FU.rad, rad); gl.uniform1f(FU.deep, deep);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad); for (let i = 1; i < 5; i++) gl.disableVertexAttribArray(i); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.useProgram(main); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); layout();
      return cv;
    },
    // box：圖要涵蓋的範圍（單位）；scale：每單位幾像素
    fire(clay, { box, scale, yaw, tilt = 0.13, dir = 1, light, face = {} }) {
      const w = Math.min(2048, Math.ceil((box[2] - box[0]) * scale)), h = Math.min(2048, Math.ceil((box[3] - box[1]) * scale));
      if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
      gl.viewport(0, cv.height - h, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, cv.height - h, w, h);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const sx = 2 / (box[2] - box[0]), sy = 2 / (box[3] - box[1]);
      gl.uniform4f(U.view, sx, sy, -1 - box[0] * sx, -1 - box[1] * sy); gl.uniform4f(U.cam, Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt)); gl.uniform1f(U.dir, dir);
      const L = Math.hypot(...light.dir); gl.uniform3f(U.key, light.dir[0] / L, light.dir[1] / L, light.dir[2] / L);
      gl.uniform3fv(U.keyC, light.key); gl.uniform3fv(U.amb, light.amb); gl.uniform3fv(U.rimC, light.rim); gl.uniform3fv(U.ink, light.ink); gl.uniform1f(U.rimS, light.dir[0] > 0 ? -1 : 1);
      gl.uniform1f(U.flash, light.flash || 0); gl.uniform1f(U.age, face.old ? 1 : 0); gl.uniform1f(U.fem, face.female ? 1 : 0);
      gl.uniform4f(U.eye, face.shut ? 0 : 1, face.female ? 0.03 : 0.005, face.glow ? 1 : 0, face.frown ? 0.07 : 0); gl.uniform3fv(U.lip, face.lip || [0.72, 0.36, 0.32]); gl.uniform3fv(U.brow, face.brow || [0.08, 0.07, 0.09]);
      gl.bufferData(gl.ARRAY_BUFFER, clay.v.subarray(0, clay.n * STRIDE), gl.DYNAMIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, clay.i.subarray(0, clay.k), gl.DYNAMIC_DRAW);
      gl.drawElements(gl.TRIANGLES, clay.k, gl.UNSIGNED_SHORT, 0);
      return { w, h };
    },
  };
}
