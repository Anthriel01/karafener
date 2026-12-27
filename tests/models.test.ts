/** Every body the content names resolves to a shipped file: nobody silently falls back to the watchman. */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { existsSync, readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer';
import { Box3, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import type { CharacterAnimSet } from '../src/content/animsets/data/define';
import { actorModel, CHARACTER_MODELS } from '../src/content/animsets/data/models';
import type { BossDef } from '../src/sim/contracts/content';

const glb = (file: string): string => `assets/models/characters/${file}.glb`;

/** Node names from the JSON chunk of a binary glTF (12-byte header, then chunk length and type). */
function nodes(file: string): Set<string> {
  const data = readFileSync(glb(file));
  const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12))) as { nodes: { name?: string }[] };
  return new Set(json.nodes.map((node) => node.name ?? ''));
}

const actors = [...content.enemies.all(), ...content.bosses.all()];

describe('character models', () => {
  it.each(Object.entries(CHARACTER_MODELS))('%s has its file, its animset and the props it hides', (_key, model) => {
    expect(existsSync(glb(model.file)), glb(model.file)).toBe(true);
    expect(content.animsets.has(model.animset), model.animset).toBe(true);
    const names = nodes(model.file);
    for (const { prop } of model.sheathed ?? []) expect(names.has(`prop_${prop}`), prop).toBe(true);
  });

  it.each(actors.map((actor) => [actor.id, actor] as const))('%s gets a body of its own that animates its attacks', (id, actor) => {
    expect(CHARACTER_MODELS[id] ?? CHARACTER_MODELS[actor.model], `${id}: ${actor.model}`).toBeDefined();
    const model = actorModel(id, actor.model);
    // A boss drawn as its stand-in (`model` names another boss) would still pass the line above.
    if ('phases' in actor) expect(model.file).toBe(id);
    const set = content.animsets.get(model.animset) as CharacterAnimSet;
    const phases = (actor as Partial<BossDef>).phases ?? [];
    for (const attack of [...actor.attacks, ...phases.flatMap((phase) => phase.attacks)]) {
      const key = set.actions[attack] ? attack : `attack:${content.attacks.get(attack).shape.kind}`;
      expect(set.actions[key], `${id}: ${attack}`).toBeDefined();
    }
  });
});

/** Extent of a node's meshes under the head bone, from the accessor bounds (model units, rest pose). */
async function extent(file: string, name: string): Promise<Vector3> {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const document = await io.read(glb(file));
  const node = document.getRoot().listNodes().find((n) => n.getName() === name)!;
  const box = new Box3();
  const element: number[] = [];
  node.traverse((part) => {
    const skin = part.getSkin();
    for (const primitive of part.getMesh()?.listPrimitives() ?? []) {
      const position = primitive.getAttribute('POSITION')!;
      // A skinned part hangs off one bone here (the head); a prop by its own node.
      const bone = skin ? primitive.getAttribute('JOINTS_0')!.getElement(0, element)[0]! : -1;
      const matrix = skin
        ? new Matrix4()
            .fromArray(skin.listJoints()[bone]!.getWorldMatrix())
            .multiply(new Matrix4().fromArray(skin.getInverseBindMatrices()!.getElement(bone, []) as number[]))
        : new Matrix4().fromArray(part.getWorldMatrix());
      for (let i = 0; i < position.getCount(); i++) box.expandByPoint(new Vector3().fromArray(position.getElement(i, element)).applyMatrix4(matrix));
    }
  });
  return box.getSize(new Vector3());
}

describe('the puppet master’s cap', () => {
  it('stays a cap: a head and a bit wide, no taller than 60% of the head', async () => {
    const head = await extent('hayali', 'Rogue_Head');
    const cap = await extent('hayali', 'prop_cap');
    expect(cap.x).toBeLessThan(head.x * 1.15);
    expect(cap.y).toBeLessThan(head.y * 0.6);
  });
});
