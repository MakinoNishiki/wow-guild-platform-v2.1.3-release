'use strict';
// In-memory tests; no access to the game, staged files or database.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {BUILD}=require('./build-sockets.cjs');
const {inspect}=require('./verify-client-sockets.cjs');
function fixture() {
  const tables={
    ItemSparse:new Map([[268265,{Display_lang:'测试项链',InventoryType:2,SocketType:[7,0,0]}]]),
    ItemBonusTree:new Map([[5837,{Flags:4,InventoryTypeSlotMask:(1<<2)|(1<<11)}]]),
    ItemBonusTreeNode:new Map([
      [1,{ParentItemBonusTreeID:5837,ChildItemBonusListID:13668}],
      [30278,{ParentItemBonusTreeID:6214,ChildItemBonusListID:13987}]
    ]),
    ItemBonus:new Map([
      [1,{ParentItemBonusListID:13668,Type:6,Value:[1,7,0,0]}],
      [2,{ParentItemBonusListID:13987,Type:23,Value:[237622]}]
    ]),
    ItemXBonusTree:new Map([[1,{ItemID:268265,ItemBonusTreeID:5837}],[2,{ItemID:268265,ItemBonusTreeID:6214}]]),
    ChallengeModeItemBonusOverride:new Map()
  };
  const raw=[{id:268265,name:'测试项链',source:'raid',season:'S2',sockets:2}];
  return [{client:BUILD,tables},{raw,reviewed:structuredClone(raw)}];
}
test('exact old build matches; different build always needs review',()=>{
  const [data,catalog]=fixture();
  const matched=inspect(data,catalog);
  assert.equal(matched.needsReview,false);
  assert.equal(matched.neck.native,1);
  assert.equal(matched.neck.sockets,2);
  assert.equal(matched.secondEffect,true);
  assert.equal(inspect({...data,client:'other'},catalog).needsReview,true);
});
test('conditional nodes cannot grant fixed sockets; missing effect is reported',()=>{
  const [data,catalog]=fixture();
  data.tables.ItemBonusTreeNode.get(1).ItemCreationContextGroupID=7;
  data.tables.ItemBonusTreeNode.delete(30278);
  const report=inspect(data,catalog);
  assert.equal(report.needsReview,true);
  assert.equal(report.secondEffect,false);
  assert.deepEqual(report.groups[0].slots,[{id:268265,stored:2,client:1}]);
});
test('matching names do not suppress missing IDs; aliases never overwrite either source',()=>{
  const [data,catalog]=fixture();
  catalog.raw.push({...catalog.raw[0],id:27});
  catalog.reviewed[0].name='网站译名';
  const report=inspect(data,catalog);
  assert.equal(report.total,2);
  assert.deepEqual(report.groups[0].missing,[27]);
  assert.deepEqual(report.groups[1].names,[{id:268265,stored:'网站译名',client:'测试项链'}]);
  assert.equal(report.needsReview,true);
});
test('cross-season assignments for the same ID require manual reconciliation',()=>{
  const [data,catalog]=fixture();
  catalog.reviewed[0].season='S1';
  assert.throws(()=>inspect(data,catalog),/跨来源或赛季/);
});
