import { useMemo, useState } from 'react';
import { useMemorizationSets } from './hooks/useMemorizationSets';
import { DashboardPage } from './pages/DashboardPage';
import { CreateSetPage } from './pages/CreateSetPage';
import { MatchingModePage } from './pages/MatchingModePage';
import { TrainingModePage } from './pages/TrainingModePage';
import { SetManagementPage } from './pages/SetManagementPage';
import type { AppView, MemorizationSet, StoredImage } from './types/anatomy';
import { parseImportedSetJson } from './utils/exportImport';

export function App() {
  const {
    sets,
    imagesMap,
    loading,
    error,
    refresh,
    createSet,
    updateSet,
    removeSet,
  } = useMemorizationSets();

  const [view, setView] = useState<AppView>({ name: 'dashboard' });

  const activeSet = useMemo(() => {
    if (view.name === 'dashboard' || view.name === 'create') return undefined;
    return sets.find((s) => s.id === view.setId);
  }, [sets, view]);

  const handleSaveAndStartMatching = async (set: MemorizationSet, image: StoredImage) => {
    await createSet(set, image);
    setView({ name: 'matching', setId: set.id });
  };

  const handleSaveDraft = async (set: MemorizationSet, image: StoredImage) => {
    await createSet(set, image);
    setView({ name: 'dashboard' });
  };

  const handleImportJsonFile = async (file: File): Promise<number> => {
    const items = await parseImportedSetJson(file);
    for (const { set, image } of items) {
      await createSet(set, image);
    }
    return items.length;
  };

  const handleUpdateLastPracticed = async (setId: string, isoDate: string) => {
    const target = sets.find((s) => s.id === setId);
    if (!target) return;
    await updateSet({
      ...target,
      lastPracticedAt: isoDate,
    });
  };

  if (view.name === 'create') {
    return (
      <CreateSetPage
        onBack={() => setView({ name: 'dashboard' })}
        onSaveAndStartMatching={handleSaveAndStartMatching}
        onSaveOnly={handleSaveDraft}
      />
    );
  }

  if (view.name === 'matching' && activeSet) {
    return (
      <MatchingModePage
        key={activeSet.id}
        set={activeSet}
        image={imagesMap.get(activeSet.imageId)}
        onSaveSet={updateSet}
        onFinish={() => setView({ name: 'dashboard' })}
        onBack={() => setView({ name: 'dashboard' })}
      />
    );
  }

  if (view.name === 'training' && activeSet) {
    return (
      <TrainingModePage
        key={activeSet.id}
        set={activeSet}
        image={imagesMap.get(activeSet.imageId)}
        onUpdateSetLastPracticed={handleUpdateLastPracticed}
        onBack={() => setView({ name: 'dashboard' })}
      />
    );
  }

  if (view.name === 'manage' && activeSet) {
    return (
      <SetManagementPage
        key={activeSet.id}
        set={activeSet}
        image={imagesMap.get(activeSet.imageId)}
        onSaveSet={updateSet}
        onRefreshData={refresh}
        onStartMatching={() => setView({ name: 'matching', setId: activeSet.id })}
        onStartPractice={() => setView({ name: 'training', setId: activeSet.id })}
        onBack={() => setView({ name: 'dashboard' })}
      />
    );
  }

  return (
    <DashboardPage
      sets={sets}
      imagesMap={imagesMap}
      loading={loading}
      error={error}
      onCreateNew={() => setView({ name: 'create' })}
      onStartPractice={(setId) => setView({ name: 'training', setId })}
      onManageSet={(setId) => setView({ name: 'manage', setId })}
      onStartMatching={(setId) => setView({ name: 'matching', setId })}
      onDeleteSet={removeSet}
      onImportJsonFile={handleImportJsonFile}
    />
  );
}

export default App;
