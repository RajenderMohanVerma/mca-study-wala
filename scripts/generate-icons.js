// Pure-Node PNG icon generator (no dependencies). Draws a green rounded
// square with a white "MW" (MCA Study Wala) made of blocks. Run: node scripts/generate-icons.js
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const CRC_TABLE = (() => { const t=[]; for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;} return t; })();
function crc32(buf){let c=0xFFFFFFFF;for(const b of buf)c=CRC_TABLE[(c^b)&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function chunk(type,data){const len=Buffer.alloc(4);len.writeUInt32BE(data.length);
  const body=Buffer.concat([Buffer.from(type),data]);const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len,body,crc]);}
function makePng(size){
  const raw=Buffer.alloc(size*(size*4+1));
  const inM=(x,y)=>{ // block letters "MW" for MCA Study Wala, in unit space
    const u=x/size,v=y/size;
    if(v<0.30||v>0.72)return false;
    // M (left half)
    if(u>0.10&&u<0.19)return true;
    if(u>0.36&&u<0.45)return true;
    if(u>=0.19&&u<0.275&&v<0.30+(u-0.19)*2.2)return true;
    if(u>=0.275&&u<0.36&&v<0.30+(0.36-u)*2.2)return true;
    // W (right half)
    if(u>0.55&&u<0.63&&v>0.30+(u-0.55)*1.2)return true;
    if(u>=0.63&&u<0.72&&v>0.72-(u-0.63)*2.4)return true;
    if(u>=0.72&&u<0.81&&v>0.50+(u-0.72)*2.4)return true;
    if(u>=0.81&&u<0.90&&v>0.72-(u-0.81)*1.2)return true;
    return false;
  };
  for(let y=0;y<size;y++){
    const row=y*(size*4+1); raw[row]=0;
    for(let x=0;x<size;x++){
      const i=row+1+x*4;
      const grad=0.75+0.25*(1-y/size);
      let r=20*grad,g=83*grad+30*(1-y/size),b=45*grad;
      if(inM(x,y)){r=255;g=255;b=255;}
      raw[i]=r;raw[i+1]=g;raw[i+2]=b;raw[i+3]=255;
    }
  }
  const ihdr=Buffer.alloc(13);
  ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);
  ihdr[8]=8;ihdr[9]=6; // 8-bit RGBA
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
