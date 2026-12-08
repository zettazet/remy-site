import { recoverRemMaterials } from "./recover-rem-materials.mjs";
import { hasAnimatedValues } from "../src/animationValidation.js";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  dedup,
  prune,
  resample,
  listTextureSlots,
} from "@gltf-transform/functions";
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
const [source, destination = "public/rem/rem.glb", flag, reference] =
  process.argv.slice(2);
if (flag && (flag !== "--material-reference" || !reference))
  throw new Error(
    "Use --material-reference earlier.glb for a texture-incomplete Source 2 export",
  );
if (!source)
  throw new Error(
    "Usage: node scripts/prepare-rem-assets.mjs source.glb [output.glb]",
  );
const prefix = "models/heroes_wip/familiar/clips/";
const wanted = new Set([
  "ability_tag_along",
  ...[
    "out_of_combat_stand_idle",
    "pillow_toss_stand_idle",
    "ability_hit_the_sack_charge",
    "ability_hit_the_sack_toss",
    "ability_tag_along_start",
    "ability_stand_idle",
    "reload_idle",
    "weapon_stand_idle_long",
    "sleep_idle",
  ].map((name) => prefix + name),
]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const document = reference
  ? await io.readBinary(await recoverRemMaterials(source, reference))
  : await io.read(source);
const names = new Set(
  document
    .getRoot()
    .listAnimations()
    .map((animation) => animation.getName()),
);
const requiredIdle = prefix + "out_of_combat_stand_idle";
if (!names.has(requiredIdle))
  throw new Error(`Required Rem idle missing: ${requiredIdle}`);
const idle = document
  .getRoot()
  .listAnimations()
  .find(
    (animation) => animation.getName() === prefix + "out_of_combat_stand_idle",
  );
if (
  !idle
    .listSamplers()
    .some((sampler) =>
      hasAnimatedValues(
        sampler.getInput().getArray(),
        sampler.getOutput().getArray(),
        sampler.getInterpolation(),
      ),
    )
) {
  throw new Error(
    "Rem idle has no changing keyframes. Re-export the animated armature with baked actions; clip names and duration are not animation data. No output was written.",
  );
}
for (const animation of document.getRoot().listAnimations()) {
  if (wanted.has(animation.getName())) continue;
  const samplers = animation.listSamplers();
  for (const channel of animation.listChannels()) channel.dispose();
  for (const sampler of samplers) sampler.dispose();
  animation.dispose();
}
await document.transform(resample(), dedup(), prune());
for (const texture of document.getRoot().listTextures()) {
  const image = texture.getImage();
  if (!image) continue;
  const metadata = await sharp(image).metadata();
  const slots = listTextureSlots(texture);
  const colorOnly =
    slots.length > 0 &&
    slots.every((slot) =>
      ["baseColorTexture", "emissiveTexture"].includes(slot),
    );
  const opaque = document
    .getRoot()
    .listMaterials()
    .filter((material) => material.getBaseColorTexture() === texture)
    .every((material) => material.getAlphaMode() === "OPAQUE");
  let pipeline = sharp(image).resize({
    width: 1024,
    height: 1024,
    fit: "inside",
    withoutEnlargement: true,
  });
  const jpeg = colorOnly && opaque;
  pipeline = jpeg
    ? pipeline.removeAlpha().jpeg({ quality: 88, chromaSubsampling: "4:4:4" })
    : pipeline.png({ compressionLevel: 9 });
  texture
    .setImage(await pipeline.toBuffer())
    .setMimeType(jpeg ? "image/jpeg" : "image/png");
}
await mkdir(dirname(destination), { recursive: true });
await io.write(destination, document);
console.log(
  `Prepared ${document.getRoot().listAnimations().length} Rem clips with embedded PNG/JPEG textures: ${destination}`,
);
