"""Create source and runnable release archives; never bundle secrets or a database."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json

root = Path(__file__).resolve().parents[1]
files = []
for p in root.iterdir():
    if p.is_file() and p.suffix in ('.py', '.txt', '.md', '.json'):
        files.append(p)
for name in ('.env.example', '.flaskenv', '.gitignore', 'LICENSE', 'sw.js'):
    p = root / name
    if p not in files:
        files.append(p)
for name in ('templates', 'static', 'deploy', 'tools', 'tests', '.github'):
    files.extend(p for p in (root / name).rglob('*') if p.is_file() and '__pycache__' not in p.parts)
files = sorted(set(files))


def pack(path, paths, prefix=''):
    with ZipFile(path, 'w', ZIP_DEFLATED, compresslevel=9) as z:
        for p in paths:
            z.write(p, prefix + str(p.relative_to(root)))


# Corresponding application source; vendor dependencies rebuild from the npm lockfile.
src = [p for p in files if 'vendor' not in p.parts]
pack(root / 'source.zip', src)
out = root / 'artifacts' / 'gaia-stickers-1.0.0.zip'
pack(out, files + [root / 'source.zip'], 'gaia-stickers/')
with ZipFile(out, 'a', ZIP_DEFLATED) as z:
    for name in ('backend-results.txt', 'browser-results.json', 'image-results.json', 'lighthouse.html',
                 'python-audit.json', 'npm-audit.json', 'ai-results.json', 'studio-desktop.png', 'studio-mobile.png',
                 'template-desktop.png', 'template-mobile.png', 'studio-dark-mobile.png'):
        p = root / 'artifacts' / name
        if p.exists():
            z.write(p, 'gaia-stickers/verification/' + name)
print(json.dumps({'file': str(out), 'bytes': out.stat().st_size,
                  'sha256': hashlib.sha256(out.read_bytes()).hexdigest()}, indent=2))
