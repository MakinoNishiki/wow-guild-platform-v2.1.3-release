"""CN retail spell mechanics, offline extraction outside git.

Run in the existing private REQ-200 generator folder (classes.json, client.cjs,
*.dbd). Add the missing schemas from wowdev/WoWDBDefs definitions/.
Set WB_ROOT to the project containing scripts/decor/out/room-data and
wow.export-main and WOW_ROOT to the installed retail game if not at the
existing extractor defaults. Run python -X utf8 <this script>, then run
python -X utf8 <metadata.py> in the same directory. No game or website writes.
"""
import hashlib
import json
import mmap
import os
import re
import shutil
import struct
import subprocess
import sys
from collections import Counter
from pathlib import Path

BASE = Path.cwd()
ROOT = BASE / 'mechanics'
BUILD = '12.1.7.71586'
LAYOUT = {
    'SpellEffect':'5362E3D4', 'SpellMisc':'434B3607',
    'SpellCategories':'679EF94C', 'SpellCategory':'B79B78E1',
    'SpellCooldowns':'DC945B8C', 'SpellDuration':'4FDF0951',
    'SpellClassOptions':'1F8E4FD7', 'SpellRadius':'F9A913EE',
    'SpellAuraOptions':'95F4D5E1', 'SpellDescriptionVariables':'33868CFD',
    'SpellXDescriptionVariables':'23F4E51E', 'SpellRange':'ADA13705',
    'SpellTargetRestrictions':'1EAB753E', 'SpellLevels':'7EB86FDC'
}
CACHE = Path(os.environ.get('WOW_ROOT','C:/Azeroth/World of Warcraft'),
             '_retail_','Cache','ADB','zhCN','DBCache.bin')


def extract():
    # The existing external collector deliberately keeps only a few fields
    # from SpellMisc. Keep the full table here, without editing that collector.
    ROOT.mkdir(exist_ok=True)
    for table in LAYOUT:
        schema = table+'.dbd'
        if (BASE/schema).is_file():
            shutil.copyfile(BASE/schema, ROOT/schema)
        if not (ROOT/schema).is_file():
            raise FileNotFoundError(schema)
    src = (BASE/'client.cjs').read_text(encoding='utf-8-sig')
    src,n = re.subn(r"if\(t==='SpellMisc'\)row=\{[^\n]*\};",'',src)
    assert n == 1 and src.count('const out=path.join(dir,s.build.Version)') == 1
    src = src.replace('const out=path.join(dir,s.build.Version)',
                      "const out=path.join(dir,'original',s.build.Version)")
    (ROOT/'extract.cjs').write_text(src,encoding='utf-8')
    subprocess.run(['node','--max-old-space-size=5600','extract.cjs',*LAYOUT],
                   check=True,cwd=ROOT,env={**os.environ,'REFRESH':'1'})


def hotfixes(data):
    assert data[:8] == b'XFTH\x09\x00\x00\x00'
    assert struct.unpack_from('<I',data,8)[0] == int(BUILD.split('.')[-1])
    pos = data.find(b'XFTH',12)
    assert pos >= 12
    changes = {}
    while pos+32 <= len(data):
        assert data[pos:pos+4] == b'XFTH'
        table,row,size,status = struct.unpack_from('<4I',data,pos+16)
        changes.setdefault(table,{})[row] = (status,data[pos+32:pos+32+size])
        pos += 32+size
    assert pos == len(data)
    return changes


def decoder(table, layout):
    # For these layouts the local cache stores fields in DBD order with
    # full widths and the parent relation last. Non-inline ID is in the header.
    dbd = (ROOT/(table+'.dbd')).read_text(encoding='utf-8-sig')
    block = dbd.split('LAYOUT '+layout+'\n',1)[1].split('\n\n')[0]
    cols = []
    for raw in block.splitlines():
        if not raw or raw.startswith(('BUILD ','$noninline,id$')):
            continue
        m = re.fullmatch(r'(?:\$noninline,relation\$)?(\w+)(?:<(u?)(8|16|32)>)?(?:\[(\d+)\])?', raw)
        assert m,raw
        name,unsigned,bits,n = m.groups()
        fmt = {'8':'b','16':'h','32':'i',None:'f'}[bits]
        if unsigned:
            fmt = fmt.upper()
        if not bits:
            assert re.search(r'(?m)^float '+name+r'\b',dbd)
        cols.append((name,struct.Struct('<'+(n or '')+fmt),bool(n)))
    def parse(row,buf):
        out = {'ID':row}
        offset = 0
        for name,fmt,arr in cols:
            values = fmt.unpack_from(buf,offset)
            out[name] = values if arr else values[0]
            offset += fmt.size
        assert offset == len(buf),(table,row,offset,len(buf))
        return out
    return parse


def merge(table, changes, cache_digest):
    source = ROOT/'original'/BUILD/('zhCN-'+table+'.json')
    dest = ROOT/BUILD/source.name
    temp = dest.with_suffix('.json.tmp')
    with source.open('rb') as stream, mmap.mmap(stream.fileno(),0,access=mmap.ACCESS_READ) as raw:
        start = raw.find(b',"rows":[')
        assert 0 < start < 2048 and raw[-2:] == b']}'
        head = json.loads(raw[:start]+b'}')
        md = head['meta']
        assert head['build']==BUILD and md['layout']==LAYOUT[table] and md['wdc']=='WDC5'
        assert md['dbd'] == hashlib.sha256((ROOT/(table+'.dbd')).read_bytes()).hexdigest()
        updates = changes.get(md['tableHash'],{})
        parse = decoder(table,md['layout']) if updates else None
        assert all(st in (1,2,3) and (st==1)==bool(blob) for st,blob in updates.values())
        # Only status 1 provides a new row. Non-data tombstones are excluded.
        patches = {i:parse(i,blob) for i,(status,blob) in updates.items() if status==1}
        md['hotfix'] = dict(cache=cache_digest,counts=dict(Counter(s for s,b in updates.values())))
        with temp.open('wb') as out:
            out.write(json.dumps(head,separators=(',',':')).encode()[:-1]+b',"rows":[')
            # Preserve the original row bytes where possible. These DB2 tables
            # are flat with ID first, so a row has no nested objects.
            begin = start+len(b',"rows":[')
            pos = begin
            first = True
            replaced = set()
            for m in re.finditer(br'\{"ID":(\d+),',raw):
                row = int(m.group(1))
                if row not in updates:
                    continue
                end = raw.find(b'}',m.start())+1
                assert end>m.start() and raw[end:end+1] in (b',',b']')
                if pos < m.start():
                    if not first:
                        out.write(b',')
                    out.write(raw[pos:m.start()-1])
                    first = False
                if row in patches:
                    assert patches[row].get('SpellID') == json.loads(raw[m.start():end]).get('SpellID')
                replaced.add(row)
                pos = end+1
            if pos < len(raw)-2:
                if not first:
                    out.write(b',')
                out.write(raw[pos:len(raw)-2])
                first = False
            for row,patch in patches.items():
                if not first:
                    out.write(b',')
                out.write(json.dumps(patch,separators=(',',':'),allow_nan=False).encode())
                first = False
            out.write(b']}')
        print(table,'updates',len(patches),'removed IDs',len(updates)-len(patches),'matched IDs',len(replaced),flush=True)
    temp.replace(dest)


if __name__=='__main__':
    assert BASE.resolve() != Path(__file__).resolve().parents[2]
    assert json.loads((BASE/'classes.json').read_bytes())['version'] == BUILD
    if sys.argv[1:]!=['--cache-only']:
        extract()
    cache = CACHE.read_bytes()
    changes = hotfixes(cache)
    (ROOT/BUILD).mkdir(exist_ok=True)
    for name in LAYOUT:
        merge(name,changes,hashlib.sha256(cache).hexdigest())
