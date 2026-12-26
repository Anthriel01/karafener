/**
 * Runs the real render-side animation pipeline (CharacterView + BodyMotion) on the shipped skeleton,
 * without a GPU, and measures how far a grounded sole travels over the floor.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { Vector3, type Object3D } from 'three';
import { content } from '../../src/content';
import type { CharacterAnimSet } from '../../src/content/animsets/data/define';
import { characterModel, type CharacterModel } from '../../src/content/animsets/data/models';
import { ClipLibrary, readRig } from '../../src/render/anim/clips';
import { CharacterView } from '../../src/render/characters/CharacterView';
import { BodyMotion } from '../../src/render/characters/motion';
import type { BodyView } from '../../src/sim/contracts/view';
import { buildRig, toClip } from '../../tools/build-characters.analyze';

export interface Skeleton {
  readonly template: Object3D;
  readonly clips: ClipLibrary;
}

export async function loadSkeleton(): Promise<Skeleton> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const document = await io.read('assets/models/characters/anims.glb');
  const template = buildRig(document.getRoot().listScenes()[0]!.listChildren());
  template.updateMatrixWorld(true);
  const animations = document.getRoot().listAnimations().map(toClip);
  return { template, clips: new ClipLibrary(readRig(template), animations) };
}

/** Sole of the foot in the skin's rest pose (model units, left foot; the right one is mirrored). */
const HEEL = [0.171, 0, -0.125] as const;
const BALL = [0.171, 0, 0.096] as const;
const TIP = [0.171, 0, 0.275] as const;

interface SolePoint {
  bone: Object3D;
  local: Vector3;
}

function solePoints(view: CharacterView, template: Object3D, side: 'l' | 'r'): SolePoint[] {
  const mirror = side === 'l' ? 1 : -1;
  return [
    [HEEL, 'foot'],
    [BALL, 'foot'],
    [TIP, 'toes'],
  ].map(([at, name]) => {
    const [x, y, z] = at as readonly [number, number, number];
    const rest = template.getObjectByName(`${name as string}${side}`)!;
    return {
      bone: view.model.getObjectByName(`${name as string}${side}`)!,
      local: rest.worldToLocal(new Vector3(x * mirror, y, z)),
    };
  });
}

export interface Puppet {
  readonly view: CharacterView;
  readonly motion: BodyMotion;
  readonly feet: readonly [SolePoint[], SolePoint[]];
}

export function createPuppet(skeleton: Skeleton, modelKey: string, override?: CharacterModel): Puppet {
  const spec = override ?? characterModel(modelKey);
  const set = content.animsets.get(spec.animset) as CharacterAnimSet;
  const view = new CharacterView(spec, {
    template: skeleton.template as never,
    clips: skeleton.clips,
    set,
    patcher: { patch: () => {} } as never,
  });
  return {
    view,
    motion: new BodyMotion(),
    feet: [solePoints(view, skeleton.template, 'l'), solePoints(view, skeleton.template, 'r')],
  };
}

export interface Drive {
  /** m/s. */
  speed: number;
  /** Travel direction minus facing, radians. */
  angle?: number;
  facing?: number;
  sneaking?: boolean;
}

/** One 60 Hz frame of a body moving at a steady pace (or standing). */
export function stepPuppet(puppet: Puppet, body: { x: number; z: number }, drive: Drive, dtMs = 1000 / 60): void {
  const facing = drive.facing ?? 0;
  const heading = facing + (drive.angle ?? 0);
  const vx = Math.sin(heading) * drive.speed;
  const vz = Math.cos(heading) * drive.speed;
  body.x += (vx * dtMs) / 1000;
  body.z += (vz * dtMs) / 1000;
  const view: BodyView = {
    id: 1,
    pos: body,
    prevPos: body,
    height: 0,
    facing,
    velocity: { x: vx, z: vz },
    radius: 0.35,
    hp: 1,
    maxHp: 1,
    alive: true,
    action: null,
    sneaking: drive.sneaking ?? false,
    hitstopMs: 0,
    band: 2,
  };
  puppet.view.root.position.set(body.x, 0, body.z);
  puppet.motion.step(puppet.view, view, null, 1, dtMs, 60, null);
}

export interface Contact {
  /** World positions of heel, ball and tip per foot. */
  readonly points: Vector3[][];
}

export function readContact(puppet: Puppet): Contact {
  puppet.view.root.updateWorldMatrix(true, true);
  return {
    points: puppet.feet.map((sole) => sole.map((p) => p.bone.localToWorld(p.local.clone()))),
  };
}

export interface Slide {
  /** Horizontal travel of grounded soles as a share of the body's travel over the same frames. */
  slide: number;
  /** The same, counting only whichever foot is lower (the one carrying the weight). */
  support: number;
  /** Share of frames with at least one sole on the floor. */
  grounded: number;
  /** Deepest a sole goes under the floor, metres. */
  sink: number;
  /** Footfalls per second, both feet. */
  cadence: number;
}

/** Height under which a sole point counts as touching, metres. */
const TOUCH = 0.025;

export function measureSlide(puppet: Puppet, drive: Drive, seconds = 4, warmupMs = 600): Slide {
  const body = { x: 0, z: 0 };
  for (let t = 0; t < warmupMs; t += 1000 / 60) stepPuppet(puppet, body, drive);
  let previous = readContact(puppet);
  let slid = 0;
  let travelled = 0;
  let frames = 0;
  let touching = 0;
  let sink = 0;
  let falls = 0;
  const down = [false, false];
  let borne = 0;
  let borneBody = 0;
  const lowest = [0, 0];
  const moved = [0, 0];
  const step = drive.speed / 60;
  for (let i = 0; i < seconds * 60; i++) {
    stepPuppet(puppet, body, drive);
    const now = readContact(puppet);
    let any = false;
    for (let foot = 0; foot < 2; foot++) {
      let best = Infinity;
      let on = false;
      for (let k = 0; k < 3; k++) {
        const a = previous.points[foot]![k]!;
        const b = now.points[foot]![k]!;
        sink = Math.max(sink, -b.y);
        if (b.y < TOUCH) on = true;
        if (a.y < TOUCH && b.y < TOUCH) best = Math.min(best, Math.hypot(b.x - a.x, b.z - a.z));
      }
      if (on && !down[foot]) falls++;
      down[foot] = on;
      any ||= on;
      lowest[foot] = Math.min(...now.points[foot]!.map((p) => p.y));
      moved[foot] = best;
      if (best < Infinity) {
        slid += best;
        travelled += step;
      }
    }
    const carrier = lowest[0]! <= lowest[1]! ? 0 : 1;
    if (moved[carrier]! < Infinity) {
      borne += moved[carrier]!;
      borneBody += step;
    }
    frames++;
    if (any) touching++;
    previous = now;
  }
  return {
    slide: travelled > 0 ? slid / travelled : 1,
    support: borneBody > 0 ? borne / borneBody : 1,
    grounded: touching / frames,
    sink,
    cadence: falls / seconds,
  };
}
