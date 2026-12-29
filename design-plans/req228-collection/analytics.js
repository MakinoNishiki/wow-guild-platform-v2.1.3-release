// 仅公开页装载。自动悬停、视角、返回等高频操作留在本机，搜索词和搭配内容不经此接口。
(function () {
  'use strict';
  if (!['/library/collection/','/collection/'].includes(location.pathname)) return;
  let opened = false;
  window.WBCollectionTrack = function (action) {
    switch (action) {
      case 'open':
        if (!opened) window.WBTrack?.pageView('index:collection');
        opened = true;
        break;
      case 'recent_view': window.WBTrack?.event('collection_recent_view'); break;
      case 'recent_open': window.WBTrack?.event('collection_recent_open'); break;
      case 'recent_item': window.WBTrack?.event('collection_recent_item'); break;
      case 'recent_back': window.WBTrack?.event('collection_recent_back'); break;
      case 'scope': window.WBTrack?.event('collection_scope'); break;
      case 'filter': window.WBTrack?.event('collection_filter'); break;
      case 'season': window.WBTrack?.event('collection_season'); break;
      case 'instance': window.WBTrack?.event('collection_instance'); break;
      case 'page': window.WBTrack?.event('collection_page'); break;
      case 'page_size': window.WBTrack?.event('collection_page_size'); break;
      case 'library_drops': window.WBTrack?.event('library_drops'); break;
      case 'library_sets': window.WBTrack?.event('library_sets'); break;
      case 'library_shop': window.WBTrack?.event('library_shop'); break;
      case 'home': window.WBTrack?.event('collection_home'); break;
      case 'search': window.WBTrack?.event('collection_search'); break;
      case 'empty': window.WBTrack?.event('collection_empty'); break;
      case 'item': window.WBTrack?.event('collection_item'); break;
      case 'dye': window.WBTrack?.event('collection_dye'); break;
      case 'model': window.WBTrack?.event('collection_model'); break;
      case 'source': window.WBTrack?.event('collection_source'); break;
      case 'light': window.WBTrack?.event('collection_light'); break;
      case 'illusion': window.WBTrack?.event('collection_illusion'); break;
      case 'illusion_ready': window.WBTrack?.event('collection_illusion_ready'); break;
      case 'illusion_switch': window.WBTrack?.event('collection_illusion_switch'); break;
      case 'illusion_compare': window.WBTrack?.event('collection_illusion_compare'); break;
      case 'illusion_pause': window.WBTrack?.event('collection_illusion_pause'); break;
      case 'illusion_page': window.WBTrack?.event('collection_illusion_page'); break;
      case 'illusion_filter': window.WBTrack?.event('collection_illusion_filter'); break;
      case 'slot_search': window.WBTrack?.event('collection_slot_search'); break;
      case 'slot_empty': window.WBTrack?.event('collection_slot_empty'); break;
      case 'slot_pick': window.WBTrack?.event('collection_slot_pick'); break;
      case 'shop_try': window.WBTrack?.event('collection_try'); break;
      case 'shop_body': window.WBTrack?.event('collection_body'); break;
      case 'shop_save': window.WBTrack?.event('collection_save'); break;
      case 'shop_share': window.WBTrack?.event('collection_share'); break;
      case 'shop_import': window.WBTrack?.event('collection_import'); break;
      case 'shop_receive': window.WBTrack?.event('collection_receive'); break;
      case 'outfit': window.WBTrack?.event('collection_outfit'); break;
      case 'retry': window.WBTrack?.event('collection_retry'); break;
      case 'error': window.WBTrack?.event('collection_error'); break;
    }
  };
})();
