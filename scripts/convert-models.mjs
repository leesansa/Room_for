// 원본 GLB를 실제 치수, 정면 +Z, 바닥 중앙 원점으로 맞춰 public/models에 쓴다
// 사용법: node scripts/convert-models.mjs (원본은 커밋하지 않는 assets-raw/에 둔다)
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { dedup, flatten, join as joinMeshes, mergeDocuments, prune, unpartition, weld } from "@gltf-transform/functions";

const ROOT = join(import.meta.dirname, "..");
const OUTPUT = join(ROOT, "public/models");
const KENNEY = {
  folder: "assets-raw/kenney-furniture-kit",
  license: {
    type: "CC0-1.0",
    title: "Furniture Kit",
    author: "Kenney",
    sourceUrl: "https://poly.pizza/bundle/Furniture-Kit-NoG1sEUD1z",
  },
};

/**
 * colors: 원본 재질 이름 → 화면 색 이름(PartColor). 실제 색은 런타임에 프리셋과 함께 정한다
 * size [폭, 높이, 깊이], at [x, y, z](바닥 중앙): 여러 원본을 조합할 때만 쓰고, 없으면 에셋 치수를 꽉 채운다
 */
const MODELS = [
  { assetId: "bed-110", pieces: [{ file: "Bed Single.glb", colors: { wood: "wood", metal: "steel", carpetWhite: "white", carpet: "accent" } }] },
  { assetId: "chair-60", pieces: [{ file: "Chair Desk.glb", colors: { metalMedium: "steel", carpet: "dark" } }] },
  { assetId: "sofa-130", pieces: [{ file: "Lounge Sofa.glb", colors: { wood: "wood", carpet: "cream" } }] },
  { assetId: "desk-220", pieces: [{ file: "Desk.glb", colors: { wood: "wood", metal: "steel" } }] },
  { assetId: "desk-120", pieces: [{ file: "Desk.glb", colors: { wood: "wood", metal: "steel" } }] },
  { assetId: "bookcase-110", pieces: [{ file: "Bookcase Closed Wide.glb", colors: { wood: "wood" } }] },
  { assetId: "monitor-80", pieces: [
    { file: "Computer Screen.glb", colors: { metalDark: "dark", metal: "screen" }, size: [0.8, 0.5, 0.2], at: [0, 0, -0.15] },
    { file: "Computer Keyboard.glb", colors: { metalDark: "white", metalMedium: "steel" }, size: [0.42, 0.03, 0.15], at: [0, 0, 0.175] },
  ] },
  { assetId: "stool-36", pieces: [{ file: "Bar Stool.glb", colors: { wood: "wood", carpet: "accent" } }] },
  { assetId: "coffee-machine-35", pieces: [{ file: "Kitchen Coffee Machine.glb", colors: { metalMedium: "dark", metal: "steel", carpetWhite: "white" } }] },
  { assetId: "pouf-50", pieces: [{ file: "Lounge Sofa Ottoman.glb", colors: { wood: "wood", carpet: "accent" } }] },
  { assetId: "floor-lamp-35", pieces: [{ file: "Lamp Round Floor.glb", colors: { metal: "steel", lamp: "glow" } }] },
  { assetId: "speaker-18", pieces: [{ file: "Speaker Small.glb", colors: { wood: "wood", metalMedium: "dark" } }] },
  { assetId: "trash-can-28", pieces: [{ file: "Trashcan.glb", colors: { metal: "steel", metalDark: "dark" } }] },
  { assetId: "cardboard-box-55", pieces: [{ file: "Cardboard Box Open.glb", colors: { wood: "rattan", woodDark: "woodDark" } }] },
  { assetId: "coat-rack-45", pieces: [{ file: "Coat Rack Standing.glb", colors: { wood: "wood" } }] },
  { assetId: "radio-28", pieces: [{ file: "Radio.glb", colors: { metalMedium: "dark", wood: "wood", metal: "steel" } }] },
  { assetId: "blender-18", pieces: [{ file: "Kitchen Blender.glb", colors: { metalMedium: "dark", metal: "steel", glass: "screen" } }] },
  { assetId: "toaster-25", pieces: [{ file: "Toaster.glb", colors: { metalMedium: "dark", metal: "steel" } }] },
  { assetId: "bed-160", pieces: [{ file: "Bed Double.glb", colors: { wood: "wood", metal: "steel", carpetWhite: "white", carpet: "accent" } }] },
  { assetId: "nightstand-45", pieces: [{ file: "Cabinet Bed Drawer.glb", colors: { wood: "wood", _defaultMat: "white", metal: "steel" } }] },
  { assetId: "wardrobe-160", pieces: [-0.4, 0.4].map((x) => ({ file: "Bookcase Closed Doors.glb", colors: { wood: "wood", metal: "steel" }, size: [0.8, 2, 0.6], at: [x, 0, 0] })) },
  { assetId: "wardrobe-80", pieces: [{ file: "Bookcase Closed Doors.glb", colors: { wood: "wood", metal: "steel" } }] },
  { assetId: "sofa-200", pieces: [{ file: "Lounge Sofa.glb", colors: { wood: "wood", carpet: "cream" } }] },
  { assetId: "low-table-100", pieces: [{ file: "Table Coffee.glb", colors: { wood: "wood" } }] },
  { assetId: "tv-stand-160", pieces: [{ file: "Cabinet Television Doo.glb", colors: { wood: "wood", metal: "steel" } }] },
  { assetId: "tv-120", pieces: [{ file: "Television.glb", colors: { metalDark: "dark", metal: "screen" } }] },
];

/** 이 묶음은 같은 메시를 두 번씩 담고 있어 겹친 면이 생긴다 */
function removeDuplicatePrimitives(document) {
  const seen = new Set();
  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const positions = primitive.getAttribute("POSITION").getArray();
      const key = `${primitive.getMaterial().getName()}:${createHash("sha256").update(new Uint8Array(positions.buffer, positions.byteOffset, positions.byteLength)).digest("hex")}`;
      if (seen.has(key)) mesh.removePrimitive(primitive);
      seen.add(key);
    }
  }
}

function fitToBox(document, [w, h, d], at) {
  const primitives = document.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives());
  const listUnique = (name) => [...new Set(primitives.map((primitive) => primitive.getAttribute(name)))];
  const positions = listUnique("POSITION");
  const min = [0, 1, 2].map((axis) => Math.min(...positions.map((accessor) => accessor.getMin([])[axis])));
  const max = [0, 1, 2].map((axis) => Math.max(...positions.map((accessor) => accessor.getMax([])[axis])));
  // x, z의 음수 배율은 180° 회전이다. Kenney 가구는 정면이 -Z를 본다
  const scale = [-w / (max[0] - min[0]), h / (max[1] - min[1]), -d / (max[2] - min[2])];
  const origin = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
  const mapElements = (accessors, transform) => accessors.forEach((accessor) => {
    for (let i = 0; i < accessor.getCount(); i += 1) accessor.setElement(i, transform(accessor.getElement(i, [])));
  });
  mapElements(positions, (point) => point.map((value, axis) => (value - origin[axis]) * scale[axis] + at[axis]));
  mapElements(listUnique("NORMAL"), (normal) => {
    const scaled = normal.map((value, axis) => value / scale[axis]);
    const length = Math.hypot(...scaled) || 1;
    return scaled.map((value) => value / length);
  });
}

function renameMaterials(document, colors) {
  const materials = new Map();
  for (const primitive of document.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives())) {
    const source = primitive.getMaterial().getName();
    const name = colors[source];
    if (!name) throw new Error(`색을 정하지 않은 재질: ${source}`);
    if (!materials.has(name)) materials.set(name, document.createMaterial(name));
    primitive.setMaterial(materials.get(name));
    // 텍스처를 쓰지 않는다
    primitive.setAttribute("TEXCOORD_0", null);
  }
}

const io = new NodeIO();
await mkdir(OUTPUT, { recursive: true });
for (const { assetId, pieces } of MODELS) {
  const assetPath = join(ROOT, `content/assets/${assetId}.json`);
  const asset = JSON.parse(await readFile(assetPath, "utf8"));
  const { w, d, h } = asset.dimensions;
  const document = new Document();
  for (const { file, colors, size = [w, h, d], at = [0, 0, 0] } of pieces) {
    const piece = await io.read(join(ROOT, KENNEY.folder, file));
    removeDuplicatePrimitives(piece);
    renameMaterials(piece, colors);
    fitToBox(piece, size, at);
    mergeDocuments(document, piece);
  }
  // 조각마다 따로 생긴 장면과 버퍼를 하나로 모은다
  const [scene, ...others] = document.getRoot().listScenes();
  for (const other of others) {
    for (const child of other.listChildren()) scene.addChild(child);
    other.dispose();
  }
  document.getRoot().setDefaultScene(scene);
  await document.transform(flatten(), joinMeshes(), weld(), dedup({ keepUniqueNames: true }), prune(), unpartition());

  const bytes = await io.writeBinary(document);
  const name = `${assetId}.${createHash("sha256").update(bytes).digest("hex").slice(0, 8)}.glb`;
  for (const old of await readdir(OUTPUT)) if (old.startsWith(`${assetId}.`) && old !== name) await rm(join(OUTPUT, old));
  await writeFile(join(OUTPUT, name), bytes);
  await writeFile(assetPath, `${JSON.stringify({ ...asset, model: { src: `/models/${name}`, license: KENNEY.license } }, null, 2)}\n`);
  console.log(name, `${(bytes.length / 1024).toFixed(1)}KB`);
}
