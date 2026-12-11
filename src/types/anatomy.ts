export interface AnatomicalPoint {
  /** Normalized horizontal coordinate from 0 (left) to 1 (right) */
  x: number;
  /** Normalized vertical coordinate from 0 (top) to 1 (bottom) */
  y: number;
}

export type StructureStatus = 'pending' | 'mapped' | 'unavailable';

export interface AnatomicalStructure {
  id: string;
  name: string;
  category?: string;
  description?: string;
  status: StructureStatus;
  /** Primary/legacy single point for backward compatibility */
  point?: AnatomicalPoint;
  /** Multiple anatomical points for complex areas or bilateral structures */
  points?: AnatomicalPoint[];
}

export interface MemorizationSet {
  id: string;
  title: string;
  category?: string;
  description?: string;
  /** Primary image ID stored in IndexedDB */
  imageId: string;
  /** Reserved for future multi-image support */
  additionalImageIds?: string[];
  structures: AnatomicalStructure[];
  createdAt: string;
  updatedAt: string;
  lastPracticedAt?: string;
}

export interface StoredImage {
  id: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
}

export type PracticeMode = 'all' | 'incorrect' | 'random';

export interface PracticeAnswer {
  structureId: string;
  structureName: string;
  selectedPoint: AnatomicalPoint;
  referencePoint: AnatomicalPoint;
  referencePoints?: AnatomicalPoint[];
  correct: boolean;
  /** Normalized distance relative to shorter image dimension */
  distance: number;
  answeredAt: string;
}

export interface PracticeSession {
  id: string;
  setId: string;
  mode: PracticeMode;
  /** Hit tolerance as a fraction of the displayed image's shorter side (e.g. 0.06 = 6%) */
  toleranceRadius: number;
  startedAt: string;
  completedAt?: string;
  durationSeconds: number;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  results: PracticeAnswer[];
}

export type AppView =
  | { name: 'dashboard' }
  | { name: 'create' }
  | { name: 'matching'; setId: string }
  | { name: 'training'; setId: string }
  | { name: 'manage'; setId: string };
