// Read the same local client and appearance choices as export.cjs. Output stays
// beside the private preview. Run after export.cjs, optionally pass body IDs.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {gzipSync} = require('node:zlib');
const {openLocal, BUILD, SRC} = require('../req231-trading-post/check-client.cjs');
const {target} = require('./clothes.cjs');
const {createAttacher} = require('./attach.cjs');
const {applyFace} = require('./face.cjs');

const dir = path.dirname(target);
const output = path.join(dir,'public','motion');
const clips = [[0,'stand','待机'], [4,'walk','行走'], [5,'run','奔跑'],
  [67,'wave','招手'], [68,'cheer','欢呼'], [69,'dance','跳舞'], [15,'grip','握持']];

// Read a clip from the skeleton that owns its offsets, including data in
// separate animation chunks. Allied races can override just a few sequences.
async function sequence(skeletons, id) {
  for (const rig of skeletons) {
    const idx = rig.animations.findIndex(a=>a.id===id && a.variationIndex===0);
    if (idx<0) continue;
    const {duration,flags}=rig.animations[idx];
    if (!duration || (flags&64)) continue;
    if (!(flags&32)) {
      try { if (!await rig.loadAnimsForIndex(idx)) continue; }
      catch (err) { console.warn('clip',id,err.message); continue; }
    }
    let moving=0;
    function read(track) {
      // Global tracks have one channel at index 0 independent of the clip.
      // In particular, rotations of the stowed accessories live here. Index
      // zero in an animation list is not guaranteed to be the Stand clip.
      const channel=track.globalSeq===65535 ? idx : 0;
      const ts=track.timestamps[channel], values=track.values[channel];
      if (!ts?.length || !values?.length) return null;
      assert.equal(ts.length,values.length);
      if (ts.length>1 && track.globalSeq===65535) moving++;
      const result=[];
      const identical=(a,b)=>values[a].every((n,k)=>n===values[b][k]);
      for (let i=0;i<ts.length;i++) {
        if(i>0 && i<ts.length-1 && identical(i,i-1) && identical(i,i+1)) continue;
        const v=values[i];
        assert(v.every(Number.isFinite));
        result.push(ts[i], ...v.map(n=>Math.round(n*1e6)/1e6));
      }
      const width=values[0].length+1;
      return result.length===2*width && identical(0,ts.length-1) ? result.slice(0,width) : result;
    }
    const tracks=rig.bones.map(b=>[read(b.translation),read(b.rotation),read(b.scale)]);
    if (moving || id===15) return {duration,tracks};
  }
}

// Index the unposed vertices by their single-precision position and normal.
// Compact GLBs do not keep M2 indices, and adding hair can reorder all indices.
function bindings(bones) {
  const keys=new Map(), coords=new Float32Array(6), bits=new Uint32Array(coords.buffer);
  const originals=[];
  function add(model, raw=null, only=null) {
    const lookup=model.bones.map(b=>{
      const same=c=>b.pivot.every((n,i)=>Math.abs(n-c.pivot[i])<.0001);
      const named=bones.filter(c=>b.boneNameCRC && c.boneNameCRC===b.boneNameCRC);
      const found=named.find(same) || (named.length===1 ? named[0] : bones.find(same));
      return bones.indexOf(found);
    });
    for(let v=0,j=0;v<model.vertices.length;v+=3,j+=4) {
      if(only && !only.has(v/3)) continue;
      for(let k=0;k<3;k++) {
        coords[k]=model.vertices[v+k];
        coords[k+3]=model.normals[v+k];
      }
      // A body can contain >250,000 points. A single 32-bit index risks
      // binding a fingertip to a remote bone and stretching one triangle.
      let low=2166136261, high=0;
      for(let i=0;i<6;i++) {
        low=Math.imul(low^bits[i],16777619);
        high=Math.imul(high+(bits[i]>>>0),0x9e3779b1);
        high^=high>>>15;
      }
      const key=(low>>>0)+(high&65535)*4294967296;
      const ids=[0,0,0,0], weights=model.boneWeights.slice(j,j+4);
      if(!weights.some(Boolean)) continue;
      for(let k=0;k<4;k++) {
        if(!weights[k]) continue;
        const b=model.boneIndices[j+k];
        ids[k]=raw ? b : lookup[b];
        if (ids[k]==null || ids[k]<0 || ids[k]>=bones.length) {
          // Collection meshes can contain unused groups with no matching bone.
          // Only bind to the closest point when the source lacks a name match.
          const p=model.bones[b]?.pivot || coords;
          let dist=Infinity;
          for(let i=0;i<bones.length;i++) {
            const pivot=bones[i].pivot;
            const d=(pivot[0]-p[0])**2+(pivot[1]-p[1])**2+(pivot[2]-p[2])**2;
            if(d<dist) { dist=d; ids[k]=i; }
          }
        }
      }
      if(raw && (coords[0]!==raw[v] || coords[1]!==raw[v+1] || coords[2]!==raw[v+2])) {
        // Static preview bakes only the first frame of the eye pose. Restore
        // original vertices so animated lid/eye channels are applied once.
        originals.push([key,raw[v],raw[v+1],raw[v+2]]);
      }
      keys.set(key,[ids,weights]);
    }
  }
  function pack() {
    const result=Buffer.alloc(keys.size*18);
    let i=0;
    for(const [key,[ids,weights]] of keys) {
      result.writeUInt32LE(key>>>0,i);
      result.writeUInt16LE(Math.floor(key/4294967296),i+16);
      for(let k=0;k<4;k++) {
        result.writeUInt16LE(ids[k],i+4+2*k);
        result[i+12+k]=weights[k];
      }
      i+=18;
    }
    return result;
  }
  return {add,pack,originals};
}

async function main() {
  const catalog=require(path.join(dir,'public/index.json'));
  const roster=['base','base-extra','base-special'].flatMap(f=>{
    const base=require(path.join(dir,f+'.json'));
    assert.equal(base.build,BUILD);
    return base.characters;
  });
  assert.equal(catalog.build,BUILD);
  const wanted=new Set(process.argv.slice(2));
  const source=await openLocal(), attach=await createAttacher(source);
  const M2=require(path.join(SRC,'3D/loaders/M2Loader.js'));
  const SKEL=require(path.join(SRC,'3D/loaders/SKELLoader.js'));
  async function read(id, Loader=M2) {
    const model=new Loader(await source.getFile(id,false,true,false));
    await model.load();
    return model;
  }
  fs.mkdirSync(output,{recursive:true});
  for(const entry of catalog.characters) {
    if(wanted.size && !wanted.has(entry.id)) continue;
    const ch=roster.find(c=>c.raceId===entry.raceId && c.sex===entry.sex);
    const model=await read(ch.modelId), raw=Float32Array.from(model.vertices);
    const rig=model.skeletonFileID?await read(model.skeletonFileID,SKEL):model;
    const skeletons=rig.parent_skel_file_id?[rig,await read(rig.parent_skel_file_id,SKEL)]:[rig];
    const bones=skeletons.at(-1).bones;
    const meta={version:2,id:entry.id,bones:bones.map(b=>[b.parentBone,b.boneID,...b.pivot]),
      points:{},clips:{},parts:{}};
    for(const [id,key,name] of clips) {
      const seq=await sequence(skeletons,id);
      if(seq) meta.clips[key]={name,...seq};
    }
    // ChrCustomizationCondModel 1/2 -> CreatureModelData 10882/10883.
    // Both orc bodies reuse the same bone order, parent rig, head and hand
    // anchors. The upright rig provides new sequences and accessory pivots.
    // Its vertex order differs: retain the weights of the mesh we display.
    if(ch.sex===0 && [2,36].includes(ch.raceId)) {
      const alternate=await read(1968587);
      const upright=await read(alternate.skeletonFileID,SKEL);
      assert.equal(upright.parent_skel_file_id,model.skeletonFileID);
      assert.equal(upright.bones.length,bones.length);
      meta.upright={pivots:upright.bones.map((bone,i)=>{
        assert.equal(bone.boneNameCRC,bones[i].boneNameCRC);
        assert.equal(bone.parentBone,bones[i].parentBone);
        return bone.pivot;
      }),clips:{}};
      for(const [id,key,name] of clips) {
        if(!upright.animations.some(a=>a.id===id && !a.variationIndex)) continue;
        const seq=await sequence([upright],id);
        assert(seq,entry.id+' upright '+name);
        meta.upright.clips[key]={name,...seq};
      }
      for(const name of ['stand','walk','run','wave','cheer']) assert(meta.upright.clips[name]);
    }
    for(const name of ['stand','grip','walk','run']) assert(meta.clips[name],entry.id+' '+name);
    for(const id of [0,1,2,5,6,11,12,18,20,21,22,26,27,28,29,30,31,32,33,47,48,53,54,55]) {
      const p=[model,...skeletons].map(s=>s.getAttachmentById(id)).find(Boolean);
      if(p && bones[p.bone]) meta.points[id]=[p.bone,p.position[0],p.position[2],-p.position[1]];
    }
    const skin=bindings(bones),collections=new Map();
    await applyFace(source,model,ch);
    // Lower LODs repeat the exact coordinates of fingers and cloth edges but
    // express their weights against a *different* subset of the skeleton.
    // Restrict each source to our LOD 0 and the exported geosets.
    const extended=path.join(dir,'public/custom',entry.id+'.json');
    const visible=fs.existsSync(extended)
      ? new Set([...entry.sections,...require(extended).sections].map(s=>s.geo)) : null;
    async function usedBy(mesh) {
      const lod=await mesh.getSkin(0), used=new Set();
      for(const sub of lod.subMeshes) {
        if(visible && !visible.has(sub.submeshID)) continue;
        for(let i=sub.triangleStart;i<sub.triangleStart+sub.triangleCount;i++) {
          used.add(lod.indices[lod.triangles[i]]);
        }
      }
      return used;
    }
    skin.add(model,raw,await usedBy(model));
    for(const p of ch.parts||[]) collections.set(p.modelId,null);
    for(const [id,eq] of Object.entries(entry.equipment)) {
      if(!eq.mesh) continue;
      const groups=await attach({...ch,model,itemId:Number(id)});
      meta.parts[id]=groups.flatMap(g=>{
        if(g.attachmentId==null && collections.get(g.modelId)!==null) {
          if(!collections.has(g.modelId)) collections.set(g.modelId,new Set());
          for(const p of g.parts) for(const i of p.indices) collections.get(g.modelId).add(i);
        }
        return g.parts.map(()=>g.attachmentId);
      });
    }
    for(const [id,used] of collections) {
      const piece=await read(id);
      skin.add(piece,null,used||await usedBy(piece));
    }
    meta.eyes=skin.originals;
    const data=Buffer.from(JSON.stringify(meta));
    const header=Buffer.alloc(4);
    header.writeUInt32LE(data.length);
    const bytes=gzipSync(Buffer.concat([header,data,skin.pack()]),{level:3});
    const pathOut=path.join(output,entry.id+'.bin');
    fs.writeFileSync(pathOut+'.tmp',bytes);
    fs.renameSync(pathOut+'.tmp',pathOut);
    console.log(entry.id,bones.length,bytes.length,Object.keys(meta.clips).join(','));
  }
}

module.exports={bindings};
if (require.main===module) main().catch(e=>{console.error(e);process.exitCode=1});
