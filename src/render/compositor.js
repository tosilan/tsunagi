// WebGL2 合成エンジン。プレビューと書き出しの両方で同じものを使う
import { clamp, lerp, hex2rgb } from '../core/util.js';
import { pv, srcTime, ease, speedAt } from '../core/time.js';
import { media } from '../core/store.js';
import { FXM, TRM, BLENDS } from './fxdefs.js';
import { LOOKM, ADJ_ORDER, AINM, ALOOPM } from './looks.js';
import { renderText } from './text.js';

const HEAD = `#version 300 es
precision highp float;precision highp sampler3D;in vec2 v;out vec4 o;uniform sampler2D tex,blurT,texB;uniform vec2 res;uniform float t,asp,beat,bi,bp,p;uniform float p0,p1,p2,p3;uniform vec3 col;
float rnd(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+17.;a*=.5;}return s;}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 hsv(vec3 c){vec3 q=abs(fract(c.xxx+vec3(0,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1),clamp(q-1.,0.,1.),c.y);}
float starD(vec2 q,float R){float a=atan(q.x,-q.y);a=abs(mod(a+.62832,1.25664)-.62832);vec2 p=length(q)*vec2(cos(a),sin(a)),A1=vec2(R,0.),B1=.45*R*vec2(.80902,.58779),e=B1-A1;return dot(p-A1,normalize(vec2(e.y,-e.x)));}
vec2 mi(vec2 u){return 1.-abs(mod(u,2.)-1.);}
vec4 S(vec2 u){return texture(tex,u);}vec4 M(vec2 u){return texture(tex,mi(u));}vec4 A(vec2 u){return texture(tex,u);}vec4 B(vec2 u){return texture(texB,u);}vec4 AM(vec2 u){return A(mi(u));}vec4 BM(vec2 u){return B(mi(u));}
`;
const VS = `#version 300 es
in vec2 a;uniform mat4 m;out vec2 v;void main(){v=a;gl_Position=m*vec4(a,0.,1.);}`;
const CLIP = HEAD + `
uniform vec4 crop;uniform vec2 flip,rect,texel;uniform float op,wgt;uniform float aj[17],fl[17];uniform vec3 fs,fh;uniform float fbw,famt;uniform bool hasF,hasA;
uniform bool hasCurve,hasHsl,hasLut,hasW;uniform vec3 wl,wm,wh;uniform sampler2D curT;uniform vec3 hsl[8];uniform sampler3D lutT;uniform float lutAmt;
uniform int keyOn;uniform vec3 keyC;uniform vec4 keyP;uniform int segOn;uniform sampler2D segT;uniform vec4 segP;uniform vec3 segC;uniform int segMode;
uniform int mType;uniform vec4 mBox;uniform vec4 mP;uniform vec2 rev;uniform float radius,border;uniform vec3 borderC;
vec3 grade(vec3 c,float a[17],vec2 q){
 c*=exp2(a[0]*1.6);c+=a[1]*.3;c=(c-.5)*(1.+a[2]*(a[2]>0.?1.3:.75))+.5;
 float l=lum(clamp(c,0.,1.));c+=a[8]*.35*smoothstep(.45,1.,l);c+=a[9]*.35*(1.-smoothstep(0.,.55,l))*(l*1.6+.2);c+=a[10]*.25*smoothstep(.6,1.,l);c+=a[11]*.2*(1.-smoothstep(0.,.35,l));
 c*=vec3(1.+a[5]*.32,1.+a[5]*.03,1.-a[5]*.36);c*=vec3(1.+a[6]*.12,1.-a[6]*.16,1.+a[6]*.14);
 if(a[7]!=0.){float h=a[7]*3.1416,k=cos(h),s=sin(h);vec3 w=vec3(.57735);c=c*k+cross(w,c)*s+w*dot(w,c)*(1.-k);}
 l=lum(c);float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));c=mix(vec3(l),c,1.+a[3]+a[4]*(1.-clamp(mx-mn,0.,1.))*(1.-.3*step(c.b,c.r)));
 c=mix(c,c*.78+.13,max(0.,a[12]));float d=length((q-.5)*1.414);c*=1.-a[15]*.85*smoothstep(.35,1.05,d)*(a[15]>0.?1.:-.6);return c;}
vec3 doHsl(vec3 c){float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),d=mx-mn;if(d<.004)return c;float h=mx==c.r?mod((c.g-c.b)/d,6.):mx==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.;h*=60.;float ce[8];ce[0]=0.;ce[1]=30.;ce[2]=60.;ce[3]=120.;ce[4]=180.;ce[5]=225.;ce[6]=275.;ce[7]=320.;vec3 s=vec3(0);float w=0.;for(int i=0;i<8;i++){float e=abs(h-ce[i]);e=min(e,360.-e);float k=max(0.,1.-e/42.);s+=hsl[i]*k;w+=k;}s/=max(w,.001);float a=s.x*.6*smoothstep(0.,.12,d),k=cos(a),n=sin(a);vec3 x=vec3(.57735);c=c*k+cross(x,c)*n+x*dot(x,c)*(1.-k);float l=lum(c);c=mix(vec3(l),c,1.+s.y);return c*(1.+s.z*.6*smoothstep(0.,.25,d));}
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec4 src(vec2 u){return texture(tex,u);}
void main(){
 vec2 f=mix(v,1.-v,flip),u=crop.xy+f*crop.zw;vec4 c=src(u);float al=c.a;vec3 k=al>.001?c.rgb/al:vec3(0);
 float sh=(hasA?aj[13]:0.)+(hasF?fl[13]*famt:0.),cl=(hasA?aj[14]:0.)+(hasF?fl[14]*famt:0.);
 if(sh>0.){vec2 e=texel;vec3 b=(src(u+vec2(e.x,0)).rgb+src(u-vec2(e.x,0)).rgb+src(u+vec2(0,e.y)).rgb+src(u-vec2(0,e.y)).rgb)/4.;k+=(k-b)*sh*2.5;}
 if(cl!=0.){vec3 b=vec3(0);for(int i=0;i<10;i++){float a=float(i)*2.4,d=sqrt(float(i)+.5)*6.;b+=src(u+vec2(cos(a),sin(a))*d*texel*max(1.,res.y/900.)).rgb;}b/=10.;float l=lum(k);k+=(k-b)*cl*1.1*(1.-abs(l*2.-1.)*.6);}
 if(keyOn>0){vec3 Y=vec3(.299,.587,.114);vec2 cc=vec2(k.b-dot(k,Y),k.r-dot(k,Y)),kc=vec2(keyC.b-dot(keyC,Y),keyC.r-dot(keyC,Y));float d=distance(cc,kc);float a=smoothstep(keyP.x*.45,keyP.x*.45+keyP.y*.35+.01,d);al*=a;float m=keyC.g>keyC.b&&keyC.g>keyC.r?max(0.,k.g-max(k.r,k.b)):keyC.b>keyC.r?max(0.,k.b-max(k.r,k.g)):max(0.,k.r-max(k.g,k.b));vec3 dir=keyC.g>keyC.b&&keyC.g>keyC.r?vec3(0,1,0):keyC.b>keyC.r?vec3(0,0,1):vec3(1,0,0);k-=dir*m*keyP.z;}
 if(segOn>0){float s=texture(segT,u).r,e=.5-segP.y*.35;float a=smoothstep(e-segP.x*.45-.02,e+segP.x*.45+.02,s);if(segMode==0){float ol=0.;if(segP.z>0.){for(int i=0;i<24;i++){float w=float(i)*.2618;vec2 d=vec2(cos(w),sin(w)*crop.w/crop.z*rect.x/rect.y)*segP.z*.05;ol=max(ol,smoothstep(.4,.6,texture(segT,u+d).r));ol=max(ol,smoothstep(.4,.6,texture(segT,u+d*.5).r));}}k=mix(segC,k,a);al*=max(a,ol);}else if(segMode==1){vec3 b=vec3(0);float n=0.;for(int i=0;i<40;i++){float w=float(i)*2.4,d=sqrt(float(i)/40.)*.06*segP.w;vec2 q=u+vec2(cos(w),sin(w)*rect.x/rect.y)*d;float z=1.-smoothstep(.3,.7,texture(segT,q).r)*.96;b+=src(q).rgb*z;n+=z;}k=mix(b/n,k,a);}else if(segMode==2){k=mix(vec3(lum(k)),k,a);}else al*=1.-a;}
 if(hasF){vec3 g=grade(k,fl,v);if(fbw>0.)g=mix(g,vec3(lum(g)),fbw);float l=lum(clamp(g,0.,1.));g+=fs*(1.-l)*(1.-l)*1.6+fh*l*l*1.6;float n=rnd(v*res+fract(t)*61.)-.5;g+=n*fl[16]*.28;k=mix(k,g,famt);}
 if(hasA){k=grade(k,aj,v);k+=(rnd(v*res+fract(t)*37.)-.5)*aj[16]*.3;}
 if(hasW){k=max(k,0.);k+=wl*(1.-k);k=pow(k,1./max(vec3(.1),1.+wm));k*=1.+wh;}
 k=clamp(k,0.,1.);if(hasHsl)k=clamp(doHsl(k),0.,1.);if(hasCurve){k=vec3(texture(curT,vec2(k.r,.5)).r,texture(curT,vec2(k.g,.5)).g,texture(curT,vec2(k.b,.5)).b);}if(hasLut)k=mix(k,texture(lutT,k*.9697+.01515).rgb,lutAmt);
 vec2 px=(v-.5)*rect;
 if(radius>0.||border>0.){float mn=min(rect.x,rect.y);float d=box(px,rect*.5,radius*mn*.5);float a=1.-smoothstep(-1.2,.2,d);if(border>0.){float b=smoothstep(-border*mn*.12-1.,-border*mn*.12,d);k=mix(k,borderC,b);al=mix(al,1.,b);}al*=a;}
 if(mType>0){float R=min(rect.x,rect.y);vec2 q=px-mBox.xy*rect;q=rot(-mP.x)*q;vec2 b=mBox.zw*R*.5;float d;if(mType==1)d=q.y;else if(mType==2)d=abs(q.y)-b.y;else if(mType==3){float z=length(q/b);d=(z-1.)*min(b.x,b.y);}else if(mType==4)d=box(q,b,mP.z*min(b.x,b.y));else if(mType==5){vec2 h=q/b;h.y=-h.y+.12;d=(length(vec2(h.x*1.05,h.y-.62*sqrt(abs(h.x))))-.86)*min(b.x,b.y);}else if(mType==6)d=starD(q/b,1.1)*min(b.x,b.y);else d=(abs(q.x/b.x)+abs(q.y/b.y)-1.)*min(b.x,b.y)*.7;float fe=1.+mP.y*R*.35;float a=1.-smoothstep(-fe*.5,fe*.5,d);al*=mP.w>.5?1.-a:a;}
 if(rev.x>0.){float e=rev.x<1.5?v.x:rev.x<2.5?1.-v.x:rev.x<3.5?v.y:rev.x<4.5?length(px)/(length(rect)*.5):abs(v.x-.5)*2.;al*=1.-smoothstep(rev.y*1.08-.08,rev.y*1.08,e);}
 al*=op;o=vec4(k*al,al)*wgt;}`;
const BLEND = HEAD + `uniform int mode;uniform float op;
vec3 setL(vec3 c,float l){c+=l-lum(c);float L=lum(c),n=min(c.r,min(c.g,c.b)),x=max(c.r,max(c.g,c.b));if(n<0.)c=L+(c-L)*L/(L-n);if(x>1.)c=L+(c-L)*(1.-L)/(x-L);return c;}
float sat(vec3 c){return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));}vec3 setS(vec3 c,float s){float n=min(c.r,min(c.g,c.b)),x=max(c.r,max(c.g,c.b));return x>n?(c-n)*s/(x-n):vec3(0);}
void main(){vec4 s=texture(texB,v)*op,d=texture(tex,v);if(mode>=17){vec4 r0=texture(texB,v);float m=mode==17||mode==19?r0.a:lum(r0.a>0.?r0.rgb/r0.a:vec3(0))*r0.a;if(mode>=19)m=1.-m;o=d*mix(1.,m,op);return;}if(mode==0){o=s+d*(1.-s.a);return;}vec3 a=s.a>0.?s.rgb/s.a:vec3(0),b=d.a>0.?d.rgb/d.a:vec3(0),r;
if(mode==1)r=1.-(1.-a)*(1.-b);else if(mode==2)r=a*b;else if(mode==3)r=mix(2.*a*b,1.-2.*(1.-a)*(1.-b),step(.5,b));else if(mode==4)r=mix(b-(1.-2.*a)*b*(1.-b),b+(2.*a-1.)*(sqrt(b)-b),step(.5,a));else if(mode==5)r=mix(2.*a*b,1.-2.*(1.-a)*(1.-b),step(.5,a));else if(mode==6)r=min(a+b,1.);else if(mode==7)r=max(a,b);else if(mode==8)r=min(a,b);else if(mode==9)r=min(b/max(1.-a,.001),1.);else if(mode==10)r=1.-min((1.-b)/max(a,.001),1.);else if(mode==11)r=abs(a-b);else if(mode==12)r=a+b-2.*a*b;else if(mode==13)r=max(b-a,0.);else if(mode==14)r=setL(setS(a,sat(b)),lum(b));else if(mode==15)r=setL(a,lum(b));else r=setL(b,lum(a));
o=vec4(s.rgb*(1.-d.a)+d.rgb*(1.-s.a)+r*s.a*d.a,s.a+d.a*(1.-s.a));}`;
const BLUR = HEAD + `uniform vec2 dir;void main(){vec4 s=texture(tex,v)*.1964825;s+=(texture(tex,v+dir*1.4117647)+texture(tex,v-dir*1.4117647))*.2969069;s+=(texture(tex,v+dir*3.2941176)+texture(tex,v-dir*3.2941176))*.0944703;s+=(texture(tex,v+dir*5.1764706)+texture(tex,v-dir*5.1764706))*.0103813;o=s;}`;
const COPY = HEAD + `uniform float flipY,k;void main(){vec4 c=texture(tex,vec2(v.x,flipY>.5?1.-v.y:v.y));o=vec4(c.rgb*k,c.a);}`;
const GRAD = HEAD + `uniform sampler2D ramp;uniform float ang;uniform int pat;uniform vec3 c2;void main(){if(pat==0){vec2 d=vec2(cos(ang),sin(ang));vec2 q=(v-.5)*vec2(asp,1.);float L=abs(d.x)*asp+abs(d.y);o=vec4(texture(ramp,vec2(dot(q,d)/L+.5,.5)).rgb,1.);o.rgb+=(rnd(v*res)-.5)/255.;}else{vec2 q=v*vec2(asp,1.)*18./max(asp,1.);float m;if(pat==1)m=smoothstep(.26,.22,length(fract(q)-.5));else if(pat==2)m=step(.5,fract((q.x+q.y)*.5));else if(pat==3)m=mod(floor(q.x*.5)+floor(q.y*.5),2.);else m=max(step(.94,fract(q.x*.5)),step(.94,fract(q.y*.5)));o=vec4(mix(col,c2,m),1.);}}`;

export class Compositor {
  constructor(canvas, { alpha = false } = {}) {
    this.cv = canvas; const gl = (this.gl = canvas.getContext('webgl2', { alpha, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }));
    if (!gl) throw Error('この環境では映像処理（WebGL2）を利用できません');
    this.f16 = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); this.prog = new Map(); this.pool = []; this.tex = new Map(); this.misc = new Map(); this.W = 0; this.H = 0; this.frame = 0;
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); this.full = new Float32Array([2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, -1, -1, 0, 1]);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
  }
  resize(w, h) { if (this.W === w && this.H === h) return; this.W = this.cv.width = w; this.H = this.cv.height = h; for (const f of this.pool) { this.gl.deleteTexture(f.tex); this.gl.deleteFramebuffer(f.fb); } this.pool = []; }
  program(key, fs) {
    let p = this.prog.get(key); if (p) return p; const gl = this.gl, sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) { const l = gl.getShaderInfoLog(x); console.error('shader ' + key + ': ' + l); throw Error('shader ' + key + ' ' + l); } return x; };
    const g = gl.createProgram(); gl.attachShader(g, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(g, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(g, 0, 'a'); gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw Error(key + gl.getProgramInfoLog(g));
    const u = {}, n = gl.getProgramParameter(g, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(g, i), nm = a.name.replace('[0]', ''); u[nm] = { l: gl.getUniformLocation(g, a.name), t: a.type, a: a.size > 1 }; }
    this.prog.set(key, (p = { g, u })); return p;
  }
  use(p, un = {}) {
    const gl = this.gl; gl.useProgram(p.g); let unit = 0;
    const set = (k, v) => { const u = p.u[k]; if (!u || v == null) return; const l = u.l; switch (u.t) { case gl.FLOAT: u.a ? gl.uniform1fv(l, v) : gl.uniform1f(l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(l, false, v); break; case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, unit++); break; case gl.SAMPLER_3D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_3D, v); gl.uniform1i(l, unit++); break; default: gl.uniform1i(l, v ? +v : 0); } };
    const dm = this.dummy(); for (const k in p.u) { if (p.u[k].t === gl.SAMPLER_2D && un[k] == null) set(k, dm); else if (p.u[k].t === gl.SAMPLER_3D && un[k] == null) set(k, this.dummy3()); }
    for (const k in p.u) if (un[k] == null && p.u[k].t !== gl.SAMPLER_2D && p.u[k].t !== gl.SAMPLER_3D && k !== 'm') { const u = p.u[k]; set(k, (u.z ??= { [gl.FLOAT]: u.a ? new Float32Array(24) : 0, [gl.FLOAT_VEC2]: [0, 0], [gl.FLOAT_VEC3]: u.a ? new Float32Array(24) : [0, 0, 0], [gl.FLOAT_VEC4]: [0, 0, 0, 0] }[u.t] ?? 0)); }
    set('m', un.m || this.full); set('res', [this.W, this.H]); set('asp', this.W / this.H); for (const k in un) if (k !== 'm') set(k, un[k]);
  }
  dummy() { if (!this._d) { const gl = this.gl; this._d = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this._d); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } return this._d; }
  dummy3() { if (!this._d3) { const gl = this.gl; this._d3 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, this._d3); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); } return this._d3; }
  params(w) { const gl = this.gl; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }
  fbo(w = this.W, h = this.H, f16 = false) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); f16 = f16 && this.f16; let f = this.pool.find((x) => !x.busy && x.w === w && x.h === h && x.f16 === f16);
    if (!f) { const gl = this.gl, tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); f16 ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.params(gl.LINEAR); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); f = { tex, fb, w, h, f16 }; this.pool.push(f); }
    f.busy = true; return f;
  }
  free(f) { if (f) f.busy = false; }
  target(f, clear = true) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f ? f.fb : null); gl.viewport(0, 0, f ? f.w : this.W, f ? f.h : this.H); if (clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }
  draw() { this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4); }
  pass(p, un, w, h) { const f = this.fbo(w, h); this.target(f); this.gl.disable(this.gl.BLEND); this.use(p, un); this.draw(); return f; }
  upload(key, src, w, h, ver, mip) {
    const gl = this.gl; let e = this.tex.get(key); if (e && e.ver === ver && ver != null) { e.used = this.frame; return e; }
    if (!e) { e = { tex: gl.createTexture() }; this.tex.set(key, e); gl.bindTexture(gl.TEXTURE_2D, e.tex); this.params(mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); } else gl.bindTexture(gl.TEXTURE_2D, e.tex);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (mip) gl.generateMipmap(gl.TEXTURE_2D); } catch (err) { return e.w ? e : null; }
    e.w = w; e.h = h; e.ver = ver; e.used = this.frame; return e;
  }
  gc() { for (const [k, e] of this.tex) if (this.frame - e.used > 240) { this.gl.deleteTexture(e.tex); this.tex.delete(k); } }
  blur(tex, w, h, r) { // r は高さに対する割合
    const R = r * h, ds = clamp(Math.floor(R / 5), 1, 16), bw = Math.max(8, w / ds), bh = Math.max(8, h / ds), p = this.program('blur', BLUR); let a = this.pass(this.program('copy', COPY), { tex, flipY: 0, k: 1 }, bw, bh);
    const n = clamp(Math.ceil((R / ds) / 2.6), 1, 4), st = R / ds / 2.6 / Math.sqrt(n);
    for (let i = 0; i < n; i++) { const b = this.pass(p, { tex: a.tex, dir: [st / bw, 0] }, bw, bh); this.free(a); a = this.pass(p, { tex: b.tex, dir: [0, st / bh] }, bw, bh); this.free(b); } return a;
  }
  applyFx(f, list, t, beat, c, lt) {
    for (const x of list || []) {
      if (x.off) continue; const d = FXM[x.id]; if (!d) continue; const ps = d.ps.map((q, i) => (c?.kf?.[`fx.${list.indexOf(x)}.p.${i}`] ? pv(c, `fx.${list.indexOf(x)}.p.${i}`, lt, q.d) : x.p?.[i] ?? q.d)); let b = null, bt = x.sync ? beat : -1, bi = 0, bp = 0; if (d.tempo) { const q = x.sync && this.beats?.(this.now); if (q) { bi = Math.max(0, q.i); bp = q.p; bt = q.i < 0 ? 0 : q.k; if (q.i < 0) bp = 1; } else { const f = Math.max(0, t) * (ps.at(-1) / 60); bi = Math.floor(f); bp = f - bi; bt = Math.exp((-bp * 60 * 7) / ps.at(-1)); } } if (d.blur) b = this.blur(f.tex, f.w, f.h, Math.max(0.0005, d.blur(ps)));
      const n = this.pass(this.program('fx:' + x.id, HEAD + d.src + `void main(){o=fx(v);}`), { tex: f.tex, blurT: b?.tex, t, beat: bt, bi, bp, p0: ps[0], p1: ps[1] ?? 0, p2: ps[2] ?? 0, p3: ps[3] ?? 0, col: hex2rgb(x.col || d.col || '#ffffff') }, f.w, f.h); this.free(b); this.free(f); f = n;
    } return f;
  }
  // ---- クリップの姿勢
  pose(c, t, proj, info) {
    const lt = t - c.start, q = { x: pv(c, 'x', lt, 0), y: pv(c, 'y', lt, 0), s: pv(c, 'scale', lt, 1), rot: pv(c, 'rot', lt, 0), op: pv(c, 'op', lt, 1), rx: pv(c, 'rx', lt, 0), ry: pv(c, 'ry', lt, 0), blur: 0, rev: [0, 0], sx: pv(c, 'sx', lt, 1), sy: pv(c, 'sy', lt, 1) };
    const add = (a, k = 1) => { if (a.x) q.x += a.x; if (a.y) q.y += a.y; if (a.s != null) q.s *= a.s; if (a.rot) q.rot += a.rot; if (a.op != null) q.op *= a.op; if (a.rx) q.rx += a.rx; if (a.ry) q.ry += a.ry; if (a.blur) q.blur += a.blur; if (a.rev) q.rev = a.rev; };
    const an = c.anim; if (an) {
      if (an.in && lt < an.in.d) { const a = AINM[an.in.id]; a && add(a.f(ease(an.in.e || a.e, clamp(lt / an.in.d, 0, 1)))); }
      if (an.out && lt > c.dur - an.out.d) { const a = AINM[an.out.id]; a && add(a.f(ease(an.out.e || a.e, clamp((c.dur - lt) / an.out.d, 0, 1)))); }
      if (an.loop) { const a = ALOOPM[an.loop.id]; a && add(a.f(lt * (an.loop.k || 1), 1, c.dur * (an.loop.k || 1))); }
    }
    if (c.wig?.amt > 0) { const f = (c.wig.f || 1.5) * 6.2832, a = c.wig.amt, h = (c.id.charCodeAt(0) || 7) * 0.37, w = (k) => Math.sin(lt * f + h * k) * 0.55 + Math.sin(lt * f * 2.13 + h * k * 1.7) * 0.3 + Math.sin(lt * f * 0.47 + k) * 0.15; if (c.wig.pos) { q.x += w(1) * a * 0.022; q.y += w(2) * a * 0.022; } if (c.wig.rot) q.rot += w(3) * a * 3.2; if (c.wig.sc) q.s *= 1 + w(4) * a * 0.05; }
    if (c.trk?.on && c.trk.pts?.length) { const a = this.track(c.trk.pts, lt), z = c.trk.pts[0]; q.x += a[0] - (c.trk.ax ?? z[1]); q.y += a[1] - (c.trk.ay ?? z[2]); if (c.trk.scale) q.s *= a[2] / z[3]; }
    if (c.stab?.on && c.stab.pts?.length && info) { const a = this.track(c.stab.pts, srcTime(c, lt)); q.x += a[0] * info.rw * q.s * 1; q.y += a[1] * info.rh * q.s; q.s *= c.stab.zoom || 1.08; }
    if (c.cam?.on && c.cam.pts?.length && info) { const a = this.track(c.cam.pts, srcTime(c, lt)), z = c.cam.zoom || 1.3, k = c.cam.k ?? 1; q.s *= z * (c.cam.auto ? clamp((c.cam.size || 0.3) / Math.max(a[2], 0.02), 0.7, 2.2) : 1); const W = info.rw * q.s, H = info.rh * q.s, mx = Math.max(0, (W - 1) / 2), my = Math.max(0, (H - 1) / 2); q.x += clamp((0.5 - a[0]) * W * k, -mx, mx); q.y += clamp((0.5 - a[1]) * H * k, -my, my); }
    return q;
  }
  track(p, t) { let lo = 0, hi = p.length - 1; if (t <= p[0][0]) return p[0].slice(1); if (t >= p[hi][0]) return p[hi].slice(1); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m][0] <= t) lo = m; else hi = m; } const a = p[lo], b = p[hi], k = (t - a[0]) / (b[0] - a[0] || 1); return a.slice(1).map((v, i) => lerp(v, b[i + 1], k)); }
  /** 元サイズ w,h を画面(0..1)に合わせた基準サイズ */
  fitRect(c, w, h, W = this.W, H = this.H) { if (c.type === 'text') { const u = Math.min(W, H) / 1080; return { rw: (w * u) / W, rh: (h * u) / H }; } const cr = c.crop || { l: 0, t: 0, r: 0, b: 0 }, iw = w * (1 - cr.l - cr.r), ih = h * (1 - cr.t - cr.b), k = (c.fit === 'cover' ? Math.max : Math.min)(W / iw, H / ih); return { rw: (iw * k) / W, rh: (ih * k) / H }; }
  matrix(q, info) {
    const { W, H } = this, w = info.rw * W * q.s * q.sx, h = info.rh * H * q.s * q.sy, cx = (0.5 + q.x) * W, cy = (0.5 + q.y) * H, r = (q.rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), ry = (q.ry * Math.PI) / 180, rx = (q.rx * Math.PI) / 180, D = Math.max(W, H) * 1.4;
    // 局所座標 (a-0.5)*(w,h) → Y/X回転(遠近) → Z回転 → 画面
    const pt = (ax, ay) => { const X = ax * Math.cos(ry), Z1 = ax * Math.sin(ry), Y = ay * Math.cos(rx), Z2 = ay * Math.sin(rx); return [X * c - Y * s, X * s + Y * c, (Z1 + Z2) / D]; };
    const u = pt(w, 0), v = pt(0, h), o = pt(-w / 2, -h / 2), m = new Float32Array(16), px = (cx / W) * 2 - 1, py = (cy / H) * 2 - 1;
    const col = (i, e, w0) => { const ww = e[2] + (w0 ? 1 : 0); m[i] = (e[0] / W) * 2 + px * ww; m[i + 1] = (e[1] / H) * 2 + py * ww; m[i + 2] = 0; m[i + 3] = ww; }; col(0, u); col(4, v); m[10] = 1; col(12, o, 1); return { m, w, h };
  }
  curveTex(c) { const k = JSON.stringify(c.curves); let e = this.misc.get('cv' + c.id); if (e && e.k === k) return e.tex; const gl = this.gl; if (!e) { e = { tex: gl.createTexture() }; this.misc.set('cv' + c.id, e); } e.k = k; const d = new Uint8Array(1024), m = curveLut(c.curves.m), R = curveLut(c.curves.r), G = curveLut(c.curves.g), B = curveLut(c.curves.b); for (let i = 0; i < 256; i++) { const ap = (L) => L[Math.round(m[i])]; d[i * 4] = ap(R); d[i * 4 + 1] = ap(G); d[i * 4 + 2] = ap(B); d[i * 4 + 3] = 255; } gl.bindTexture(gl.TEXTURE_2D, e.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); this.params(gl.LINEAR); return e.tex; }
  lutTex(l) { let e = this.misc.get('lut' + l.id); if (e) return e.tex; const gl = this.gl, n = l.n, src = atob(l.d), d = new Uint8Array(n * n * n * 4); for (let i = 0, j = 0; i < n * n * n; i++) { d[i * 4] = src.charCodeAt(j++); d[i * 4 + 1] = src.charCodeAt(j++); d[i * 4 + 2] = src.charCodeAt(j++); d[i * 4 + 3] = 255; } e = { tex: gl.createTexture() }; gl.bindTexture(gl.TEXTURE_3D, e.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); this.misc.set('lut' + l.id, e); return e.tex; }
  gradeUniforms(c, lt) {
    const u = {}; const fl = c.filter && LOOKM[c.filter.id];
    if (fl) { u.hasF = 1; u.famt = pv(c, 'filter.amt', lt, 1); u.fl = ADJ_ORDER.map((k) => fl.a[k] || 0); u.fs = fl.s; u.fh = fl.h; u.fbw = fl.bw; }
    if (c.adj) { u.hasA = 1; u.aj = ADJ_ORDER.map((k) => pv(c, 'adj.' + k, lt, 0)); }
    if (c.cw) { const w = (o, K, Y) => { if (!o) return [0, 0, 0]; const h = ((o.a / 6.2832) % 1 + 1) % 1, q = (v) => Math.max(0, Math.min(1, v)), c3 = [q(Math.abs(h * 6 - 3) - 1), q(2 - Math.abs(h * 6 - 2)), q(2 - Math.abs(h * 6 - 4))], m = (c3[0] + c3[1] + c3[2]) / 3; return c3.map((v) => (v - m) * (o.d || 0) * K + (o.y || 0) * Y); }; u.hasW = 1; u.wl = w(c.cw.s, 0.16, 0.12); u.wm = w(c.cw.m, 0.45, 0.35); u.wh = w(c.cw.h, 0.45, 0.4); }
    if (c.hsl) { u.hasHsl = 1; u.hsl = c.hsl.flat(); } if (c.curves) { u.hasCurve = 1; u.curT = this.curveTex(c); } if (c.lut?.d) { u.hasLut = 1; u.lutT = this.lutTex(c.lut); u.lutAmt = c.lut.amt ?? 1; } return u;
  }
  /** 1クリップを画面サイズの層へ描く */
  layer(c, t, proj, prov, beat) {
    const lt = t - c.start; let e, info;
    if (c.type === 'text') { const r = renderText(c, lt, Math.min(this.W, this.H) / 1080, pv(c, 'scale', lt, 1), (this.W / Math.min(this.W, this.H)) * 1080); if (!r) return null; e = this.upload('x' + c.id, r.cv, r.w, r.h, r.ver, false); if (!e) return null; info = this.fitRect(c, r.w, r.h); }
    else if (c.type === 'video' || c.type === 'image') { const f = prov.frame(c, srcTime(c, lt), t); if (!f) return null; e = this.upload((c.type === 'image' ? 'i' + c.mid : 'v' + c.id), f.el, f.w, f.h, f.ver, c.type === 'image'); if (!e) return null; info = this.fitRect(c, f.w, f.h); } else return null;
    const gl = this.gl, q0 = this.pose(c, t, proj, info), cr = c.crop || { l: 0, t: 0, r: 0, b: 0 }, un = { tex: e.tex, t, crop: [cr.l, cr.t, 1 - cr.l - cr.r, 1 - cr.t - cr.b], flip: [c.flipH ? 1 : 0, c.flipV ? 1 : 0], texel: [1 / e.w, 1 / e.h], wgt: 1, ...this.gradeUniforms(c, lt) };
    if (c.key?.on) Object.assign(un, { keyOn: 1, keyC: hex2rgb(c.key.c), keyP: [c.key.sim ?? 0.4, c.key.smooth ?? 0.2, c.key.spill ?? 0.6, 0] });
    if (c.seg?.on) { const s = prov.seg?.(c, srcTime(c, lt)); if (s) { const st = this.upload('s' + c.id, s.el, 1, 1, s.ver); Object.assign(un, { segOn: 1, segT: st.tex, segP: [c.seg.feather ?? 0.2, c.seg.expand ?? 0, c.seg.outline ?? 0, c.seg.blur ?? 0.5], segC: hex2rgb(c.seg.oc || '#ffffff'), segMode: { remove: 0, blur: 1, gray: 2, person: 3 }[c.seg.mode || 'remove'] }); } else if (!['blur', 'gray'].includes(c.seg.mode) && prov.segWait) return null; }
    if (c.mask?.type) { const k = { line: 1, mirror: 2, circle: 3, rect: 4, heart: 5, star: 6, diamond: 7 }[c.mask.type]; Object.assign(un, { mType: k, mBox: [pv(c, 'mask.x', lt, 0), pv(c, 'mask.y', lt, 0), Math.max(0.005, pv(c, 'mask.w', lt, 0.6)), Math.max(0.005, pv(c, 'mask.h', lt, 0.6))], mP: [(pv(c, 'mask.rot', lt, 0) * Math.PI) / 180, pv(c, 'mask.feather', lt, 0), c.mask.round || 0, c.mask.inv ? 1 : 0] }); }
    if (c.round) un.radius = c.round; if (c.border?.w) { un.border = c.border.w; un.borderC = hex2rgb(c.border.c); }
    const p = this.program('clip', CLIP); let f;
    const one = (q, w) => { const M = this.matrix(q, info); this.use(p, { ...un, m: M.m, rect: [M.w, M.h], op: clamp(q.op, 0, 1), wgt: w, rev: q.rev }); this.draw(); };
    let n = 1, span = 0; if (c.mb?.on) { const h = ((c.mb.amt ?? 0.5) * 1.6) / proj.fps, a = this.pose(c, t - h / 2, proj, info), b = this.pose(c, t + h / 2, proj, info), mv = Math.hypot((a.x - b.x) * this.W, (a.y - b.y) * this.H) + Math.abs(a.s - b.s) * this.W * 0.6 + (Math.abs(a.rot - b.rot) / 57) * this.W * 0.5; if (mv > 1.5) { n = clamp(Math.ceil(mv / 4), 4, prov.hq ? 48 : 16); span = h; } }
    if (n > 1) { const g = this.fbo(this.W, this.H, true); this.target(g); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = 0; i < n; i++) one(this.pose(c, t + span * ((i + 0.5) / n - 0.5), proj, info), 1 / n); gl.disable(gl.BLEND); f = this.pass(this.program('copy', COPY), { tex: g.tex, flipY: 0, k: 1 }); this.free(g); }
    else { f = this.fbo(); this.target(f); gl.disable(gl.BLEND); one(q0, 1); }
    if (q0.blur > 0.0005) { const b = this.blur(f.tex, f.w, f.h, q0.blur); this.free(f); f = this.pass(this.program('copy', COPY), { tex: b.tex, flipY: 0, k: 1 }); this.free(b); }
    return this.applyFx(f, c.fx, t, beat, c, lt);
  }
  background(proj, t, mainLayer, prov) {
    const b = proj.bg, gl = this.gl;
    if (b.type === 'blur' && mainLayer) { const c = mainLayer, f = c.type === 'video' || c.type === 'image' ? prov.frame(c, srcTime(c, t - c.start), t) : null; if (f) { const e = this.upload((c.type === 'image' ? 'i' + c.mid : 'v' + c.id), f.el, f.w, f.h, f.ver, c.type === 'image'); if (e) { const i = this.fitRect({ fit: 'cover' }, f.w, f.h), g = this.fbo(this.W / 4, this.H / 4); this.target(g); const M = this.matrix({ x: 0, y: 0, s: 1.1, sx: 1, sy: 1, rot: 0, rx: 0, ry: 0 }, i); this.use(this.program('copy', COPY), { tex: e.tex, m: M.m, flipY: 0, k: 0.8 }); this.draw(); const r = this.blur(g.tex, g.w, g.h, 0.015 + b.blur * 0.1); this.free(g); const o = this.pass(this.program('copy', COPY), { tex: r.tex, flipY: 0, k: 1 }); this.free(r); return o; } } }
    if (b.type === 'image' && b.mid) { const f = prov.bg?.(b.mid); if (f) { const e = this.upload('i' + b.mid, f.el, f.w, f.h, 1, true); const i = this.fitRect({ fit: 'cover' }, f.w, f.h); const o = this.fbo(); this.target(o); this.use(this.program('copy', COPY), { tex: e.tex, m: this.matrix({ x: 0, y: 0, s: 1, sx: 1, sy: 1, rot: 0, rx: 0, ry: 0 }, i).m, flipY: 0, k: 1 }); this.draw(); return o; } }
    if (b.type === 'grad' || b.type === 'pattern') { const k = JSON.stringify(b.stops); let e = this.misc.get('bg'); if (!e || e.k !== k) { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 1; const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 256, 0); b.stops.forEach((s) => g.addColorStop(clamp(s.p, 0, 1), s.c)); x.fillStyle = g; x.fillRect(0, 0, 256, 1); if (!e) { e = { tex: gl.createTexture() }; this.misc.set('bg', e); } e.k = k; gl.bindTexture(gl.TEXTURE_2D, e.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); this.params(gl.LINEAR); } return this.pass(this.program('grad', GRAD), { ramp: e.tex, ang: (b.ang * Math.PI) / 180, pat: b.type === 'grad' ? 0 : { dots: 1, stripe: 2, check: 3, grid: 4 }[b.pat] || 1, col: hex2rgb(b.stops[0].c), c2: hex2rgb(b.stops.at(-1).c) }); }
    const f = this.fbo(); this.target(f, false); if (b.type === 'none') gl.clearColor(0, 0, 0, 0); else { const c = hex2rgb(b.type === 'color' ? b.color : '#000'); gl.clearColor(...c, 1); } gl.clear(gl.COLOR_BUFFER_BIT); return f;
  }
  over(acc, f, mode = 0, op = 1) { if (!f) return acc; const n = this.pass(this.program('blend', BLEND), { tex: acc.tex, texB: f.tex, mode, op }); this.free(acc); this.free(f); return n; }
  /** 全体を描画 */
  render(proj, t, prov) {
    if (this.lost) return; this.frame++; const gl = this.gl; for (const f of this.pool) f.busy = false; const beat = prov.beat ? prov.beat(t) : -1; this.now = t; this.beats = prov.beatAt; const vis = visible(proj, t), m0 = vis.find((v) => v.track.type === 'main')?.clip; let acc = this.background(proj, t, m0, prov);
    for (const it of vis) {
      const c = it.clip;
      if (it.tr) { const { a, b, tr, p } = it, d = TRM[tr.id] || TRM.fade; let A = this.layer(a, t, proj, prov, beat), B = this.layer(b, t, proj, prov, beat); const base = it.track.type === 'main'; if (base) { const cp = () => this.pass(this.program('copy', COPY), { tex: acc.tex, flipY: 0, k: 1 }); A = this.over(cp(), A, bl(a), 1); B = this.over(cp(), B, bl(b), 1); } const z = this.dummy(), f = this.pass(this.program('tr:' + d.id, HEAD + d.src + 'void main(){o=tr(v);}'), { tex: A?.tex || z, texB: B?.tex || z, p: ease(tr.e || 'linear', p), t }); this.free(A); this.free(B); acc = this.over(acc, f); continue; }
      if (c.type === 'fx') { const src = this.pass(this.program('copy', COPY), { tex: acc.tex, flipY: 0, k: 1 }), f = this.applyFx(src, c.fx, t - c.start, beat, c, t - c.start); acc = this.over(acc, f, 0, pv(c, 'op', t - c.start, 1)); continue; }
      if (c.type === 'filter' || c.type === 'adjust') { const f = this.pass(this.program('clip', CLIP), { tex: acc.tex, t, crop: [0, 0, 1, 1], flip: [0, 0], texel: [1 / this.W, 1 / this.H], rect: [this.W, this.H], op: 1, wgt: 1, rev: [0, 0], ...this.gradeUniforms(c, t - c.start) }); acc = this.over(acc, f, 0, pv(c, 'op', t - c.start, 1)); continue; }
      const f = this.layer(c, t, proj, prov, beat); acc = this.over(acc, f, bl(c), 1);
    }
    this.target(null); gl.disable(gl.BLEND); this.use(this.program('copy', COPY), { tex: acc.tex, flipY: this.topDown ? 0 : 1, k: 1 }); this.draw(); this.free(acc); if (this.frame % 120 === 0) this.gc();
  }
}
const bl = (c) => Math.max(0, BLENDS.findIndex((b) => b[0] === c.blend));

/** 時刻 t に表示するものを下から順に並べる（切り替え区間も解決） */
export function visible(proj, t) {
  const out = [];
  for (const tk of proj.tracks) {
    if (tk.type === 'au' || tk.hidden) continue; let done = false;
    for (let i = 0; i < tk.clips.length; i++) {
      const c = tk.clips[i], n = tk.clips[i + 1]; if (c.hidden) continue; const end = c.start + c.dur;
      if (c.tr && n && Math.abs(n.start - end) < 0.05) { const d = trDur(c, n) / 2; if (t >= end - d && t < end + d) { out.push({ clip: c, track: tk, tr: c.tr, a: c, b: n, p: clamp((t - end + d) / (2 * d), 0, 1) }); done = true; break; } }
      if (t >= c.start - 1e-6 && t < end - 1e-6) { out.push({ clip: c, track: tk }); if (tk.type !== 'ov') break; }
    }
  }
  return out;
}
export const trDur = (a, b) => Math.min(a.tr?.d || 0.5, a.dur * 0.9, b.dur * 0.9);
export function curveLut(pts) { // 単調3次補間
  const o = new Float32Array(256); if (!pts || pts.length < 2) { for (let i = 0; i < 256; i++) o[i] = i; return o; } const p = [...pts].sort((a, b) => a.x - b.x), n = p.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (p[i + 1].y - p[i].y) / (p[i + 1].x - p[i].x || 1e-6); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  for (let i = 0; i < 256; i++) { const x = i / 255; let k = 0; if (x <= p[0].x) { o[i] = p[0].y * 255; continue; } if (x >= p[n - 1].x) { o[i] = p[n - 1].y * 255; continue; } while (p[k + 1].x < x) k++; const h = p[k + 1].x - p[k].x, s = (x - p[k].x) / h, s2 = s * s, s3 = s2 * s; o[i] = clamp((2 * s3 - 3 * s2 + 1) * p[k].y + (s3 - 2 * s2 + s) * h * m[k] + (-2 * s3 + 3 * s2) * p[k + 1].y + (s3 - s2) * h * m[k + 1], 0, 1) * 255; } return o;
}
