import { readFile } from "node:fs/promises";
function decodeGLB(buffer) {
  if (buffer.readUInt32LE(0) !== 0x46546c67 || buffer.readUInt32LE(4) !== 2)
    throw new Error("Expected glTF 2.0 binary");
  const length = buffer.readUInt32LE(12);
  const json = JSON.parse(buffer.subarray(20, 20 + length).toString("utf8"));
  const offset = 20 + length;
  return {
    json,
    binary: buffer.subarray(
      offset + 8,
      offset + 8 + buffer.readUInt32LE(offset),
    ),
  };
}
// Keep Source 2's real skeleton/keyframes; recover only materials/images from the earlier supplied export.
export async function recoverRemMaterials(sourcePath, referencePath) {
  const source = decodeGLB(await readFile(sourcePath));
  const reference = decodeGLB(await readFile(referencePath));
  const json = source.json;
  const normalParts = new Set([
    "familiar",
    "clothes",
    "weapon",
    "pillow",
    "head",
  ]);
  const materialIndices = new Map(
    reference.json.materials.map((material, i) => [material.name, i]),
  );
  const meshes = [],
    indices = new Map();
  for (let i = 0; i < json.meshes.length; i++) {
    const mesh = json.meshes[i];
    if (!normalParts.has(mesh.name.split(".").at(-1))) continue;
    for (const primitive of mesh.primitives) {
      const name = json.materials[primitive.material].name;
      if (!materialIndices.has(name))
        throw new Error(`Earlier material unavailable: ${name}`);
      primitive.material = materialIndices.get(name);
    }
    indices.set(i, meshes.length);
    meshes.push(mesh);
  }
  if (meshes.length !== normalParts.size)
    throw new Error("Expected all five standard Rem mesh parts");
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    if (indices.has(node.mesh)) node.mesh = indices.get(node.mesh);
    else {
      delete node.mesh;
      delete node.skin;
    }
  }
  json.meshes = meshes;
  json.materials = reference.json.materials;
  json.textures = reference.json.textures;
  json.samplers = reference.json.samplers;
  json.extensionsUsed = [
    ...new Set([
      ...(json.extensionsUsed || []),
      ...(reference.json.extensionsUsed || []),
    ]),
  ];
  const chunks = [source.binary];
  let size = source.binary.length;
  json.images = reference.json.images.map((image) => {
    const view = reference.json.bufferViews[image.bufferView];
    const bytes = reference.binary.subarray(
      view.byteOffset || 0,
      (view.byteOffset || 0) + view.byteLength,
    );
    const padding = (4 - (size % 4)) % 4;
    if (padding) {
      chunks.push(Buffer.alloc(padding));
      size += padding;
    }
    const index = json.bufferViews.length;
    json.bufferViews.push({
      buffer: 0,
      byteOffset: size,
      byteLength: bytes.length,
    });
    chunks.push(bytes);
    size += bytes.length;
    return { ...image, bufferView: index };
  });
  const padding = (4 - (size % 4)) % 4;
  if (padding) {
    chunks.push(Buffer.alloc(padding));
    size += padding;
  }
  json.buffers = [{ byteLength: size }];
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + text.length + size, 8);
  header.writeUInt32LE(text.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  const binaryHeader = Buffer.alloc(8);
  binaryHeader.writeUInt32LE(size, 0);
  binaryHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, text, binaryHeader, ...chunks]);
}
