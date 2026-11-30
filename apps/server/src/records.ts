import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOM_ID, type GameRecord } from './room';

/**
 * Saves game records as one JSON file per room. A record is tiny (seed plus actions), so it's
 * rewritten whole after every action; the write goes through a temporary file so a crash never
 * leaves half a record.
 */
export class RecordStore {
  constructor(private readonly dir: string) {
    mkdirSync(dir, { recursive: true });
  }

  private file(room: string): string {
    if (!ROOM_ID.test(room)) throw new Error(`Bad room id: ${room}`);
    return path.join(this.dir, `${room}.json`);
  }

  load(room: string): GameRecord | null {
    if (!ROOM_ID.test(room)) return null;
    try {
      return JSON.parse(readFileSync(this.file(room), 'utf8')) as GameRecord;
    } catch {
      return null;
    }
  }

  save(record: GameRecord): void {
    const file = this.file(record.room);
    writeFileSync(`${file}.tmp`, JSON.stringify(record));
    renameSync(`${file}.tmp`, file);
  }
}
