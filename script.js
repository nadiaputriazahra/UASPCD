const $=id=>document.getElementById(id),A=$('ca'),R=$('cr'),xa=A.getContext('2d',{willReadFrequently:true}),xr=R.getContext('2d');
let src=null,msg='';
const cp=i=>new ImageData(new Uint8ClampedArray(i.data),i.width,i.height);
const lum=(d,k,w=[.299,.587,.114])=>w[0]*d[k]+w[1]*d[k+1]+w[2]*d[k+2];
const toG=(i,w)=>{const g=new Uint8ClampedArray(i.width*i.height),d=i.data;for(let p=0;p<g.length;p++)g[p]=lum(d,p*4,w);return g};
const fromG=(g,w,h)=>{const o=new ImageData(w,h);for(let p=0;p<g.length;p++){const k=p*4;o.data[k]=o.data[k+1]=o.data[k+2]=g[p];o.data[k+3]=255}return o};
const pt=(i,f)=>{const o=cp(i),d=o.data;for(let k=0;k<d.length;k+=4){d[k]=f(d[k]);d[k+1]=f(d[k+1]);d[k+2]=f(d[k+2])}return o};
const mapG=(i,f,w)=>fromG(toG(i,w).map(f),i.width,i.height);
const cl=(v,a,b)=>v<a?a:v>b?b:v;
// ---------- konvolusi ----------
function conv(i,K,div,gm){const w=i.width,h=i.height,s=(gm?fromG(toG(i),w,h):i).data,o=cp(i),d=o.data,r=K.length>>1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++){let t=0;
  for(let a=0;a<K.length;a++)for(let b=0;b<K.length;b++)t+=K[a][b]*s[(cl(y+a-r,0,h-1)*w+cl(x+b-r,0,w-1))*4+c];
  d[(y*w+x)*4+c]=Math.round(t/div)}
 return o}
function median(i,gm){const w=i.width,h=i.height,s=(gm?fromG(toG(i),w,h):i).data,o=cp(i),d=o.data;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++){const v=[];
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)v.push(s[(cl(y+a,0,h-1)*w+cl(x+b,0,w-1))*4+c]);
  v.sort((p,q)=>p-q);d[(y*w+x)*4+c]=v[4]}return o}
const c3=(g,w,h,K)=>{const o=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let t=0;
 for(let a=0;a<3;a++)for(let b=0;b<3;b++)t+=K[a][b]*g[cl(y+a-1,0,h-1)*w+cl(x+b-1,0,w-1)];o[y*w+x]=t}return o};
const SX=[[-1,0,1],[-2,0,2],[-1,0,1]],SY=[[-1,-2,-1],[0,0,0],[1,2,1]],PX=[[-1,0,1],[-1,0,1],[-1,0,1]],PY=[[-1,-1,-1],[0,0,0],[1,1,1]];
function edge(i,KX,KY){const w=i.width,h=i.height,g=toG(i),a=c3(g,w,h,KX),b=c3(g,w,h,KY);return fromG(a.map((v,k)=>Math.hypot(v,b[k])),w,h)}
function canny(i,lo,hi){const w=i.width,h=i.height,g=toG(i),b=c3(g,w,h,[[1,2,1],[2,4,2],[1,2,1]]).map(v=>v/16),gx=c3(b,w,h,SX),gy=c3(b,w,h,SY),m=gx.map((v,k)=>Math.hypot(v,gy[k])),n=new Float32Array(w*h);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const k=y*w+x;let a=Math.atan2(gy[k],gx[k])*180/Math.PI;if(a<0)a+=180;
  const [dx,dy]=a<22.5||a>=157.5?[1,0]:a<67.5?[1,1]:a<112.5?[0,1]:[-1,1];
  if(m[k]>=m[k+dy*w+dx]&&m[k]>=m[k-dy*w-dx])n[k]=m[k]}
 const o=new Uint8ClampedArray(w*h),st=[];n.forEach((v,k)=>{if(v>=hi){o[k]=255;st.push(k)}});
 while(st.length){const k=st.pop();for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const q=k+a*w+b;if(q>=0&&q<w*h&&!o[q]&&n[q]>=lo){o[q]=255;st.push(q)}}}
 return fromG(o,w,h)}
// ---------- geometri ----------
const T=(x,y)=>[[1,0,x],[0,1,y],[0,0,1]],mul=(A,B)=>A.map((_,r)=>[0,1,2].map(c=>A[r][0]*B[0][c]+A[r][1]*B[1][c]+A[r][2]*B[2][c]));
function geo(i,M,ctr){const w=i.width,h=i.height;if(ctr)M=mul(mul(T(w/2,h/2),M),T(-w/2,-h/2));
 const [[a,b,c],[d,e,f]]=M,det=a*e-b*d;msg='Matriks 3x3 yang dipakai:\n'+M.map(r=>r.map(v=>v.toFixed(3).padStart(9)).join(' ')).join('\n');
 if(Math.abs(det)<1e-9){msg+='\n⚠ Determinan ≈ 0: matriks tidak dapat dibalik.';return null}
 const ia=e/det,ib=-b/det,ic=(b*f-c*e)/det,id=-d/det,ie=a/det,iff=(c*d-a*f)/det,o=new ImageData(w,h),s=i.data;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const xs=Math.round(ia*x+ib*y+ic),ys=Math.round(id*x+ie*y+iff);
  if(xs>=0&&xs<w&&ys>=0&&ys<h)for(let c=0;c<4;c++)o.data[(y*w+x)*4+c]=s[(ys*w+xs)*4+c]}return o}
// ---------- morfologi & segmentasi ----------
const bin=(g,t)=>g.map(v=>v>=t?1:0),bimg=(b,w,h)=>fromG(b.map(v=>v?255:0),w,h);
const SE=(n,sh)=>{const o=[],r=n>>1;for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)if(sh=='Kotak'||!x||!y)o.push([x,y]);return o};
function mo(b,w,h,S,er){const o=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let all=1,any=0;
 for(const [dx,dy] of S){const X=x+dx,Y=y+dy,v=X>=0&&X<w&&Y>=0&&Y<h?b[Y*w+X]:0;if(v)any=1;else all=0}
 o[y*w+x]=er?all:any}return o}
function morph(i,V,op){const w=i.width,h=i.height,S=SE(+V.n,V.se);let b=bin(toG(i),V.t);
 const E=x=>mo(x,w,h,S,1),D=x=>mo(x,w,h,S,0);
 b=op=='erosi'?E(b):op=='dilasi'?D(b):op=='opening'?D(E(b)):E(D(b));return bimg(b,w,h)}
function otsu(g){const H=new Array(256).fill(0);g.forEach(v=>H[v]++);let N=g.length,sum=0,sb=0,wb=0,best=0,t=0;H.forEach((c,k)=>sum+=k*c);
 for(let k=0;k<256;k++){wb+=H[k];if(!wb)continue;const wf=N-wb;if(!wf)break;sb+=k*H[k];const m0=sb/wb,m1=(sum-sb)/wf,v=wb*wf*(m0-m1)**2;if(v>best){best=v;t=k}}return t}
function adaptive(i,k,C){const w=i.width,h=i.height,g=toG(i),I=new Float64Array((w+1)*(h+1)),r=k>>1;
 for(let y=0;y<h;y++){let s=0;for(let x=0;x<w;x++){s+=g[y*w+x];I[(y+1)*(w+1)+x+1]=I[y*(w+1)+x+1]+s}}
 const o=new Uint8ClampedArray(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1),y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);
  const S=I[y1*(w+1)+x1]-I[y0*(w+1)+x1]-I[y1*(w+1)+x0]+I[y0*(w+1)+x0];o[y*w+x]=g[y*w+x]>S/((x1-x0)*(y1-y0))-C?255:0}return fromG(o,w,h)}
function hsv(r,g,b){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),d=mx-Math.min(r,g,b);let h=0;
 if(d){h=mx==r?((g-b)/d)%6:mx==g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360}return[h,mx?d/mx*100:0,mx*100]}
function segHsv(i,V){const o=new ImageData(i.width,i.height),d=i.data;for(let k=0;k<d.length;k+=4){const [h,s,v]=hsv(d[k],d[k+1],d[k+2]);
 const hm=V.h1>V.h2?(h>=V.h1||h<=V.h2):(h>=V.h1&&h<=V.h2),on=hm&&s>=V.s&&v>=V.v?255:0;o.data[k]=o.data[k+1]=o.data[k+2]=on;o.data[k+3]=255}return o}
// ---------- enhancement ----------
function equalize(i){const g=toG(i),H=new Array(256).fill(0);g.forEach(v=>H[v]++);let c=0,cdf=H.map(v=>c+=v);const m=cdf.find(v=>v>0),N=g.length;
 return fromG(g.map(v=>Math.round((cdf[v]-m)/(N-m||1)*255)),i.width,i.height)}
function stretch(i){const g=toG(i);let a=255,b=0;g.forEach(v=>{if(v<a)a=v;if(v>b)b=v});msg=`rmin=${a}, rmax=${b}`+(a==b?' (konstan: tidak diubah)':'');
 return a==b?fromG(g,i.width,i.height):fromG(g.map(v=>Math.round(255*(v-a)/(b-a))),i.width,i.height)}
// ---------- definisi modul ----------
const P=(id,l,a,b,s,v)=>[id,l,a,b,s,v],SEL=(id,l,o)=>[id,l,o],MD=SEL('md','Mode',['RGB','Grayscale']);
const KM3=[[1,1,1],[1,1,1],[1,1,1]],KG=[[1,2,1],[2,4,2],[1,2,1]],KS=[[0,-1,0],[-1,5,-1],[0,-1,0]],KM5=Array(5).fill(Array(5).fill(1));
const kinfo=(K,d)=>{msg='Kernel (dibagi '+d+'):\n'+K.map(r=>r.map(v=>String(v).padStart(3)).join(' ')).join('\n')};
const fl=(K,d)=>(i,V)=>{kinfo(K,d);return conv(i,K,d,V.md=='Grayscale')};
const GEO=(p,m,ctr=1)=>({p,f:(i,V)=>geo(i,m(V),ctr)});
const M={
 p3:{n:'P3 · Baca & Tampilkan Citra',m
