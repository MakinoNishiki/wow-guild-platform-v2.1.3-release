// Use the same opening angle for the detail view and the centered poster.
export function archiveView(view,item) {
  if(item.outfit) {
    view.rotate((item.outfit==='back'?Math.PI:0)+.62,.32);
    view.zoom(.85);
  } else if(item.type==='坐骑'||item.type==='宠物') {
    view.rotate(-.24,.18);
    view.zoom(item.id===207962?1:.84);
  } else {
    view.rotate(-2.1,.22);
    view.zoom(.94);
  }
}
