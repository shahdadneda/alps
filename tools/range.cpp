// Offline cylindrical relief map. R = direct light, G = snow retention,
// B = atmospheric extinction. No photographs or runtime ray marching.
// Build with ./tools/bake.sh (requires a C++17 compiler and sharp).
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>
using namespace std;
constexpr int W = 12288, H = 1152, D = 2304;
constexpr float pi=3.14159265359f, da=2*pi/W, dr=3.65f, nearD=1750.f;
constexpr float bottom=-.24f, top=.36f, dy=(top-bottom)/H;
inline float sqr(float a){return a*a;}
inline float sat(float t){return clamp(t,0.f,1.f);}
inline float mix(float a,float b,float t){return a+t*(b-a);}
inline float smooth(float a,float b,float t){t=sat((t-a)/(b-a));return t*t*(3-2*t);}
inline float noiseHash(int i,int j){
  uint32_t n=uint32_t(i)*0x9e3779b1U+uint32_t(j)*0x85ebca77U;
  n=(n^(n>>16))*0x7feb352dU; n=(n^(n>>15))*0x846ca68bU;
  return (n^(n>>16))*(2.f/4294967296.f)-1.f;
}
float noise(float x,float y){
  int i=floorf(x), j=floorf(y); x-=i; y-=j;
  x=x*x*(3-2*x); y=y*y*(3-2*y);
  return mix(mix(noiseHash(i,j),noiseHash(i+1,j),x),mix(noiseHash(i,j+1),noiseHash(i+1,j+1),x),y);
}
struct Peak{float angle,d,h,width;};
constexpr Peak peaks[]={
  // A long ice field interrupted by the tooth of an eroded volcanic plug.
  {-.98,7180,.155,1.8},{-.81,6510,.176,1.58},{-.63,4960,.117,1.75},
  {-.5,8140,.246,1.37},{-.445,8420,.188,1.56},{-.314,5610,.137,1.7},
  {-.232,6500,.174,1.62},{-.213,6470,.181,1.1},{-.18,6530,.163,1.6},
  {-.084,5730,.124,1.9},{.086,7610,.119,2.3},{.26,4900,.145,1.84},
  {.34,6740,.236,1.64},{.395,6950,.163,1.94},{.548,5380,.145,1.91},
  {.72,4680,.218,1.36},{.772,4800,.19,1.67},{.94,4380,.168,1.9},
  {1.14,3700,.212,.95},{1.38,5200,.259,1.14},{1.76,5450,.13,1},
  {2.02,5040,.26,1},{2.22,4900,.207,1.3},{2.58,4560,.134,.8},
  {2.86,5500,.184,1.1},{-3.03,4210,.246,1},{-2.81,5600,.169,.9},
  {-2.48,4000,.2,.96},{-2.13,4300,.147,1.2},{-1.89,5900,.224,1},
  {-1.61,4210,.197,1.1},{-1.42,6100,.278,.94},{-1.24,6000,.172,1}
};
float height(float x,float z,float r,float peak){
  // Warp the rock spines and cut branching gullies into each massif.
  float u=x+noise(x*.0015f,z*.0015f)*93+noise(x*.007f,z*.007f)*18;
  float v=z+noise(x*.002f+8,z*.002f)*85;
  float f=0, n=0, amp=145.f;
  float a=u/474.f,b=v/474.f;
  for(int i=0;i<8;i++){
    float h=noise(a,b);
    float ridge=1.f-abs(h);
    f+=amp*(ridge*ridge-.51f);
    n+=amp*h;
    amp*=.515f; float t=a*1.73f-b*1.063f;
    b=b*1.73f+a*1.063f; a=t;
  }
  float base=(r-1750)*.088f-645+noise(u*.00075f,v*.00075f)*324;
  float h=max(peak+noise(u*.002f,v*.002f)*65,base);
  // foreground buttresses, then an ice wall in the far distance
  float w=abs(x)/r;
  float spurs= -540+min(390.f,w*575)+noise(u*.0011f+5,v*.0011f)*217 - abs(r-3110)*.53f;
  h=max(spurs,h);
  h=max(h,700.f+noise(u*.00082f+22,v*.00082f)*540-abs(r-8900)*.87f);
  float ledge=h + (f*.92f+n*.42f) * mix(.42f,1.f,smooth(-570,500,h));
  float bx=x+1390+noise(x*.015f,z*.012f)*17;
  float bz=z-6330+noise(x*.02f,z*.011f)*16;
  float plug=max(abs(bx),abs(bz)*.88f)+abs(bx+.89f*bz)*.24;
  float basalt=min(1300.f+noise(x*.031f,z*.04f)*36+bx*.47f,1610-plug*4.7f);
  basalt+=noise(x*.119f,z*.085f)*19;
  return max(ledge,basalt);
}
uint8_t packByte(float x){return uint8_t(sat(x)*255+.5f);}
int main(){
  vector<float> y(W*D); vector<uint8_t> rgb(W*H*3,255);
  for(int i=0;i<W;i++){
    float a=(i-W/2)*da;
    vector<Peak> visible;
    for(Peak p:peaks){
      float delta=abs(remainderf(a-p.angle,2*pi));
      if(delta<.72f) visible.push_back({sinf(delta)*p.d,cosf(delta)*p.d,p.h*p.d,p.width});
    }
    for(int j=0;j<D;j++){
      float d=nearD+dr*j, best=-2000;
      for(Peak p:visible){
        float side=abs(p.angle), front=(d-p.d)*.91f;
        // Several intersecting planes give each peak a distinct arête.
        float drop=max(side*.864f+.36f*abs(front), max(abs(front),.72f*abs(front)+.59f*side));
        best=max(best,p.h-drop/p.width);
      }
      y[i*D+j]=height(sin(a)*d,cos(a)*d,d,best);
    }
  }
  for(int i=0;i<W;i++){
    float angle=(i-W/2)*da;
    float side=sin(1.19f-angle), front=cos(1.19f-angle);
    int row=0; float prev=-.35f;
    for(int j=1;j<D-1;j++){
      float h=y[i*D+j], dist=nearD+dr*j, k=h/dist;
      if(k<bottom+row*dy){prev=k;continue;}
      float dx=(y[((i+1)%W)*D+j]-y[((i+W-1)%W)*D+j])/(2*dist*da);
      float dz=(y[i*D+j+1]-y[i*D+j-1])/(2*dr);
      float ny=1/sqrt(1+dx*dx+dz*dz);
      float sun=.49f, diffuse=(-side*dx-front*dz+sun)*ny;
      float occlusion=0.f;
      for(float l=9;l<3800 && occlusion<1;l=l*1.29f+4){
        float range=sqrt(sqr(dist+front*l)+sqr(side*l));
        int jj=roundf((range-nearD)/dr); if(jj<0||jj>=D) break;
        int ii=(i+int(roundf(atan2f(side*l,dist+front*l)/da))+W)%W;
        float delta=y[ii*D+jj]-h-sun*l;
        occlusion=max(occlusion,smooth(-3-l*.08f,4+l*.06f,delta));
      }
      float lit=smooth(-.06,.745,diffuse)*(1-occlusion);
      float strata=noise(i*.02f+h*.012f,h*.107f)*.055f;
      float cover=ny+clamp((h-160.f)*.00014f,-.15f,.135f)+strata;
      float snow=smooth(.375f,.655f,cover)*mix(.16f,1.f,smooth(-390,245,h+noise(i*.013f,h*.007f)*66));
      if(h>1170 && abs(angle+.213)<.026) snow*=.42f;
      float extinction= .065f + .46f*smooth(3550,9900,dist) + .33f*(1-smooth(-950,520,h))
         +.39f*(1-smooth(-.198f,.075f,k));
      float light=.22f*ny + lit*.80f;
      int offset=i*3+(H-row-1)*W*3;
      while(bottom+row*dy<=k && row<H){
        float t=sat((bottom+row*dy-prev)/max(.00001f,k-prev));
        float grain=noiseHash(i,row);
        rgb[offset]=packByte(light+.032f*grain);
        rgb[offset+1]=packByte(snow+grain*.093f+sin((h+dr*dz*t)*.55f+angle*285.f)*.044f);
        rgb[offset+2]=packByte(min(.978f,extinction));
        row++; offset-=W*3;
      }
      prev=k;
    }
  }
  printf("P6\n%d %d\n255\n",W,H); fwrite(rgb.data(),1,rgb.size(),stdout);
}
