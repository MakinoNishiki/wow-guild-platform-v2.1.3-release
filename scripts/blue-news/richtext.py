"""Produce a balanced HTML fragment for the blue-post reader."""
import html
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

ALLOWED = set('h2 h3 p blockquote ul ol li table thead tbody tr th td strong img'.split())
HIDDEN = {'script', 'style', 'iframe', 'template', 'svg', 'math', 'object', 'noscript'}
IMAGE_HOSTS = ('blizzard.com', 'blizzard.cn', 'blz-contentstack.com', 'battle.net',
               'bnetcmsus-a.akamaihd.net', 'netease.com', 'blzstatic.cn', 'blzstatic.com')


def image_url(value, base):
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


class ArticleParser(HTMLParser):
    def __init__(self, base, detail_only):
        super().__init__(convert_charrefs=True)
        self.base = base
        self.detail_only = detail_only
        self.depth = 0
        self.hidden = []
        self.stack = []
        self.parts = []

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
        if tag in HIDDEN:
            self.hidden.append(tag)
        elif tag == 'div' and self.detail_only:
            self.depth += 1
        elif tag == 'br':
            self.parts.append(' ')
        elif tag == 'img':
            src = image_url(attrs.get('src') or '', self.base)
            if src:
                self.parts.append('<img src="{}" alt="{}" loading="lazy" referrerpolicy="no-referrer">'.format(
                    html.escape(src, quote=True), html.escape(attrs.get('alt') or '', quote=True)))
        elif tag in ALLOWED:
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
        if not self.hidden and (not self.detail_only or self.depth):
            self.parts.append(html.escape(text, quote=False))


def sanitize_article(markup, base_url, *, detail_only=False):
    parser = ArticleParser(base_url, detail_only)
    parser.feed(markup)
    parser.close()
    parser.close_until()
    return ''.join(parser.parts).strip()
