# Compose a bench run into one contact sheet: python3 sheet.py out.png.json
import json, sys
from PIL import Image, ImageDraw
m = json.load(open(sys.argv[1])); R = m['res']
im = Image.new('RGB', (R * 8, R * m['rows']), (40, 40, 40))
for r, c, f in m['files']: im.paste(Image.open(f).convert('RGB'), (c * R, r * R))
im.save(m['out']); print(m['out'])
