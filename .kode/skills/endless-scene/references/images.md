# Getting images into a Spline scene

Sprites, sky textures and panorama cards need image files inside the Spline file. The Spline MCP has no direct
image import for textures, so use one of these, in order of preference.

0. **Generated inside Spline** (`generate_image`, credits, only with the user's yes): it lands on a camera-fitted
   plane in the file; rename that plane `Tex <Name>` and key it in the shader. See [hero.md](hero.md).
1. **The user imports it.** Give the exact file name, ask the user to drag it into the open scene and leave it
   selected. Once they confirm, inspect the selection's material through the MCP and reuse that image asset for
   every card or part that needs it. One import serves a whole atlas.
2. **Texture slots read by the document.** Build small hidden planes named `Tex <Name>` whose material holds the
   image (placed by the user once). The document reads them (`spline.getTexture`) and falls back to a procedural look
   when a slot is empty, so the scene still runs before the images arrive.
3. **Development only:** a document can build a texture from an `<img>` served by a local server with CORS. Never
   ship this: the published file must carry its images.

## Making the images

- Image models rarely output real alpha: ask for a flat chroma-green background and key it to alpha by script.
- Ask for all the parts of one subject in one sheet, at one scale, from the shot camera's angle; label the result a
  material or sprite reference, never the target image.
- Generated sheets drift between requests (sizes, accessories, a higher camera). Measure each sheet against the
  first one (contact points, heights) and rescale or shear per part rather than regenerate.
- A fixed image has baked light: match the scene's key direction in the prompt, then paint the rest in the shader.

## Colour

Compare the rendered colour of a textured card with the source pixels in a Play capture. A texture loaded by the
document can come out darker and more saturated (decoded twice); correct it in the shader, and note it as a
measured fix, not a rule, until checked in the published runtime.
