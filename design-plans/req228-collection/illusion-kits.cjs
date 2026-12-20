'use strict';
// CN retail 12.1.7.71586, two-handed sword. The fast worker consumes the compact
// projection only. auditKits rebuilds it from DB2 before packaging. No textures
// or binaries are stored here. Each row == pack({ id, binding, effects }).
const assert = require('node:assert/strict');
const rows = [
  [60,477,118402,7,3059438,1,[[11,1258,888,[1310531,3061949,166282],[0,-0.1,0],[0,0.1,0],[1,0.5,1],[1,0.5,1],[1,1,1,1],0,1,1,12,0,[1,1,1,1],1]]],
  [61,479,118650,7,3067301,1,[[16,158,[0,0.086275,0.219608],[0.215686,0.596078,0.545098],[1,1,1],[0.247059,0.584314,0.556863],0.5,0.9]]],
  [62,483,123414,6,0,1,[[12,2289,[0,0.031373,0.603922],0.976471,0.8,0.3],[1,360110,1,7827967]]],
  [65,489,126513,7,0,1,[[1,360346,14,0.9],[11,1403,983,[3235747,3164999,3154188],[0.1,-0.2,0.3],[0,0,0],[0.1,1,3],[0.1,4,16],[1,4,4,5],0,1,0.5,4108,0,[1,1,1,1],1],[1,360348,1,11791103]]],
  [66,486,124980,7,2831356,1,[[11,1402,982,[3235747,3164999,3154188],[0.1,-0.2,0.3],[0,0,0],[0.1,1,3],[0.1,2,16],[3,4,4,5],0,1,0.5,4108,0,[1,1,1,1],1],[1,360244,14,0.8],[1,360345,1,11791103]]],
  [67,487,126240,7,3486624,1,[[11,1399,979,[3259771,3259772,3259771],[-0.2,-0.2,-0.3],[-0.1,0.02,0.1],[1,0.5,1],[1,2,4],[1.5,1.8,0.9,0.8],0,2,1,12,0,[1,1,1,1],1]]],
  [68,490,126240,7,0,1,[[11,1399,979,[3259771,3259772,3259771],[-0.2,-0.2,-0.3],[-0.1,0.02,0.1],[1,0.5,1],[1,2,4],[1.5,1.8,0.9,0.8],0,2,1,12,0,[1,1,1,1],1]]],
  [69,499,132403,7,0,1,[[11,1513,1039,[3447949,3447949,3540965],[0,-0.075,-0.075],[0,0.02,0],[2,1,2],[0.5,1,2],[1,1,1,1],0,1,0.5,12,0,[1,1,1,1],1]]],
  [70,498,132403,7,3610602,1,[[11,1513,1039,[3447949,3447949,3540965],[0,-0.075,-0.075],[0,0.02,0],[2,1,2],[0.5,1,2],[1,1,1,1],0,1,0.5,12,0,[1,1,1,1],1]]],
  [71,493,130890,7,3582597,1,[[11,1471,1017,[3307832,3501775,3307832],[-0.1,-0.18,-0.1],[0.01,-0.02,-0.1],[1,4,2],[1,4,3],[2.1,2,2.1,2.2],0,2,1,12,0,[1,1,1,1],1]]],
  [72,494,130890,7,0,1,[[11,1471,1017,[3307832,3501775,3307832],[-0.1,-0.18,-0.1],[0.01,-0.02,-0.1],[1,4,2],[1,4,3],[2.1,2,2.1,2.2],0,2,1,12,0,[1,1,1,1],1]]],
  [73,496,131744,7,3595353,1,[[11,1500,1033,[1711154,3579844,3544959],[0,-0.075,-0.075],[0,0,0],[1,0.5,1],[1,0.5,1],[1,1,1,1],0,1,0.5,12,0,[1,1,1,1],1]]],
  [74,506,146330,7,4080580,1,[[11,1703,1096,[4061944,4070903,3997719],[-0.05,-0.18,-0.1],[0.01,-0.02,0.01],[1,1,1],[1,1,1],[1.5,1,1.1,1],0,2,1,12,0,[1,1,1,1],1]]],
  [75,512,152521,7,4279681,1,[[11,1786,1131,[4279728,4279728,4279729],[-0.1,-0.1,-0.1],[-0.04,0.05,0.1],[0.4,0.2,0.2],[0.8,0.8,0.2],[1.1,2.2,1.55,1],0,2,1,8204,0.7,[1,1,1,1],0.6]]],
  [76,622,153250,7,0,1,[[11,1799,1136,[624001,4294797,4294797],[4,-0.075,-0.05],[4,0,0],[2,2,0.5],[2,2,0.5],[1,1,1,1],0,1,0.5,12,0,[1,1,1,1],1]]],
  [78,624,157614,7,4533211,1,[[11,1849,1178,[624001,4043957,4391117],[4,-1,-0.5],[4,0,0],[2,0.5,1],[2,1,2],[1,2,2.3,2.3],0,1,1,12,0,[0.839216,1,0.992157,1],1]]],
  [79,626,158344,7,4533221,1,[[11,1868,1195,[624001,4043957,4554960],[4,-0.5,-0.3],[4,0,0],[2,1,1.5],[2,1,1.5],[1,1.15,1,1],0,1,1,12,0,[0.333333,0.254902,0.129412,1],1]]],
  [80,623,157544,7,4533206,1,[[11,1852,1181,[624001,4554959,4554959],[4,-0.4,-0.25],[4,0,0],[2,0.3,0.2],[2,1,1],[1,1.2,1,1],0,1,1,12,0,[1,0.396078,0,1],1]]],
  [81,625,158291,7,4533216,1,[[11,1863,1192,[624001,4043957,3501770],[4,-0.3,-0.2],[4,0,0],[2,1,0.35],[2,1,0.35],[1,1,2.2,3],0,1,1,12,0,[0.839216,1,0.992157,1],1]]],
  [83,631,172971,7,4901598,1,[[11,1967,1255,[624001,1980981,1980981],[0,-0.3,-0.2],[0,0.1,-0.1],[1,0.8,0.3],[1,0.8,0.3],[2,2,2,2],0,1,1,4108,0,[0.709804,1,1,1],1]]],
  [84,633,175759,7,5098318,1,[[11,1985,1273,[624001,5127451,5127451],[4,-0.4,-0.25],[4,0,0],[2,0.3,0.2],[2,1,1],[1,1,1,2],0,1,1,12,0,[0.705882,0,1,1],1]]],
  [85,636,185797,7,5313842,1,[[11,2072,1315,[624001,2929826,5333617],[-0.05,-0.45,-0.4],[0.01,-0.08,0.04],[1,0.8,1],[1,0.8,1],[0.45,1.3,1.6,1],0,1,1,12,0,[0.392157,1,0.733333,1],1]]],
  [86,635,179854,7,5168371,1,[[11,2021,1288,[624001,4665459,1518208],[-0.05,-0.21,-0.28],[0.01,-0.08,0.01],[1,0.8,0.7],[1,0.8,0.7],[0.4,1.2,1.1,1.1],0,1,1,12,0,[1,1,1,1],1]]],
  [89,651,199480,7,5747213,1.2,[[11,2216,1406,[5749308,5749309,3948854],[0,-1,0.4],[0,0.1,0],[2,1.5,1],[2,2,1],[0.4,4,4,4],7,3,1,4108,0,[1,1,1,1],1]]],
  [90,677,200092,7,5763804,1,[[11,2235,1419,[624001,5544398,5682519],[-0.05,-0.45,-0.25],[0.01,-0.08,0.04],[1,0.8,1],[1,0.8,1],[0.45,1,1,1],0,1,1,12,0,[1,0.8,0,1],1]]],
  [91,679,206232,7,5905182,1,[[11,2334,1476,[624001,5913950,5913951],[-0.05,-0.7,-0.9],[0.01,-0.08,0.04],[1,0.8,1],[1,0.8,1],[1,1.6,1.6,1.6],0,1,1,12,0,[1,0.862745,0.392157,1],1]]],
  [92,648,231249,7,6907666,1,[[11,2179,1385,[624001,6907569,6907570],[0,-0.2,-0.18],[0,-0.02,0.01],[1,2,0.5],[1,2,2],[1,1,0.8,1],2,1,1,12,0,[1,1,1,1],1]]],
  [98,754,241242,7,7257804,1,[[11,2683,5154,[624001,7257725,7257724],[0,-0.2,-0.18],[0,0.02,-0.01],[1,2,0.5],[1,2,2],[1,1,0.8,1],2,1,1,12,0,[1,1,1,1],1]]],
  [99,749,234167,7,7065790,1,[[11,2586,2823,[7013276,7013275,7013274],[0,-0.1,-0.2],[0,0,-0.05],[1,1,1],[1,1,1],[1,1,0.8,1],6,1,1,12,0,[1,1,1,1],1]]],
  [101,750,234565,7,7141695,1,[[11,2598,2952,[624001,6242095,6242088],[0,-0.3,-0.2],[0,0,0],[1,0.5,1],[1,0.5,1],[0.3,1.3,1.6,1],0,1,1,4108,0,[1,1,1,1],1]]],
  [103,763,261285,7,7793303,1,[[11,2944,6959,[624001,5104943,5682519],[-0.05,-0.65,-0.45],[0,-0.1,0.04],[1,0.75,1],[1,1,1],[0.5,1,1,1],0,1,1,12,0,[0.392157,1,0.733333,1],1]]],
];
function kitFor(illusionId) {
  const row = rows.find(v=>v[0]===(illusionId===97?89:illusionId));
  if (!row) return null;
  const [,visualId,kitId,attachment,modelId,scale,layers] = row;
  const kit = { visualId,kitId,attachment,modelId,scale,textureIds:[] };
  // Use the explicit sword binding. The legacy five-slot fallback for
  // visual 483 belongs to the source audit only, not its edge material.
  for (const [type,effectId,...values] of layers) {
    if (type===11) {
      const [blendId,textureIds,scrollU,scrollV,scaleU,scaleV,mod,flags,ramp,effectScale,
        dissolveFlags,fresnel,rgba,intensity] = values;
      Object.assign(kit,{effectId,blendId,textureIds,scrollU,scrollV,scaleU,scaleV,mod,
        flags,ramp,projection:1,effectScale,dissolveFlags,fresnel,rgba,intensity});
    } else if (type===1) {
      const [kind,value]=values;
      if (kind===1) kit.tint=[16,8,0].map(shift=>((value>>>shift)&255)/255);
      else kit.opacity=value;
    } else if (type===16) {
      const [low,mid,high,edge,start,end]=values;
      kit.gradient={effectId,low,mid,high,edge,start,end};
    } else if (type===12) {
      const [color,alpha,multiplier,fresnel]=values;
      kit.edge={effectId,color,alpha,multiplier,fresnel};
    }
  }
  return kit;
}

function pack({id,binding:r,effects}) {
  // One visual can have a different model, material or scale for every weapon subclass.
  const head = [id,r.ItemVisualsID,r.SpellVisualKitID,r.AttachmentID,r.AttachmentModelFileID,r.Scale];
  const layers = effects.map(([type,e,b]) => {
    const parts = [type,e.ID];
    switch (type) {
      case 11: {
        assert.equal(e.TextureBlendSetID,b.ID);
        assert.deepEqual([e.StartValue,e.EndValue,e.Duration,e.CurveID,e.AttachID,e.ProjectionType],[0,1,0,0,1,1]);
        assert.deepEqual([b.SwizzleRed,b.SwizzleGreen,b.SwizzleBlue,b.SwizzleAlpha],[0,1,2,3]);
        const rgba = [14,15,16,17].map(i=>e['Field_9_1_5_40496_0'+i]);
        return [...parts,b.ID,b.TextureFileDataID,b.TextureScrollRateU,b.TextureScrollRateV,b.TextureScaleU,
          b.TextureScaleV,b.ModX,b.Flags,e.Ramp,e.Scale,e.Flags,e.FresnelIntensity,rgba,e.Field_9_1_5_40496_018];
      }
      case 16: return [...parts,...['Colors0','Colors1','Colors2','EdgeColor'].map(key=>
        ['r','g','b'].map(color=>e[key+'_'+color])),e.Alpha1,e.Alpha2];
      case 12: return [...parts,[e.GlowRed,e.GlowGreen,e.GlowBlue],e.GlowAlpha,e.GlowMultiplier,e.FresnelCoefficient];
      case 1:
        assert([1,14].includes(e.Type) && e.Value.slice(1).every(n=>n===0));
        return [...parts,e.Type,e.Value[0]];
      default: throw Error('Unverified kit layer '+type);
    }
  });
  return JSON.parse(JSON.stringify([...head,layers],(_k,x)=>typeof x==='number'?Number(x.toFixed(6)):x));
}

// SpellVisualKitEffect type IDs and layouts from wowdev/WoWDBDefs, definitions/*.dbd.
// Read the full table behind the local build gate only. Reject mismatched WDC layouts.
const layouts = {
  "ItemVisuals": "4D7EF22C $noninline,id$ID<32> SpellVisualKitId1<32> SpellVisualKitId2<32> ModelFileID<32>[5]",
  "ItemVisualsXEffect": "62F4C094 $noninline,id$ID<32> AttachmentID<8> DisplayWeaponSubclassID<8> SpellVisualKitID<32> AttachmentModelFileID<32> Scale $noninline,relation$ItemVisualsID<32>",
  "SpellVisualKit": "C069D9C4 $noninline,id$ID<32> ClutterLevel<32> FallbackSpellVisualKitID<32> DelayMin<u16> DelayMax<u16> MinimumSpellVisualDensityFilterType<32> MinimumSpellVisualDensityFilterParam<32> ReducedSpellVisualDensityFilterType<32> ReducedSpellVisualDensityFilterParam<32> Flags<32>[2]",
  "SpellVisualKitEffect": "E3206CA2 $noninline,id$ID<32> EffectType<32> Effect<32> $noninline,relation$ParentSpellVisualKitID<32>",
  "DissolveEffect": "511A28B7 $noninline,id$ID<32> Ramp StartValue EndValue FadeInTime FadeOutTime Duration AttachID<8> ProjectionType<32> TextureBlendSetID<32> Scale Flags<32> CurveID<32> Priority<u32> FresnelIntensity Field_9_1_5_40496_014 Field_9_1_5_40496_015 Field_9_1_5_40496_016 Field_9_1_5_40496_017 Field_9_1_5_40496_018 Field_10_0_0_44649_019<32> Field_10_0_0_44649_020<32>",
  "TextureBlendSet": "4A955778 $noninline,id$ID<32> TextureFileDataID<32>[3] SwizzleRed<u8> SwizzleGreen<u8> SwizzleBlue<u8> SwizzleAlpha<u8> Flags<32> TextureScrollRateU[3] TextureScrollRateV[3] TextureScaleU[3] TextureScaleV[3] ModX[4]",
  "EdgeGlowEffect": "ED9B01C2 $noninline,id$ID<32> Duration FadeIn FadeOut FresnelCoefficient GlowRed GlowGreen GlowBlue GlowAlpha GlowMultiplier Flags<32> InitialDelay CurveID<32> Priority<u32> Field_12_1_0_68569_013<8>",
  "GradientEffect": "AFB2AC4C $noninline,id$ID<32> Colors0_r Colors0_g Colors0_b Colors1_r Colors1_g Colors1_b Colors2_r Colors2_g Colors2_b Alpha1 Alpha2 EdgeColor_r EdgeColor_g EdgeColor_b Field_8_1_0_28440_014<32> Field_8_1_0_28440_015<32> Field_10_0_5_47118_016 Field_10_0_5_47118_017",
  "SpellProceduralEffect": "B442AB81 $noninline,id$ID<32> Type<8> Value[4]",
};
async function auditKits(source) {
  const path=require('node:path');
  const {SRC}=require('../req231-trading-post/check-client.cjs');
  const BufferWrapper=require(path.join(SRC,'buffer.js'));
  const {tableReader}=require('../req231-trading-post/scan-appearances.cjs');
  const prevCache=source.cache.getFile, prevVirtual=source.getVirtualFileByName;
  const tables={};
  try {
    const db=tableReader(source);
    source.cache.getFile=async file=>{
      const key=path.basename(file,'.dbd');
      assert(Object.hasOwn(layouts,key));
      const [hash,...fields]=layouts[key].split(' ');
      const columns=fields.map(f=>(f.includes('<')?'int ':'float ')+f.replace(/^\$.+?\$/,'').split(/[<[]/)[0]);
      const def=['COLUMNS',...columns,'','LAYOUT '+hash,'BUILD '+source.build.Version,...fields,''].join('\n');
      return new BufferWrapper(Buffer.from(def));
    };
    for(const key of Object.keys(layouts)) {
      const table=await db(key);
      tables[key]=key==='SpellVisualKitEffect'||key==='ItemVisualsXEffect'?table.getAllRows():table;
    }
  } finally {
    source.cache.getFile=prevCache;
    source.getVirtualFileByName=prevVirtual;
  }
  const items=require('./illusion-catalog.cjs').publicCatalog().illusions.filter(i=>i.kits.length);
  const bindings=[...tables.ItemVisualsXEffect.values()].filter(r=>[-1,8].includes(r.DisplayWeaponSubclassID));
  const kitIds=new Set(bindings.map(r=>r.SpellVisualKitID));
  const fx=[...tables.SpellVisualKitEffect.values()].filter(e=>kitIds.has(e.ParentSpellVisualKitID));
  const names={1:'SpellProceduralEffect',11:'DissolveEffect',12:'EdgeGlowEffect',16:'GradientEffect'};
  const actual=[];
  for (const {id,visualId} of items) {
    const visual=tables.ItemVisuals.getRow(visualId);
    assert.deepEqual(visual.ModelFileID,Array(5).fill(visualId===483?1392610:0));
    assert(!visual.SpellVisualKitId1&&!visual.SpellVisualKitId2);
    const matches=bindings.filter(r=>r.ItemVisualsID===visualId);
    assert.equal(matches.length,1,'Check sword bindings for '+id);
    const binding=matches[0];
    const kit=tables.SpellVisualKit.getRow(binding.SpellVisualKitID);
    assert(kit&&!kit.FallbackSpellVisualKitID&&!kit.DelayMin&&!kit.DelayMax&&kit.Flags.every(n=>n===0));
    const effects=fx.filter(e=>e.ParentSpellVisualKitID===kit.ID).map(e=>{
      const type=e.EffectType;
      assert(Object.hasOwn(names,type),'Unsupported material '+type);
      const data=tables[names[type]].getRow(e.Effect);
      return [type,data,type===11?tables.TextureBlendSet.getRow(data.TextureBlendSetID):null];
    });
    if(id===97) assert.deepEqual(pack({id:89,binding,effects}),rows.find(r=>r[0]===89));
    else actual.push(pack({id,binding,effects}));
  }
  assert.deepEqual(actual,rows,'Kit data changed. Review client materials before publishing.');
  return actual.length;
}
module.exports={kitFor,auditKits};
