import { describe, it, expect } from 'vitest';
import { blankState } from './data';
import { addSeserahan, deleteSeserahan } from './seserahan';
import { addNote, deleteNote } from './notes';
import {
  emptyTrash,
  insertAndUntrash,
  moveToTrash,
  permanentlyDeleteFromTrash,
  pruneExpiredTrash,
  restoreFromTrash,
  TRASH_RETENTION_MS,
  trashIdFor,
} from './trash';

describe('trash use cases', () => {
  it('moves a deleted item to trash and restores it back to its collection', () => {
    let s = blankState({ currency: 'USD', lang: 'en' });
    s = addSeserahan(s, {
      name: 'Parfum',
      category: 'Kecantikan',
      qty: 1,
      cost: 120,
      status: 'pending',
      contents: [],
      url: '',
      image: '',
      notes: '',
    });
    const item = s.seserahan[0];
    const removed = deleteSeserahan(s, item.id);
    expect(removed.removed).toEqual(item);

    const trashed = moveToTrash(removed.state, 'seserahan', item, 1_000);
    expect(trashed.seserahan).toHaveLength(0);
    expect(trashed.trash).toHaveLength(1);
    expect(trashed.trash?.[0]).toMatchObject({
      id: trashIdFor('seserahan', item.id),
      collection: 'seserahan',
      label: 'Parfum',
      deletedAt: 1_000,
    });

    const restored = restoreFromTrash(trashed, trashIdFor('seserahan', item.id));
    expect(restored.restored?.label).toBe('Parfum');
    expect(restored.state.seserahan).toEqual([item]);
    expect(restored.state.trash).toEqual([]);
  });

  it('insertAndUntrash restores at original index and removes from trash', () => {
    let s = blankState({ currency: 'USD', lang: 'en' });
    s = addSeserahan(s, {
      name: 'First',
      category: 'A',
      qty: 1,
      cost: 10,
      status: 'pending',
      contents: [],
      url: '',
      image: '',
      notes: '',
    });
    s = addSeserahan(s, {
      name: 'Second',
      category: 'A',
      qty: 1,
      cost: 20,
      status: 'pending',
      contents: [],
      url: '',
      image: '',
      notes: '',
    });
    const first = s.seserahan[0];
    const removed = deleteSeserahan(s, first.id);
    const trashed = moveToTrash(removed.state, 'seserahan', first, 5_000);
    expect(trashed.seserahan.map((x) => x.name)).toEqual(['Second']);

    const undone = insertAndUntrash(trashed, 'seserahan', first, removed.index);
    expect(undone.seserahan.map((x) => x.name)).toEqual(['First', 'Second']);
    expect(undone.trash).toEqual([]);
  });

  it('permanently deletes a single item or empties trash', () => {
    let s = blankState({ currency: 'USD', lang: 'en' });
    s = addSeserahan(s, {
      name: 'A',
      category: 'C',
      qty: 1,
      cost: 0,
      status: 'pending',
      contents: [],
      url: '',
      image: '',
      notes: '',
    });
    s = addSeserahan(s, {
      name: 'B',
      category: 'C',
      qty: 1,
      cost: 0,
      status: 'pending',
      contents: [],
      url: '',
      image: '',
      notes: '',
    });
    const [a, b] = s.seserahan;
    s = moveToTrash(deleteSeserahan(s, a.id).state, 'seserahan', a, 100);
    s = moveToTrash(deleteSeserahan(s, b.id).state, 'seserahan', b, 200);
    expect(s.trash).toHaveLength(2);

    s = permanentlyDeleteFromTrash(s, trashIdFor('seserahan', a.id));
    expect(s.trash).toHaveLength(1);
    expect(s.trash?.[0].label).toBe('B');

    s = emptyTrash(s);
    expect(s.trash).toEqual([]);
  });

  it('prunes entries older than the 30-day retention window', () => {
    const now = 10_000_000_000;
    const kept = pruneExpiredTrash(
      [
        { id: '1', collection: 'tasks', label: 'Recent', deletedAt: now - 1_000, data: { id: '1' } },
        {
          id: '2',
          collection: 'tasks',
          label: 'Expired',
          deletedAt: now - TRASH_RETENTION_MS - 1,
          data: { id: '2' },
        },
      ],
      now,
    );
    expect(kept.map((e) => e.id)).toEqual(['1']);
  });

  it('extracts a readable label from untitled sticky notes on soft-delete and restore', () => {
    let s = blankState({ currency: 'USD', lang: 'en' });
    s = addNote(s, { content: 'Call florist on Friday\nConfirm peonies' }, 900, 100);
    const note = s.notes[0];
    const removed = deleteNote(s, note.id);
    const trashed = moveToTrash(removed.state, 'notes', note, 2_000);
    expect(trashed.trash?.[0]).toMatchObject({
      collection: 'notes',
      label: 'Call florist on Friday',
    });

    const restored = restoreFromTrash(trashed, trashIdFor('notes', note.id));
    expect(restored.state.notes).toEqual([note]);
    expect(restored.state.trash).toEqual([]);
  });
});
