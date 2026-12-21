"use client";
import { useEffect, useRef } from "react";
import { liquidPages } from "./liquid-pages";
import { useMotion } from "./motion";

// Twisted sheets of illuminated glass. Each strip has two independently
// travelling edges, a curved cross-section and a brushed, reflective rim.
const optics = `precision highp float;
uniform vec2 size;
uniform float time,scroll,section,night;
uniform vec2 cursor;
float band(float a,float b){float z=a/b;return exp(-z*z);}
void main(){
 vec2 uv=gl_FragCoord.xy/size;
 uv.y=1.-uv.y;
 float aspect=size.x/size.y;
 float small=1.-smoothstep(.78,1.5,aspect);
 float work=step(.5,section);
 float t=time*.93+section*1.68;
 float x=uv.x-(cursor.x*.037+scroll*.12);
 float y=uv.y-cursor.y*.021;
 vec3 base=mix(vec3(.877,.934,.926),vec3(.038,.067,.09),night);
 vec3 fog=base+mix(vec3(.07,.036,.02),vec3(.025,.14,.152),night)*band(y-.72,.46);
 vec3 color=fog;
 float height=mix(.72+.066*small,.87-.24*small,work)-.075*scroll;
 float spread=mix(1.-.23*small,1.4-.34*small,work);
 float fade=mix(smoothstep(.335+.11*small,.45+.10*small,y),smoothstep(.44,.69,uv.x)*smoothstep(.18,.55,uv.y),work);
 if(fade>.0){
 for(int j=0;j<4;j++){
 float i=float(j);
 float u=(x-.5)*mix(1.-.31*small,1.55-.45*small,work)+.41*work;
 float a=u*(5.2+.65*i)+t*(.59-.24*i)+i*1.36+.38*sin(t*.71+i*2.);
 float twist=4.2*u+1.6*i+t*.52+.56*sin(t*.56+u*2.);
 float wave=.119*sin(a)+.07*cos(u*8.4-.63*t+i*1.31)+.04*sin(13.*u+.5*t);
 float mid=height+spread*(wave+.078*(i-1.2))-.03*cursor.x*i;
 float width=spread*(.026+.151*sqrt(.016+cos(twist)*cos(twist))+.03*(.5+.5*sin(t+u*4.4+i)));
 float v=(y-mid)/width;
 float edge=abs(v);
 color*=1.-.48*band(v-.44,1.12)*fade;
 if(edge<1.04){
 float depth=sqrt(max(.0,1.-min(1.,v*v)));
 float side=sin(twist);
 float d=.73*v+.26*side+.17*cos(a)+.15*sin(5.*u+t+i)+.14*depth;
 float bright=.52+.48*cos(4.4*u-.76*t+i*1.5);
 float amount=.47+.34*sin(4.*d+.6)+.18*bright;
 vec3 ink=mix(vec3(.008,.044,.081),vec3(.055,.57,.54),amount);
 ink*=.42+.74*bright;
 ink+=vec3(.16,.48,.48)*band(d+.33,.24)*(.32+bright);
 ink+=vec3(.48,.88,.81)*band(d+.45,.085)*(.39+.66*bright);
 ink+=vec3(.46,.8,.85)*band(d-.52,.032)*(.3+.7*depth);
 ink+=vec3(.39,.56,.58)*band(d-.65,.17)*bright;
 float filament=v*80.+2.2*sin(4.*u+t+v*5.)+i;
 ink+=vec3(.3,.86,.78)*pow(.5+.5*cos(filament),9.)*(.04+.12*bright);
 ink+=vec3(.25,.68,.66)*band(edge-.92,.033)*bright;
 ink+=vec3(.55,.89,.81)*band(edge-.987,.017);
 ink+=vec3(.41,.77,.76)*band(edge-.79,.012)*(.36+bright);
 vec3 refracted=color*vec3(.38,.69,.67)+vec3(.01,.063,.07);
 vec3 surface=mix(ink,refracted,.24+.17*sin(5.*d+.2*t));
 surface+=vec3(.8,1.,.96)*band(d+.42,.008)*bright;
 float aa=1.8/(size.y*width);
 color=mix(color,surface,1.-smoothstep(1.-aa,1.+aa,edge));
 }
 }
 }
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
 gl_FragColor=vec4(mix(fog,color,fade)+(grain-.5)*.009,1.);
}`;

export function Optics({ section = 0 }: { section?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fallback = useRef<HTMLVideoElement>(null);
  const { playing, gentle, explicitlyPlaying } = useMotion();
  useEffect(() => {
    const el = canvas.current!;
    if (
      !playing ||
      (!explicitlyPlaying &&
        (gentle || matchMedia("(prefers-reduced-motion: reduce)").matches))
    )
      return;
    const video = fallback.current;
    let fallbackCleanup: (() => void) | undefined;
    function startFilm() {
      if (
        !video ||
        fallbackCleanup ||
        (navigator as Navigator & { connection?: { saveData?: boolean } })
          .connection?.saveData
      )
        return;
      const film = video;
      let onscreen = false;
      const resume = () => {
        if (document.hidden || !onscreen) film.pause();
        else void film.play().catch(() => {});
      };
      const ready = () => {
        film.style.opacity = "1";
      };
      film.muted = true;
      film.addEventListener("playing", ready);
      film.src = "/liquid-pages.mp4";
      const io = new IntersectionObserver(([entry]) => {
        onscreen = entry.isIntersecting;
        resume();
      });
      io.observe(film);
      document.addEventListener("visibilitychange", resume);
      fallbackCleanup = () => {
        io.disconnect();
        film.pause();
        film.style.opacity = "0";
        film.removeEventListener("playing", ready);
        document.removeEventListener("visibilitychange", resume);
      };
    }
    function setup() {
      const release = start();
      if (!release) startFilm();
      return release;
    }
    function start() {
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
        [gl.FRAGMENT_SHADER, section ? optics : liquidPages],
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
      const tap = loc("touch");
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
          Math.sqrt((section ? 1500000 : 1230000) / (w * h)),
        );
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
        gl.viewport(0, 0, el.width, el.height);
        gl.uniform2f(size, el.width, el.height);
      };
      const press = (event: PointerEvent) => {
        if (!tap || !visible || event.button !== 0) return;
        const rect = el.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width,
          py = (event.clientY - rect.top) / rect.height;
        if (px >= 0 && px <= 1 && py >= 0 && py <= 1)
          gl.uniform3f(tap, px, py, Math.max(0.01, t));
      };
      const interval =
        section || matchMedia("(pointer:coarse)").matches ? 32 : 16;
      const paint = (now: number) => {
        if (now - last >= interval) {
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
        if (gl.isContextLost()) {
          el.style.opacity = "0";
          startFilm();
        }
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
      if (tap) window.addEventListener("pointerdown", press, { passive: true });
      el.addEventListener("webglcontextlost", resume);
      return () => {
        cancelAnimationFrame(id);
        el.style.opacity = "0";
        theme.disconnect();
        ro.disconnect();
        observe.disconnect();
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerdown", press);
        document.removeEventListener("visibilitychange", resume);
        el.removeEventListener("webglcontextlost", resume);
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
      };
    }
    // Paint the lightweight poster and enable input before compiling the shaders.
    let dispose: (() => void) | undefined;
    let idle: number | undefined;
    const frame = requestAnimationFrame(() => {
      if (typeof window.requestIdleCallback === "function") {
        idle = window.requestIdleCallback(
          () => {
            dispose = setup();
          },
          { timeout: 450 },
        );
      } else dispose = setup();
    });
    return () => {
      cancelAnimationFrame(frame);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      dispose?.();
      fallbackCleanup?.();
    };
  }, [playing, gentle, section, explicitlyPlaying]);
  return (
    <>
      {!section && (
        <video
          aria-hidden="true"
          className="optic-film"
          muted
          loop
          playsInline
          preload="none"
          ref={fallback}
        />
      )}
      <canvas ref={canvas} aria-hidden className="optic-canvas" />
    </>
  );
}
