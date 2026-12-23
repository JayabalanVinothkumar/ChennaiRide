// Lens stage: ambient occlusion, distance haze, bloom, filmic tone curve.
import * as THREE from 'three';
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export class Post {
  constructor(r, q) {
    this.r = r; this.q = q; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.sc.add(this.tri);
    const M = (f, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;\n' + f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    const v = x => ({ value: x });
    this.ao = M(`uniform sampler2D d; uniform mat4 ip, pm; uniform vec2 px;
      vec3 vp(vec2 c){ float z=texture2D(d,c).r; vec4 p=ip*vec4(vec3(c,z)*2.-1.,1.); return p.xyz/p.w; }
      void main(){ vec2 c=(floor(u/px)+.5)*px; float z=texture2D(d,c).r; if(z>=.99999){ gl_FragColor=vec4(1.); return; }
        vec3 P=vp(c); vec3 a=vp(c+vec2(px.x,0.))-P, a2=P-vp(c-vec2(px.x,0.)), b=vp(c+vec2(0.,px.y))-P, b2=P-vp(c-vec2(0.,px.y));
        vec3 N=normalize(cross(abs(a.z)<abs(a2.z)?a:a2, abs(b.z)<abs(b2.z)?b:b2));
        float R=1.5, rs=min(.12, R*pm[1][1]*.5/-P.z), n=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))), s=0.;
        for(int i=0;i<12;i++){ float f=(float(i)+n)/12., an=f*6.2832*3.+n*6.2832; vec2 o=vec2(cos(an),sin(an))*rs*f*vec2(px.x/px.y,1.); vec3 V=vp(c+o)-P; float vv=dot(V,V); s+=max(0.,dot(V,N)-.02+P.z*.0012)/(vv+.06)*smoothstep(R*R*2.5,0.,vv); }
        gl_FragColor=vec4(clamp(1.-s*.22,0.,1.),0.,0.,1.); }`, { d: v(null), ip: v(new THREE.Matrix4()), pm: v(new THREE.Matrix4()), px: v(new THREE.Vector2()) });
    this.down = M(`uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.); vec3 s=min(texture2D(t,u+o*px).rgb,vec3(30.)); if(th>0.){ float l=max(s.r,max(s.g,s.b)); s*=max(0.,l-th)/max(l,1e-4); } c+=s; } gl_FragColor=vec4(c*.25,1.); }`, { t: v(null), px: v(new THREE.Vector2()), th: v(0) });
    this.up = M(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,u).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.); c+=texture2D(t,u+o*px).rgb*3.; } gl_FragColor=vec4(c/16.,1.); }`, { t: v(null), px: v(new THREE.Vector2()) });
    this.up.blending = THREE.CustomBlending; this.up.blendSrc = THREE.OneFactor; this.up.blendDst = THREE.OneFactor; this.up.transparent = true;
    this.fin = M(`uniform sampler2D t,d,a,b; uniform vec2 px; uniform mat4 ip, iv; uniform vec3 cp, fog, sunc, sun; uniform float useA, useB, ex, dens, hurt, night;
      vec3 film(vec3 x){ x*=ex; mat3 I=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=I*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(O*x,0.,1.); }
      void main(){ vec3 c=texture2D(t,u).rgb; float z=texture2D(d,u).r;
        vec4 q=ip*vec4(vec3(u,z)*2.-1.,1.); vec3 V=q.xyz/q.w; vec3 W=(iv*vec4(V,1.)).xyz, r=W-cp; float D=length(r); r/=D; float up=r.y;
        float sd=max(0.,dot(r,sun)); vec3 fc=mix(fog,sunc,pow(sd,6.)*.6);
        if(z<.99999){
          if(useA>.5){ float s=0., w=0., z0=V.z; for(int y=-1;y<3;y++) for(int x=-1;x<3;x++){ vec2 o=u+(vec2(x,y)-.5)*px*2.; float zz=texture2D(d,o).r; vec4 k=ip*vec4(vec3(o,zz)*2.-1.,1.); float e=1./(1.+abs(k.z/k.w-z0)*6.); s+=texture2D(a,o).r*e; w+=e; } float A=s/w; c*=mix(vec3(1.),mix(vec3(A)*vec3(1.,.97,.95)+vec3(0.,.012,.02)*(1.-A),vec3(1.),0.), .85); }
          float hf=exp(-max(0.,W.y)*.012); float f=1.-exp(-D*dens*mix(.65,1.,hf)); f*=f*.35+.65; c=mix(c,fc,clamp(f,0.,1.));
        } else { c=mix(c,fc,smoothstep(.075,-.02,up)); }
        if(useB>.5) c+=texture2D(b,u).rgb*.07;
        c=film(c*vec3(1.05,1.,.93)); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.12); c=pow(c,vec3(1./2.2));
        vec2 k=u-.5; c*=1.-dot(k,k)*.42; c=mix(c,vec3(.75,.05,.03),hurt*smoothstep(.15,.6,length(k))*.7);
        c+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))-.5)/255.; gl_FragColor=vec4(c,1.); }`,
      { t: v(null), d: v(null), a: v(null), b: v(null), px: v(new THREE.Vector2()), ip: v(new THREE.Matrix4()), iv: v(new THREE.Matrix4()), cp: v(new THREE.Vector3()), fog: v(new THREE.Color()), sunc: v(new THREE.Color()), sun: v(new THREE.Vector3()), useA: v(0), useB: v(0), ex: v(1), dens: v(.001), hurt: v(0), night: v(0) });
  }
  size(w, h) {
    this.rt?.dispose(); this.rt?.depthTexture?.dispose(); this.art?.dispose(); this.bl?.forEach(b => b.dispose());
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, samples: this.q.msaa }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.w = w; this.h = h; const f = (k, t = o.type) => new THREE.WebGLRenderTarget(Math.max(2, w / k | 0), Math.max(2, h / k | 0), { ...o, type: t, depthBuffer: false });
    this.art = this.q.ao ? f(2, THREE.UnsignedByteType) : null; this.bl = this.q.bloom ? [2, 4, 8, 16, 32].map(k => f(k)) : null;
  }
  pass(m, t) { this.tri.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  render(scene, cam) {
    const r = this.r, F = this.fin.uniforms; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); const auto = r.autoClear; r.autoClear = false;
    if (this.art) { const A = this.ao.uniforms; A.d.value = this.rt.depthTexture; A.ip.value.copy(cam.projectionMatrixInverse); A.pm.value.copy(cam.projectionMatrix); A.px.value.set(1 / this.w, 1 / this.h); this.pass(this.ao, this.art); }
    if (this.bl) {
      let s = this.rt; this.bl.forEach((b, i) => { const D = this.down.uniforms; D.t.value = s.texture; D.px.value.set(1 / s.width, 1 / s.height).multiplyScalar(i ? 1 : .5); D.th.value = i ? 0 : 1.9; this.pass(this.down, b); s = b; });
      for (let i = this.bl.length - 1; i > 0; i--) { const D = this.up.uniforms; D.t.value = this.bl[i].texture; D.px.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); this.pass(this.up, this.bl[i - 1]); }
    }
    F.t.value = this.rt.texture; F.d.value = this.rt.depthTexture; F.useA.value = this.art ? 1 : 0; F.useB.value = this.bl ? 1 : 0; F.a.value = this.art?.texture || null; F.b.value = this.bl?.[0].texture || null;
    F.px.value.set(1 / this.w, 1 / this.h); F.ip.value.copy(cam.projectionMatrixInverse); F.iv.value.copy(cam.matrixWorld); F.cp.value.setFromMatrixPosition(cam.matrixWorld); this.pass(this.fin, null); r.autoClear = auto;
  }
}
