// Six flexible glass sheets in an oblique projection. The paper edges, bevels,
// water and reflections share the same moving light and pointer displacement.
export const liquidPages = `precision highp float;
uniform vec2 size,cursor;
uniform float time,scroll,night;
uniform vec3 touch;
float spot(float v,float w){float k=v/w;return exp(-k*k);}
vec3 metal(float a,float b,float t){
 float g=cos(a*3.+b+t*.5);
 float h=sin(a*5.-b*2.-t*.5);
 vec3 c=mix(vec3(.004,.016,.035),vec3(.042,.35,.3),.48+.30*g+.19*h);
 c*=.66+.33*cos(b*5.+a*1.5+t*.5);
 c+=vec3(.12,.34,.32)*spot(g+.3,.35);
 c+=vec3(.77,.93,.92)*spot(g+.2,.12)*(.6+.48*h);
 c+=vec3(.81,1.,1.)*spot(h+.3,.054)*(.56+.41*g);
 c+=vec3(.18,.26,.32)*spot(h+.42,.19);
 return c;
}
void main(){
 vec2 uv=gl_FragCoord.xy/size;uv.y=1.-uv.y;
 float tall=1.-smoothstep(.72,1.38,size.x/size.y);
 float t=time;
 float focus=scroll*1.5;
 float tilt=.61+.21*sin(.5*t)+cursor.x*.23+focus*.65;
 float wobble=.035*sin(t*1.5);
 vec2 center=vec2(.49+.04*sin(t*.5)+.035*cursor.x,.642+.024*tall+wobble*.54-.12*scroll+.03*cursor.y);
 vec2 screen=vec2(1.,size.y/size.x);
 vec2 q=(uv-center)*screen;
 float zoom=(0.84+.72*tall+.7*focus)*min(1.07,1.85*screen.y);
 q/=zoom;
 vec2 press=(uv-touch.xy)*screen;
 float age=t-touch.z;
 float tap=step(.01,touch.z)*step(0.,age)*max(0.,1.-age*.76)*spot(length(press)-age*.52,.055);
 q+=.011*tap*press/(.001+length(press))*cos(length(press)*120.-age*63.);
 vec3 base=mix(vec3(.97,1.09,1.06),vec3(.029,.051,.066),night);
 float light=spot(q.y,.16)*(.57+.38*cos(q.x*7.+t));
 vec3 col=base+mix(vec3(.02,.03,.03),vec3(.045,.26,.26),night)*light;
 vec2 pool=vec2(q.x,q.y*3.7-.43);
 float r=length(pool)+.025*sin(q.x*12.+t);
 float refl=.5+.5*sin(r*34.-t*3.);
 float ground=smoothstep(-.06,.12,q.y);
 col=mix(col,metal(r+.20*refl,q.x,t)*(.28+.60*refl),ground*.62);
 col+=vec3(.33,.87,.87)*spot(r-.52,.09)*(.36+.16*sin(t))*ground;
 float slope=.303+.063*cos(t*1.)+cursor.y*.05+scroll*.09;
 for(int j=0;j<6;j++){
  float i=float(j),z=5.-i;
  float bend=tilt+z*(.047+.061*sin(t*1.)+.13*scroll);
  vec2 v=q;
  v.y-=z*(.022+.008*cos(t*1.5+i*.28)+scroll*.045);
  v.y-=.019*cos(8.*q.x+t*1.5+i*.35)+.014*sin(13.*q.x-t*1.);
  v.y/=slope+.17*tall;
  float c=cos(bend),s=sin(bend);
  vec2 p=mat2(c,s,-s,c)*v;
  vec2 b=abs(p)-vec2(.274,.20);
  float d=length(max(b,0.))+min(max(b.x,b.y),0.)-.061;
  float aa=1.4/size.y;
  if(d<.05){
    vec2 delta=v-vec2(.054*sin(t),.029*cos(t*1.));
    float l=length(delta);
    vec2 n=delta/(l+.002);
    float ring=sin(53.*l-t*4.5)*exp(-5.3*l)*smoothstep(.0,.058,l);
    float wave=ring*(.85+.38*sin(t*2.));
    vec2 a=p+.07*n*wave+.016*sin(v*14.+t+i);
    float spec=sin(8.*a.x+3.*a.y+.5*t+wave);
    vec3 body=metal(a.x*1.38+wave*n.x*.38,a.y*1.75+wave*n.y*.84,t);
    body+=vec3(.39,.8,.71)*(.5+.48*cos(53.*l-t*4.5))*exp(-6.*l);
    body+=vec3(.85,1.,.96)*spot(spec,.093)*(.49+.46*cos(a.y*12.+t));
    body+=vec3(.46,.61,.62)*spot(d+.015,.012)*(.65+.4*spec);
    body+=vec3(.36,.55,.5)*spot(d+.003,.004);
    float edge=clamp(d/.032,0.,1.);
    vec3 bevel=metal(a.x+edge*.47,a.y-edge*.42,t)*(.42+.35*cos(edge*8.));
    bevel+=vec3(.18,.49,.45)*(spot(edge-.06,.1)+spot(edge-.94,.08));
    vec3 layer=mix(body,bevel,smoothstep(-.004,.003,d));
    layer*=1.-z*.116;
    layer+=vec3(.05,.26,.24)*spot(edge-.74,.26)*(.54+.35*spec);
    layer+=vec3(.79,.93,.91)*spot(p.x+.17-.3*sin(t),.013)*(.24+.7*edge);
    layer+=vec3(.69,.99,.97)*(spot(d,.0021)+spot(d-.031,.002))*max(.12,.47+spec*.52);
    col=mix(col,layer,1.-smoothstep(.031-aa,.031+aa,d));
  }
 }
 float vignette=smoothstep(.318+.126*tall,.409+.078*tall,uv.y);
 col=mix(base+light*vec3(.035,.115,.119),col,vignette);
 col=mix(col/(.94+.29*col),col*.88,1.-night);
 col+=vec3(.55,.95,.92)*tap*.45;
 float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
 gl_FragColor=vec4(col+(noise-.5)*.012,1.);
}`;
