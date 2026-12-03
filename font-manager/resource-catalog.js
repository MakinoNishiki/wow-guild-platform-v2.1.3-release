// ---- REQ-221：已发布字体目录替换初始快照，原件与样张按同一版本绑定 ----
(() => {
 'use strict';
 let licenseUrls=[];
 async function prepare(){
  if(!/^https?:$/.test(location.protocol))return;
  const catalog=await window.ResourceCatalog.load();if(!catalog.managed)return;
  for(const url of licenseUrls)URL.revokeObjectURL(url);licenseUrls=[];
  const fonts=[],sources=Object.create(null);
  for(const entry of ResourceCatalog.rows('font').filter(e=>!e.deleted)){
   const original=ResourceCatalog.slot('font',entry.key,'original');if(!original)continue;
   const sample=ResourceCatalog.slot('font',entry.key,'sample');
   const font={...entry.data,...original.metadata,...sample?.metadata,n:entry.data.name||entry.data.n,resourceKey:entry.key};
   if(sample){font.sampleUrl=sample.url;delete font.pack;delete font.r;delete font.p;delete font.ink;}
   let license=font.licenseUrl||font.u||font.legacySource?.[3]||'';
   if(!license&&font.licenseText){license=URL.createObjectURL(new Blob([font.licenseText],{type:'text/plain;charset=utf-8'}));licenseUrls.push(license);}
   fonts.push(font);sources[font.n]=[original.id,font.h||font.source||'',original.url,license];
  }
  window.FONT_REVIEW.splice(0,window.FONT_REVIEW.length,...fonts);
  window.WBFontSources=sources;
 }
 window.ResourceFontCatalog={prepare};
})();
