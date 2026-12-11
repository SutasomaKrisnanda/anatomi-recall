import { describe, expect, it } from 'vitest';
import { exportStructuresToCsv, parseCsvMatrix, parseStructuresCsv } from './csv';

describe('csv utilities', () => {
  it('parses quoted fields with commas and escaped quotes', () => {
    const csv = `name,category,description\n"Biceps brachii, caput longum",Muscle,"Flexes ""arm"" and forearm"`;
    const matrix = parseCsvMatrix(csv);
    expect(matrix).toHaveLength(2);
    expect(matrix[1][0]).toBe('Biceps brachii, caput longum');
    expect(matrix[1][2]).toBe('Flexes "arm" and forearm');
  });

  it('requires name column and flags empty/duplicate rows', () => {
    const csv = [
      'name,category,description',
      'Deltoid,Muscle,Abducts arm',
      ',Muscle,Missing name',
      'deltoid,Muscle,Duplicate name',
    ].join('\n');

    const res = parseStructuresCsv(csv);
    expect(res.headerError).toBeUndefined();
    expect(res.rows).toHaveLength(3);
    expect(res.rows[0].error).toBeUndefined();
    expect(res.rows[0].isDuplicate).toBe(false);
    expect(res.rows[1].error).toBeTruthy();
    expect(res.rows[2].isDuplicate).toBe(true);
  });

  it('exports structures back to valid CSV', () => {
    const out = exportStructuresToCsv([
      {
        id: '1',
        name: 'Supraspinatus',
        category: 'Muscle',
        description: 'Initiates abduction',
        status: 'pending',
      },
    ]);
    expect(out).toBe('name,category,description\nSupraspinatus,Muscle,Initiates abduction');
  });
});
