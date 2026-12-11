import { describe, expect, it } from 'vitest';
import { extractSerializedItems } from './exportImport';

const sampleImage = {
  fileName: 'bahu.png',
  mimeType: 'image/png',
  width: 800,
  height: 600,
  dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
};

const sampleSet = {
  id: 'set-1',
  title: 'Regio Bahu',
  imageId: 'img-1',
  structures: [{ id: 's1', name: 'Deltoid', status: 'mapped' as const, point: { x: 0.5, y: 0.5 } }],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('exportImport utilities', () => {
  it('extracts a single exported set (anatomatch-set-v1)', () => {
    const raw = JSON.stringify({
      format: 'anatomatch-set-v1',
      exportedAt: '2026-01-01T00:00:00.000Z',
      set: sampleSet,
      image: sampleImage,
    });
    const items = extractSerializedItems(raw);
    expect(items).toHaveLength(1);
    expect(items[0].set.title).toBe('Regio Bahu');
  });

  it('extracts multiple sets from an all-sets bundle (anatomatch-bundle-v1)', () => {
    const raw = JSON.stringify({
      format: 'anatomatch-bundle-v1',
      exportedAt: '2026-01-01T00:00:00.000Z',
      items: [
        { set: sampleSet, image: sampleImage },
        { set: { ...sampleSet, id: 'set-2', title: 'Regio Lengan' }, image: sampleImage },
      ],
    });
    const items = extractSerializedItems(raw);
    expect(items).toHaveLength(2);
    expect(items[1].set.title).toBe('Regio Lengan');
  });

  it('rejects invalid or unrecognized JSON formats', () => {
    expect(() => extractSerializedItems('{invalid')).toThrow();
    expect(() => extractSerializedItems(JSON.stringify({ format: 'unknown' }))).toThrow();
  });
});
