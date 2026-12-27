/**
 * In-game readouts. The writing rule (DESIGN §11): the lantern, the foot ring, sound and icons say
 * what is going on; the only words are the room's and the boss's names and a key hint.
 */
import { isAct, LANTERN_PULSE } from '../content/cinematics';
import { tMaybe } from '../content/strings';
import type { ContentIndex } from '../sim/contracts/content';
import type { WorldView } from '../sim/contracts/view';
import { el, setText } from './dom';
import { crackPaths, onLastWick, wickFills, wickMark } from './hudModel';
import { createLantern } from './lantern';
import type { InputDevice, KeyAction, RoomInfo } from './types';

const HEALTH_W = 220;
const HEALTH_H = 14;
const SVG = 'http://www.w3.org/2000/svg';
const ROOM_MS = 2800;

/** `dying` keeps only the boss bar: how close it was is seen, not told. */
export type HudMode = 'off' | 'on' | 'dying';

export interface Hud {
  elements: HTMLElement[];
  setMode(mode: HudMode): void;
  update(view: WorldView, frameMs: number): void;
  /** Names the keys of what the player is holding. */
  setDevice(device: InputDevice): void;
  setAction(action: KeyAction | null): void;
  setGlass(color: number | null): void;
  /** Only the key hint is left, without the room's own hints. */
  setFinale(on: boolean): void;
  enterRoom(name: string, info?: RoomInfo): void;
  /** The end of the death moment takes the bar with it. */
  fadeOut(amount: number): void;
  /** Screen areas the HUD covers: nothing else may be drawn there. */
  rects(): DOMRect[];
}

function path(className: string): SVGPathElement {
  const node = document.createElementNS(SVG, 'path');
  node.setAttribute('class', className);
  return node;
}

export function createHud(content: ContentIndex): Hud {
  const lantern = createLantern();

  // Left: mend charges beside the lantern, health and stamina below.
  const tally = el('div', 'tally');
  const status = el('div', 'hud-status', tally);

  const whole = path('health-whole');
  const broken = path('health-broken');
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${HEALTH_W} ${HEALTH_H}`);
  svg.setAttribute('class', 'health');
  svg.append(broken, whole);
  const stamina = el('div', 'stamina', el('i'));
  const vitals = el('div', 'hud-vitals', svg as unknown as Node, stamina);

  // Top: boss wicks and room name.
  const bossName = el('p', 'boss-name');
  const wicks = el('div', 'wicks');
  const notch = el('b', 'notch');
  const boss = el('div', 'hud-boss', bossName, wicks);
  const room = el('p', 'hud-room');
  const top = el('div', 'hud-top', boss, room);

  const hintKey = el('kbd', 'key');
  const hintText = el('span', 'hint-text');
  const hint = el('div', 'hud-hint', hintKey, hintText);

  const elements = [...lantern.elements, status, vitals, top, hint];
  boss.hidden = true;
  hint.hidden = true;

  let mode: HudMode = 'off';
  let lastHp = -1;
  let tallyState = '';
  let roomMs = 0;
  let info: RoomInfo | undefined;
  let device: InputDevice = 'keys';
  let action: KeyAction | null = null;
  let finale = false;
  /** How long the lantern has been full. */
  let fullMs = 0;

  function updateBoss(view: WorldView): void {
    const actor = view.actors.find((a) => a.isBoss && a.alive);
    boss.hidden = !actor;
    if (!actor || !content.bosses.has(actor.defId)) return;
    const def = content.bosses.get(actor.defId);
    setText(bossName, tMaybe(`actor.${actor.defId}`) ?? def.name);
    const thresholds = def.phases.filter(isAct).map((p) => p.atHpFraction);
    const fraction = actor.hp / actor.maxHp;
    const fills = wickFills(fraction, thresholds);
    while (wicks.children.length < fills.length) wicks.append(el('div', 'wick', el('i')));
    while (wicks.children.length > fills.length) wicks.lastElementChild?.remove();
    const trembles = mode === 'dying' && onLastWick(fraction, thresholds);
    fills.forEach((fill, i) => {
      const wick = wicks.children[i] as HTMLElement;
      wick.style.setProperty('--fill', fill.toFixed(4));
      wick.classList.toggle('burning', fill > 0 && fill < 1);
      wick.classList.toggle('spent', fill === 0);
      wick.classList.toggle('trembling', trembles && fill > 0);
    });
    const mark = info?.bossMark == null ? null : wickMark(info.bossMark, thresholds);
    if (!mark) return notch.remove();
    notch.style.left = `${(mark.at * 100).toFixed(2)}%`;
    const host = wicks.children[mark.wick];
    if (host && notch.parentElement !== host) host.append(notch);
  }

  function updateHint(view: WorldView): void {
    const { pos } = view.player;
    const inside = view.level.hints?.find(
      (h) => pos.x >= h.rect.x && pos.x <= h.rect.x + h.rect.w && pos.z >= h.rect.z && pos.z <= h.rect.z + h.rect.d,
    );
    const taught = !finale && inside && !(info?.usedKeys.has(inside.key) ?? false) ? inside : null;
    const shown = taught
      ? { key: taught.key, label: tMaybe(`hint.${taught.key}`) ?? taught.text }
      : action;
    hint.hidden = !shown;
    if (!shown) return;
    setText(hintKey, tMaybe(device === 'pad' ? `key.pad.${shown.key}` : `key.${shown.key}`) ?? shown.key);
    setText(hintText, shown.label);
    // The finale names the key and nothing else.
    hintText.hidden = shown.label === '';
  }

  /** A full lantern's glass beats dully for a while, then holds still. */
  function pulse(full: boolean, frameMs: number): void {
    fullMs = full ? fullMs + frameMs : 0;
    const beating = full && fullMs < LANTERN_PULSE.forMs;
    const phase = beating ? (fullMs % LANTERN_PULSE.beatMs) / LANTERN_PULSE.beatMs : 1;
    const glow = beating ? Math.max(0, 1 - phase * 2.2) : 0;
    lantern.elements[1]!.style.setProperty('--beat', glow.toFixed(3));
  }

  /** Which parts stand, for the mode and the scene. */
  function arrange(): void {
    for (const element of elements) {
      const gone = mode === 'off' || (mode === 'dying' && element !== top) || (finale && element !== hint);
      element.classList.toggle('off', gone);
    }
  }

  return {
    elements,
    setMode(next) {
      mode = next;
      for (const element of elements) element.style.opacity = '';
      arrange();
      top.classList.toggle('dying', next === 'dying');
    },
    setFinale(on) {
      finale = on;
      arrange();
    },
    update(view, frameMs) {
      const p = view.player;
      lantern.update(p);
      pulse(mode === 'on' && p.lanternExposed, frameMs);

      const tallyNext = `${p.mendCharges}/${p.mendChargesMax}`;
      if (tallyNext !== tallyState) {
        tallyState = tallyNext;
        tally.replaceChildren(
          ...Array.from({ length: p.mendChargesMax }, (_, i) => el('i', i < p.mendCharges ? '' : 'used')),
        );
      }

      if (p.hp !== lastHp) {
        lastHp = p.hp;
        const paths = crackPaths(p.hp / p.maxHp, HEALTH_W, HEALTH_H);
        whole.setAttribute('d', paths.whole);
        broken.setAttribute('d', paths.broken);
      }
      const used = p.stamina < p.staminaMax - 0.5;
      stamina.classList.toggle('used', used);
      if (used) (stamina.firstElementChild as HTMLElement).style.transform = `scaleX(${(p.stamina / p.staminaMax).toFixed(3)})`;

      roomMs = Math.max(0, roomMs - frameMs);
      room.classList.toggle('shown', roomMs > 0 && mode === 'on');

      updateBoss(view);
      updateHint(view);
    },
    setDevice(next) {
      device = next;
    },
    setAction(next) {
      action = next;
    },
    setGlass: (color) => lantern.setGlass(color),
    enterRoom(name, next) {
      info = next;
      setText(room, name);
      roomMs = ROOM_MS;
      lastHp = -1;
      tallyState = '';
    },
    fadeOut(amount) {
      top.style.opacity = String(1 - amount);
    },
    rects() {
      if (mode !== 'on') return [];
      return elements.filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    },
  };
}
