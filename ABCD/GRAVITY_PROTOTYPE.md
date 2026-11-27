# Gravity cube prototype

Build one suspended cube with four usable faces. Start on its roof, teleport to the underside and both side walls, then use smaller cubes as jump and dash challenges on each face.

## 1. Set up the player and input

1. Save your work and close Unreal Editor, then build the `ABCDEditor` target in **Development Editor | Win64**. Reopen the project. The three new classes are under **C++ Classes → ABCD**.
2. Duplicate `/Game/code/MyMyPlayerCharacter` as `BP_GravityCube`. Open the duplicate and select **File → Reparent Blueprint → GravityCubeCharacter**. Compile it and verify that its cube mesh and spring arm are present. Set **Jump Max Count** to **2** and **Jump Max Hold Time** to **0** if the duplicate carries different defaults.
3. Duplicate `/Game/code/IMC_Default` as `IMC_GravityPrototype`. Keep its Move, Look and Jump mappings. Create four **Digital (bool)** Input Actions with default triggers and add these mappings.

| Input Action | Key | Character default to assign |
| --- | --- | --- |
| `IA_GravityTeleport` | Q | Teleport Action |
| `IA_SelectGravityAnchor` | Tab | Select Anchor Action (switch nearby gravity or cycle destinations) |
| `IA_GravityMap` | M | Map Action |
| `IA_GravityDash` | Left Shift | Dash Action |

4. Open `BP_GravityCube` Class Defaults. Assign the four actions under **Gravity Prototype → Input** and set **Default Mapping Context** to `IMC_GravityPrototype`. Verify the inherited Move, Look and Jump Action defaults still point to the existing assets. Clear **Blink Action** and remove any duplicate mappings for the four keys in the copied context.
5. Duplicate `/Game/code/BP_MyGameMode` as `BP_GravityGameMode`. Set **Default Pawn Class** to `BP_GravityCube` and **HUD Class** to `GravityAnchorHUD`.

## 2. Make the cube map

1. Create a Basic level named `L_GravityPrototype`. Remove its starter floor and keep its lights. Set **World Settings → GameMode Override** to `BP_GravityGameMode`.
2. Place a 100 cm **Shapes → Cube** at **X 0, Y 0, Z 1000** and set its scale to **10, 10, 10**. Keep rotation zero and use blocking collision. Its roof is at Z 1500, underside at Z 500, and X walls at ±500. Place a Player Start at **0, 0, 1650** and use **Default Player Start** in the Play menu.
3. Drag four **Gravity Anchor** actors into the level. Use their transforms and set their **Map Label** and **Map Order** in Details. The locations below sit on the cube face. The arrow points out of the face, toward the player's head. Gravity pulls in the opposite direction.

| Map order | Map label | Location (X, Y, Z) | Rotation |
| --- | --- | --- | --- |
| 1 | Roof | (0, 0, 1500) | All zero |
| 2 | Underside | (0, 0, 500) | Roll 180° |
| 3 | Left wall | (-500, 0, 1000) | Pitch +90° |
| 4 | Right wall | (500, 0, 1000) | Pitch -90° |

4. Give each arrival point an open area about 300 cm across. Use a small colored cube set to **No Collision** to mark each arrival visually. Build cover and platforms from blocking cubes. Add blocks to the roof first so you can test jumping over a block and dashing across a gap before building routes on the other faces.

## 3. Playtest in this order

### Switch gravity locally at the roof edge

The saved prototype map includes **Roof-side wall**, a fifth anchor just below the +X roof edge at **(500, -235, 1440)**. The cyan strip on the roof leads to the edge above it.

1. Start on the roof and follow the strip. Walk off the edge and stay near the wall. A high jump or dash can carry you out of range.
2. When the HUD says **Tab Switch gravity to Roof-side wall**, press **Tab**. Your position stays the same at the moment of the switch. Gravity pulls you onto the wall and the camera rolls into the new view. If the capsule needs more room to rotate, move a little farther out and retry.
3. Try **Tab** again after landing. An anchor that already matches your gravity is ignored. With no eligible nearby anchor, **Tab** cycles the destination that **Q** will teleport to.

**Local Gravity Range** defaults to 200 cm measured from the center of the player to the anchor. The nearest anchor with a different up direction must be on your side of its face and have an unobstructed path. A local switch keeps momentum along and toward the new floor, ends any active float, and keeps your current dash charges.

### Test the rest of the course

1. Use **M** for the map, **Tab** to cycle destinations when the HUD shows **Select teleport destination**, and **Q** to teleport. Try Roof → Underside → Left wall → Right wall → Roof-side wall → Roof. Arrival and gravity switch immediately. The camera rolls over roughly 0.55 seconds. Check that the HUD stays upright, the cube lands on each surface, and WASD follows the new surface.
2. Tap **Space** twice for a double jump. Hold the second press for about 0.25 seconds to start fading out gravity. Over 0.75 seconds the cube eases into a 55 cm/s descent toward the current floor. Normal gravity returns 5 seconds after the effect starts, including the fade. Steer with **WASD** and release **Space** to restore gravity early. Keeping **Space** held after timeout does not restart the effect. Repeat on a side wall.
3. Tap **Left Shift** once to dash and again for a second dash. Try it on the ground, mid-jump, and while floating. Charges refill on a surface once at least 0.65 seconds have passed since the last dash. The HUD shows both charges.
4. Place a blocking cube over an anchor and check that teleport reports **Destination blocked**. Move the blocker away and retry. Destinations are selectable anywhere in this prototype, including through the central cube.
5. Once all four faces work, make a short route that requires one teleport, a double jump into float, and a double dash. Tune **Camera Roll Seconds**, **Float Hold Seconds**, and **Dash Speed** in the character defaults. Add SFX and VFX after locking down the route.

The map is a schematic of the placed anchor positions and the player. Each marker's line shows its surface normal. Use **Map Order** to control cycling and the map numbers. This setup targets a single-player test level with anchors placed before play begins.
