import Dexie, { type EntityTable } from 'dexie';

interface SampleSave {
  id: string;
  day: number;
  energy: number;
}

const db = new Dexie('campus-tales-dexie-rehearsal') as Dexie & {
  saves: EntityTable<SampleSave, 'id'>;
};

db.version(1).stores({ saves: 'id' });

const sample: SampleSave = { id: 'demo', day: 2, energy: 60 };

export function readSample() {
  return db.saves.get(sample.id);
}

export async function saveSample() {
  await db.saves.put(sample);
  return sample;
}
