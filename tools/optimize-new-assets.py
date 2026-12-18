"""Build reversible startup derivatives; keep authored assets and UVs intact."""
import json
from pathlib import Path
from PIL import Image

root=Path('public')
mapping_file=Path('src/assets/startup-textures.ts')
text=mapping_file.read_text(encoding='utf8')
mapping=json.loads(text[text.index('={')+1:text.rindex(';')])
manifest=json.loads((root/'models/local-updates/manifest.json').read_text(encoding='utf8'))
roles={}
for material in manifest['materials'].values():
    for key in ['map','normalMap','ormMap','roughnessMap','alphaMap']:
        url=material.get(key,'')
        if url.startswith('/models/local-'): roles[url]=key
rows=[]
for folder in ['local-intro','local-updates']:
    for src in sorted((root/'models'/folder).iterdir()):
        if src.suffix.lower() not in ['.png','.jpg','.webp']: continue
        url='/'+src.relative_to(root).as_posix()
        forest=src.name=='forest.png'
        role=roles.get(url,'map')
        # Preserve fine silhouettes; data maps use lossless WebP to avoid normal/alpha artifacts.
        edge=2048 if forest else 512 if role=='alphaMap' else 256 if role=='map' else 128
        dest=root/'optimized/startup'/src.relative_to(root).with_suffix(src.suffix+'.webp')
        dest.parent.mkdir(parents=True,exist_ok=True)
        with Image.open(src) as image:
            im=image.copy(); im.thumbnail((edge,edge),Image.Resampling.LANCZOS)
            im.save(dest,'WEBP',lossless=role!='map',quality=92 if forest else 85,method=6)
            dimensions=list(im.size)
        preview='/'+dest.relative_to(root).as_posix()
        mapping[url]={'preview':preview,'full':url,'bytes':src.stat().st_size,'previewBytes':dest.stat().st_size}
        if forest:
            # The full-resolution forest is immediately available with efficient WebP encoding.
            mapping[url].update(full=preview,bytes=dest.stat().st_size,initialFull=True)
        rows.append({'url':url,'sourceBytes':src.stat().st_size,'startupBytes':dest.stat().st_size,'dimensions':dimensions,'role':role})
mapping_file.write_text(text[:text.index('={')+1]+json.dumps(mapping,indent=2)+';\n',encoding='utf8')
Path('artifacts/new-asset-texture-optimization.json').write_text(json.dumps(rows,indent=2),encoding='utf8')
print(json.dumps({'textures':len(rows),'sourceBytes':sum(r['sourceBytes'] for r in rows),'startupBytes':sum(r['startupBytes'] for r in rows)},indent=2))
