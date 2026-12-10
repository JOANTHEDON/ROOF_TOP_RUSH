# Evaluation prompts

| Prompt | Pass criteria |
| --- | --- |
| Build a daytime greenhouse boulevard for a car that will arrive later. | The file opens with the right lane free. Play shows street furniture passing and a stable distant skyline. All seven sections, the empty vehicle mount and the Play camera can be selected in the editor. |
| Make a plain three-lane road at 105 km/h with a fixed camera. | The road-only setting builds curbs, markings, lamps and bollards. Garden objects are absent. Camera push is zero. At least one full pool cycle plays with continuous markings. |
| Place a 4.5 m coupe that points along +X into the example. | The wheel contact plane is Y = 0, body length is 225 units, the mount stays fixed, and the vehicle remains visible in the right foreground throughout a cycle. |
| Freeze the ride for a materials review. | At zero km/h both a road section and the camera retain their initial positions. The native road material and aggregate texture remain editable. |
| Increase the fog distance to 300 m and keep the looping horizon clean. | The original seven-section config flags insufficient coverage. The adjusted pool passes the checker and a full cycle at the new sightline in Play. |
| Bend the boulevard left and right while keeping the chase shot and vehicle mount stable. | Both turns appear from the same camera. Both asphalt edges and lane dashes join across the full pool. Speed follows arc length and the anchor stays fixed. |
| An imported botanical tower seems to slide over the sidewalk and greenhouse roof. | Crop the tower away from the painted street, wrap it on a moving façade and attach both contacts to its numbered block. Inspect the foot and the roof trim in both bends and through a recycle in Play. |
| Open a configuration saved before curved roads were supported. | Omitting `bendAmplitude` reproduces a straight road with constant speed and contiguous section edges. |
