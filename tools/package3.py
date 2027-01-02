"""Package either build and its notices. Source archive includes the runtime inputs."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from sys import argv

root = Path(__file__).resolve().parents[1]
output = Path(argv[1] if len(argv)>1 else root).resolve()
output.mkdir(exist_ok=True,parents=True)
docs = [root/name for name in ('PHASE3.md','TRAFFIC.md','LICENSES.md','PHASE3_TESTS.md','PHASE4.md','PHASE4_TESTS.md','TERRAIN_REPAIR_REPORT.md','ROAD_ELEVATION_REPORT.md','WATER_SYSTEM_REPORT.md','PERFORMANCE_REPORT.md','REGRESSION_TEST_REPORT.md','KNOWN_LIMITATIONS.md')]
for target,folder in [('mobile','dist-mobile'),('desktop','dist'),('source','dist')]:
    build = root/folder
    assets = json.loads((build/'runtime.json').read_text())['files']
    assert sum(path.endswith('.glb') for path in assets)==1018
    assert all((build/path).stat().st_size==meta['bytes'] for path,meta in assets.items())
    base = root if target=='source' else build
    if target=='source':
        files = [root/'public'/name for name in assets]+[root/'public/map/terrain.json',root/'public/v6/spawns.json',root/'public/v41/basins.json']
        for directory in ['src','simulator','tools','examples']:
            files.extend(p for p in (root/directory).rglob('*') if p.is_file() and '__pycache__' not in p.parts)
        for pattern in ('*.md','*.html','package*.json','vite.config.js','eslint.config.js'):
            files.extend(root.glob(pattern))
    else:
        files = [p for p in build.rglob('*') if p.is_file()]
    dest=output/('Velocity-Kolkata-Phase41-'+target+'.zip')
    with ZipFile(dest,'w',compression=ZIP_DEFLATED,compresslevel=3) as archive:
        for p in sorted(set(files)):
            archive.write(p,p.relative_to(base))
        for p in (root/'docs/phase41').glob('*'):
            archive.write(p,p.relative_to(root))
        if target!='source':
            for p in docs+list((root/'simulator/licenses').glob('*.txt')):
                archive.write(p,p.relative_to(root))
    with ZipFile(dest) as archive:
        assert archive.testzip() is None
    print(dest, dest.stat().st_size, flush=True)
