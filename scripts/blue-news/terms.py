"""Read the local zhCN creature-name cache. Never copy character data or game assets."""
from pathlib import Path
import re
import struct


def read_names(root):
    result = {}
    for product, folder in [('retail', '_retail_'), ('forever', '_forever_')]:
        path = Path(root, folder, 'Cache/WDB/zhCN/creaturecache.wdb')
        if not path.exists():
            continue
        data = path.read_bytes()
        if data[:4] != b'BOMW' or data[8:12] != b'NChz':
            raise ValueError(f'{folder}: unexpected cache format')
        build = struct.unpack_from('<I', data, 4)[0]
        pos = 24
        terms = {}
        while pos + 8 <= len(data):
            entity, length = struct.unpack_from('<II', data, pos)
            pos += 8
            if not entity and not length:
                break
            if length > len(data) - pos:
                raise ValueError(f'{folder}: incomplete record')
            record = data[pos:pos + length]
            pos += length
            # The first localized name follows 15 fixed bytes in these cache layouts.
            if len(record) <= 15:
                continue
            try:
                name = record[15:].split(b'\0', 1)[0].decode('utf8')
            except UnicodeDecodeError:
                continue
            if re.fullmatch(r'[\u3400-\u9fffA-Za-z0-9 ·•’「」\-]{2,64}', name) and re.search(r'[\u3400-\u9fff]', name):
                terms[str(entity)] = name
        result[product] = {'build': build, 'locale': 'zhCN', 'type': 'npc', 'names': terms}
    return result


def local_name(catalog, product, build, kind, entity):
    terms = catalog.get(product, {})
    if terms.get('build') == build and terms.get('type') == kind:
        return terms['names'].get(str(entity))
    return None


def cached_spell_names(game_root, product):
    """Read zhCN SpellName upserts from the selected product's v9 hotfix cache."""
    folder = {'forever': '_forever_', 'retail': '_retail_'}[product]
    data = Path(game_root, folder, 'Cache/ADB/zhCN/DBCache.bin').read_bytes()
    if data[:8] != b'XFTH\x09\x00\x00\x00':
        raise ValueError('Unsupported hotfix cache header')
    build, = struct.unpack_from('<I', data, 8)
    names = {}
    # V9 entries start after the 32-byte hash in the file header.
    pos = data.find(b'XFTH', 12)
    while pos >= 0 and pos + 32 <= len(data):
        if data[pos:pos + 4] != b'XFTH':
            raise ValueError('Invalid hotfix record boundary')
        table, entity, size, status = struct.unpack_from('<4I', data, pos + 16)
        end = pos + 32 + size
        if end > len(data):
            raise ValueError('Truncated hotfix entry')
        if table == 0x46C66698:
            if status == 1 and size:
                names[entity] = data[pos + 32:end].rstrip(b'\x00').decode('utf8')
            elif status != 1:
                names.pop(entity, None)
        pos = end
    return build, names
