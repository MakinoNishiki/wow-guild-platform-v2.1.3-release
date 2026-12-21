(() => {
'use strict';
// Public event names for the shared analytics registry. Never send addresses, refs or user text.
const events={
 job:['guide_job','攻略选择职业'],
 spec:['guide_spec','攻略进入专精'],
 filter:['guide_filter','攻略筛选'],
 search:['guide_search','攻略搜索'],
 empty:['guide_empty','攻略搜索无结果'],
 suggest:['guide_suggest','攻略选择联想'],
 read:['guide_read','攻略有效阅读'],
 video:['guide_video','攻略视频加载请求'],
 like:['guide_like','攻略点赞'],
 unlike:['guide_unlike','攻略取消点赞'],
 save:['guide_save','攻略收藏或移动'],
 remove:['guide_remove','攻略移出收藏'],
 folder:['guide_folder','攻略删除收藏夹'],
 comment:['guide_comment','攻略发表评论'],
 uncomment:['guide_uncomment','攻略删除评论'],
 history:['guide_history','攻略删除历史'],
 format:['guide_format','攻略排版'],
 frame:['guide_frame','攻略调整取景'],
 card:['guide_card','攻略插入卡片'],
 outlink:['guide_outlink','攻略打开链接'],
 parse:['guide_parse','攻略读取摘要'],
 parseFail:['guide_parse_fail','攻略摘要读取失败'],
 declare:['guide_declare','攻略内容声明'],
 invalid:['guide_invalid','攻略声明不全'],
 create:['guide_create','攻略创建草稿'],
 draft:['guide_draft','攻略手动保存'],
 auto:['guide_auto','攻略自动同步'],
 restore:['guide_restore','攻略恢复草稿'],
 image:['guide_image','攻略插入图片'],
 cover:['guide_cover','攻略更换封面'],
 insert:['guide_insert','攻略插入内容'],
 preview:['guide_preview','攻略切换发布位'],
 submit:['guide_submit','攻略提交审核'],
 discard:['guide_discard','攻略删除草稿'],
 approve:['guide_approve','攻略审核通过'],
 reject:['guide_reject','攻略退回补充'],
 publish:['guide_publish','攻略发布'],
 revise:['guide_revise','攻略修订'],
 withdraw:['guide_withdraw','攻略撤回'],
 reference:['guide_reference','攻略选择引用'],
 conflict:['guide_conflict','攻略草稿冲突'],
 failure:['guide_failure','攻略写入失败'],
 composer:['guide_composer','攻略打开编辑器'],
 reading:['guide_reading','攻略打开我的阅读'],
 drafts:['guide_drafts','攻略查看草稿箱'],
 review:['guide_review','攻略查看审阅池'],
 post:['guide_post','攻略打开正文']
};
function count(action){
 if(!Object.hasOwn(events,action))return;
 try{window.WBTrack?.event(events[action][0],{});}catch{}
}
window.GuideMetrics={count,events};
})();
