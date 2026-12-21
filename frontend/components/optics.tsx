"use client";
import { useEffect, useRef } from "react";
import { useMotion } from "./motion";

// Project the view onto a spherical cap. A travelling wave perturbs its
// surface normals before computing the studio reflections and transmission.
const optics = `precision highp float;
uniform vec2 size;
uniform float time;
uniform vec2 cursor;
uniform float scroll;
uniform float night;
float sq(float x){return x*x;}
float glow(float x,float width){return exp(-sq(x/width));}
float line(float x,float width,float feather){return 1.-smoothstep(width,width+feather,abs(x));}
vec3 studio(vec3 n, float blur) {
  float d=n.y+n.x*.17+.11*n.z+.12*n.x*n.x;
  vec3 c=mix(vec3(.008,.056,.075),vec3(.16,.60,.56),smoothstep(-.6,.85,d));
  c*=.4+.6*smoothstep(-.52,-.12,n.x);
  c+=vec3(.69,.92,.92)*glow(d-.40,.24+blur)*(.48+.42*n.x);
  c+=vec3(.92,1.,1.)*line(d-.54,.038,.032+blur)*(.55+.49*n.x);
  c+=vec3(.67,.95,.94)*glow(d+.50,.052+blur)*(.58-.34*n.x);
  c+=vec3(.86,1.,1.)*line(d+.655,.037,.026+blur)*(.7-.4*n.x);
  c+=vec3(1.)*line(n.x+.75-.26*n.y,.048,.025+blur)*smoothstep(-.55,.65,-n.y);
  c+=vec3(.34,.73,.70)*glow(d+.86,.10+blur);
  return c;
}
uniform float section;
// Map the same teal studio lights to a different glass surface in each workspace.
vec3 collection(vec2 uv,float aspect,float t,vec3 fog){
 float narrow=1.-smoothstep(1.1,2.2,aspect);
 vec2 p=vec2((uv.x-.758-.056*narrow-.015*cursor.x)*aspect,uv.y-mix(.79,.61,narrow)+.052*scroll-.009*cursor.y);
 p*=1./mix(clamp(aspect*.19,.45,.54),.235,narrow);
 p.y+=.055*(section-1.)*(1.-narrow);
 float tilt=.19+.09*sin(t*.75)+cursor.x*.06;
 mat2 turn=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt));
 vec2 v=turn*p;
 float radius=length(p);
 float u=length(vec2(p.x,p.y*1.95))+.12*p.x+.022*sin(t+p.y*5.);
 vec3 bg=mix(fog,vec3(.12,.32,.34)+vec3(.6,.72,.69)*(.49+.48*sin(10.*u)),smoothstep(.44,1.1,uv.y)*smoothstep(.33,.9,uv.x)*(1.-.68*night));
 bg+=.17*glow(u-1.34,.08)*smoothstep(.46,.9,uv.y);
 float sdf=radius-1.;
 vec3 n=vec3(p,sqrt(max(.0001,1.-radius*radius)));
 if(section<1.5){
   vec3 axis=normalize(vec3(.05*sin(t),-.85,.52));
   float a=acos(clamp(dot(n,axis),-.99999,.99999));
   float slope=(.18*sin(a*34.-t*4.)+.065*sin(a*63.-t*6.))*smoothstep(0.,.1,a)*(1.-smoothstep(.25,1.08,a));
   n=normalize(n+slope*normalize(axis-n*dot(n,axis)));
 }else if(section<2.5){
   sdf=10.;
   for(int i=0;i<5;i++){
     float k=float(i);
     vec2 q=vec2(v.x-.056*sin(k*.7+t), (v.y+.55-k*(.24+.018*sin(t)))*2.8);
     float d=length(q);
     float edge=d-1.;
     if(edge<sdf||edge<0.){
       sdf=edge;
       float a=pow(min(1.,d),6.);
       n=normalize(vec3(q*vec2(1.,1.4)*(.18+a),.73-a*.71)+vec3(.04,-.56,.0));
     }
   }
 }else{
   vec2 q=section<3.5?vec2(v.x*.95,v.y*1.22):vec2(v.x,v.y*2.);
   float d=length(q);
   float ring=d-.74;
   float width=.27;
   if(section>3.5){
     float phase=.028*sin(t*1.45);
     ring=d-.16-phase-.32*clamp(floor((d-phase)/.32),0.,3.);
     width=.145;
   }
   sdf=abs(ring)-width;
   vec2 dir=q/max(d,.001);
   n=normalize(vec3(dir*ring,sqrt(max(.0001,width*width-ring*ring)))+vec3(.0,.018*sin(t+q.x),0.));
 }
 vec3 refl=reflect(vec3(0.,0.,-1.),n);
 float shine=pow(1.-clamp(n.z,0.,1.),2.);
 vec3 body=mix(vec3(.012,.12,.15),vec3(.018,.405,.355),.5+.47*sin(3.*n.y+n.x*1.6));
 body+=vec3(.42,.65,.59)*glow(n.y+.27-.22*n.x,.12);
 body=body*(.76+.22*p.x)+studio(refl,.018)*(.5+.42*shine);
 body+=vec3(.75,.94,.92)*glow(n.z-.18,.04);
 body+=.55*glow(sdf+.016,.007);
 float aa=1.8/size.y;
 vec3 c=mix(bg,body,1.-smoothstep(-aa,aa,sdf));
 return mix(fog,c,smoothstep(.37,.62,uv.x)*smoothstep(.14,.36,uv.y));
}
void main(){
  vec2 uv=gl_FragCoord.xy/size; uv.y=1.-uv.y;
  float aspect=size.x/size.y;
  float t=time*.72;
  float R=clamp(.425*aspect,.52,.81)*(1.+.085*scroll);
  float top=mix(.50,.39,smoothstep(.75,1.38,aspect))-.045*scroll;
  vec2 p=(uv-vec2(.502+.023*cursor.x,top+R+.009*cursor.y))*vec2(aspect,1.)/R;
  vec3 fog=mix(vec3(.867,.924,.921),vec3(.96,.964,.947),smoothstep(0.,.41,uv.y));
  vec2 offset=vec2((uv.x-.54)*aspect,uv.y-.57);
  vec3 twilight=vec3(.042,.076,.102)+vec3(.045,.166,.168)*exp(-3.4*dot(offset,offset));
  fog=mix(fog,twilight,night);
  if(section>.5){gl_FragColor=vec4(collection(uv,aspect,t,fog),1.);return;}
  vec3 c=fog;
  if(uv.y>top-.09){
    float dist=length(p);
    vec2 q=vec2(p.x+.055,(p.y+.13+p.x*.105)*1.73);
    float r=length(q)+.016*sin(4.*p.x+t);
    float a=r*9.-.48*sin(t);
    float factor=smoothstep(top-.06,top+.37,uv.y+.04*p.x);
    vec3 sea=mix(vec3(.014,.042,.054),vec3(.28,.57,.56),.48-.37*p.x+.27*sin(a));
    sea*=.52+.37*cos(12.*r-1.);
    sea+=vec3(.9,.97,1.)*(glow(r-1.485,.046)+.61*glow(r-1.62,.135)+.47*glow(r-1.24,.055));
    sea+=vec3(.41,.82,.76)*glow(r-1.08,.045);
    sea*=mix(vec3(1.),vec3(.42,.65,.66),night);
    c=mix(fog,sea, factor);
    if(dist<1.002){
      vec3 n=vec3(p,sqrt(max(.0,1.-dot(p,p))));
      vec3 axis=normalize(vec3(.065*sin(.54*t)+cursor.x*.07,-.84,.52+cursor.y*.05));
      float theta=acos(clamp(dot(n,axis),-.99999,.99999));
      float wave=theta*33.-t*4.5;
      float fade=smoothstep(0.,.12,theta)*(1.-smoothstep(.12,1.08,theta));
      float slope=(.19*sin(wave)+.075*sin(1.8*wave+.8)+.11*cos(.44*wave-t*.2))*fade;
      n=normalize(n+slope*normalize(axis-n*dot(n,axis)));
      vec3 refl=reflect(vec3(0,0,-1),n);
      float f=.055+.83*pow(1.-n.z,3.);
      vec3 ray=refract(vec3(0,0,-1),n,.715);
      vec3 inside=reflect(ray,normalize(n+ray*2.*abs(dot(ray,n))));
      float band=-p.y-.16*p.x-.18*p.x*p.x+.025*sin(3.*p.x+t)+slope*.58;
      vec3 glass=mix(vec3(.008,.11,.13),vec3(.018,.37,.315),(1.-smoothstep(.08,.95,band)));
      glass+=vec3(.49,.82,.80)*glow(band-.17,.10)*(.63+.47*p.x);
      glass+=studio(inside,.085)*.27;
      glass*=.45+.4*smoothstep(.08,.45,n.z)+.22*p.x;
      glass+=vec3(.28,.85,.8)*glow(n.z-.36,.07)*(.4-.4*p.x);
      vec3 light=studio(refl,.018);
      float rings=abs(n.y+.84-.11*n.x);
      glass=mix(glass,light,min(1.,f+.17+fade*.52));
      glass+=vec3(.81,.95,.89)*glow(rings,.037)*(.5+.4*fade);
      glass*=.76+.24*smoothstep(-.08,.3,p.x);
      glass+=vec3(.36,.76,.66)*line(band-.04,.012,.042)*smoothstep(-.9,-.28,p.x);
      glass+=vec3(.7,.89,.89)*glow(n.z-.156,.024);
      glass+=vec3(.96,1.,1.)*glow(n.z-.065,.025);
      glass+=vec3(.9,1.,1.)*glow(n.x+.66+.36*n.y,.046)*glow(n.y+.56,.28);
      glass+=vec3(.76,.95,1.)*glow(dot(refl,vec3(.73,.29,.12))-.76,.013)*glow(p.y+.4,.35);
      c=mix(c,glass,1.-smoothstep(.998,1.002,dist));
    }
  }
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
  gl_FragColor=vec4(c+(grain-.5)*.009,1.);
}`;

export function Optics({ section = 0 }: { section?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { playing, gentle } = useMotion();
  useEffect(() => {
    const el = canvas.current!;
    if (
      !playing ||
      gentle ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const gl = el.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: "low-power",
    });
    if (!gl) return;
    const program = gl.createProgram();
    if (!program) return;
    for (const [kind, source] of [
      [
        gl.VERTEX_SHADER,
        "attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}",
      ],
      [gl.FRAGMENT_SHADER, optics],
    ] as const) {
      const s = gl.createShader(kind);
      if (!s) {
        gl.deleteProgram(program);
        return;
      }
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(program, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const attr = gl.getAttribLocation(program, "v");
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    const loc = (name: string) => gl.getUniformLocation(program, name);
    const size = loc("size"),
      time = loc("time"),
      cursor = loc("cursor"),
      progress = loc("scroll");
    let x = 0,
      y = 0,
      sx = 0,
      sy = 0,
      last = 0,
      t = 0,
      id = 0,
      visible = false;
    gl.uniform1f(loc("section"), section);
    const night = loc("night");
    const setLighting = () =>
      gl.uniform1f(
        night,
        document.documentElement.classList.contains("day") ? 0 : 1,
      );
    setLighting();
    const theme = new MutationObserver(setLighting);
    theme.observe(document.documentElement, { attributeFilter: ["class"] });
    const resize = () => {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(
        devicePixelRatio,
        1.65,
        Math.sqrt(2200000 / (w * h)),
      );
      el.width = Math.round(w * ratio);
      el.height = Math.round(h * ratio);
      gl.viewport(0, 0, el.width, el.height);
      gl.uniform2f(size, el.width, el.height);
    };
    const paint = (now: number) => {
      if (now - last >= 32) {
        t += Math.min(60, now - last) / 1000;
        last = now;
        sx += (x - sx) * 0.072;
        sy += (y - sy) * 0.072;
        gl.uniform2f(cursor, sx, sy);
        gl.uniform1f(time, t);
        gl.uniform1f(progress, Math.min(1, window.scrollY / innerHeight));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        el.style.opacity = "1";
      }
      id = requestAnimationFrame(paint);
    };
    const resume = () => {
      cancelAnimationFrame(id);
      if (visible && !document.hidden && !gl.isContextLost())
        id = requestAnimationFrame(paint);
      if (gl.isContextLost()) el.style.opacity = "0";
    };
    const observe = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      resume();
    });
    const move = (e: PointerEvent) => {
      if (visible && e.pointerType === "mouse") {
        x = (e.clientX / innerWidth) * 2 - 1;
        y = (e.clientY / innerHeight) * 2 - 1;
      }
    };
    const ro = new ResizeObserver(resize);
    resize();
    ro.observe(el);
    observe.observe(el);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pointermove", move);
    el.addEventListener("webglcontextlost", resume);
    return () => {
      cancelAnimationFrame(id);
      el.style.opacity = "0";
      theme.disconnect();
      ro.disconnect();
      observe.disconnect();
      window.removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", resume);
      el.removeEventListener("webglcontextlost", resume);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, [playing, gentle, section]);
  return <canvas ref={canvas} aria-hidden className="optic-canvas" />;
}
