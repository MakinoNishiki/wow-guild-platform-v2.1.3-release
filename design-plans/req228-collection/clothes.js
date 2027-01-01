import {createFittingView} from './wardrobe/viewer.js?v=20270102.1';
import {garmentData,mannequin} from './quick.js?v=20270102.1';
import {fetchPreview} from './wardrobe/custom.js?v=20261227.5';

// Dynamic import keeps the original menu and idle animation usable if the
// optional preview module is missing at the edge during a deployment.
const skins=()=>import('./skin-data.js?v=20270102.1');

// Same character and materials as the wardrobe, with a per-slot camera target.
const frames={
  '肩部':{center:.76,height:.74,angle:1.18},
  '背部':{center:.51,height:1,angle:-1.45},
  '腰部':{center:.445,height:.59,angle:1.44},
  '脚部':{center:.18,height:.50,angle:1.22},
  '腕部':{center:.5,height:.55,angle:1.08},
  '头部':{center:.86,height:.41,angle:1.33},
  '胸部':{center:.697,height:.44,angle:1.4},
  '手部':{center:.51,height:.52,angle:1.19},
  '腿部':{center:.282,height:.69,angle:2.05}
};
let data;
function read(){
  if(!data)data=Promise.all(['index','effects/index'].map(async file=>{
    const r=await fetchPreview('wardrobe/'+file+'.json');
    if(!r.ok)throw Error('试穿资源索引暂不可用');
    return r.json();
  })).catch(e=>{data=null;throw e});
  return data;
}
export async function garment({host,itemId,metadata,signal,onError,capture=false,quick=false,pending}){
  const [index,effects,human]=await (quick?garmentData(()=>skins().then(m=>m.previewMenu()),itemId,pending):read());
  signal.throwIfAborted();
  const body=human||index.characters.find(c=>c.id==='1-0');
  const slot=metadata.slot;
  const ids=[itemId];
  if(slot!=='胸部')ids.push(index.defaults.shirt);
  if(slot!=='腿部')ids.push(index.defaults.pants);
  ids.sort((a,b)=>index.items[a].layer-index.items[b].layer);
  const mq=matchMedia('(prefers-reduced-motion: reduce)');
  const state={quick,action:'stand',play:false,fx:true,time:0,light:'dusk',stow:false};
  if(quick){
    state.previewMotion=current=>skins().then(m=>m.previewMotion(itemId,current));
    state.mannequin=mannequin;
  }
  const stop=new AbortController();
  signal.addEventListener('abort',()=>stop.abort(),{once:true});
  const robe=slot==='胸部'&&body.equipment[itemId].shapes?.some(x=>x>1301&&x<1400);
  // The old head crop used the top of the rigid mesh. Free-standing
  // chains can lift it above the face, while emissive tails lay outside it.
  // These leg appearances share upper robe geometry with the chest. Frame
  // the complete assembly so its glow stays in shot even when viewed alone.
  const frame=(robe||[249978,234495,250023].includes(metadata.id))?{center:.50,height:1.03,angle:1.36}:frames[slot];
  const crest={
    237610:[.744,.48],212011:[.961,.57],200345:[.892,.52],
    237536:[.905,.56],237637:[.905,.56],271519:[.85,.49]
  }[metadata.id];
  const view=createFittingView(host,stop.signal,onError,state,
    crest?{center:crest[0],height:crest[1],angle:frame.angle}:frame);
  try{
    const output=await view.dress(body,ids,null,[],effects.refs);
    signal.throwIfAborted();
    const canvas=host.querySelector('canvas');
    canvas.setAttribute('aria-label',metadata.name+'局部试穿。方向键旋转，加减键缩放，Home 键复位。');
    view.view('reset');
    function update(){
      state.play=!capture&&!mq.matches&&(state.fx||!output.fx);
      view.update();
    }
    mq.addEventListener('change',update,{signal:stop.signal});
    update();
    return {destroy:()=>stop.abort(),reset:()=>view.view('reset'),zoom:n=>view.view(n<1?'in':'out'),
      setEffects(value){state.fx=value;update()},
      pose(t){state.time=t;view.update()},layers:output.fx,missing:output.fxError,unconfirmed:output.unconfirmed};
  }catch(e){stop.abort();throw e}
}
