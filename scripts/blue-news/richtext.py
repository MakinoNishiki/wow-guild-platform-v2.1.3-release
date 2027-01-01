"""Produce a balanced HTML fragment for the blue-post reader."""
import html
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

ALLOWED = set('h2 h3 p blockquote ul ol li table thead tbody tr th td strong img'.split())
HIDDEN = {'script', 'style', 'iframe', 'template', 'svg', 'math', 'object', 'noscript'}
IMAGE_HOSTS = ('blizzard.com', 'blizzard.cn', 'blz-contentstack.com', 'battle.net',
               'bnetcmsus-a.akamaihd.net', 'netease.com', 'blzstatic.cn', 'blzstatic.com')


FORUM_TOPICS = 'https://us.forums.blizzard.com/en/wow/t/'
FLOOR_URL = re.compile(re.escape(FORUM_TOPICS) + r'[1-9][0-9]*/[1-9][0-9]*')
TOPIC_URL = re.compile(re.escape(FORUM_TOPICS) + r'(?:(?:[a-zA-Z0-9-]|%E2%80%93)+/)?([1-9][0-9]*)/?')


NEWS_URL = re.compile(r'https://worldofwarcraft\.blizzard\.com/(?:en-us/)?news/[1-9][0-9]*/')


def reviewed_news_links(catalog):
    """Allow only the exact official news permalinks reviewed for this floor."""
    approved = {}
    for source, entry in catalog.items():
        if 'reviewedReferences' in entry:
            continue
        if not FLOOR_URL.fullmatch(source) or 'reviewedTopicLink' in entry or 'reviewedTopicHttpSource' in entry:
            continue
        if 'reviewedNewsLinks' in entry:
            links = entry['reviewedNewsLinks']
            if ('reviewedNewsLink' not in entry and isinstance(links, list) and len(links) > 1
                    and all(isinstance(link, str) and NEWS_URL.fullmatch(link) for link in links)):
                # Unlocalized links can redirect zh-CN clients to a missing article.
                # Editors check both spellings. Only insert the locale on the same host and ID.
                targets = [link.replace('.com/news/', '.com/en-us/news/') for link in links]
                if len(set(targets)) == len(links):
                    approved[source] = {**dict(zip(links, targets)), **{url: url for url in targets}}
            continue
        href = entry.get('reviewedNewsLink')
        if isinstance(href, str) and NEWS_URL.fullmatch(href):
            approved[source] = href
    return approved


def reviewed_topic_links(catalog):
    """Only the editor's exact forum link to an indexed topic, never a URL from translated HTML."""
    approved = {}
    for source, entry in catalog.items():
        if 'reviewedReferences' in entry or 'reviewedNewsLinks' in entry or 'reviewedNewsLink' in entry:
            continue
        href = entry.get('reviewedTopicLink')
        if not isinstance(href, str) or not FLOOR_URL.fullmatch(source):
            continue
        match = TOPIC_URL.fullmatch(href)
        if match and FORUM_TOPICS + match[1] + '/1' in catalog:
            approved[source] = href
    return approved


# Mixed news and forum references. The two encoded direction markers occur
# around account names in the forum's own slugs. No other escapes are added.
SERIES_TOPIC = re.compile(re.escape(FORUM_TOPICS) + r'(?:[a-zA-Z0-9-]|%E2%80%AA|%E2%80%AC)+/([1-9][0-9]*)/')
CN_NEWS = re.compile(r'https://wow\.blizzard\.cn/news/[0-9]{8}/[0-9]+_[0-9]+\.html')
CN_PDF = re.compile(r'https://wow\.res\.netease\.com/images/[0-9]{8}/'
                    r'(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|[0-9]{13}_[a-f0-9]{10})\.pdf')


def reviewed_references(catalog):
    approved = {}
    legacy = {'reviewedTopicLink','reviewedTopicHttpSource','reviewedNewsLink','reviewedNewsLinks'}
    for source, entry in catalog.items():
        links = entry.get('reviewedReferences')
        if (not FLOOR_URL.fullmatch(source) or not isinstance(links,list) or len(links)<2
                or legacy.intersection(entry) or entry.get('product') not in ('retail','forever')):
            continue
        pairs = {}
        topics = set()
        for href in links:
            if not isinstance(href,str):
                break
            topic = SERIES_TOPIC.fullmatch(href)
            if topic:
                destination = FORUM_TOPICS + topic[1] + '/1'
                if (destination in topics or destination == source
                        or catalog.get(destination,{}).get('product') != entry['product']):
                    break
                topics.add(destination)
                target = href
            elif NEWS_URL.fullmatch(href if href.endswith('/') else href+'/'):
                target = href.replace('.com/news/', '.com/en-us/news/').rstrip('/') + '/'
            else:
                break
            if target in pairs:
                break
            pairs[href] = pairs[target] = target
        else:
            if 0 < len(topics) < len(links):
                approved[source] = pairs
    return approved


# Exact public originals from the beta recap. Do not trust the entire CDN.
BETA_RECAP = FORUM_TOPICS + '2390466/1'
BETA_IMAGES = (
    'https://d2ertrwg9e34np.cloudfront.net/original/1X/b1fe09754ac84c51aac38a58e60bd32626cfaec2.jpeg',
    'https://d2ertrwg9e34np.cloudfront.net/original/1X/7447af4906a37d3110a9dd6974a43e5c1e905040.jpeg',
)


# Hand-reviewed official destinations. Only preserve an exact pair present
# in the post. Forum redirects, arbitrary query strings and attributes stay stripped.
_catalog = Path(__file__).with_name('translations.zh-CN.json')
# One systemd invocation can span a deploy. Pin the approved editions and the
# exact URL pairs together until the next worker process starts.
_editions = json.loads(_catalog.read_text(encoding='utf8')) if _catalog.is_file() else None


def reviewed_catalog():
    if _editions is None:
        raise FileNotFoundError(_catalog)
    return _editions


REVIEWED_LINKS = {
    **reviewed_topic_links(_editions or {}),
    **reviewed_news_links(_editions or {}),
    **reviewed_references(_editions or {}),
    'https://us.forums.blizzard.com/en/wow/t/2328972/61':
        'https://www.reddit.com/r/wow/comments/1v2xfpr/comment/oyznmbe/',
    # Archived link as printed by Blizzard. The public board now returns 404.
    'https://us.forums.blizzard.com/en/wow/t/2352595/1':
        'https://us.forums.blizzard.com/en/wow/c/in-development/wow-forever-beta-discussion/349',
    'https://us.forums.blizzard.com/en/wow/t/2400905/1': 'https://www.twitch.tv/warcraft',
    'https://us.forums.blizzard.com/en/wow/t/2429074/567':
        'https://us.forums.blizzard.com/en/wow/t/wow-forever-hotfixes-november-23-2026/2403040/',
    'https://us.forums.blizzard.com/en/wow/t/2347306/106':
        'https://gear.blizzard.com/products/wowccl0012-world-of-warcraft-forever-collectors-edition'
        '?utm_source=partner&utm_medium=blog&utm_campaign=wowforever-ce-restock',
}


def matches_reviewed_link(source, href):
    """Check the exact source and approved URL, including reviewed spelling variants."""
    target = REVIEWED_LINKS.get(source)
    if not target or not href:
        return False
    if isinstance(target, dict):
        return href in target
    if href == target:
        return True
    entry = (_editions or {}).get(source, {})
    return (target == entry.get('reviewedTopicLink') and not entry.get('reviewedNewsLink')
            and target.startswith(FORUM_TOPICS) and href == entry.get('reviewedTopicHttpSource')
            and href == 'http:' + target[len('https:'):])


def image_url(value, base):
    if base == BETA_RECAP and value in BETA_IMAGES:
        return value
    try:
        url = urljoin(base, value)
        parts = urlsplit(url)
        host = parts.hostname or ''
        if value and parts.scheme == 'https' and not parts.username and not parts.password:
            if any(host == site or host.endswith('.' + site) for site in IMAGE_HOSTS):
                return url
    except ValueError:
        pass
    return ''


VIDEO_ANCHOR = re.compile(
    r'<a href="https://www\.youtube\.com/watch\?v=[a-zA-Z0-9_-]{11}(?:&amp;t=[1-9][0-9]{0,5})?" '
    r'target="_blank" rel="noopener noreferrer">')


def forum_video(attrs, links):
    """Render one verified Discourse card as a text link without a player or thumbnail."""
    key = attrs.get('data-video-id') or ''
    title = (attrs.get('data-video-title') or '').strip()
    offset = attrs.get('data-video-start-time') or '0'
    if (attrs.get('data-provider-name', 'youtube') != 'youtube' or not title
            or not re.fullmatch(r'[A-Za-z0-9_-]{11}', key)
            or not re.fullmatch(r'0|[1-9][0-9]{0,5}', offset)):
        return ''
    start = '' if offset == '0' else '&t=' + offset
    if links != ['https://www.youtube.com/watch?v=' + key + start]:
        return ''
    return video_link(key, title, offset)


class ArticleParser(HTMLParser):
    def __init__(self, base, detail_only, raw_forum=False):
        super().__init__(convert_charrefs=True)
        self.base = base
        self.detail_only = detail_only
        self.depth = 0
        self.hidden = []
        self.stack = []
        self.parts = []
        self.forum = not detail_only and bool(FLOOR_URL.fullmatch(base))
        self.raw_forum = raw_forum
        self.card_depth = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if self.detail_only and not self.depth:
            if tag == 'div' and 'detail' in (attrs.get('class') or '').split():
                self.depth = 1
            return
        if self.hidden:
            if tag in HIDDEN:
                self.hidden.append(tag)
            return
        if self.card_depth:
            if tag == 'div':
                self.card_depth += 1
            if tag == 'a':
                self.card_links.append(attrs.get('href'))
            elif tag != 'img':
                self.card_attrs = {}  # Nested cards or active content invalidate this card.
            return
        if tag in HIDDEN:
            self.hidden.append(tag)
        elif (self.forum and tag == 'div' and not self.stack
              and 'youtube-onebox' in (attrs.get('class') or '').split()):
            self.card_depth = 1
            self.card_attrs = attrs
            self.card_links = []
        elif (self.forum and not self.raw_forum and tag == 'a' and self.stack == ['p']
              and self.parts[-1] == '<p>' and VIDEO_ANCHOR.fullmatch(self.get_starttag_text())):
            # Re-clean our generated video links, never free-form anchors from a raw post.
            self.parts.append(self.get_starttag_text())
            self.stack.append('a')
        elif (tag == 'a' and 'a' not in self.stack and CN_NEWS.fullmatch(self.base)
              and CN_PDF.fullmatch(attrs.get('href') or '')):
            href = attrs['href']
            self.parts.append(f'<a href="{href}" target="_blank" rel="noopener noreferrer">')
            self.stack.append('a')
        elif (tag == 'a' and not self.detail_only and 'a' not in self.stack
              and matches_reviewed_link(self.base, attrs.get('href'))):
            target = REVIEWED_LINKS[self.base]
            href = html.escape(target[attrs['href']] if isinstance(target, dict) else target, quote=True)
            self.parts.append(f'<a href="{href}" target="_blank" rel="noopener noreferrer">')
            self.stack.append('a')
        elif tag == 'div' and self.detail_only:
            self.depth += 1
        elif tag == 'br':
            self.parts.append(' ')
        elif tag == 'img':
            src = image_url(attrs.get('src') or '', self.base)
            if src:
                self.parts.append('<img src="{}" alt="{}" loading="lazy" referrerpolicy="no-referrer">'.format(
                    html.escape(src, quote=True), html.escape(attrs.get('alt') or '', quote=True)))
        elif tag in ALLOWED or (tag == 's' and not self.detail_only and FLOOR_URL.fullmatch(self.base)):
            spans = []
            if tag in ('th', 'td'):
                for attr in ('rowspan', 'colspan'):
                    value = attrs.get(attr) or ''
                    if value.isascii() and value.isdigit() and len(value) <= 3 and 1 <= int(value) <= 100:
                        spans.append(f' {attr}="{int(value)}"')
            self.parts.append(f'<{tag}{"".join(spans)}>')
            self.stack.append(tag)

    def close_until(self, tag=None):
        while self.stack:
            current = self.stack.pop()
            self.parts.append(f'</{current}>')
            if current == tag:
                break

    def handle_endtag(self, tag):
        if self.card_depth:
            if tag == 'div':
                self.card_depth -= 1
                if not self.card_depth:
                    self.parts.append(forum_video(self.card_attrs, self.card_links))
            return
        if self.hidden:
            if tag == self.hidden[-1]:
                self.hidden.pop()
            return
        if self.detail_only and not self.depth:
            return
        if self.detail_only and tag == 'div':
            self.depth -= 1
            if not self.depth:
                self.close_until()
        elif tag in self.stack:
            self.close_until(tag)

    def handle_data(self, text):
        if not self.card_depth and not self.hidden and (not self.detail_only or self.depth):
            self.parts.append(html.escape(text, quote=False))


def same_retractions(source, translated):
    """Compare sanitized structure including text positions for withdrawn changes."""
    if '<s>' not in source and '<s>' not in translated:
        return True

    def layout(body):
        return [part if part.startswith('<') else 'text'
                for part in re.split(r'(<[^>]+>)', body) if part.strip()]

    return layout(source) == layout(translated)


def video_link(key, title, offset='0'):
    start = '' if offset == '0' else '&amp;t=' + offset
    return (f'<p><a href="https://www.youtube.com/watch?v={key}{start}" target="_blank" '
            f'rel="noopener noreferrer">{html.escape(title, quote=False)}</a></p>')


def reviewed_video(original, body):
    """Only the original video, fixed-format timestamps and plain editorial prose.
    Never accept URLs or markup from the forum, model output, or another video.
    """
    match = re.fullmatch(r'<p><a href="https://www\.youtube\.com/watch\?v=([\w-]{11})" '
                         r'target="_blank" rel="noopener noreferrer">[^<>]+</a></p>', original, re.ASCII)
    if not match or not isinstance(body, str):
        return None
    key = match[1]
    start = re.match(r'<p><a [^<>]+>([^<>]+)</a></p>', body)
    if not start or start[0] != video_link(key, html.unescape(start[1])):
        return None
    offset = start.end()
    if not body.startswith('<p>魔兽管家整理', offset):
        return None
    last = -1
    prose = False
    while offset < len(body):
        para = re.compile(r'<p>[^<>]+</p>').match(body, offset)
        if para:
            offset = para.end()
            prose = True
            continue
        heading = re.compile(r'<h2><a [^<>]+>([0-9:]{4,8})</a> ([^<>]+)</h2>').match(body, offset)
        if not heading or not prose:
            return None
        stamp = heading[1]
        if not re.fullmatch(r'(?:[1-9][0-9]?:)?[0-5][0-9]:[0-5][0-9]', stamp):
            return None
        seconds = 0
        for unit in stamp.split(':'):
            seconds = seconds * 60 + int(unit)
        expected = (f'<h2><a href="https://www.youtube.com/watch?v={key}&amp;t={seconds}s" '
                    f'target="_blank" rel="noopener noreferrer">{stamp}</a> {heading[2]}</h2>')
        if seconds <= last or heading[0] != expected:
            return None
        offset = heading.end()
        last = seconds
        prose = False
    return body if last >= 0 and prose else None


def sanitize_article(markup, base_url, *, detail_only=False, raw_forum=False):
    parser = ArticleParser(base_url, detail_only, raw_forum)
    parser.feed(markup)
    parser.close()
    parser.close_until()
    return ''.join(parser.parts).strip()
