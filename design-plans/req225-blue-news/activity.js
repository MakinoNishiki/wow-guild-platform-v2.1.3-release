'use strict';

// The portal and the reader share the reader's existing per-article view keys.
function createBluePostActivity(readerPath) {
  const prefix = 'blue-news.v2.' + readerPath + '.';
  const fallback = new Map();
  const replyPrefix = prefix + 'reply.';
  const draftPrefix = 'blue-news.draft.v1.' + readerPath + '.';
  const replies = new Map();
  const paths = {
    views: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/>',
    likes: '<path d="M12 20.5 3.7 12.4C-2 6.4 5.9-.7 12 6.2 18.1-.7 26 6.4 20.3 12.4Z"/>',
    comments: '<path d="M20 15a3 3 0 0 1-3 3H9l-5 3v-4a3 3 0 0 1-2-3V7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3Z"/>'
  };

  function read(key) {
    if (fallback.has(key)) return fallback.get(key);
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? undefined : JSON.parse(raw);
    }
    catch { return fallback.get(key); }
  }
  function write(key, value) {
    try {
      if (value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
      fallback.delete(key);
      return true;
    } catch {
      fallback.set(key, value);
      return false;
    }
  }
  function reloadReplies() {
    replies.clear();
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(replyPrefix)) replies.set(key, read(key));
      }
    } catch {}
    for (const [key, value] of fallback) {
      if (key.startsWith(replyPrefix) && !replies.has(key)) replies.set(key, value);
    }
  }
  function saveReply(id, url, text, time) {
    const key = replyPrefix + id;
    const reply = {id, url, text, time};
    write(key, reply);
    replies.set(key, reply);
  }
  function newId() {
    return Array.from(crypto.getRandomValues(new Uint32Array(4)), word => word.toString(16)).join('-');
  }
  function getDraft(url) {
    const key = draftPrefix + url;
    const draft = read(key);
    if (draft && read(replyPrefix + draft.id) !== undefined) {
      // The comment was saved, even if the page closed before the draft was removed.
      write(key, undefined);
      return null;
    }
    return draft ? {id: draft.id, text: draft.text, stored: !fallback.has(key)} : null;
  }
  function saveDraft(url, text) {
    const draft = text ? {id: newId(), text} : undefined;
    const stored = write(draftPrefix + url, draft);
    return draft ? {...draft, stored} : null;
  }
  function migrateSession() {
    // Older previews kept a set of likes and arrays of plain comment strings.
    try {
      const likes = JSON.parse(sessionStorage.getItem(prefix + 'likes') || '[]');
      for (const url of likes) {
        const key = prefix + 'liked.' + url;
        if (read(key) === undefined) write(key, true);
      }
      const threads = JSON.parse(sessionStorage.getItem(prefix + 'comments') || '[]');
      for (const [url, messages] of threads) {
        messages.forEach((text, i) => {
          // Derive a stable migration ID without retaining deleted text in its key.
          let hash = 2166136261;
          for (let j = 0; j < text.length; j++) hash = Math.imul(hash ^ text.charCodeAt(j), 16777619);
          const id = 'legacy:' + JSON.stringify([url, i, hash >>> 0]);
          if (read(replyPrefix + id) === undefined) saveReply(id, url, text, i);
        });
      }
      if (!fallback.size) {
        sessionStorage.removeItem(prefix + 'likes');
        sessionStorage.removeItem(prefix + 'comments');
      }
    } catch {}
  }
  function comments(url) {
    return [...replies.values()].filter(reply => reply?.url === url)
      .sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
  }
  function liked(url) { return read(prefix + 'liked.' + url) === true; }
  function views(url) { return read(prefix + 'views.' + url)?.count || 0; }
  function recordView(url) {
    const key = prefix + 'views.' + url;
    const last = read(key);
    const now = Date.now();
    if (last?.count && now - last.time < 30 * 60 * 1000) return;
    write(key, {count: (last?.count || 0) + 1, time: now});
  }
  function stats(url) {
    const row = document.createElement('span');
    row.className = 'news-stats';
    row.dataset.article = url;
    for (const [key, label] of [['views','浏览'], ['likes','点赞'], ['comments','评论']]) {
      const metric = document.createElement('span');
      metric.dataset.stat = key;
      metric.title = label;
      metric.setAttribute('role','img');
      metric.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">' + paths[key] + '</svg><b></b>';
      row.append(metric);
    }
    updateStats(row);
    return row;
  }
  function updateStats(row) {
    const url = row.dataset.article;
    const totals = [views(url), Number(liked(url)), comments(url).length];
    row.querySelectorAll('[data-stat]').forEach((metric, i) => {
      metric.querySelector('b').textContent = totals[i];
      metric.setAttribute('aria-label', metric.title + ' ' + totals[i]);
    });
  }
  function watch(refresh) {
    addEventListener('pageshow', () => { reloadReplies(); refresh(); });
    addEventListener('storage', event => {
      if (event.key !== null && !event.key.startsWith(prefix)) return;
      if (event.key === null) fallback.clear();
      else fallback.delete(event.key);
      reloadReplies();
      refresh();
    });
  }
  migrateSession();
  reloadReplies();
  return {
    stats, updateStats, views, recordView, liked, comments, watch, getDraft, saveDraft,
    toggleLike(url) { write(prefix + 'liked.' + url, !liked(url)); },
    addComment(url, text, id = newId()) {
      const key = replyPrefix + id;
      if (read(key) === undefined) {
        const reply = {id, url, text, time: Date.now()};
        // Publication succeeds only after a durable write. On failure the draft is still editable.
        localStorage.setItem(key, JSON.stringify(reply));
        replies.set(key, reply);
      }
      if (read(draftPrefix + url)?.id === id) write(draftPrefix + url, undefined);
    },
    removeComment(id) {
      // A tombstone also prevents an older open tab from restoring a deleted reply.
      write(replyPrefix + id, null);
      replies.delete(replyPrefix + id);
    }
  };
}
