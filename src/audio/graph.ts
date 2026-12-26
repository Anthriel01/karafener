/** The fixed wiring of the buses (see engine.ts for the diagram) and two small buffer helpers. */

/** A filter at this frequency is not heard. */
export const OPEN_HZ = 20000;

/** AAC pads both ends with silence; loop only what carries signal. */
export function signalBounds(buffer: AudioBuffer): { start: number; end: number } {
  const data = buffer.getChannelData(0);
  let first = 0;
  let last = data.length - 1;
  while (first < last && Math.abs(data[first] as number) < 1e-4) first++;
  while (last > first && Math.abs(data[last] as number) < 1e-4) last--;
  return { start: first / buffer.sampleRate, end: (last + 1) / buffer.sampleRate };
}

export interface Graph {
  context: AudioContext;
  master: GainNode;
  hush: GainNode;
  music: GainNode;
  duck: GainNode;
  gate: GainNode;
  thin: BiquadFilterNode;
  sfx: GainNode;
  cue: GainNode;
  moment: BiquadFilterNode;
  held: BiquadFilterNode;
}

export function buildGraph(context: AudioContext): Graph {
  const gain = () => context.createGain();
  const filter = (type: BiquadFilterType, hz: number) => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = 0.5;
    return node;
  };
  const graph: Graph = {
    context,
    master: gain(),
    hush: gain(),
    music: gain(),
    duck: gain(),
    gate: gain(),
    thin: filter('highpass', 10),
    sfx: gain(),
    cue: gain(),
    moment: filter('lowpass', OPEN_HZ),
    held: filter('lowpass', OPEN_HZ),
  };
  graph.duck.connect(graph.music).connect(graph.gate).connect(graph.thin).connect(graph.moment);
  graph.sfx.connect(graph.moment);
  graph.moment.connect(graph.held).connect(graph.master);
  graph.cue.connect(graph.master);
  graph.master.connect(graph.hush).connect(context.destination);
  return graph;
}
