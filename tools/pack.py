"""Run from repo root with Pillow. Derive mobile assets without changing originals."""
from pathlib import Path
import json
from PIL import Image
root = Path('public')
out = root/'v5'
out.mkdir(exist_ok=True)
def read(p):
    return json.loads((root/p).read_text())
def write(p,data):
    (out/p).write_text(json.dumps(data,separators=(',',':'))+'\n')
buildings = read('map/chunks/buildings_features.json')
manifest = read('optimized/manifest.json')
for c in manifest['chunks']:
    tile = 'chunk_'+c['id']+'.json'
    index = read('map/chunks/'+tile)
    index['footprints'] = {k:buildings[k] for k in index.get('buildings',[])}
    write(tile,index)
import subprocess
for i, folder in enumerate(['night','morning','cloudy','sunset']):
    source = next((root/'assets/hdri'/folder).glob('*.hdr'))
    subprocess.run(['convert',str(source),'-resize','512x256','-gamma','2.2',str(out/f'sky{i}.jpg')],check=True)
for p in (root/'assets/textures').rglob('*.jpg'):
    if p.parent.name not in ('forrest_ground_01','brown_mud_leaves_01','large_square_pattern_01','painted_plaster_wall','red_brick','beige_wall_001','asphalt_02','water'): continue
    if not p.name.endswith(('_diff_2k.jpg','_nor_gl_2k.jpg','_rough_2k.jpg','_ao_2k.jpg','_disp_2k.jpg','waternormals.jpg')): continue
    with Image.open(p) as im:
        for n in [256,512]:
            im.convert('RGB').resize((n,n),Image.Resampling.LANCZOS).save(out/(str(n)+'-'+p.stem+'.webp'),quality=86)
write('assets.json',{'source':'/optimized/manifest.json','units':'m','files':{str(p.relative_to(root)):p.stat().st_size for p in sorted(root.rglob('*')) if p.is_file() and p!=out/'assets.json' and 'v6' not in p.parts}})
