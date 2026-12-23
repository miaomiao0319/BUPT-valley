import { P1_RULES, wordScore } from '../gameplay/p0';
import { seededRandom } from './game2048';
import { createP1Lifecycle } from './p1Lifecycle';

export const wordBank = {
  animal: ['cat', 'fox', 'panda', 'rabbit'],
  fruit: ['apple', 'banana', 'peach', 'pear'],
  school: ['book', 'pencil', 'ruler', 'notebook'],
} as const;
export type WordCategory = keyof typeof wordBank;
export const categoryLabels: Record<WordCategory, string> = {
  animal: '动物',
  fruit: '水果',
  school: '学习用品',
};
const categories = Object.keys(wordBank) as WordCategory[];
export const roundMs = P1_RULES.wordSeconds * 1000;
const spawnMs = 1000;

export function createWordWhack(seed: number, target?: WordCategory) {
  const random = seededRandom(seed);
  const life = createP1Lifecycle();
  const category = target ?? categories[Math.floor(random() * categories.length)]!;
  const distractors = categories.filter((value) => value !== category);
  const targetSlots = Array.from(
    { length: P1_RULES.wordSeconds },
    (_, index) => index < Math.ceil(P1_RULES.wordSeconds / 2),
  );
  for (let index = targetSlots.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [targetSlots[index], targetSlots[swap]] = [targetSlots[swap]!, targetSlots[index]!];
  }
  const categorySequence = targetSlots.map((isTarget) =>
    isTarget ? category : distractors[Math.floor(random() * distractors.length)]!,
  );
  let word: { id: number; label: string; slot: number; category: WordCategory } | null = null;
  let sequence = 0;
  let nextSpawn = spawnMs;
  let score = 0;
  const hits: boolean[] = [];
  function spawn() {
    const kind = categorySequence[sequence]!;
    const words = wordBank[kind];
    word = {
      id: ++sequence,
      category: kind,
      label: words[Math.floor(random() * words.length)]!,
      slot: Math.floor(random() * 9),
    };
  }
  spawn();
  return {
    ...life,
    snapshot: () => ({
      ...life.snapshot(),
      word: word && { ...word },
      category,
      score,
      hits: [...hits],
    }),
    hit(id: number) {
      if (life.snapshot().phase !== 'running' || !word || word.id !== id) return;
      hits.push(word.category === category);
      const checked = wordScore(hits);
      if (!checked.ok) {
        life.finish('error');
        return;
      }
      score = checked.data;
      word = null;
    },
    advance(delta: number) {
      const { elapsedMs, phase } = life.snapshot();
      if (phase !== 'running') return;
      life.advance(Math.min(delta, roundMs - elapsedMs));
      const time = life.snapshot().elapsedMs;
      if (time >= roundMs) {
        word = null;
        life.finish('timeout');
        return;
      }
      while (nextSpawn <= time) {
        spawn();
        nextSpawn += spawnMs;
      }
    },
  };
}
