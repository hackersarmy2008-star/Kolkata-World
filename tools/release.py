"""Build a standalone ZIP and separate core + HD bundles from an npm run build."""
import json
import sys
import zipfile
from pathlib import Path

dest=Path(sys.argv[1] if len(sys.argv)>1 else '.')
dest.mkdir(exist_ok=True,parents=True)
dist=Path('dist')
inventory=json.loads((dist/'runtime.json').read_text())['files']
for filename,meta in inventory.items():
    assert (dist/filename).stat().st_size==meta['bytes'],filename
def save(name,files):
    output=dest/f'Kolkata-V6-{name}.zip'
    with zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
        for f in sorted(files):
            archive.write(f,f.relative_to(dist))
    with zipfile.ZipFile(output) as archive:
        assert archive.testzip() is None
        print(name,len(archive.filelist),sum(i.file_size for i in archive.filelist),output.stat().st_size,flush=True)
save('standalone',[p for p in dist.rglob('*') if p.is_file()])
save('core',[dist/'runtime.json']+[dist/f for f,m in inventory.items() if m['pack']=='core'])
save('hd',[dist/f for f,m in inventory.items() if m['pack']=='hd'])
