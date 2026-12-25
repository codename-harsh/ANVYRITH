// Six flexible glass sheets in an oblique projection. The paper edges, bevels,
// water and reflections share the same moving light and pointer displacement.
export const liquidPages = `precision highp float;
uniform vec2 size,cursor;
uniform float time,scroll,night,section,still;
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
// A small distance field keeps the dial sharp despite its oblique projection.
float line(vec2 p, vec2 b){
 return length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.));
}
void main(){
 vec2 uv=gl_FragCoord.xy/size;uv.y=1.-uv.y;
 float tall=1.-smoothstep(.72,1.38,size.x/size.y);
 bool workspace=section>.5;
 bool shelf=section>1.5&&section<2.5;
 bool search=section>2.5&&section<3.5;
 bool clockFace=section>3.5;
 float narrow=1.-smoothstep(1.45,2.85,size.x/size.y);
 float t=time*(1.-still)+max(section-1.,0.)*1.7;
 // The stack opens in a travelling fan, then settles back into alignment.
 float opening=1.-smoothstep(.0,2.35,t);
 float fan=.5-.5*cos(t*.84);
 float focus=scroll*1.5;
 float tilt=.61+.21*sin(.5*t)+cursor.x*.23+focus*.65;
 float wobble=.035*sin(t*1.5);
 vec2 center=vec2(.49+.04*sin(t*.5)+.035*cursor.x,.642+.024*tall+wobble*.54-.12*scroll+.03*cursor.y);
 vec2 screen=vec2(1.,size.y/size.x);
 if(workspace){
   center=vec2(.746+.114*narrow+.018*sin(t*.94)+.026*cursor.x,
               .533+.114*narrow+wobble*.52-.12*scroll+.024*cursor.y);
 }
 vec2 q=(uv-center)*screen;
 float zoom=(0.84+.72*tall+.7*focus)*min(1.07,1.85*screen.y);
 if(workspace){
   zoom=min(.54+.33*narrow,1.92*screen.y)*(1.+scroll*.42);
   if(shelf)zoom*=.90;
   if(search||clockFace)zoom*=.89;
 }
 q/=zoom;
 vec2 press=(uv-touch.xy)*screen;
 float age=time-touch.z;
 float tap=step(.01,touch.z)*step(0.,age)*max(0.,1.-age*.76)*spot(length(press)-age*.52,.055);
 q+=.011*tap*press/(.001+length(press))*cos(length(press)*120.-age*63.);
 if(workspace&&uv.x<.34&&tap<.001){
   gl_FragColor=vec4(mix(vec3(.875,.95,.933),vec3(.031,.054,.069),night),1.);
   return;
 }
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
 if(workspace)slope=.282+.054*cos(t)+cursor.y*.05+.12*narrow+.06*scroll;
 if(shelf)tilt=-.85+.21*sin(.85*t)+.29*cursor.x+.54*scroll;
 if(search||clockFace)slope=.466+.056*sin(t*.92)+.12*narrow+.085*cursor.y;
 for(int j=0;j<6;j++){
  float i=float(j),z=5.-i;
  float bend=tilt+z*(.047+.061*sin(t*1.)+.13*scroll);
  vec2 v=q;
  if(!workspace){
    float rank=z*.2;
    float spread=.26*opening+.32*fan*fan;
    bend+=(rank-.5)*spread;
    v.x-=(rank-.5)*spread*.19;
    v.y+=.042*(.5-rank)*fan+.017*sin(t*2.-rank*3.4)*fan;
  }
  v.y-=z*(.022+.008*cos(t*1.5+i*.28)+scroll*.045);
  v.y-=.019*cos(8.*q.x+t*1.5+i*.35)+.014*sin(13.*q.x-t*1.);
  if(shelf){
    bend=tilt+z*(.32+.088*sin(t*.8));
    v.x+=(z-2.5)*(.056+.012*cos(t));
    v.y+=.018*cos(1.1*t+i);
  }
  if(search||clockFace){
    v.y=q.y-z*(.016+.004*sin(t+i*.25))+.01*cos(t*1.1+q.x*5.);
    if(search)v.x+=.024*sin(t*1.25+i*.84);
  }
  v.y/=slope+(workspace?0.:.17*tall);
  float c=cos(bend),s=sin(bend);
  vec2 p=mat2(c,s,-s,c)*v;
  vec2 b=abs(p)-vec2(.274,.20);
  float d=length(max(b,0.))+min(max(b.x,b.y),0.)-.061;
  if(search||clockFace){
    d=length(v)-.324+z*.011;
    if(search)d=abs(length(v)-(.304-z*.053))-.0135;
  }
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
    // A single travelling highlight crosses the staggered polished edges.
    float ray=p.x+.36*p.y+.48*cos(t*.97+z*.11);
    layer+=vec3(.36,.84,.83)*spot(ray,.052)*(.1+.9*spot(edge-.8,.21));
    if(clockFace&&j==5){
      float angle=atan(v.x,-v.y+.00001);
      float tick=spot(sin(30.*angle),.23)*spot(length(v)-.277,.012);
      float hour=spot(sin(6.*angle),.082)*spot(length(v)-.264,.025);
      vec2 hand=vec2(sin(.94*t),-cos(.94*t))*.238;
      float hands=min(line(v,hand),line(v,vec2(-.107,-.104)));
      float dial=max(spot(hands,.006),spot(length(v),.023));
      layer=mix(layer,layer*.43,smoothstep(.0,.12,-d));
      layer+=vec3(.8,1.,.95)*(tick*.83+hour+dial);
    }
    col=mix(col,layer,1.-smoothstep(.031-aa,.031+aa,d));
  }
 }
 float vignette=smoothstep(.318+.126*tall,.409+.078*tall,uv.y);
 if(workspace){
   vignette=smoothstep(.34+.11*narrow,.565+.155*narrow,uv.x)
            *smoothstep(.13+.17*narrow,.32+.11*narrow,uv.y);
   light*=smoothstep(.34,.75,uv.x);
 }
 col=mix(base+light*vec3(.035,.115,.119),col,vignette);
 col=mix(col/(.94+.29*col),col*.88,1.-night);
 if(workspace){
   col=mix(mix(vec3(.875,.95,.933),vec3(.031,.054,.069),night),col,smoothstep(.34,.54,uv.x));
   col+=vec3(.26,.47,.44)*tap;
 }else col+=vec3(.55,.95,.92)*tap*.45;
 if(still>.5){
   float glow=.5+.5*sin(time*.72+q.x*3.);
   col+=vignette*glow*vec3(.022,.076,.073)*(.4+.6*night);
 }
 float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
 gl_FragColor=vec4(col+(noise-.5)*.012,1.);
}`;
