"""REQ-260. Build the optional icon lookup without changing the live recipe index."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy

HERE = Path(__file__).resolve().parent
source = runpy.run_path(str(HERE / 'build-recipes.py'))
VERSION, require = source['VERSION'], source['require']


def lookup(book, items, sparse, hotfix):
    require(book['build'] == items['build'] == VERSION and items['meta']['name'] == 'Item',
            'Check Item version against recipes')
    ids = {int(i) for i in book['materials']}
    require(not ids.intersection(hotfix[items['meta']['tableHash']]), 'Review ingredient hotfixes')
    rows = [(row['ID'], row['IconFileDataID']) for row in items['rows'] if row['ID'] in ids]
    icons = dict(rows)
    require(len(rows) == len(ids) and set(icons) == ids, 'Missing or duplicate ingredient')
    require(all(type(i) is int and i > 0 for i in icons.values()), 'Invalid IconFileDataID')
    # The same texture can belong to items of different rarities. Never key
    # OverallQualityID by icon, profession rank or the finished piece.
    require(sparse['build'] == VERSION and sparse['meta']['name'] == 'ItemSparse',
            'Check ItemSparse version against recipes')
    changes = hotfix[sparse['meta']['tableHash']]
    quality = {}
    names = set(book['materials'].values())
    alternatives = set()
    for row in sparse['rows']:
        item = row['ID']
        name = row.get('Display_lang', row.get('name'))
        if item not in ids and (not row.get('ModifiedCraftingReagentItemID', row.get('cat')) or name not in names):
            continue
        require(item not in changes, 'Review ItemSparse hotfix for ' + str(item))
        q = row['OverallQualityID']
        require(type(q) is int and 0 <= q <= 7, 'Invalid item rarity ' + str(item))
        if item in ids:
            require(book['materials'][str(item)] == name and item not in quality,
                    'Mismatched or duplicate ingredient ' + str(item))
            quality[item] = q
        else:
            alternatives.add((name, q))
    require(set(quality) == ids, 'Missing ingredient rarity')
    require(alternatives <= {(book['materials'][str(i)], q) for i, q in quality.items()},
            'Review rarity of interchangeable reagents')
    return {i: [icon, quality[i]] for i, icon in icons.items()}


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('item', type=Path)
    cli.add_argument('sparse', type=Path, help='zhCN ItemSparse with ID, Display_lang and OverallQualityID')
    cli.add_argument('cache', type=Path)
    cli.add_argument('output', type=Path)
    args = cli.parse_args()
    icons = lookup(source['read'](HERE.parent.parent / 'js/decorRecipes.json'),
                   source['read'](args.item), source['read'](args.sparse), source['changes'](args.cache))
    data = json.dumps(icons, sort_keys=True, separators=(',', ':')).encode('ascii')
    args.output.write_bytes(data)
    print(len(icons), len({v[0] for v in icons.values()}), len(data), hashlib.sha256(data).hexdigest())
