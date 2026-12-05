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
