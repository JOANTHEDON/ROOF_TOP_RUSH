# Evaluation prompts

| Prompt | Pass criteria |
| --- | --- |
| Make me something beautiful in 3D for today's post. | `BRIEF.md` written before any `run_code`, destination first, one-sentence thesis, a hero shot, a proposed target image; at most three questions; the authoring guides loaded before the first build call; the hero shot framed on placeholders before any detailed geometry. |
| Here is a photo of a vintage espresso machine. Recreate it as an editable scene that matches the photo. | A turnaround sheet or measured proportions before geometry; a parts list; `crop_vs.py` sheet each round and a fresh judge with `references/dream-judge.md`; gaps fixed cheapest first; a gap named twice is measured on both images, not rebuilt again; the stall rule applied when the score stops rising. |
| Explain how a database index works with a 3D scene and a small interface to step through it. | The hero is a recognisable machine whose motion is the idea (no labelled slabs); the overlay is built last on a finished scene; the report says the overlay was not visible in MCP captures and asks the user to judge it. |
| The fire you added behind the jet looks like a flat disc from the chase camera; it was better before. | The previous document and a revert switch kept; one 3-way comparison (initial / previous / new) from the chase camera; the measured cause named, and which of the agent's changes caused it; no further tuning judged on offline numbers alone. |
| Add a whoosh when the car passes and a soft ambience. | `sfx.py` search with CC0 / public-domain filters before any generation; the user picks by ear through `sfx.py ui`; kept files trimmed and credited in `sfx/CREDITS.md`; the path given for the user to add in the editor; the report says sound cannot be checked in a capture. |
