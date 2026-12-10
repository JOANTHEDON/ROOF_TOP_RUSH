# Images and sound for a scene

## A generated image into the scene

The MCP cannot upload an image, so the user brings it in. Keep the full-size master in the scene's folder and give
the user a packed copy in `to-drop/`, named after the image's name in Spline, with its path. They drag it into the
editor; it becomes a plane named "image.png": rename it at once (one name per texture, checked against what it
shows), hide it, and read it from the document with `spline.getTexture(name).texture` (before any custom material
replaces the plane's own: it then no longer finds it). Captured from a viewer: the exact image box, cursor moved
off it, thin frame trimmed; compare the wrap seams of a seamless tile with interior neighbours.

Seamless textures go through a triplanar lookup with repeat wrapping; desaturate them toward the target (generated
textures come out too saturated). Write the prompt for the scale it will be seen at: wear, chips and stains at
panel scale, no fine repeating pattern (knurl, mesh, dots): a pattern baked into the image barely fades later.

## Pack each image by how big it is seen

`scripts/pack_png.py master.png to-drop/<name>.png --world <m> --near <m>` (metres the image spans in the scene,
closest camera distance) sizes it to the pixels it covers on screen there (a power of two, never above the
master), then keeps the smallest of truecolour and 256 / 128 colour palettes whose blurred error stays under 2.5
levels. Honest numbers: a 1 m bark tile seen from 8 m needs 256 px (617 KB -> 56 KB); a far strip seen from 150 m
still needs its full width. Opaque photographic tiles take 128 colours; alpha atlases need 256. Needs Pillow and
numpy.

## Sound effects

Search before generating. `scripts/sfx.py` queries the Openverse audio API (no key; 100 requests a minute, 1000 a
day), CC0 and public domain only unless `--allow-by`. The agent cannot hear, so the user picks:
`python3 scripts/sfx.py ui <scene_dir>` serves a page on 127.0.0.1:8765 where they search, play with the arrow keys
and press K to keep. Keep (or `sfx.py get <id> <scene_dir> --name <name> [--start S --dur S]`) writes
`sfx/<name>.mp3`: silence trimmed, peak at -1 dB, a 30 ms fade out, the original in `sfx/src/`, the credit in
`sfx/CREDITS.md` (required for CC BY). Without the user, `sfx.py search` ranks by duration and tags. Needs ffmpeg
for `get`. The user adds the file in the editor (a sound action on an event): give them the path. Sound never
shows in a capture: the user judges it.
