// Pure-Node PNG icon generator (no dependencies).
// MCA Study Wala logo: emerald gradient, gold graduation cap over an open book.
// Mirrors public/logo.svg. Run: node scripts/generate-icons.js
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const CRC_TABLE = (() => { const t=[]; for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;} return t; })();
function crc32(buf){let c=0xFFFFFFFF;for(const b of buf)c=CRC_TABLE[(c^b)&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function chunk(type,data){const len=Buffer.alloc(4);len.writeUInt32BE(data.length);
  const body=Buffer.concat([Buffer.from(type),data]);const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len,body,crc]);}
const inPoly=(x,y,pts)=>{let inside=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){
  const [xi,yi]=pts[i],[xj,yj]=pts[j];
  if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))inside=!inside;}return inside;};
const lerp=(a,b,t)=>a+(b-a)*t;
function pixel(u,v){ // u,v in 0..1 (512 space /512)
  const x=u*512, y=v*512;
  // background diagonal gradient #16a34a -> #14532d
  const t=(u+v)/2;
  let r=lerp(22,20,t), g=lerp(163,83,t), b=lerp(74,45,t);
  const blend=(cr,cg,cb,a)=>{r=lerp(r,cr,a);g=lerp(g,cg,a);b=lerp(b,cb,a);};
  // soft halo circles
  const d=Math.hypot(x-256,y-238);
  if(d<172)blend(255,255,255,0.10);
  if(d<140)blend(255,255,255,0.08);
  // open book (polygon approximation of the curved pages)
  const book=[[256,300],[214,272],[158,262],[104,272],[104,404],[158,394],[214,404],[256,432],
              [298,404],[354,394],[408,404],[408,272],[354,262],[298,272]];
  if(inPoly(x,y,book)){
    const pt=(y-262)/170; r=lerp(255,220,pt); g=lerp(255,252,pt); b=lerp(255,231,pt);
    // page text lines
    const lines=[[132,306,232,318],[132,342,232,354],[132,378,232,390],
                 [280,318,380,306],[280,354,380,342],[280,390,380,378]];
    for(const [x1,y1,x2,y2] of lines){
      const tt=Math.max(0,Math.min(1,((x-x1)*(x2-x1)+(y-y1)*(y2-y1))/((x2-x1)**2+(y2-y1)**2)));
      if(Math.hypot(x-(x1+tt*(x2-x1)),y-(y1+tt*(y2-y1)))<6)blend(22,163,74,0.75);
    }
    if(Math.abs(x-256)<5&&y>300&&y<432)blend(22,163,74,0.9);
  }
  // cap underside (dark band)
  if(inPoly(x,y,[[168,222],[344,222],[344,292],[300,318],[212,318],[168,292]])){r=20;g=83;b=45;}
  // graduation cap (gold diamond)
  if(inPoly(x,y,[[256,108],[428,188],[256,268],[84,188]])){
    const ct=(x-84)/344; r=lerp(251,245,ct); g=lerp(191,158,ct); b=lerp(36,11,ct);
  }
  // tassel
  if(Math.abs(x-428)<8&&y>188&&y<292){r=245;g=158;b=11;}
  if(Math.hypot(x-428,y-306)<17){r=251;g=191;b=36;}
  return [Math.round(r),Math.round(g),Math.round(b),255];
}
function makePng(size){
  const SS=3; // supersample for smooth edges
  const raw=Buffer.alloc(size*(size*4+1));
  for(let y=0;y<size;y++){
    const row=y*(size*4+1); raw[row]=0;
    for(let x=0;x<size;x++){
      let R=0,G=0,B=0;
      for(let sy=0;sy<SS;sy++)for(let sx=0;sx<SS;sx++){
        const [r,g,b]=pixel((x+(sx+0.5)/SS)/size,(y+(sy+0.5)/SS)/size);
        R+=r;G+=g;B+=b;
      }
      const i=row+1+x*4, n=SS*SS;
      raw[i]=R/n;raw[i+1]=G/n;raw[i+2]=B/n;raw[i+3]=255;
    }
  }
  const ihdr=Buffer.alloc(13);
  ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);
  ihdr[8]=8;ihdr[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
const outDir=path.join(__dirname,'..','public','icons');
fs.mkdirSync(outDir,{recursive:true});
for(const size of [192,512]){
  const file=path.join(outDir,`icon-${size}.png`);
  fs.writeFileSync(file,makePng(size));
  console.log('wrote',file);
}
