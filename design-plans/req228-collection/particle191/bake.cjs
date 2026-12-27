'use strict';
// Offline only. One binding per client attachment and appearance, geometry shared
// between the character variants that actually refer to the same file.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
async function bake(dir,base,loadTexture){
  const read=(...bits)=>JSON.parse(fs.readFileSync(path.join(dir,...bits),'utf8'));
  const rows=read('data.json'),files=read('files.json'),inputs=read('particles/parsed.json');
  const color=read('particles/ParticleColor.json'),mapping=read('particles/mapping.json'),visuals=read('particles/ItemVisuals.json');
  const proof=read('body/emitter-evidence.json');
  const cross=Object.values(read('particles/ItemVisualsXEffect.json'));
  const out=path.join(dir,'particles'),save=(name,data)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(data));
  const folder=path.join(out,'public/wardrobe/assets/effects');
  fs.mkdirSync(folder,{recursive:true});
  const result={},patch={},textures=new Set(),used=new Set(),byPayload=new Map();
  const uniq=a=>[...new Set(a)];
  for(const [key,o] of Object.entries(rows)){
    assert.equal(+key,o.source+1000000);
    const notes=new Set(),reasons=new Set(),models=Object.keys(o.acc),assets=[],colors=new Set();
    let count=0,empty=0,skipped=0;
    const use=(id,binding,anchors)=>{
      const src=inputs[id];
      if(!src)return;
      if(src.error)throw Error('Unreadable model '+id);
      const {point,slot,bodies}=binding;
      const ids=new Set(),emitters=[],ribbons=[];
      if(files[id]?.lights)notes.add('客户端另有动态点光源，未模拟场景受光');
      for(const e of src.list){
        if(e.error==='no-idle-rate'){empty++;continue}
        if(e.error){
          assert.equal(+id,5676856);skipped++;notes.add('3 组曲线发射器没有可复核的路径，保留另外 2 组');continue;
        }
        const resolve=i=>i>0?i:mapping[[o.display,slot,-i].join('/')];
        const replacement=proof.helm.find(v=>v.key===+key&&v.file===+id&&v.bone===e.bone&&v.texture===e.texture);
        if(replacement){
          assert(o.item===207182&&replacement.otherM2WithIdenticalEmitter.length===33);
          assert.equal(replacement.resolved,replacement.opposite);
          assert.deepEqual(e.masks,replacement.masks);
          notes.add('两种体型各有一侧粒子贴图缺失或误用头盔底图，按对侧及同款 33 份模型还原，属于同源推断');
        }
        const texture=replacement?.resolved||resolve(e.texture),masks=e.masks?.map(resolve);
        if(!texture||masks?.includes(undefined)){
          const missing=[e.texture,...e.masks||[]].find(i=>!resolve(i));
          const msg='模型 '+id+' 缺少第 '+(-missing)+' 类粒子贴图映射';
          const pair=proof.shoulders.find(v=>v.key===+key&&v.file===+id);
          if(pair){
            assert.equal(pair.ownType4,null);
            assert(pair.alternate.appearance!==pair.appearance && pair.alternate.type4.length);
            reasons.add('当前外观没有第 4 类粒子贴图，增强版是独立外观，保留当前配色原样');
          }else notes.add(msg);
          skipped++;continue;
        }
        const item={...e,texture,masks,gear:true};
        if(o.b&&e.colorKey){
          const r=color[o.b],i=e.colorKey-11;
          assert(r&&i>=0&&i<=2&&e.colors.length===3);
          item.colors=[r.start[i],r.mid[i],r.end[i]].map((c,j)=>[e.colors[j][0],((c>>>16)&255)/255,((c>>>8)&255)/255,(c&255)/255]);
          colors.add(i+1);
        }
        if(e.force)reasons.add('已读取侧向重力，轨迹为网页近似');
        ids.add(texture);
        for(const t of masks||[])ids.add(t);
        emitters.push(item);
      }
      if(src.ribbon){
        ribbons.push(src.ribbon);ids.add(src.ribbon.texture);
        if(src.ribbon.blend===2)notes.add('双层拖尾共用同一张纹理，网页仅还原单层透明拖尾');
      }
      if(!emitters.length&&!ribbons.length)return;
      assert(Number.isInteger(point));
      const bones=src.bones.map(()=>null);
      // Don't send unrelated animation data from every bone in a helmet.
      for(const source of [...emitters,...ribbons]){
        let k=source.bone;
        while(k>=0&&!bones[k]){bones[k]=src.bones[k];k=bones[k].parent}
      }
      const data={model:+id,emitters,ribbons,bones,anchors,textures:[...ids]};
      const text=JSON.stringify(data,(_,v)=>{
        if(typeof v==='number'){assert(Number.isFinite(v));return Number.isInteger(v)?v:+v.toFixed(7)}
        return v;
      });
      let file=byPayload.get(text);
      if(!file){
        file='8'+id+'-'+key;
        assert(!used.has(file));
        fs.writeFileSync(path.join(folder,file+'.json'),text);
        used.add(file);byPayload.set(text,file);
      }
      ids.forEach(i=>textures.add(i));
      assets.push({file,point,...(bodies[0]==='all'||bodies.length===52?{}:{bodies})});
      count+=emitters.length+ribbons.length;
    };
    for(const id of models){
      const binding=o.acc[id];
      use(id,binding);
      if(o.a){
        const a=inputs[id].attachments;
        const visual=visuals[o.a];
        const rows=cross.filter(r=>r.vis===o.a&&r.sub===-1&&r.attachment>=1&&r.attachment<=5);
        assert.equal(rows.length,5);
        assert.equal(new Set(rows.map(r=>r.model)).size,1);
        const anchors=[];
        for(const r of rows){
          assert.equal(visual.models[r.attachment-1],r.model);
          const node=a.find(([index])=>index===r.attachment-1);
          if(!node)continue;
          const [,bone,[x,y,z]]=node,joint=inputs[id].bones[bone];
          if(joint.rotation||joint.translation||joint.scale?.keys.length>1)continue;
          const scale=joint.scale?.keys[0]?.[1]??1;
          anchors.push({position:[x,z,-y],scale:r.scale*scale});
        }
        if(anchors.length===5)use(rows[0].model,binding,anchors);
        else notes.add('附加特效 '+o.a+' 需要 5 个武器挂点，模型 '+id+' 可确认 '+anchors.length+' 个');
      }
    }
    if(o.b){
      assert(color[o.b]);
      if(colors.size)reasons.add('已匹配粒子色表 '+o.b);
      else if(!skipped)reasons.add(count?'发射器使用模型自带色，未引用替换色槽':'只有色表，没有可挂载的发射器，保留原有外观');
    }
    if(empty)reasons.add('另有只在非待机动作发射的粒子');
    if(assets.length)patch[key]=assets;
    if(count)reasons.add('已接入'+(o.a&&!notes.size?'模型与挂点':'模型')+'特效');
    assert(count||reasons.size||notes.size);
    result[key]={status:notes.size?count?'partial':'blocked':count?'fixed':'verified',
      reason:[...notes,...reasons].join('。')+'。',limits:[...notes],evidence:{display:o.display,modelIds:models.map(Number),color:o.b,visual:o.a,colors:[...colors],layers:count,empty,skipped}};
  }
  assert.equal(Object.keys(result).length,496);
  let copied=0;
  for(const id of textures){
    assert(Number.isSafeInteger(id)&&id>0);
    const name='t-'+id+'.webp';
    const old=path.join(base,'public/wardrobe/assets/effects',name);
    if(!fs.existsSync(old)){await loadTexture(id,folder);copied++}
    const b=fs.readFileSync(fs.existsSync(old)?old:path.join(folder,name));
    assert.equal(b.toString('ascii',8,12),'WEBP');assert.equal(b.readUInt32LE(4)+8,b.length);
  }
  save('result',result);save('patch',patch);
  console.log({keys:Object.keys(patch).length,files:used.size,textures:textures.size,copied});
}
module.exports={bake};