// Local preview only. Bake the chosen face/skin once; equipment remains swappable.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { SRC } = require('../req231-trading-post/check-client.cjs');
const { bodyParts } = require('./base-parts.cjs');
const { packStaticGroups } = require('../../scripts/decor/export_catalog_models.cjs');

function encode(data,width,height) {
  const p = spawnSync('ffmpeg',['-loglevel','error','-f','rawvideo','-pixel_format','rgba',
    '-video_size',width+'x'+height,'-i','pipe:0','-frames:v','1','-c:v','libwebp',
    '-quality','91','-compression_level','2','-f','webp','pipe:1'],
    {input:data,maxBuffer:32<<20,windowsHide:true});
  if(p.status!==0 || !p.stdout?.length) throw Error(String(p.error || p.stderr));
  return p.stdout;
}

async function read(source,id) {
  const BLP = require(path.join(SRC,'casc/blp.js'));
  const blp = new BLP(await source.getFile(id,false,true,false));
  const data=blp.toUInt8Array(0);
  return {data,width:blp.scaledWidth,height:blp.scaledHeight};
}

async function texture(source,id,dir) {
  const name='t-'+id+'.webp', file=path.join(dir,name);
  if(!fs.existsSync(file)) {
    const {data,width,height}=await read(source,id);
    fs.writeFileSync(file,encode(data,width,height));
  }
  return name;
}

// UI atlas coordinates use the top left as their origin (matching the raw BLP).
async function bake(source,ch,type,cache) {
  const layers=ch.textures.filter(t=>t.type===type);
  if(!layers.length) return;
  const {width,height}=ch.materials[type];
  const digest=createHash('sha256').update(JSON.stringify([width,height,layers])).digest('hex').slice(0,16);
  const key=ch.raceId+'-'+ch.modelId+'-m'+type+'-'+digest, dst=path.join(cache,key+'.webp');
  if(fs.existsSync(dst)) return key;
  const pixels=Buffer.alloc(width*height*4);
  for(const {fileId,x,y,w,h,blend} of layers) {
    const img=await read(source,fileId);
    if(x<0||y<0||x+w>width||y+h>height) throw Error('Invalid atlas '+fileId);
    for(let v=0;v<h;v++) {
      const row=Math.floor(v*img.height/h)*img.width;
      for(let u=0;u<w;u++) {
        const s=4*(row+Math.floor(u*img.width/w)), d=4*((y+v)*width+x+u);
        const a=blend===0?1:img.data[s+3]/255;
        if(a===0) continue;
        const old=(1-a)*pixels[d+3]/255, out=a+old;
        for(let k=0;k<3;k++) pixels[d+k]=Math.round((a*img.data[s+k]+old*pixels[d+k])/out);
        pixels[d+3]=Math.round(out*255);
      }
    }
  }
  fs.writeFileSync(dst,encode(pixels,width,height));
  return key;
}

// M2 contains unused hair/face variants and LODs. Retain only referenced vertices.
function compact(group) {
  const ids=new Map(), vertices=[], normals=[], uv=[];
  function move(n) {
    if(!ids.has(n)) {
      if(n<0||n>=group.vertices.length/3||ids.size>=65535) throw Error('Bad mesh index '+n);
      ids.set(n,ids.size);
      for(let j=0;j<3;j++) {
        vertices.push(group.vertices[n*3+j]);
        normals.push(group.normals[n*3+j]);
      }
      uv.push(group.uv[n*2],group.uv[n*2+1]);
    }
    return ids.get(n);
  }
  const parts=group.parts.map(p=>({...p,indices:p.indices.map(move)}));
  return {vertices,normals,uv,parts};
}

async function bodyGroup(source,ch,model,visible,shapes,cache,materials,sections) {
  const skin=await model.getSkin(0), parts=[];
  for(const [i,sub] of skin.subMeshes.entries()) {
    const geo=sub.submeshID;
    // Omit eye highlights that require the game shader and the base loincloth
    // (every preview already has either pants or an actual leg appearance).
    if(!sub.triangleCount || geo===5101 || geo===1401 || (!visible.has(geo)&&!shapes.has(geo))) continue;
    for(const draw of skin.textureUnits.filter(t=>t.skinSectionIndex===i)) {
      const slot=model.textureCombos[draw.textureComboIndex],type=model.textureTypes[slot];
      const blend=model.materials[draw.materialIndex].blendingMode;
      if(blend>1) continue;
      // Cape texture is assigned per outfit in the viewer.
      const srcType=type===2?1:type;
      if(srcType&&!materials.has(srcType)) materials.set(srcType,await bake(source,ch,srcType,cache));
      const id=srcType?materials.get(srcType):model.textures[slot]?.fileDataID;
      if(!id) continue;
      const indices=skin.triangles.slice(sub.triangleStart,sub.triangleStart+sub.triangleCount).map(n=>skin.indices[n]);
      if(indices.length!==sub.triangleCount) throw Error('Invalid section '+geo);
      parts.push({id,indices,blend});
      sections.push({geo,type,base:visible.has(geo)});
      break;
    }
  }
  if(!parts.length) throw Error('Missing geometry '+ch.modelId);
  return compact({vertices:model.vertices,normals:model.normals,uv:model.uv,parts});
}

async function exportBody(source,ch,body,cache,output,shapes) {
  const groups=[], sections=[], materials=new Map();
  for(const {model,geosets} of await bodyParts(source,ch,body)) {
    const start=sections.length;
    groups.push(await bodyGroup(source,ch,model,new Set(geosets),model===body?shapes:new Set(),cache,materials,sections));
    if(model!==body && ch.customParts) {
      const part=ch.parts.find(p=>p.geosets===geosets);
      for(let i=start;i<sections.length;i++) sections[i].part=part.modelId;
    }
  }
  if(!sections.some(s=>s.geo===(ch.bodyGeoset??0)&&s.type===1)) throw Error('Missing body '+ch.modelId);
  const bytes=await packStaticGroups(source,groups,cache);
  fs.writeFileSync(output,bytes);
  return sections;
}
module.exports={texture,exportBody,compact,packStaticGroups, bodyGroup };
