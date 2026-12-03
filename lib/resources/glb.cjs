'use strict';
// ---- GLB声明式索引校验：拒绝悬空引用、循环节点及超出渲染预算的缓冲 ----
const sizes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
const widths={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16};
function reference(list,index,label){if(!Number.isInteger(index)||index<0||index>=(list||[]).length)throw Error('GLB'+label+'索引无效');return list[index];}
function integer(value,min,max){return Number.isInteger(value)&&value>=min&&value<=max;}
function validateAccessors(d){
 for(const a of d.accessors||[]){
  const view=reference(d.bufferViews,a.bufferView,'访问器缓冲'),unit=sizes[a.componentType],width=widths[a.type];
  if(a.sparse)throw Error('GLB暂不支持稀疏访问器，请转为完整缓冲');
  if(!unit||!width||!integer(a.count,1,5000000)||!integer(a.byteOffset||0,0,134217728))throw Error('GLB访问器范围无效');
  const stride=view.byteStride||unit*width;
  if(stride<unit*width||(a.byteOffset||0)+(a.count-1)*stride+unit*width>view.byteLength)throw Error('GLB访问器超出缓冲范围');
 }
}
function validateMeshes(d){
 let vertices=0,primitives=0;
 for(const mesh of d.meshes||[])for(const p of mesh.primitives||[]){
  const position=reference(d.accessors,p.attributes?.POSITION,'POSITION');
  if(position.type!=='VEC3')throw Error('GLB位置访问器格式无效');vertices+=position.count;primitives++;
  for(const id of Object.values(p.attributes||{}))if(reference(d.accessors,id,'顶点属性').count!==position.count)throw Error('GLB顶点属性数量不一致');
  if(p.indices!=null){const a=reference(d.accessors,p.indices,'三角索引');if(a.type!=='SCALAR'||![5121,5123,5125].includes(a.componentType))throw Error('GLB三角索引格式无效');}
  if(p.material!=null)reference(d.materials,p.material,'材质');
  if(p.mode!=null&&!integer(p.mode,0,6))throw Error('GLB网格模式无效');
  for(const target of p.targets||[])for(const id of Object.values(target))reference(d.accessors,id,'形变属性');
 }
 if(vertices>2000000||primitives>4096)throw Error('GLB顶点或绘制批次超出渲染预算');
}
function validateNodes(d){
 for(const node of d.nodes||[]){
  for(const [field,list]of [['mesh','meshes'],['skin','skins'],['camera','cameras']])if(node[field]!=null)reference(d[list],node[field],field);
  for(const id of node.children||[])reference(d.nodes,id,'子节点');
  for(const [key,size]of [['matrix',16],['translation',3],['rotation',4],['scale',3]])if(node[key]!=null&&(!Array.isArray(node[key])||node[key].length!==size||node[key].some(n=>!Number.isFinite(n))))throw Error('GLB节点变换无效');
 }
 const colors=new Map();
 for(let start=0;start<(d.nodes||[]).length;start++){
  const stack=[[start,false]];
  while(stack.length){const [id,exit]=stack.pop();if(exit){colors.set(id,2);continue;}if(colors.get(id)===1)throw Error('GLB节点包含循环引用');if(colors.get(id)===2)continue;colors.set(id,1);stack.push([id,true]);for(const child of d.nodes[id].children||[])stack.push([child,false]);}
 }
 for(const scene of d.scenes||[])for(const id of scene.nodes||[])reference(d.nodes,id,'场景节点');
 if(d.scene!=null)reference(d.scenes,d.scene,'默认场景');
 const pending=[...(d.scenes?.[d.scene||0]?.nodes||[])],seen=new Set();let renderable=false;
 while(pending.length){const id=pending.pop();if(seen.has(id))continue;seen.add(id);const node=reference(d.nodes,id,'场景节点');if(d.meshes?.[node.mesh]?.primitives?.length)renderable=true;pending.push(...(node.children||[]));}
 if(!renderable)throw Error('GLB默认场景缺少可渲染网格');
}
function validateMaterials(d){
 if((d.images||[]).length>256)throw Error('GLB纹理数量超出处理预算');
 for(const image of d.images||[]){reference(d.bufferViews,image.bufferView,'纹理缓冲');if(!['image/png','image/jpeg','image/webp'].includes(image.mimeType))throw Error('GLB纹理格式仅支持PNG/JPEG/WebP');}
 for(const texture of d.textures||[]){
  const source=texture.extensions?.EXT_texture_webp?.source??texture.source;reference(d.images,source,'纹理图片');
  if(texture.sampler!=null)reference(d.samplers,texture.sampler,'纹理采样器');
 }
 const visit=(value,depth=0)=>{if(depth>32)throw Error('GLB材质层级过深');for(const [key,item]of Object.entries(value||{})){if(item&&typeof item==='object'){if(key.endsWith('Texture'))reference(d.textures,item.index,'材质纹理');visit(item,depth+1);}}};
 for(const material of d.materials||[])visit(material);
 for(const skin of d.skins||[]){for(const id of skin.joints||[])reference(d.nodes,id,'骨骼');if(skin.skeleton!=null)reference(d.nodes,skin.skeleton,'骨骼根');if(skin.inverseBindMatrices!=null)reference(d.accessors,skin.inverseBindMatrices,'骨骼矩阵');}
 for(const animation of d.animations||[]){for(const sampler of animation.samplers||[]){reference(d.accessors,sampler.input,'动画输入');reference(d.accessors,sampler.output,'动画输出');}for(const channel of animation.channels||[]){reference(animation.samplers,channel.sampler,'动画采样器');reference(d.nodes,channel.target?.node,'动画目标');}}
}
function validateDocument(document){validateAccessors(document);validateMeshes(document);validateNodes(document);validateMaterials(document);}
module.exports={validateDocument};
