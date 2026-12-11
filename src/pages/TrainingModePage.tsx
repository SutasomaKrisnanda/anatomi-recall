import { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  LogOut,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Target,
  Clock,
  Award,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { ConfirmDialog } from '../components/layout/ConfirmDialog';
import {
  AnatomicalImageCanvas,
  type CanvasMarker,
  type ToleranceRingOverlay,
} from '../components/image/AnatomicalImageCanvas';
import { getSessionsBySet, saveSession } from '../db/indexedDb';
import type {
  AnatomicalPoint,
  AnatomicalStructure,
  MemorizationSet,
  PracticeAnswer,
  PracticeMode,
  PracticeSession,
  StoredImage,
} from '../types/anatomy';
import { evaluatePointAgainstStructure, getStructurePoints } from '../utils/structurePoints';

interface TrainingModePageProps {
  set: MemorizationSet;
  image: StoredImage | undefined;
  onUpdateSetLastPracticed: (setId: string, isoDate: string) => Promise<void>;
  onBack: () => void;
}

type Phase = 'setup' | 'active' | 'results';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const TOLERANCE_PRESETS = [
  { label: 'Ketat', value: 0.035, hint: '3.5%' },
  { label: 'Standar', value: 0.06, hint: '6%' },
  { label: 'Longgar', value: 0.09, hint: '9%' },
];

export function TrainingModePage({
  set,
  image,
  onUpdateSetLastPracticed,
  onBack,
}: TrainingModePageProps) {
  const mappedStructures = useMemo(
    () =>
      set.structures.filter(
        (s) => s.status === 'mapped' && getStructurePoints(s).length > 0,
      ),
    [set.structures],
  );

  const [phase, setPhase] = useState<Phase>('setup');
  const [mode, setMode] = useState<PracticeMode>('random');
  const [toleranceRadius, setToleranceRadius] = useState<number>(0.06);
  const [previousIncorrectIds, setPreviousIncorrectIds] = useState<Set<string>>(new Set());
  const [pastSessions, setPastSessions] = useState<PracticeSession[]>([]);

  // Active quiz state
  const [queue, setQueue] = useState<AnatomicalStructure[]>([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<PracticeAnswer[]>([]);
  const [currentAnswer, setCurrentAnswer] = useState<PracticeAnswer | null>(null);
  const [paused, setPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [sessionStartedAt, setSessionStartedAt] = useState<string>('');
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  useEffect(() => {
    let active = true;
    getSessionsBySet(set.id)
      .then((sessions) => {
        if (!active) return;
        setPastSessions(sessions);
        const wrongIds = new Set<string>();
        for (const sess of sessions) {
          for (const res of sess.results) {
            if (!res.correct) wrongIds.add(res.structureId);
          }
        }
        setPreviousIncorrectIds(wrongIds);
      })
      .catch(() => {
        // Non-fatal if history cannot be read
      });
    return () => {
      active = false;
    };
  }, [set.id]);

  // Timer tick during active non-paused phase
  useEffect(() => {
    if (phase !== 'active' || paused) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, paused]);

  const startSessionWithList = (items: AnatomicalStructure[], chosenMode: PracticeMode) => {
    if (items.length === 0) return;
    const ordered = chosenMode === 'all' ? items : shuffleArray(items);
    setMode(chosenMode);
    setQueue(ordered);
    setQuestionIndex(0);
    setAnswers([]);
    setCurrentAnswer(null);
    setPaused(false);
    setElapsedSeconds(0);
    setSessionStartedAt(new Date().toISOString());
    setPhase('active');
  };

  const handleStartFromSetup = () => {
    if (mode === 'incorrect') {
      const filtered = mappedStructures.filter((s) => previousIncorrectIds.has(s.id));
      startSessionWithList(filtered, 'incorrect');
    } else {
      startSessionWithList(mappedStructures, mode);
    }
  };

  const currentQuestion = queue[questionIndex];

  const handleImageAnswer = (selectedPoint: AnatomicalPoint) => {
    if (phase !== 'active' || paused || currentAnswer || !currentQuestion) return;

    const refPoints = getStructurePoints(currentQuestion);
    if (refPoints.length === 0) return;

    const imgDims = { width: image?.width ?? 1, height: image?.height ?? 1 };
    const { closestPoint, distance } = evaluatePointAgainstStructure(
      selectedPoint,
      refPoints,
      imgDims,
    );
    const correct = distance <= toleranceRadius;

    const answer: PracticeAnswer = {
      structureId: currentQuestion.id,
      structureName: currentQuestion.name,
      selectedPoint,
      referencePoint: closestPoint,
      referencePoints: refPoints,
      correct,
      distance,
      answeredAt: new Date().toISOString(),
    };

    setCurrentAnswer(answer);
    setAnswers((prev) => [...prev, answer]);
  };

  const finishSession = async (finalAnswers: PracticeAnswer[]) => {
    const completedAt = new Date().toISOString();
    const correctCount = finalAnswers.filter((a) => a.correct).length;
    const incorrectCount = finalAnswers.length - correctCount;

    const session: PracticeSession = {
      id: crypto.randomUUID(),
      setId: set.id,
      mode,
      toleranceRadius,
      startedAt: sessionStartedAt || completedAt,
      completedAt,
      durationSeconds: elapsedSeconds,
      totalQuestions: finalAnswers.length,
      correctAnswers: correctCount,
      incorrectAnswers: incorrectCount,
      results: finalAnswers,
    };

    try {
      await saveSession(session);
      await onUpdateSetLastPracticed(set.id, completedAt);
      setPastSessions((prev) => [session, ...prev]);
      const wrongIds = new Set(previousIncorrectIds);
      for (const a of finalAnswers) {
        if (!a.correct) wrongIds.add(a.structureId);
      }
      setPreviousIncorrectIds(wrongIds);
    } catch {
      // Keep UI responsive even if persistence fails
    }

    setPhase('results');
  };

  const handleNextQuestion = async () => {
    if (questionIndex + 1 < queue.length) {
      setQuestionIndex((prev) => prev + 1);
      setCurrentAnswer(null);
    } else {
      await finishSession(answers);
    }
  };

  const activeMarkers: CanvasMarker[] = useMemo(() => {
    if (!currentAnswer) return [];
    const refPts = currentAnswer.referencePoints ?? [currentAnswer.referencePoint];
    const list: CanvasMarker[] = refPts.map((pt, idx) => ({
      id: `reference-point-${idx}`,
      label:
        refPts.length > 1
          ? `${currentAnswer.structureName} (#${idx + 1})`
          : currentAnswer.structureName,
      shortLabel:
        refPts.length > 1
          ? `${currentAnswer.structureName} #${idx + 1}`
          : currentAnswer.structureName,
      point: pt,
      variant: 'correct',
    }));
    if (!currentAnswer.correct) {
      list.push({
        id: 'user-point',
        label: 'Pilihan Anda',
        shortLabel: 'Pilihan Anda',
        point: currentAnswer.selectedPoint,
        variant: 'incorrect',
      });
    }
    return list;
  }, [currentAnswer]);

  const toleranceRings: ToleranceRingOverlay[] = useMemo(() => {
    if (!currentAnswer) return [];
    const refPts = currentAnswer.referencePoints ?? [currentAnswer.referencePoint];
    return refPts.map((pt) => ({
      center: pt,
      radius: toleranceRadius,
      correct: currentAnswer.correct,
    }));
  }, [currentAnswer, toleranceRadius]);

  const incorrectFromThisSession = useMemo(
    () => answers.filter((a) => !a.correct),
    [answers],
  );

  const incorrectCountAvailable = useMemo(
    () => mappedStructures.filter((s) => previousIncorrectIds.has(s.id)).length,
    [mappedStructures, previousIncorrectIds],
  );

  if (mappedStructures.length === 0) {
    return (
      <AppShell title={set.title} subtitle="Mode Latihan" onBack={onBack}>
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">
            Belum ada struktur yang dipetakan pada set ini. Petakan minimal 1 struktur terlebih
            dahulu sebelum berlatih.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white"
          >
            Kembali ke Beranda
          </button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={set.title}
      subtitle="Mode Latihan Responsi"
      compactHeader
      onBack={() => {
        if (phase === 'active') {
          setExitConfirmOpen(true);
        } else {
          onBack();
        }
      }}
      backLabel={phase === 'active' ? 'Keluar' : 'Beranda'}
      headerActions={
        phase === 'active' ? (
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 tabular-nums sm:inline-flex">
              <Clock className="h-3.5 w-3.5" />
              {formatDuration(elapsedSeconds)}
            </span>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{paused ? 'Lanjutkan' : 'Jeda'}</span>
            </button>
            <button
              type="button"
              onClick={() => startSessionWithList(queue, mode)}
              title="Mulai Ulang Sesi"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        ) : undefined
      }
    >
      {phase === 'setup' && (
        <div className="mx-auto w-full max-w-2xl space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-900">Pengaturan Sesi Latihan</h2>
            <p className="mt-1 text-sm text-slate-500">
              {mappedStructures.length} struktur siap diujikan pada gambar ini.
            </p>

            {/* Mode Selection */}
            <div className="mt-5 space-y-2.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Mode Latihan
              </label>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setMode('random')}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    mode === 'random'
                      ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-600'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900">Latihan Acak</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Semua struktur diacak tanpa pengulangan dalam 1 sesi.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('all')}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    mode === 'all'
                      ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-600'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900">Semua Berurutan</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Latih seluruh {mappedStructures.length} struktur sesuai urutan daftar.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={incorrectCountAvailable === 0}
                  onClick={() => setMode('incorrect')}
                  className={`rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    mode === 'incorrect'
                      ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-600'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900">Jawaban Salah</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {incorrectCountAvailable > 0
                      ? `Fokus pada ${incorrectCountAvailable} struktur yang pernah salah.`
                      : 'Belum ada riwayat jawaban salah.'}
                  </p>
                </button>
              </div>
            </div>

            {/* Hit Tolerance */}
            <div className="mt-6 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Toleransi Ketepatan Klik
                </label>
                <span className="text-xs font-semibold text-teal-700">
                  {(toleranceRadius * 100).toFixed(1)}% sisi gambar
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {TOLERANCE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setToleranceRadius(preset.value)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      Math.abs(toleranceRadius - preset.value) < 0.002
                        ? 'border-teal-600 bg-teal-50 text-teal-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {preset.label} ({preset.hint})
                  </button>
                ))}
              </div>

              <input
                type="range"
                min={0.02}
                max={0.14}
                step={0.005}
                value={toleranceRadius}
                onChange={(e) => setToleranceRadius(Number(e.target.value))}
                aria-label="Atur radius toleransi"
                className="w-full accent-teal-700"
              />
            </div>

            <button
              type="button"
              onClick={handleStartFromSetup}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
            >
              <Play className="h-4 w-4" />
              Mulai Latihan
            </button>
          </div>

          {pastSessions.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Riwayat Latihan Terakhir ({pastSessions.length})
              </h3>
              <ul className="mt-3 divide-y divide-slate-100 text-xs">
                {pastSessions.slice(0, 5).map((sess) => {
                  const pct =
                    sess.totalQuestions > 0
                      ? Math.round((sess.correctAnswers / sess.totalQuestions) * 100)
                      : 0;
                  return (
                    <li key={sess.id} className="flex items-center justify-between py-2">
                      <span className="text-slate-600">
                        {new Date(sess.startedAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="font-medium text-slate-800">
                        {sess.correctAnswers}/{sess.totalQuestions} benar ({pct}%) •{' '}
                        {formatDuration(sess.durationSeconds)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {phase === 'active' && currentQuestion && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="relative lg:col-span-8">
            <AnatomicalImageCanvas
              image={image}
              markers={activeMarkers}
              toleranceRings={toleranceRings}
              interactive={!currentAnswer && !paused}
              onImageClick={handleImageAnswer}
            />

            {paused && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center rounded-2xl bg-slate-900/75 p-6 text-center text-white backdrop-blur-xs">
                <Pause className="h-10 w-10 text-teal-300" />
                <h3 className="mt-3 text-lg font-semibold">Latihan Dijeda</h3>
                <p className="mt-1 text-xs text-slate-300">
                  Klik Lanjutkan untuk meneruskan sesi responsi.
                </p>
                <button
                  type="button"
                  onClick={() => setPaused(false)}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-500"
                >
                  <Play className="h-4 w-4" />
                  Lanjutkan
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              {/* Progress & Score */}
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  Soal {questionIndex + 1} dari {queue.length}
                </span>
                <span className="font-medium text-slate-700">
                  Benar: {answers.filter((a) => a.correct).length} / {answers.length}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all duration-200"
                  style={{
                    width: `${Math.round(((questionIndex + (currentAnswer ? 1 : 0)) / queue.length) * 100)}%`,
                  }}
                />
              </div>

              {/* Prompt */}
              <div className="mt-5">
                <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800">
                  <Target className="h-3 w-3" />
                  Tunjukkan lokasi struktur:
                </span>
                <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
                  {currentQuestion.name}
                </h2>
                {currentQuestion.category && (
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    {currentQuestion.category}
                  </p>
                )}
              </div>

              {/* Feedback Box */}
              {currentAnswer ? (
                <div
                  className={`mt-5 rounded-xl border p-4 ${
                    currentAnswer.correct
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {currentAnswer.correct ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-600" />
                    )}
                    <span className="text-sm font-semibold">
                      {currentAnswer.correct ? 'Tepat! Lokasi benar.' : 'Kurang tepat.'}
                    </span>
                  </div>
                  {!currentAnswer.correct && (
                    <p className="mt-1.5 text-xs leading-relaxed text-rose-800">
                      Titik hijau pada gambar menunjukkan lokasi referensi yang benar beserta
                      lingkaran toleransinya.
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
                  >
                    <span>
                      {questionIndex + 1 < queue.length ? 'Soal Berikutnya' : 'Lihat Hasil'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <p className="mt-5 rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
                  Sentuh atau klik langsung pada gambar di posisi anatomi{' '}
                  <strong>{currentQuestion.name}</strong>.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setExitConfirmOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar dari Sesi
            </button>
          </div>
        </div>
      )}

      {phase === 'results' && (
        <div className="mx-auto w-full max-w-2xl space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Award className="h-6 w-6" />
            </div>
            <h2 className="mt-3 text-xl font-semibold text-slate-900">Sesi Latihan Selesai</h2>
            <p className="mt-1 text-sm text-slate-500">
              Hasil latihan telah disimpan secara lokal di perangkat Anda.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <span className="text-xs text-slate-500">Total Soal</span>
                <p className="mt-1 text-xl font-semibold text-slate-900">{answers.length}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3">
                <span className="text-xs text-emerald-700">Benar</span>
                <p className="mt-1 text-xl font-semibold text-emerald-900">
                  {answers.filter((a) => a.correct).length}
                </p>
              </div>
              <div className="rounded-xl bg-rose-50 p-3">
                <span className="text-xs text-rose-700">Salah</span>
                <p className="mt-1 text-xl font-semibold text-rose-900">
                  {incorrectFromThisSession.length}
                </p>
              </div>
              <div className="rounded-xl bg-teal-50 p-3">
                <span className="text-xs text-teal-700">Akurasi</span>
                <p className="mt-1 text-xl font-semibold text-teal-900">
                  {answers.length > 0
                    ? Math.round(
                        (answers.filter((a) => a.correct).length / answers.length) * 100,
                      )
                    : 0}
                  %
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs text-slate-500">
              Waktu dihabiskan: <strong className="text-slate-700">{formatDuration(elapsedSeconds)}</strong>
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {incorrectFromThisSession.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const wrongIds = new Set(
                      incorrectFromThisSession.map((a) => a.structureId),
                    );
                    const retryList = mappedStructures.filter((s) => wrongIds.has(s.id));
                    startSessionWithList(retryList, 'incorrect');
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  <RotateCcw className="h-4 w-4" />
                  Ulangi Jawaban Salah ({incorrectFromThisSession.length})
                </button>
              )}

              <button
                type="button"
                onClick={() => startSessionWithList(mappedStructures, mode)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Play className="h-4 w-4" />
                Mulai Ulang Semua
              </button>

              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Kembali ke Beranda
              </button>
            </div>
          </div>

          {incorrectFromThisSession.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Struktur yang Perlu Diulang ({incorrectFromThisSession.length})
              </h3>
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {incorrectFromThisSession.map((item) => (
                  <li key={item.structureId} className="flex items-center justify-between py-2.5">
                    <span className="font-medium text-slate-800">{item.structureName}</span>
                    <span className="text-xs text-rose-600">Melenceng</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={exitConfirmOpen}
        title="Keluar dari Sesi Latihan?"
        message="Progres sesi latihan yang sedang berjalan tidak akan disimpan jika Anda keluar sekarang."
        confirmLabel="Keluar"
        cancelLabel="Lanjutkan Latihan"
        variant="warning"
        onCancel={() => setExitConfirmOpen(false)}
        onConfirm={() => {
          setExitConfirmOpen(false);
          onBack();
        }}
      />
    </AppShell>
  );
}
