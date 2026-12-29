import * as T from 'three'
import { lamplight } from './lamps'
import { mobile } from './display'
import { noise, random } from './maths'

// Dusk on the Coast Mountains. The relief and its alpha mask share one projection.
const eveningPalette = [
  0x171e48, 0x825e9a, 0xff975c, 0xff9054, 0xf5a0a1, 0x232643, 0x647aac, 0xffc098, 0x8886ae, 0x0e172c,
  0x464263,
]
const hex = (c: number) => new T.Vector3((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)
const declarations = /* glsl */ `
uniform vec3 pal[11];
uniform vec3 sun;
uniform vec3 orb;
uniform vec3 skier;
uniform float time;
const float evening = 1.;
uniform float climate;
uniform float mist;
uniform sampler2D grain;
float sat(float x){return clamp(x,0.,1.);}
float n(vec2 p){return texture2D(grain,p).r;}
float sunGlow(vec3 ray){return max(0.,dot(ray,orb));}
float dither(){
  return (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.014;
}
vec3 fogged(vec3 col,vec3 wp){
  vec3 v=wp-cameraPosition;
  float len=length(v);
  vec3 r=v/max(.01,len);
  float lower=smoothstep(2260.,2780.,-cameraPosition.z);
  float veil=(1.-exp(-len*mist*(1.-.32*lower)))*(1.-.46*smoothstep(-.04,.34,r.y));
  #ifdef FIR
    // Keep local needles and snow true to their paint. Let only the
    // distant canopy recede into the haze.
    veil *= smoothstep(52.,215.,len);
  #endif
  // Open the view onto the village while keeping cold air between the
  // two wooded spurs and warmer light on the sun-facing slope.
  float spur=smoothstep(3720.,3870.,-wp.z);
  veil*=1.-.155*lower*(1.-spur);
  float valley=(1.-smoothstep(-.295,-.09,r.y))*.33;
  float aureole=pow(sunGlow(r),7.);
  vec3 haze=mix(pal[8],pal[2],.12+aureole*(.55-.21*lower));
  vec3 twilight=mix(vec3(.265,.32,.52),vec3(.82,.50,.49),.19+.53*aureole);
  haze=mix(haze,twilight,evening);
  col=mix(col,haze,sat(veil*(1.+valley)));
  #ifdef FIR
    return col;
  #else
    return col+pow(sunGlow(r),14.)*mix(vec3(.12,.072,.033),vec3(.16,.058,.021),evening)*smoothstep(0.,96.,len);
  #endif
}
`

// Periodic value noise and independent grain in one texture. Mip levels
// band-limit both cloud detail and snow crystals when moving quickly.
function noiseTexture() {
  const size = mobile ? 256 : 512,
    data = new Uint8Array(size * size * 4),
    rand = random(67)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      let v = 0
      for (let b = 8; b <= size; b *= 2) {
        const u = x / size,
          w = y / size
        v +=
          (noise(u * b, w * b) * (1 - u) * (1 - w) +
            noise((u - 1) * b, w * b) * u * (1 - w) +
            noise(u * b, (w - 1) * b) * (1 - u) * w +
            noise((u - 1) * b, (w - 1) * b) * u * w) *
          Math.pow(8 / b, 0.69)
      }
      data[i] = Math.min(255, Math.max(0, 128 + v * 101))
      data[i + 1] = rand() * 256
      data[i + 2] = rand() * 256
      data[i + 3] = 255
    }
  const tex = new T.DataTexture(data, size, size)
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.needsUpdate = true
  return tex
}

// Bake a periodic slope field once. Filtering the height before taking its
// gradient keeps wind lips rounded, and mips keep the snow still at speed.
function powderTexture(grain: T.DataTexture) {
  const n = grain.image.width,
    source = grain.image.data!
  const wrap = n - 1
  const count = n * n
  const pack = new Uint8Array(count * 4)
  const height = new Float32Array(count),
    blur = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const h = source[4 * i] / 255
    height[i] = h + 0.47 * Math.sin(h * 6.28 + 2) * 0.19
  }
  for (let pass = 0; pass < 12; pass++) {
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x
        blur[i] =
          (height[y * n + ((x - 1) & wrap)] + 2 * height[i] + height[y * n + ((x + 1) & wrap)]) * 0.25
      }
    for (let i = 0; i < count; i++)
      height[i] = (blur[(i - n + count) % count] + 2 * blur[i] + blur[(i + n) % count]) * 0.25
  }
  const encode = (s: number) => Math.max(0, Math.min(255, 128 + 128 * s))
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const at = (dx: number, dy: number) => height[((y + dy) & wrap) * n + ((x + dx) & wrap)]
      const dx = (at(-2, 0) - at(2, 0)) * 5 + (at(-7, 0) - at(7, 0)) * 1.8
      const dz = (at(0, -2) - at(0, 2)) * 5 + (at(0, -7) - at(0, 7)) * 1.8
      pack[4 * i] = encode(dx)
      pack[4 * i + 1] = encode(dz)
      pack[4 * i + 2] = encode(2 * height[i] - 1)
      pack[4 * i + 3] = source[4 * i + 1]
    }
  const tex = new T.DataTexture(pack, n, n)
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.needsUpdate = true
  return tex
}

const skyShader = /* glsl */ `
uniform sampler2D range;
uniform float yaw;
varying vec3 ray;
void main() {
  vec3 r=normalize(ray);
  float a=atan(r.x,-r.z);
  float h=r.y/max(.001,length(r.xz));
  float sg=sunGlow(r);
  float halo=pow(sg,8.);
  float alt=max(0.,r.y);
  vec3 sky;
  // A thin high cloud deck and wind sheared ice at the horizon.
  vec2 p=r.xz/(alt+.095)*vec2(.19,.37);
  p.x+=time*.00065;
  float cloud=n(p)*.69+n(p*2.12+vec2(.31,.0))*.29+n(p*6.4)*.12;
  cloud=smoothstep(.565,.85,cloud)*smoothstep(.08,.31,alt)*.64;
  float streaks=n(vec2(a*.41-time*.00046,h*2.5))*.67+n(vec2(a*.73,h*5.))*.33;
  cloud+=smoothstep(.65,.92,streaks)*.54*(1.-smoothstep(.16,.39,alt));
  // Last light collects along the undersides of sheared clouds. The
  // opposite horizon holds a narrow dusty rose belt above the earth shadow.
  {
    vec3 west=mix(vec3(.98,.47,.31),vec3(1.,.79,.47),halo);
    vec3 east=mix(vec3(.39,.43,.66),vec3(.87,.48,.62),smoothstep(.025,.14,alt));
    vec3 fire=mix(east,west,sqrt(halo));
    vec3 dusk=mix(fire,vec3(.43,.39,.64),smoothstep(.119,.351,alt));
    dusk=mix(dusk,vec3(.063,.112,.254),smoothstep(.27,.676,alt));
    float curl=n(vec2(a*.22+time*.00022,h*2.72));
    float smear=n(vec2(a*.31,h*3.95+curl*.11))*.57+n(vec2(a*.83,h*8.4))*.24+curl*.19;
    float band=smoothstep(.45,.79,smear)*smoothstep(.054,.19,alt)*(1.-smoothstep(.32,.59,alt));
    vec3 ember=mix(vec3(.84,.46,.59),vec3(1.,.72,.55),halo);
    dusk=mix(dusk,ember,band*.71);
    dusk=mix(dusk,mix(ember,vec3(.26,.26,.46),smoothstep(.17,.53,alt)),cloud*.74);
    float star=texture2D(grain,r.xz/max(.2,r.y+.9)*.69).g;
    dusk+=vec3(.71,.82,1.)*smoothstep(.978,.999,star)*smoothstep(.32,.68,alt)*.64;
    sky=dusk;
  }
  float dist=length(r-orb);
  vec3 sunlight=mix(pal[3],vec3(1.,.96,.86),.5);
  sky+=sunlight*(.17*exp(-dist*5.)+.32*exp(-dist*21.));
  sky=mix(sky,mix(vec3(1.,1.,.99),vec3(1.,.993,.82),evening),1.-smoothstep(.021,.023,dist));
  // The relief texture encodes illumination, snow and aerial perspective.
  // Drop through the valley, shifting the skyline relative to the near spurs.
  float eye=-cameraPosition.y/14600.;
  vec2 uv=vec2((a-yaw)/6.2831853+.5,(h+.24-eye)/.6);
  vec4 relief=texture2D(range,vec2(uv.x,clamp(uv.y,.001,.999)));
  vec3 alps=relief.rgb;
  float sunAmount=smoothstep(.115,.73,alps.r);
  float bank=n(vec2(a*.45+.4+time*.00021,h*2.3))*.13;
  float valley=1.-smoothstep(-.22,.023+bank,h-eye);
  vec3 shadowRange=mix(vec3(.103,.119,.222), vec3(.413,.458,.675),alps.g);
  float crown=smoothstep(.045,.245,h-eye+.045*alps.r);
  vec3 alpenglow=mix(vec3(.49,.32,.46),vec3(1.,.65,.55),alps.g);
  vec3 lastLight=mix(shadowRange,alpenglow,sunAmount*(.24+.76*crown));
  vec3 lilac=mix(vec3(.25,.285,.47),vec3(.67,.425,.52),.2+.72*halo);
  lastLight=mix(lastLight,lilac,sat(alps.b+.36*valley));
  vec3 ridge=lastLight;
  vec3 air=lilac;
  ridge+=pal[3]*(.095*halo+.175*exp(-dist*7.));
  float mask=relief.a*(1.-step(.999,uv.y));
  vec3 col=mix(sky,ridge,mask);
  col=mix(col,air,(1.-smoothstep(-.27,-.145,h-eye))*.99);
  // Slender clouds collecting in the lower saddles.
  float wisp=n(vec2(a*.33-time*.00042,(h-eye)*2.75))*.72+n(vec2(a*.9,(h-eye)*6.2))*.28;
  col=mix(col,pal[4],.5*smoothstep(.58,.81,wisp)*(1.-smoothstep(.01,.144,abs(h-eye-.005))));
  col+=evening*vec3(1.,.42,.15)*(.215*exp(-dist*5.)+.38*exp(-dist*26.));
  gl_FragColor=vec4(col+dither(),1.);
}
`

const vertex = /* glsl */ `
#include <batching_pars_vertex>
attribute vec3 tint;
#ifdef CROWD
  attribute vec4 wool;
  attribute vec3 equipment;
#endif
#ifdef LOCAL
attribute float presence;
#endif
#if defined(LOCAL) || defined(CROWD)
varying float weight;
#endif
varying vec3 vColor,wp,wn;
varying vec3 shadow;
uniform mat4 lightSpace;
void main(){
  vec4 local=vec4(position,1.);
  vec3 n=normal;
  #include <batching_vertex>
  #ifdef USE_BATCHING
    local=batchingMatrix*local;
    n=mat3(batchingMatrix)*n;
  #endif
  #ifdef USE_INSTANCING
    local=instanceMatrix*local;
    n=mat3(instanceMatrix)*n;
  #endif
  vec4 world=modelMatrix*local;
  wp=world.xyz;
  wn=normalize(mat3(modelMatrix)*n);
  vColor=tint;
  #if defined(CROWD) && defined(USE_INSTANCING_COLOR)
    if(tint.r<0.) vColor=instanceColor;
    else if(tint.g<0.) vColor=wool.rgb;
    else if(tint.b<0.) vColor=equipment;
    weight=wool.a;
  #endif
  #if defined(LOCAL) && defined(USE_INSTANCING_COLOR)
    weight=presence;
    if(tint.r>.78 && tint.g<.49) vColor=tint.r*instanceColor;
    if(tint.r>.92 && tint.g>.65 && tint.g<.84) vColor=mix(tint,instanceColor.brg,.62);
  #endif
  shadow=(lightSpace*world).xyz*.5+.5;
  // Match Three's projection order for close-set lettering and signs.
  // Projecting whole world coordinates first loses depth precision downhill.
  gl_Position=projectionMatrix*(modelViewMatrix*local);
}
`
const surface = /* glsl */ `
varying vec3 vColor,wp,wn,shadow;
uniform highp sampler2DShadow lightDepth;
uniform float texel, seated;
#ifdef CABIN
 uniform sampler2D range;
#endif
uniform sampler2D lanterns;
float lantern(vec3 p) {
  vec2 plaza=p.xz+vec2(0.,3382.);
  if(max(abs(plaza.x),abs(plaza.y))<63.){
    return texture2D(lanterns,plaza/128.+.5).r*(1.-smoothstep(1.,6.,p.y+1176.));
  }
  if(p.z< -1843. && p.z> -1893.){
    float along=p.z+1868.;
    float across=p.x+36.+along*.19;
    return (.26+.38*exp(-.19*pow(abs(abs(across)-11.),2.)))*(1.-smoothstep(17.,23.,abs(along)))*(1.-smoothstep(14.,20.,abs(across)));
  }
  vec2 at=p.z>-460.?vec2(-9.,-2.):p.z>-1700.?vec2(-60.,-952.):vec2(75.,-2542.);
  vec2 d=p.xz-at;
  return .72*exp(-dot(d,d)*.023);
}
#if defined(LOCAL) || defined(CROWD)
varying float weight;
#endif
#ifdef PROP
uniform float coverage;
#endif
#ifdef GROUND
uniform sampler2D powder;
#endif
float visibility(){
  float b=max(abs(shadow.x-.5),abs(shadow.y-.5));
  if(b>=.499) return 1.;
  vec3 c=shadow;
  c.z-=.000265;
  vec2 d=vec2(texel*.74,texel*.24);
  float sunlit=.25*(texture(lightDepth,c+vec3(d,0.))+texture(lightDepth,c-vec3(d,0.))+
    texture(lightDepth,c+vec3(-d.y,d.x,0.))+texture(lightDepth,c+vec3(d.y,-d.x,0.)));
  return mix(sunlit,1.,smoothstep(.38,.498,b));
}
void main() {
  #ifdef PROP
    if(coverage<1. && coverage<dither()/.014+.501) discard;
  #endif
  #if defined(LOCAL) || defined(CROWD)
    if(weight<1. && weight<dither()/.014+.501) discard;
  #endif
  #if (defined(PROP) && !defined(CROWD)) || defined(FIR) || defined(LOCAL) || defined(METAL)
    // Pull nearby occluders out of the sight line without moving the camera.
    vec3 axis=skier+vec3(0.,.92,0.)-cameraPosition;
    vec3 offset=wp-cameraPosition;
    float u=dot(axis,offset)/dot(axis,axis);
    if(u<1.04 && skier.y > -2200.){
      float radius=length(offset-axis*sat(u));
      float nearTown=smoothstep(3310.,3355.,-skier.z);
      float shrink=1.-.36*nearTown;
      float fade=smoothstep(1.11*shrink,2.18*shrink,radius)+smoothstep(.81+.113*nearTown,.971+.027*nearTown,u);
      if(nearTown>.01){
        // Furniture and people can come close without intersecting the lens.
        float gap=length(axis-offset);
        fade+=nearTown*(1.-smoothstep(.216+1.29*seated,.433+1.57*seated,gap));
        fade+=nearTown*(1.-smoothstep(.13,.495,wp.y-skier.y));
      }
      fade*=smoothstep(.54,1.61,length(offset));
      if(fade<1. && fade<dither()/.014+.501) discard;
    }
  #endif
  vec3 normal=normalize(wn);
  vec3 view=normalize(cameraPosition-wp);
  float light=dot(sun,normal);
  float up=normal.y;
  float facing=sat(light);
  #ifndef FIR
    float l=visibility();
  #endif
  vec3 col;
  #ifdef GROUND
    float dist=distance(cameraPosition,wp);
    vec2 p=wp.xz;
    // Three wind directions. Everything is anchored to the snowfield,
    // so foot-sized pockets, fine crumbs and wind slabs survive a turn.
    vec2 wind=mat2(.865,.502,-.502,.865)*p;
    vec4 bank=texture2D(powder,wind*vec2(.011,.024));
    vec2 warp=(bank.rg-.5)*.017;
    vec4 roll=texture2D(powder,p*vec2(.048,.081)+warp);
    vec4 crust=texture2D(powder,wind*vec2(.37,.284)+warp*.6);
    vec4 grit=texture2D(grain,p*.175);
    float drift=bank.b;
    float broad=n(p*.0064);
    float cloudShade=n(p*.0017+vec2(.4,time*.00044));
    float wave=.42*(roll.b-.5)+.34*(broad-.5)+.49*(drift-.5);
    float lane=smoothstep(7.,40.,-wp.z)*(1.-smoothstep(3210.,3290.,-wp.z));
    float edge=vColor.g+1.67*(drift-.5)+.46*(roll.b-.5);
    float verge=smoothstep(-3.4,3.5,edge)*lane;
    float depth=mix(.31,.74,lane)+.52*verge+.2*(broad-.5);
    vec2 slopes=mat2(.865,-.502,.502,.865)*((bank.rg-.5)*vec2(.68,1.19)+(crust.rg-.5)*.249);
    slopes+=(roll.rg-.5)*.57;
    vec3 N=normalize(normal+vec3(slopes.x,0.,slopes.y)*(.355+.48*depth));
    float diffuse=dot(N,sun);
    float glancing=pow(max(0.,dot(reflect(-sun,N),view)),12.);
    float scatter=pow(sunGlow(-view),5.);
    float amount=smoothstep(-.22,.79,light+.16*wave);
    float clouds=smoothstep(.09,.67,cloudShade)*.38+.62;
    float direct=(.16+.84*amount)*l*clouds;
    vec3 snow=mix(pal[6],pal[7],direct);
    // Ice between air pockets takes a cool tint, including in cast shade.
    float relief=diffuse-light;
    float fleck=(grit.g-.5)*.113+(grit.b-.5)*.057+(crust.a-.5)*.053;
    float dust=wave*.111+.059*(crust.b-.5)+fleck*.79;
    float shade=relief*(.129+.26*direct)+dust*(.46+.61*depth);
    snow+=mix(mix(vec3(1.32,.907,.51),vec3(1.1,.9,.47),evening),pal[7],smoothstep(-.12,.055,shade))*shade;
    snow+=vec3(.007,.014,.019)*(1.-evening*.56);
    snow+=glancing*(.08+.044*scatter)*l*pal[3];
    float sparkle=smoothstep(.824,.96,grit.g)*smoothstep(.61,.89,grit.b);
    snow+=sparkle*(.27+.4*glancing)*l*(1.-smoothstep(5.,17.,dist));
    // Deepening powder at the foot of trees and a contact shadow at the skis.
    vec2 foot=(wp.xz-skier.xz)*vec2(2.2,1.3);
    float ao=exp(-dot(foot,foot)*1.36)*.29*sat(1.-abs(wp.y-skier.y)*1.8);
    snow*=1.-ao-.24*vColor.x;
    // Distant timberline and overlapping ridges beyond the live tree window.
    float remote=smoothstep(375.,690.,dist);
    float needles=texture2D(grain,p*vec2(.00058,.00051)).b;
    float spruce=smoothstep(.34,.72,n(p*.0047)+needles*.36+.085*wave);
    float conifer=(.42+.58*spruce)*(.69+.31*needles);
    float valley=smoothstep(3435.,3590.,-wp.z);
    conifer=mix(conifer,.42+.28*spruce+.34*needles+.23*wave,valley);
    float cover=(1.-smoothstep(170.,330.,wp.y-skier.y-.35*wave))*remote;
    if(skier.y < -2200.)cover=remote*(1.-smoothstep(180.,340.,wp.y-cameraPosition.y));
    vec3 darkRidge=mix(pal[5],pal[9],max(.46*valley,smoothstep(.21,.56,light)));
    snow=mix(snow,darkRidge,.91*cover*conifer);
    // Loose snow spills over each side of the cut. Older turns have
    // almost filled in. Only broken lips and blue troughs remain.
    snow-=verge*vec3(.152,.105,.055);
    float banked=1.-smoothstep(.24,2.9,abs(edge+1.34));
    snow+=lane*banked*(.063-.2*smoothstep(-2.,.8,edge))*vec3(1.,.78,.58);
    if(dist<85. && lane>0.){
      float s=wp.z;
      float lateral=vColor.b+.06*(crust.b-.5)+.18*(roll.b-.5);
      float r1=abs(lateral-5.6-4.25*sin(s*.084)-3.86*sin(s*.038));
      float r2=abs(lateral+4.9-5.4*sin(s*.105+1.18)+3.2*cos(s*.036));
      float r3=abs(lateral+12.6-4.6*sin(.071*s-.9)-1.7*cos(s*.089));
      float groove=min(abs(r1-.19),min(abs(r2-.215),abs(r3-.17)));
      float fade=(1.-smoothstep(8.,75.,dist))*lane*(1.-verge);
      float deep=1.-smoothstep(.025,.16+dist*.0016,groove);
      float ridge=1.-smoothstep(0.,.123+dist*.001,abs(groove-.162));
      float exposed=smoothstep(.16,.81,.51*drift+.32*crust.b+.17*roll.b);
      snow+=fade*exposed*(ridge*pal[7]*.097-deep*vec3(.238,.194,.138));
    }
    // Cool illumination around the sculpture and a soft contact shadow.
    vec2 delta=abs(p-vec2(-23.,-3346.));
    vec2 base=max(vec2(0.),delta-vec2(3.93,.41));
    snow*=1.-.37*exp(-2.2*dot(base,base));
    snow+=vec3(.13,.182,.171)*evening*exp(-.093*dot(base,base));
    float stone=smoothstep(.39,.745,1.-up+wave*.45);
    col=mix(snow,mix(pal[5],pal[8],facing*.62),stone);
  #else
    float rim=pow(1.-abs(dot(normal,view)),3.)*smoothstep(-.16,.52,light);
    vec3 bounce=mix(pal[6]*.56,vec3(.88,.92,1.),up*.48+.5);
    vec3 key=vec3(1.,.86,.64)*(.72*facing+.25*smoothstep(-.2,.6,light));
    #ifdef FIR
      // The shadow camera follows the skier. Use fixed canopy occlusion
      // here so crossing that camera's boundary cannot recolour a branch.
      float f=.17+.71*smoothstep(-.22,.85,light);
      vec3 branch=mix(pal[9],pal[10],sat(.23+up*.33+f*.67));
      vec3 snow=mix(pal[6],pal[7],f);
      vec2 branchUV=wp.xz+wp.y*vec2(-.57,.836);
      vec3 ice=texture2D(grain,branchUV*.21).rgb;
      float clump=.62*ice.r+.38*n(branchUV*.078);
      float load=smoothstep(.235,.89,vColor.r+(.49-clump)*.638+(ice.r-.5)*.084);
      float frost=(clump-.43)*.35+(ice.g-.5)*.08;
      col=mix(branch*(1.+frost),snow*(1.+frost*.52),load)*vColor.g;
      col*=mix(vec3(1.),vec3(.77,.81,.94),evening);
    #else
      col=vColor*(bounce+key*l)+(.14*rim*l)*pal[3];
      vec3 blue=mix(vec3(.19,.215,.37),vec3(.49,.518,.73),sat(.5+.5*up));
      vec3 gold=vec3(.902,.43,.231)*(.82*facing+.14)*l;
      col=mix(col,vColor*(blue+gold)+rim*l*vec3(.28,.129,.067),evening);
      // Overbright paint denotes windows and bulbs in the lodge meshes.
      float emission=smoothstep(1.35,2.12,vColor.r);
      vec3 lamp=mix(vec3(1.,.615,.29),vec3(1.,.876,.57),sat((vColor.r-2.2)+up*.4));
      #ifdef PROP
        // Soft light through panes of old glass. Keep the bulbs themselves
        // bright, with a cooler reflection along a grazing sight line.
        if(vColor.r>2.21 && vColor.r<2.4){
          vec2 windowUV=vec2(wp.x*.31+wp.z*.27,wp.y);
          float curtains=n(windowUV*vec2(.105,.008));
          float haze=n(windowUV*.036);
          float falloff=.46*curtains+.46*haze+.08*view.y;
          lamp=mix(vec3(.757,.298,.14),vec3(1.15,.831,.477),smoothstep(.07,.83,falloff));
          lamp+=vec3(.09,.129,.217)*pow(1.-abs(dot(normal,view)),2.);
        }
      #endif
      col=mix(col,lamp,emission);
      #ifdef CABIN
        vec3 reflectRay=reflect(-view,normal);
        float glare=pow(sat(dot(reflectRay,sun)),65.);
        float edge=pow(1.-sat(dot(view,normal)),3.);
        if(vColor.x<0.){
          // The panorama used for the sky also wraps around the curved glass.
          float azimuth=atan(reflectRay.x,-reflectRay.z);
          float h=reflectRay.y/max(.01,length(reflectRay.xz));
          vec4 m=texture2D(range,vec2(azimuth/6.2831853+.5,clamp((h+.24+cameraPosition.y/14600.)/.6,.002,.998)));
          vec3 ridge=mix(pal[5],pal[7],.12+.74*m.g*m.r);
          vec3 horizon=mix(pal[2],pal[1],smoothstep(-.035,.38,h));
          vec3 outside=mix(horizon,ridge,m.a);
          outside=mix(outside,pal[6]*.64,smoothstep(.08,.47,-h));
          float strength=.25+.39*edge+.32*smoothstep(-.06,.26,h);
          col=mix(vec3(.043,.118,.162),outside*vec3(.77,.9,.99),strength);
          col+=pal[3]*glare*.6;
        } else {
          col+=pal[3]*glare*l*.49+vec3(.09,.103,.127)*edge;
          col+=vColor*vec3(.18,.14,.11);
        }
      #endif
      #ifdef METAL
        float skyLight=smoothstep(-.73,.62,up);
        float rimLight=pow(1.-abs(dot(normal,view)),3.);
        vec3 enamel=vColor*(.635+.428*skyLight+.43*l*facing);
        enamel+=vec3(.052,.199,.155)*rimLight+.185*l*pow(max(0.,dot(reflect(-sun,normal),view)),34.);
        vec3 teal=vec3(.039,.679,.527)*(.774+.32*skyLight+.147*rimLight);
        col=mix(enamel,teal,evening);
      #endif
      #ifdef PROP
        if(vColor.b<0.){
          vec2 uv=vec2(dot(wp.xz,vec2(.73,.89))+.064*wp.y,wp.y+wp.x*.36-wp.z*.11);
          float outcrop=n(uv*vec2(.022,.046));
          float grit=n(uv*.18);
          float seams=n(uv*vec2(.047,.26)+.085*outcrop);
          vec3 stone=abs(vColor)*mix(bounce+key*l,blue+gold,evening);
          float cracks=smoothstep(.13,.47,seams)*.34+.83*grit+.36*outcrop;
          float ledges=smoothstep(.68,.95,up+.53*seams+outcrop*.61+grit*.33-.18);
          col=mix(stone*cracks,mix(pal[6],pal[7],.29+.68*l*facing),ledges*.93);
        }
        // Close-range timber grain on benches, beams and cedar carving.
        if((wp.z< -3360. || wp.z> -32. || abs(wp.z+956.)<10. || abs(wp.z+2548.)<14.) && vColor.r>vColor.b*1.36 && vColor.r<.82 && vColor.r>vColor.g*1.16 && vColor.g>vColor.b){
          vec2 uv=vec2(wp.x+wp.z*.63,wp.y+.047*wp.x+.022*wp.z);
          float bed=texture2D(grain,uv*vec2(.002,.041)).x;
          float detail=texture2D(grain,uv*vec2(.014,.16)+.002*bed).b;
          col*=.86+.17*bed+.11*detail;
        }
        vec3 base=wp-skier;
        float contact=exp(-dot(base.xz,base.xz)*4.75)*(1.-smoothstep(.02,.24,abs(base.y)));
        col*=1.-.48*contact;
      #endif
      #ifdef RIDER
        col+=vColor*(.21+.125*evening) + (.21*rim*l)*pal[3];
      #endif
    #endif
  #endif
  #if !defined(FIR) && !defined(METAL)
    if(wp.z< -3380. && wp.z> -3396. && wp.x<.5 && wp.x> -13.){
      vec3 fire=vec3(-6.27,-1175.07,-3388.6)-wp;
      float hot=.96+.065*sin(time*7.9)+.042*sin(time*13.21+.51)+.03*sin(time*18.84);
      float heat=exp(-.27*dot(fire,fire))*(.38+.62*sat(dot(normal,normalize(fire))));
      col+=vec3(1.,.398,.119)*hot*heat*(.44+evening*.66);
    }
    if(evening>.0) col+=vec3(.595,.318,.103)*evening*lantern(wp)*(.53+.37*up);
  #endif
  float opacity=1.;
  #ifdef GLAZING
    opacity=.455+.50*pow(1.-sat(dot(view,normal)),2.);
  #endif
  gl_FragColor=vec4(fogged(col,wp)+dither(),opacity);
}
`

export class Light {
  private size = mobile ? 1024 : 2048
  private target = new T.WebGLRenderTarget(this.size, this.size)
  private camera = new T.OrthographicCamera(-59, 59, 59, -59, 0.5, 280)
  private depth = new T.MeshDepthMaterial()
  private sun = new T.Vector3(0.54, 0.195, -0.83).normalize()
  private mat = new T.Matrix4()
  private focus = new T.Vector3()
  readonly grain = noiseTexture()
  readonly lanterns = lamplight()
  private uniforms = {
    evening: { value: 1 },
    pal: { value: eveningPalette.map(hex) },
    sun: { value: this.sun },
    time: { value: 0 },
    orb: { value: new T.Vector3(0.105, 0.165, -1).normalize() },
    climate: { value: 0 },
    mist: { value: 0.00236 },
    yaw: { value: 0 },
    skier: { value: new T.Vector3() },
    grain: { value: this.grain },
    lanterns: { value: this.lanterns },
    powder: { value: powderTexture(this.grain) },
    lightSpace: { value: this.mat },
    lightDepth: { value: new T.DepthTexture(this.size, this.size) },
    seated: { value: 0 },
    coverage: { value: 1 },
    texel: { value: 1 / this.size },
  }
  sky: T.Mesh
  ground = this.shader('GROUND')
  tree = this.shader('FIR')
  prop = this.shader('PROP')
  crowd = this.shader('PROP')
  rider = this.shader('RIDER')
  local = this.shader('LOCAL')
  metal = this.shader('METAL')
  cabin = this.shader('CABIN')
  glass = this.shader('CABIN')

  constructor(range: T.Texture) {
    this.crowd.defines.CROWD = 1
    this.depth.colorWrite = false
    range.wrapS = T.RepeatWrapping
    for (const mat of [this.cabin, this.glass]) mat.uniforms = { ...this.uniforms, range: { value: range } }
    this.glass.defines.GLAZING = 1
    this.glass.transparent = true
    this.glass.depthWrite = false
    const depth = this.uniforms.lightDepth.value
    depth.compareFunction = T.LessEqualCompare
    depth.minFilter = depth.magFilter = T.LinearFilter
    this.target.depthTexture = depth
    this.camera.layers.set(1)
    const mat = new T.ShaderMaterial({
      uniforms: { ...this.uniforms, range: { value: range } },
      vertexShader: `varying vec3 ray;
        void main(){
          ray=position;
          gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
          gl_Position.z=gl_Position.w;
        }`,
      fragmentShader: declarations + skyShader,
      depthWrite: false,
      side: T.BackSide,
    })
    this.sky = new T.Mesh(new T.BoxGeometry(2, 2, 2), mat)
    this.sky.frustumCulled = false
    this.sky.renderOrder = 20
  }
  fadingProp(coverage: T.IUniform<number>) {
    const material = this.shader('PROP')
    material.uniforms = { ...this.uniforms, coverage }
    return material
  }
  private shader(type: string) {
    return new T.ShaderMaterial({
      uniforms: this.uniforms,
      defines: { [type]: 1 },
      vertexShader: vertex,
      fragmentShader: declarations + surface,
    })
  }
  get dusk() {
    return this.uniforms.evening
  }
  aim(x: number, y: number, s: number, time: number, obscure = true, seated = 0, refresh = true) {
    const c = this.camera
    this.uniforms.time.value = time
    this.uniforms.seated.value = seated
    this.uniforms.skier.value.set(x, obscure ? y : -3000, -s)
    // Reuse the matching transform and depth image as a pair.
    if (!refresh) return this.mat
    const f = this.focus.set(x, y - 5, -s - 22)
    c.position.copy(f).addScaledVector(this.sun, 140)
    c.lookAt(f)
    // Snap in light space to avoid shadows crawling over the snow.
    const size = 118 / this.size
    f.copy(c.position).applyQuaternion(c.quaternion.clone().invert())
    f.x = Math.round(f.x / size) * size
    f.y = Math.round(f.y / size) * size
    c.position.copy(f).applyQuaternion(c.quaternion)
    c.updateMatrixWorld()
    this.mat.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    return this.mat
  }
  drawShadows(renderer: T.WebGLRenderer, scene: T.Scene) {
    scene.overrideMaterial = this.depth
    renderer.setRenderTarget(this.target)
    renderer.render(scene, this.camera)
    renderer.setRenderTarget(null)
    scene.overrideMaterial = null
  }
}
