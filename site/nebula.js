// The sky has no image assets, samplers or pre-rendered disc. A viewing ray passes
// through a stellar nursery, the mid-plane, then a separate layer of obscuring dust.
'use strict';
(() => {
  const space = `
    precision highp float;
    uniform vec4 view;     // CSS width, height, time (s), backing pixel ratio
    uniform vec4 centre;   // centre x/y, disc radius, orbit angle
    uniform vec4 camera;   // roll, elevation, horizontal and vertical look
    uniform vec4 pointer;  // cursor x/y, falloff radius, activity
    const float TAU = 6.28318530718;
    const float perspective = .32;
    mat2 rotate(float a) {float s=sin(a), c=cos(a); return mat2(c,s,-s,c);}
    float winding(float r) {return 3.16*log(1.+r*6.6)+.16*sin(r*10.);}
    float pattern(float r) {
      return centre.w+.18*sin(.26*view.z-4.8*r)+.08*sin(.46*view.z-10.*r);
    }
    vec2 swirl(vec2 d) {
      float f=max(0.,1.-length(d)/pointer.z);
      return (d*.65+vec2(-d.y,d.x)*1.16)*f*f*pointer.w;
    }
  `;
  const skyVertex = `
    attribute vec2 corner;
    void main(){ gl_Position=vec4(corner,0.,1.); }
  `;
  const skyFragment =
    space +
    `
    float hash(vec2 p){
      vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
      a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                 mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y)-.5;
    }
    float turbulent(vec2 p){
      mat2 octave=mat2(1.63,1.34,-1.34,1.63);
      float f=noise(p); p=octave*p+9.;
      f+=.63*noise(p); p=octave*p+9.;
      f+=.42*noise(p); p=octave*p+9.;
      f+=.26*noise(p); p=octave*p+9.;
      return f+.17*noise(p);
    }
    // Invert the same perspective projection used by the stars at each height.
    vec2 plane(vec2 q,float h,vec2 tilt){
      float y=(q.y*(1.-perspective*h*tilt.x)+h*tilt.y)/max(.04,tilt.x+q.y*tilt.y*perspective);
      return vec2(q.x*(1.-perspective*(y*tilt.y+h*tilt.x)),y);
    }
    vec2 flow(vec2 p,float r){
      return rotate(winding(r)-pattern(r))*p;
    }
    vec3 nebula(vec2 q,vec2 tilt) {
      vec2 p=plane(q,0.,tilt);
      float r=length(p);
      float t=view.z;
      // A thicker ellipsoidal nucleus, viewed through the dust on its near side.
      float radial=length(q*vec2(1.,1.52));
      vec3 bulge=vec3(1.,.44,.14)*(.8*exp(-11.*radial)+.23*exp(-4.2*radial));
      bulge+=vec3(1.,.74,.40)*1.73*exp(-30.*radial);
      bulge+=vec3(1.2,1.,.91)*2.4*exp(-78.*radial);
      if(r>1.4)return bulge;
      float edge=1.-smoothstep(.68,1.37,r);
      float density=edge*exp(-2.5*r);
      vec2 a=flow(p,r);
      // Turbulence in orbital coordinates shears as gas flows through the arms.
      vec2 fluid=rotate(-centre.w+.64*winding(r))*p;
      vec2 advected=rotate(.137*sin(.25*t-7.*r))*fluid;
      float cloud=turbulent(advected*vec2(14.,19.)+vec2(.026*t,2.2));
      float grain=turbulent(rotate(-centre.w)*p*49.+.013*t);
      float theta=atan(a.y,a.x+.000001);
      float phase=2.*theta+cloud*.85+.48*sin(theta+7.*r)+.45*noise(fluid*9.);
      float peak=.5+.5*cos(phase);
      float arms=pow(peak,4.);
      float threads=pow(.5+.5*cos(phase*3.5+1.7*grain+12.*r),4.);
      float light=density*(.093+arms*1.13+.22*threads)*exp(1.68*cloud+1.29*grain);
      vec3 tint=mix(vec3(1.24,.69,.37),vec3(.24,.62,1.39),smoothstep(.045,.36,r));
      vec3 disk=light*tint+vec3(.06,.16,.42)*density;
      // A diffuse off-plane veil with a different parallax and angular velocity.
      vec2 farGas=plane(q,-.05-.018*sin(5.*r+t*.13),tilt);
      vec2 fog=flow(farGas,length(farGas));
      float knots=turbulent(vec2(6.,17.)*fog+4.9+.019*t);
      disk+=vec3(.13,.18,.42)*density*exp(knots*1.94);
      float pink=smoothstep(.24,.66,noise(advected*38.+vec2(4.,7.))+.57*grain);
      disk+=vec3(1.35,.16,.48)*pink*light;
      vec2 nearGas=plane(q,.016+.013*sin(7.*r+.24*t),tilt);
      vec2 d=flow(nearGas,length(nearGas));
      vec2 streak=rotate(-centre.w+.39*winding(length(nearGas)))*nearGas;
      float lanes=turbulent(streak*vec2(18.,27.)+vec2(8.,t*.038))+.41*grain;
      float lane=.5+.5*cos(2.*atan(d.y,d.x+.000001)-.86+1.56*lanes);
      float dust=edge*max(0.,.87*pow(lane,3.)+1.77*lanes-.15);
      vec3 extinction=exp(-vec3(1.06,1.36,1.82)*dust);
      disk*=extinction;
      bulge*=mix(vec3(1.),extinction,.82*smoothstep(-.025,.055,q.y));
      return bulge+disk;
    }
    void main(){
      vec2 pixel=vec2(gl_FragCoord.x,view.y*view.w-gl_FragCoord.y)/view.w;
      vec2 d=pixel-pointer.xy;
      vec2 q=rotate(-camera.x)*(pixel-centre.xy-.38*swirl(d))/centre.z;
      vec2 tilt=vec2(sin(camera.y),cos(camera.y));
      vec3 emission=nebula(q,tilt);
      vec2 uv=pixel/view.xy;
      float lens=exp(-dot(d,d)/(pointer.z*pointer.z)*1.8)*pointer.w;
      vec3 sky=vec3(.009,.018,.047)+vec3(.017,.048,.11)*exp(-1.84*dot(q,q));
      sky+=vec3(.03,.011,.052)*smoothstep(.05,.45,uv.y)*uv.x;
      vec3 color=sky + 1.-exp(-emission);
      color+=vec3(.036,.104,.22)*lens;
      color+=(hash(gl_FragCoord.xy)-.5)*.012;
      gl_FragColor=vec4(color,1.);
    }
  `;
  const starVertex =
    space +
    `
    // orbit=(distance, initial angle, height, angular speed);
    // light=(luminosity, temperature, phase, population).
    attribute vec4 orbit, light;
    varying vec3 radiance;
    varying float focus;
    void main(){
      float t=view.z;
      float r=orbit.x, phase=light.z, kind=light.w;
      vec2 pixel;
      float z,amplitude,diameter;
      if(kind<2.5){
        float a=orbit.y+centre.w+t*orbit.w;
        float h=orbit.z+.005*r*sin(2.*a+phase+.36*t);
        vec2 xy=r*vec2(cos(a),sin(a));
        float s=sin(camera.y),c=cos(camera.y);
        z=xy.y*c+h*s;
        float zoom=1./(1.-perspective*z);
        pixel=centre.xy+centre.z*zoom*(rotate(camera.x)*vec2(xy.x,xy.y*s-h*c));
        // Stars orbit through a slower pattern of star formation. Individual
        // orbits never wind the entire spiral into a featureless ring.
        float birth=.5+.5*cos(2.*(a+winding(r)-pattern(r))+.15*sin(phase));
        float density=kind<.5 ? .22+1.6*birth*birth*birth : (kind<1.5?.63:1.);
        amplitude=density*zoom*zoom*(1.-smoothstep(.62,1.25,r));
        diameter=(1.28+light.x*2.55)*zoom;
        focus=0.;
      }else{
        // Field stars are distributed in depth. Nearby ones cross the view
        // faster, go out of focus, and are displaced farther by the cursor.
        z=orbit.z;
        float distance=z*z;
        vec2 extent=view.xy+vec2(170.);
        vec2 drift=distance*(vec2(11.*t+109.*sin(centre.w),5.*sin(phase+.31*t))-
                    camera.zw*vec2(128.,87.));
        pixel=mod(orbit.xy*extent+drift,extent)-85.;
        focus=smoothstep(.86,1.,z);
        diameter=(1.51+5.*light.x)*(1.+.7*distance)+18.*focus;
        amplitude=(.76+distance*.46)*(1.-.82*focus);
      }
      vec2 delta=pixel-pointer.xy;
      float close=max(0.,1.-length(delta)/pointer.z)*pointer.w;
      pixel+=swirl(delta)*(.62+.58*z);
      vec3 rgb=mix(vec3(.40,.66,1.),vec3(.9,.97,1.),smoothstep(.17,.68,light.y));
      rgb=mix(rgb,vec3(1.,.62,.35),smoothstep(.70,.97,light.y));
      float pulse=.83+.17*sin(phase+t*(.82+light.y));
      radiance=rgb*amplitude*(.115+light.x*.98)*pulse*(1.+2.8*close);
      gl_Position=vec4((pixel/view.xy*2.-1.)*vec2(1,-1),0.,1.);
      gl_PointSize=max(1.,diameter*(1.+close*.68)*view.w);
    }
  `;
  const starFragment = `
    precision mediump float;
    varying vec3 radiance;
    varying float focus;
    void main(){
      vec2 d=gl_PointCoord*2.-1.;
      float r2=dot(d,d);
      float core=exp(-r2*12.)+.14*exp(-r2*3.8);
      float light=mix(core,.39*exp(-r2*3.2),focus)*(1.-smoothstep(.6,1.,r2));
      gl_FragColor=vec4(radiance*light,1.);
    }
  `;
  window.galaxyShaders = { skyVertex, skyFragment, starVertex, starFragment };
})();
