/** In-game readouts. Every node is created once; updates only touch what changed. */
import { uiStrings } from '../content/strings/ui';
import type { ContentIndex } from '../sim/contracts/content';
import type { SimEvent } from '../sim/contracts/events';
import { PLAYER_ID, TICK_MS } from '../sim/contracts/types';
import type { WorldView } from '../sim/contracts/view';
import { el, setText } from './dom';
import { crackPaths, threatSummary, wickFills } from './hudModel';
import { createLantern } from './lantern';

const HEALTH_W = 220;
const HEALTH_H = 14;
const SVG = 'http://www.w3.org/2000/svg';
const NOTE_MS = 2600;
const ROOM_MS = 2800;
const LADDER_TEXT_MS = 6000;

export interface Hud {
  elements: HTMLElement[];
  setVisible(visible: boolean): void;
  update(view: WorldView, frameMs: number): void;
  handleEvents(events: readonly SimEvent[], view: WorldView): void;
  enterRoom(name: string): void;
}

function path(className: string): SVGPathElement {
  const node = document.createElementNS(SVG, 'path');
  node.setAttribute('class', className);
  return node;
}

export function createHud(content: ContentIndex): Hud {
  const strings = uiStrings.hud;
  const lantern = createLantern();

  // Left: band, embers, mend charges, health and stamina.
  const band = el('p', 'hud-band');
  const exposed = el('p', 'hud-exposed', strings.exposed);
  const embers = el('p', 'hud-embers');
  const sneak = el('p', 'hud-sneak', strings.sneaking);
  const tally = el('span', 'tally');
  const mend = el('p', 'hud-mend', el('span', '', strings.mend), tally);
  const status = el('div', 'hud-status', exposed, sneak, band, embers, mend);

  const whole = path('health-whole');
  const broken = path('health-broken');
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${HEALTH_W} ${HEALTH_H}`);
  svg.setAttribute('class', 'health');
  svg.append(broken, whole);
  const hpText = el('span', 'hp-value');
  const stamina = el('div', 'stamina', el('i'));
  const vitals = el('div', 'hud-vitals', el('div', 'health-row', svg as unknown as Node, hpText), stamina);

  // Top: boss wicks and room name.
  const bossName = el('p', 'boss-name');
  const wicks = el('div', 'wicks');
  const boss = el('div', 'hud-boss', bossName, wicks);
  const room = el('p', 'hud-room');
  const top = el('div', 'hud-top', boss, room);

  // Top right: who is after you and the lamp alarm ladder.
  const threat = el('p', 'hud-threat');
  const ladder = el('p', 'hud-ladder');
  const ladderDetail = el('p', 'hud-ladder-detail');
  const ladderLine = el('i', 'ladder-line');
  const ladderBox = el('div', 'ladder-box', ladder, ladderDetail, ladderLine);
  const alarm = el('div', 'hud-alarm', threat, ladderBox);

  const hintKey = el('kbd', 'key');
  const hintText = el('span', 'hint-text');
  const hint = el('div', 'hud-hint', hintKey, hintText);
  const notes = el('div', 'hud-notes');

  const elements = [...lantern.elements, status, vitals, top, alarm, hint, notes];
  boss.hidden = true;
  hint.hidden = true;
  ladderBox.hidden = true;

  let lastHp = '';
  let tallyState = '';
  let roomMs = 0;
  /** Ticks of the player's snuffs that still count on the ladder (mirrors the sim window). */
  let snuffs: number[] = [];
  let ladderShownMs = 0;
  let timedNotes: { node: HTMLElement; ms: number }[] = [];

  const addNote = (text: string, className = '', ms = NOTE_MS) => {
    const node = el('p', `note ${className}`.trim(), text);
    notes.append(node);
    timedNotes.push({ node, ms });
    while (timedNotes.length > 3) timedNotes.shift()?.node.remove();
  };

  const responders = (step: number) => {
    const counts = content.balance.alarmLadder.respondersByStep;
    return counts[Math.min(step, counts.length) - 1] ?? 1;
  };

  function updateBoss(view: WorldView): void {
    const actor = view.actors.find((a) => a.isBoss && a.alive);
    boss.hidden = !actor;
    if (!actor || !content.bosses.has(actor.defId)) return;
    const def = content.bosses.get(actor.defId);
    setText(bossName, def.name);
    const fills = wickFills(
      actor.hp / actor.maxHp,
      def.phases.map((p) => p.atHpFraction),
    );
    while (wicks.children.length < fills.length) wicks.append(el('div', 'wick', el('i')));
    while (wicks.children.length > fills.length) wicks.lastElementChild?.remove();
    fills.forEach((fill, i) => {
      const wick = wicks.children[i] as HTMLElement;
      wick.style.setProperty('--fill', fill.toFixed(4));
      wick.classList.toggle('burning', fill > 0 && fill < 1);
      wick.classList.toggle('spent', fill === 0);
    });
  }

  function updateAlarm(view: WorldView, frameMs: number): void {
    const { level, count } = threatSummary(view.actors);
    const label = level === 'none' ? '' : strings.threat[level];
    setText(threat, count > 1 ? `${label} · ${count}` : label);
    threat.dataset['level'] = level;

    const windowTicks = content.balance.alarmLadder.windowMs / TICK_MS;
    snuffs = snuffs.filter((t) => view.tick - t < windowTicks);
    ladderShownMs = Math.max(0, ladderShownMs - frameMs);
    const preview = view.absorbPreview;
    ladderBox.hidden = !preview && snuffs.length === 0;
    if (preview) {
      setText(ladder, strings.ladderPreview(preview.alarmStep));
      setText(ladderDetail, strings.ladderResponders(responders(preview.alarmStep)));
    } else if (snuffs.length > 0) {
      setText(ladder, strings.ladder(snuffs.length));
      setText(ladderDetail, ladderShownMs > 0 ? strings.ladderResponders(responders(snuffs.length)) : '');
    }
    const last = snuffs.at(-1);
    const left = preview || last === undefined ? 1 : 1 - (view.tick - last) / windowTicks;
    ladderLine.style.transform = `scaleX(${left.toFixed(3)})`;
  }

  function updateHint(view: WorldView): void {
    const { pos } = view.player;
    const inside = view.level.hints?.find(
      (h) => pos.x >= h.rect.x && pos.x <= h.rect.x + h.rect.w && pos.z >= h.rect.z && pos.z <= h.rect.z + h.rect.d,
    );
    hint.hidden = !inside;
    if (!inside) return;
    setText(hintKey, strings.keyName[inside.key] ?? inside.key);
    setText(hintText, inside.text || (strings.hintByKey[inside.key] ?? ''));
  }

  return {
    elements,
    setVisible(visible) {
      for (const element of elements) element.classList.toggle('off', !visible);
    },
    update(view, frameMs) {
      const p = view.player;
      lantern.update(p);
      setText(band, strings.band[p.band]);
      setText(embers, strings.embers(p.embers, p.emberCap));
      exposed.hidden = !p.lanternExposed;
      sneak.hidden = !p.sneaking;

      const tallyNext = `${p.mendCharges}/${p.mendChargesMax}`;
      if (tallyNext !== tallyState) {
        tallyState = tallyNext;
        tally.replaceChildren(
          ...Array.from({ length: p.mendChargesMax }, (_, i) => el('i', i < p.mendCharges ? '' : 'used')),
        );
        mend.title = `${strings.mend} ${tallyNext}`;
      }

      const hp = `${Math.ceil(Math.max(0, p.hp))}/${p.maxHp}`;
      if (hp !== lastHp) {
        lastHp = hp;
        const paths = crackPaths(p.hp / p.maxHp, HEALTH_W, HEALTH_H);
        whole.setAttribute('d', paths.whole);
        broken.setAttribute('d', paths.broken);
        hpText.textContent = String(Math.ceil(Math.max(0, p.hp)));
      }
      const used = p.stamina < p.staminaMax - 0.5;
      stamina.classList.toggle('used', used);
      if (used) (stamina.firstElementChild as HTMLElement).style.transform = `scaleX(${(p.stamina / p.staminaMax).toFixed(3)})`;

      roomMs = Math.max(0, roomMs - frameMs);
      room.classList.toggle('shown', roomMs > 0);
      for (const note of timedNotes) note.ms -= frameMs;
      for (const note of timedNotes.filter((n) => n.ms <= 0)) note.node.remove();
      timedNotes = timedNotes.filter((n) => n.ms > 0);

      updateBoss(view);
      updateAlarm(view, frameMs);
      updateHint(view);
    },
    handleEvents(events, view) {
      for (const e of events) {
        switch (e.type) {
          case 'lamp:absorbed':
            if (e.byId !== PLAYER_ID) break;
            snuffs.push(view.tick);
            ladderShownMs = LADDER_TEXT_MS;
            break;
          case 'xp:gained':
            addNote(strings.xp(e.amount), 'note-xp');
            break;
          case 'checkpoint:reached':
            addNote(strings.checkpoint);
            break;
          case 'secret:found':
            addNote(`${strings.secret}: ${e.text}`, 'note-secret', NOTE_MS * 2);
            break;
        }
      }
    },
    enterRoom(name) {
      setText(room, name);
      roomMs = ROOM_MS;
      snuffs = [];
      ladderShownMs = 0;
      lastHp = tallyState = '';
      for (const note of timedNotes) note.node.remove();
      timedNotes = [];
    },
  };
}
