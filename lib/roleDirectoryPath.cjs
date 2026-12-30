'use strict';
const path=require('node:path');

// Same private writable mount as guide uploads. Never fall back to an app or static path.
function directoryPath(env=process.env){
  const dir=env.WB_CN_DIRECTORY;
  if(dir==='off')return '';
  if(dir)return dir;
  const root=env.WB_PORTAL_RESOURCE_ROOT;
  return root&&path.isAbsolute(root)?path.join(root,'.keystone-cn'):'';
}
module.exports={directoryPath};
