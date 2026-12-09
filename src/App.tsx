import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import {
  Blocks,
  Grid3X3,
  Images,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  SlidersHorizontal,
  FolderUp,
  Bookmark,
  Keyboard,
  Sliders,
  Copy,
  Download,
  Check
} from 'lucide-react';
import LeftPanel from './components/LeftPanel';
import RightPanel from './components/RightPanel';
import GridCanvas from './components/GridCanvas';
import GalleryView from './components/GalleryView';
import SolutionNavigator from './components/SolutionNavigator';
import PresetsModal from './components/PresetsModal';
import SettingsModal from './components/SettingsModal';
import ShortcutsModal from './components/ShortcutsModal';
import ThemeSelector from './components/ThemeSelector';
import ModuleSkinSelector from './components/ModuleSkinSelector';
import CustomSelect from './components/CustomSelect';
import { SHAPES } from './constants';
import { getModuleSkin, DEFAULT_MODULE_SKIN_ID } from './moduleSkins';
import { useI18n } from './i18n';
import {
  getStoredTheme,
  setStoredTheme,
  getStoredVibrancy,
  setStoredVibrancy,
  getThemeAcrylicTint,
  VibrancyEffect,
} from './themes';

type WorkspaceMode = 'edit' | 'preview' | 'gallery';
type SortMode = 'default' | 'fewest' | 'most' | 'type4' | 'coverage';

interface GenerationResult {
  layouts: number[][][][];
  hitLimit: boolean;
  timedOut: boolean;
  cancelled: boolean;
}

type StatusState =
  | { kind: 'initial' }
  | { kind: 'areaChanged' }
  | { kind: 'presetSaveError' }
  | { kind: 'presetImportInvalidObject' }
  | { kind: 'presetsImported' }
  | { kind: 'presetImportInvalidJson' }
  | { kind: 'dropMultipleFiles' }
  | { kind: 'dropNonJson' }
  | { kind: 'presetImportError'; error: string }
  | { kind: 'presetSaved'; name: string }
  | { kind: 'presetLoaded'; name: string }
  | { kind: 'presetDeleted'; name: string }
  | { kind: 'presetsExported' }
  | { kind: 'presetExportCancelled' }
  | { kind: 'presetExportFailed' }
  | { kind: 'boardMaskModified' }
  | { kind: 'stoppingGeneration' }
  | { kind: 'generating' }
  | { kind: 'genCancelledPartial'; count: number; elapsedSec: string }
  | { kind: 'genCancelledEmpty'; elapsedSec: string }
  | { kind: 'genTimedOutPartial'; count: number; elapsedSec: string }
  | { kind: 'genTimedOutEmpty'; elapsedSec: string }
  | { kind: 'genHitLimit'; count: number; elapsedSec: string }
  | { kind: 'genComplete'; count: number; elapsedSec: string }
  | { kind: 'genNoResults' }
  | { kind: 'genError'; error: string }
  | { kind: 'copyPngUnsupported' }
  | { kind: 'copyPngSuccess'; index: number }
  | { kind: 'copyPngBlocked' }
  | { kind: 'savePngSuccess'; path: string }
  | { kind: 'savePngCancelled' }
  | { kind: 'savePngFailed'; error: string }
  | { kind: 'settingsReset' }
  | { kind: 'filtersReset' };

export default function App() {
  const [appVersion, setAppVersion] = useState('');

  useEffect(() => {
    void getVersion().then(setAppVersion).catch(() => {});
  }, []);

  const { t, locale } = useI18n();
  const sortOptions = useMemo(
    () => [
      { value: 'default', label: t.sortDefault },
      { value: 'fewest', label: t.sortFewest },
      { value: 'most', label: t.sortMost },
      { value: 'type4', label: t.sortType4 },
      { value: 'coverage', label: t.sortCoverage },
    ],
    [t],
  );
  const [cols, setCols] = useState(5);
  const [rows, setRows] = useState(4);
  const [windowSize, setWindowSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [currentTheme, setCurrentTheme] = useState<string>(getStoredTheme);
  const [windowEffect, setWindowEffect] = useState<VibrancyEffect>(getStoredVibrancy);
  const [moduleSkinId, setModuleSkinId] = useState<string>(() => {
    return localStorage.getItem('moduleSkinId') || DEFAULT_MODULE_SKIN_ID;
  });
  const activeModuleSkin = useMemo(() => getModuleSkin(moduleSkinId), [moduleSkinId]);
  const activeColors = activeModuleSkin.colors;

  const handleSetModuleSkin = useCallback((skinId: string) => {
    setModuleSkinId(skinId);
    localStorage.setItem('moduleSkinId', skinId);
  }, []);
  const [boardMask, setBoardMask] = useState<boolean[][]>(() =>
    Array.from({ length: 4 }, () => Array(5).fill(true)),
  );
  const [specificCounts, setSpecificCounts] = useState<Record<number, number>>({});
  const [excludedShapes, setExcludedShapes] = useState<Record<number, boolean>>({});
  const [generalQuotas, setGeneralQuotas] = useState<Record<number, string>>({ 2: '0', 3: '0', 4: '0' });
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [copiedPng, setCopiedPng] = useState(false);
  const stageCanvasRef = useRef<HTMLCanvasElement>(null);
  const [timeout, setTimeoutVal] = useState(() => Number(localStorage.getItem('calcTimeout')) || 5);
  const [sharpBorders, setSharpBorders] = useState(true);
  const [useMultithreading, setUseMultithreading] = useState(() => localStorage.getItem('useMultithreading') !== 'false');
  const [minimizeToTray, setMinimizeToTray] = useState(() => localStorage.getItem('minimizeToTray') === 'true');
  const [allLayouts, setAllLayouts] = useState<number[][][]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [statusState, setStatusState] = useState<StatusState>({ kind: 'initial' });
  const statusMsg = useMemo(() => {
    switch (statusState.kind) {
      case 'initial':
        return t.statusInitial;
      case 'areaChanged':
        return t.statusAreaChanged;
      case 'presetSaveError':
        return t.statusPresetSaveError;
      case 'presetImportInvalidObject':
        return t.statusPresetImportInvalidObject;
      case 'presetsImported':
        return t.statusPresetsImported;
      case 'presetImportInvalidJson':
        return t.statusPresetImportInvalidJson;
      case 'dropMultipleFiles':
        return t.statusDropMultipleFiles;
      case 'dropNonJson':
        return t.statusDropNonJson;
      case 'presetImportError':
        return t.statusPresetImportError(statusState.error);
      case 'presetSaved':
        return t.statusPresetSaved(statusState.name);
      case 'presetLoaded':
        return t.statusPresetLoaded(statusState.name);
      case 'presetDeleted':
        return t.statusPresetDeleted(statusState.name);
      case 'presetsExported':
        return t.statusPresetsExported;
      case 'presetExportCancelled':
        return t.statusPresetExportCancelled;
      case 'presetExportFailed':
        return t.statusPresetExportFailed;
      case 'boardMaskModified':
        return t.statusBoardMaskModified;
      case 'stoppingGeneration':
        return t.statusStoppingGeneration;
      case 'generating':
        return t.statusGenerating;
      case 'genCancelledPartial':
        return t.statusGenCancelledPartial(statusState.count.toLocaleString(locale), statusState.elapsedSec);
      case 'genCancelledEmpty':
        return t.statusGenCancelledEmpty(statusState.elapsedSec);
      case 'genTimedOutPartial':
        return t.statusGenTimedOutPartial(statusState.count.toLocaleString(locale), statusState.elapsedSec);
      case 'genTimedOutEmpty':
        return t.statusGenTimedOutEmpty(statusState.elapsedSec);
      case 'genHitLimit':
        return t.statusGenHitLimit(statusState.count.toLocaleString(locale), statusState.elapsedSec);
      case 'genComplete':
        return t.statusGenComplete(statusState.count.toLocaleString(locale), statusState.elapsedSec);
      case 'genNoResults':
        return t.statusGenNoResults;
      case 'genError':
        return t.statusGenError(statusState.error);
      case 'copyPngUnsupported':
        return t.statusCopyPngUnsupported;
      case 'copyPngSuccess':
        return t.statusCopyPngSuccess(statusState.index);
      case 'copyPngBlocked':
        return t.statusCopyPngBlocked;
      case 'savePngSuccess':
        return t.statusSavePngSuccess(statusState.path);
      case 'savePngCancelled':
        return t.statusSavePngCancelled;
      case 'savePngFailed':
        return t.statusSavePngFailed(statusState.error);
      case 'settingsReset':
        return t.statusSettingsReset;
      case 'filtersReset':
        return t.statusFiltersReset;
    }
  }, [statusState, t, locale]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('edit');
  const [isLeftPanelOpen, setIsLeftPanelOpen] = useState(true);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(false);
  const [filterMin, setFilterMin] = useState<Record<number, number>>({});
  const [filterMax, setFilterMax] = useState<Record<number, number>>({});
  const [presets, setPresets] = useState<Record<string, unknown>>({});
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Modals state
  const [isPresetsModalOpen, setIsPresetsModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);

  // Native window maximize tracking
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    try {
      const appWindow = getCurrentWindow();
      const checkMax = async () => {
        try {
          setIsMaximized(await appWindow.isMaximized());
        } catch (_) {}
      };
      checkMax();
      appWindow.onResized(checkMax).then((fn) => {
        unlisten = fn;
      }).catch(() => {});
    } catch (_) {}
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const handleMinimize = async () => {
    try {
      const appWindow = getCurrentWindow();
      await appWindow.minimize();
    } catch (_) {
      invoke('minimize_app').catch(() => {});
    }
  };

  const handleToggleMaximize = async () => {
    try {
      const appWindow = getCurrentWindow();
      await appWindow.toggleMaximize();
      setIsMaximized(await appWindow.isMaximized());
    } catch (_) {
      invoke('toggle_maximize_app').then((res) => {
        setIsMaximized(Boolean(res));
      }).catch(() => {});
    }
  };

  const handleClose = async () => {
    try {
      const appWindow = getCurrentWindow();
      await appWindow.close();
    } catch (_) {
      invoke('close_app').catch(() => {});
    }
  };

  // Window vibrancy effect management (Mica / Acrylic / None)
  const handleSetWindowEffect = useCallback((effect: VibrancyEffect) => {
    setWindowEffect(effect);
    setStoredVibrancy(effect);
    const color = getThemeAcrylicTint(currentTheme);
    invoke('set_window_effect', { effect, color }).catch((err) => {
      console.error('Failed to set window effect', err);
    });
  }, [currentTheme]);

  useEffect(() => {
    const color = getThemeAcrylicTint(currentTheme);
    invoke('set_window_effect', { effect: windowEffect, color }).catch(() => {});
  }, [currentTheme, windowEffect]);

  // Drag-and-drop presets reference
  const presetsRef = useRef(presets);
  useEffect(() => {
    presetsRef.current = presets;
  }, [presets]);

  // Window resize listener
  useEffect(() => {
    const handleResize = () => setWindowSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Settings persistence
  useEffect(() => localStorage.setItem('calcTimeout', String(timeout)), [timeout]);
  useEffect(() => localStorage.setItem('sharpBorders', String(sharpBorders)), [sharpBorders]);
  useEffect(() => localStorage.setItem('useMultithreading', String(useMultithreading)), [useMultithreading]);
  useEffect(() => {
    localStorage.setItem('minimizeToTray', String(minimizeToTray));
    invoke('set_minimize_to_tray', { enabled: minimizeToTray }).catch((error) =>
      console.error('Unable to set minimize_to_tray', error),
    );
  }, [minimizeToTray]);

  // Load presets on startup
  useEffect(() => {
    invoke<string>('load_presets')
      .then((data) => setPresets(JSON.parse(data) as Record<string, unknown>))
      .catch((error) => console.error('Unable to load presets', error));
  }, []);

  const skipAreaChangedMessageRef = useRef(true);

  // Resize board mask when cols / rows change
  useEffect(() => {
    setBoardMask((previous) => {
      const next = Array.from({ length: rows }, () => Array(cols).fill(true));
      for (let row = 0; row < Math.min(previous.length, rows); row += 1) {
        for (let col = 0; col < Math.min(previous[row]?.length ?? 0, cols); col += 1) {
          next[row][col] = previous[row][col];
        }
      }
      return next;
    });
    setAllLayouts([]);
    setWorkspaceMode('edit');
    if (skipAreaChangedMessageRef.current) {
      skipAreaChangedMessageRef.current = false;
    } else {
      setStatusState({ kind: 'areaChanged' });
    }
  }, [cols, rows]);

  // Filtered & sorted layouts computation
  const filteredLayouts = useMemo(() => {
    if (allLayouts.length === 0) return [];

    const filtered = allLayouts.filter((layout) => {
      const counts: Record<number, number> = {};
      for (const row of layout) {
        for (const cell of row) {
          if (cell !== -1) {
            const shapeId = Math.floor(cell / 1000);
            counts[shapeId] = (counts[shapeId] || 0) + 1;
          }
        }
      }

      return SHAPES.every((shape) => {
        const count = Math.floor((counts[shape.id] || 0) / shape.cells.length);
        return count >= (filterMin[shape.id] ?? 0) && count <= (filterMax[shape.id] ?? 99);
      });
    });

    if (sortMode === 'default' || filtered.length <= 1) {
      return filtered;
    }

    const scored = filtered.map((layout, idx) => {
      let filled = 0;
      const visited = new Set<number>();
      let pieces = 0;
      let type4 = 0;
      for (const row of layout) {
        for (const cell of row) {
          if (cell !== -1) {
            filled += 1;
            if (!visited.has(cell)) {
              visited.add(cell);
              pieces += 1;
              const sid = Math.floor(cell / 1000);
              if (SHAPES[sid]?.type === 4) {
                type4 += 1;
              }
            }
          }
        }
      }
      return { layout, idx, pieces, type4, filled };
    });

    scored.sort((a, b) => {
      if (sortMode === 'fewest') return a.pieces - b.pieces || b.type4 - a.type4 || a.idx - b.idx;
      if (sortMode === 'most') return b.pieces - a.pieces || a.idx - b.idx;
      if (sortMode === 'type4') return b.type4 - a.type4 || a.pieces - b.pieces || a.idx - b.idx;
      if (sortMode === 'coverage') return b.filled - a.filled || a.pieces - b.pieces || a.idx - b.idx;
      return a.idx - b.idx;
    });

    return scored.map((item) => item.layout);
  }, [allLayouts, filterMin, filterMax, sortMode]);

  useEffect(() => {
    setCurrentIndex(0);
  }, [filteredLayouts]);

  const activeFilterCount = useMemo(
    () => SHAPES.filter((shape) => (filterMin[shape.id] ?? 0) > 0 || (filterMax[shape.id] ?? 99) < 99).length,
    [filterMin, filterMax],
  );

  const hasResults = allLayouts.length > 0;
  const emptyLayout = useMemo(
    () => Array.from({ length: rows }, () => Array(cols).fill(-1)),
    [cols, rows],
  );

  const savePresetToDisk = async (newPresets: Record<string, unknown>) => {
    setPresets(newPresets);
    try {
      await invoke('save_presets', { data: JSON.stringify(newPresets, null, 2) });
    } catch (error) {
      console.error('Unable to save presets', error);
      setStatusState({ kind: 'presetSaveError' });
    }
  };

  const importPresetsFromJsonText = useCallback((text: string) => {
    try {
      const imported = JSON.parse(text) as Record<string, unknown>;
      if (imported === null || typeof imported !== 'object' || Array.isArray(imported)) {
        setStatusState({ kind: 'presetImportInvalidObject' });
        return;
      }
      void savePresetToDisk({ ...presetsRef.current, ...imported });
      setStatusState({ kind: 'presetsImported' });
    } catch {
      setStatusState({ kind: 'presetImportInvalidJson' });
    }
  }, []);

  // Tauri OS drag & drop event handling
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    getCurrentWebview()
      .onDragDropEvent((event) => {
        const { payload } = event;
        if (payload.type === 'enter' || payload.type === 'over') {
          setIsDraggingFile(true);
          return;
        }
        if (payload.type === 'leave') {
          setIsDraggingFile(false);
          return;
        }
        setIsDraggingFile(false);
        const { paths } = payload;
        if (paths.length !== 1) {
          setStatusState({ kind: 'dropMultipleFiles' });
          return;
        }
        const [path] = paths;
        if (!path.toLowerCase().endsWith('.json')) {
          setStatusState({ kind: 'dropNonJson' });
          return;
        }
        invoke<string>('read_dropped_preset_file', { path })
          .then((content) => importPresetsFromJsonText(content))
          .catch((error) => setStatusState({ kind: 'presetImportError', error: String(error) }));
      })
      .then((fn) => {
        if (cancelled) {
          fn();
        } else {
          unlisten = fn;
        }
      });

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [importPresetsFromJsonText]);

  const handleSavePreset = (name: string) => {
    const specific = Object.fromEntries(Object.entries(specificCounts).filter(([, value]) => value > 0));
    const quotas = Object.fromEntries(Object.entries(generalQuotas).filter(([, value]) => value !== '0'));
    const excluded = Object.entries(excludedShapes)
      .filter(([, isOff]) => isOff)
      .map(([id]) => Number(id));
    void savePresetToDisk({
      ...presets,
      [name]: {
        cols,
        rows,
        mask: boardMask,
        specific_counts: specific,
        general_quotas: quotas,
        excluded_shapes: excluded,
      },
    });
    setStatusState({ kind: 'presetSaved', name });
  };

  const handleLoadPreset = (name: string) => {
    const preset = presets[name] as {
      cols?: number;
      rows?: number;
      mask?: boolean[][];
      specific_counts?: Record<string, number>;
      general_quotas?: Record<string, string>;
      excluded_shapes?: number[];
    } | undefined;
    if (!preset) return;

    const nextCols = preset.cols || 5;
    const nextRows = preset.rows || 4;
    if (nextCols !== cols || nextRows !== rows) {
      skipAreaChangedMessageRef.current = true;
    }
    setCols(nextCols);
    setRows(nextRows);
    setBoardMask(preset.mask ?? Array.from({ length: nextRows }, () => Array(nextCols).fill(true)));
    setSpecificCounts(
      Object.fromEntries(Object.entries(preset.specific_counts ?? {}).map(([key, value]) => [Number(key), value])),
    );
    setExcludedShapes(
      Object.fromEntries((preset.excluded_shapes ?? []).map((id) => [Number(id), true])),
    );
    setGeneralQuotas({
      2: '0',
      3: '0',
      4: '0',
      ...Object.fromEntries(Object.entries(preset.general_quotas ?? {}).map(([key, value]) => [Number(key), String(value)])),
    });
    setAllLayouts([]);
    setWorkspaceMode('edit');
    setStatusState({ kind: 'presetLoaded', name });
  };

  const handleDeletePreset = (name: string) => {
    const nextPresets = { ...presets };
    delete nextPresets[name];
    void savePresetToDisk(nextPresets);
    setStatusState({ kind: 'presetDeleted', name });
  };

  const handleImportPresets = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (loadEvent) => importPresetsFromJsonText(loadEvent.target?.result as string);
    reader.readAsText(file);
    event.target.value = '';
  };

  const handleExportPresets = async () => {
    try {
      const path = await invoke<string>('export_presets_dialog', { data: JSON.stringify(presets, null, 2) });
      setStatusState({ kind: path ? 'presetsExported' : 'presetExportCancelled' });
    } catch {
      setStatusState({ kind: 'presetExportFailed' });
    }
  };

  const handleBoardEdit = useCallback(() => {
    setAllLayouts([]);
    setWorkspaceMode('edit');
    setStatusState({ kind: 'boardMaskModified' });
  }, []);

  const handleCancelGenerate = useCallback(() => {
    invoke('cancel_generation').catch(() => {});
    setStatusState({ kind: 'stoppingGeneration' });
  }, []);

  const handleGenerate = useCallback(async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setStatusState({ kind: 'generating' });
    const startedAt = performance.now();

    try {
      const specific = Object.fromEntries(
        Object.entries(specificCounts).filter(([sid, value]) => value > 0 && !excludedShapes[Number(sid)]),
      );
      const quotas = Object.fromEntries(Object.entries(generalQuotas).filter(([, value]) => value !== '0'));
      const excludedIds = Object.entries(excludedShapes)
        .filter(([, isOff]) => isOff)
        .map(([sid]) => Number(sid));

      const result = await invoke<GenerationResult>('generate_layouts', {
        specificCounts: specific,
        typeQuotas: quotas,
        excludedShapes: excludedIds,
        cols,
        rows,
        boardMask,
        timeoutSec: timeout,
        useMultithreading,
      });

      const layouts = result.layouts.map((layout) =>
        layout.map((row) => row.map((cell) => (cell.length ? cell[0] * 1000 + cell[1] : -1))),
      );
      const elapsedSec = ((performance.now() - startedAt) / 1000).toFixed(2);

      setAllLayouts(layouts);
      setWorkspaceMode(layouts.length ? 'preview' : 'edit');

      if (result.cancelled) {
        setStatusState(
          layouts.length
            ? { kind: 'genCancelledPartial', count: layouts.length, elapsedSec }
            : { kind: 'genCancelledEmpty', elapsedSec },
        );
      } else if (result.timedOut) {
        setStatusState(
          layouts.length
            ? { kind: 'genTimedOutPartial', count: layouts.length, elapsedSec }
            : { kind: 'genTimedOutEmpty', elapsedSec },
        );
      } else if (result.hitLimit) {
        setStatusState({ kind: 'genHitLimit', count: layouts.length, elapsedSec });
      } else if (layouts.length > 0) {
        setStatusState({ kind: 'genComplete', count: layouts.length, elapsedSec });
      } else {
        setStatusState({ kind: 'genNoResults' });
      }
    } catch (error) {
      setStatusState({ kind: 'genError', error: String(error) });
    } finally {
      setIsGenerating(false);
    }
  }, [isGenerating, specificCounts, excludedShapes, generalQuotas, cols, rows, boardMask, timeout, useMultithreading]);

  const getStageCanvasPngBlob = useCallback((): Promise<Blob | null> => {
    const canvas = stageCanvasRef.current;
    if (!canvas) return Promise.resolve(null);
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  }, []);

  const handleCopySolutionPng = useCallback(async () => {
    try {
      const blob = await getStageCanvasPngBlob();
      if (!blob) return;
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        setStatusState({ kind: 'copyPngUnsupported' });
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedPng(true);
      setStatusState({ kind: 'copyPngSuccess', index: currentIndex + 1 });
      window.setTimeout(() => setCopiedPng(false), 1800);
    } catch {
      setStatusState({ kind: 'copyPngBlocked' });
    }
  }, [getStageCanvasPngBlob, currentIndex]);

  const handleSaveSolutionPng = useCallback(async () => {
    try {
      const blob = await getStageCanvasPngBlob();
      if (!blob) return;
      const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
      const defaultName = `nteconsole_${cols}x${rows}_layout_${currentIndex + 1}.png`;
      const savedPath = await invoke<string>('save_solution_png', { bytes, defaultName });
      setStatusState(
        savedPath ? { kind: 'savePngSuccess', path: savedPath } : { kind: 'savePngCancelled' },
      );
    } catch (error) {
      setStatusState({ kind: 'savePngFailed', error: String(error) });
    }
  }, [getStageCanvasPngBlob, cols, rows, currentIndex]);

  const handleReset = () => {
    if (cols !== 5 || rows !== 4) {
      skipAreaChangedMessageRef.current = true;
    }
    setCols(5);
    setRows(4);
    setBoardMask(Array.from({ length: 4 }, () => Array(5).fill(true)));
    setSpecificCounts({});
    setExcludedShapes({});
    setGeneralQuotas({ 2: '0', 3: '0', 4: '0' });
    setAllLayouts([]);
    setFilterMin({});
    setFilterMax({});
    setSortMode('default');
    setWorkspaceMode('edit');
    setStatusState({ kind: 'settingsReset' });
  };

  const handleResetFilter = () => {
    setFilterMin({});
    setFilterMax({});
    setStatusState({ kind: 'filtersReset' });
  };

  // Keyboard navigation & global shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = document.activeElement as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA');

      if (e.key === 'Escape') {
        if (isPresetsModalOpen) { setIsPresetsModalOpen(false); return; }
        if (isSettingsModalOpen) { setIsSettingsModalOpen(false); return; }
        if (isShortcutsModalOpen) { setIsShortcutsModalOpen(false); return; }
      }

      if (isPresetsModalOpen || isSettingsModalOpen || isShortcutsModalOpen) return;
      if (isInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setIsPresetsModalOpen(true);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setIsLeftPanelOpen((v) => !v);
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setIsShortcutsModalOpen((v) => !v);
        return;
      }

      const isInteractiveControl =
        target &&
        (target.tagName === 'BUTTON' ||
          target.tagName === 'SUMMARY' ||
          target.getAttribute('role') === 'switch' ||
          target.getAttribute('role') === 'button' ||
          target.getAttribute('role') === 'option');

      if (e.key === ' ' && !isGenerating && !isInteractiveControl) {
        e.preventDefault();
        handleGenerate();
        return;
      }

      if (e.key === '1') {
        setWorkspaceMode('edit');
      } else if (e.key === '2' && hasResults) {
        setWorkspaceMode('preview');
      } else if (e.key === '3' && hasResults) {
        setWorkspaceMode('gallery');
      }

      if (workspaceMode === 'preview' && filteredLayouts.length > 0) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setCurrentIndex((i) => Math.max(0, i - 1));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setCurrentIndex((i) => Math.min(filteredLayouts.length - 1, i + 1));
        } else if (e.key === 'Home') {
          e.preventDefault();
          setCurrentIndex(0);
        } else if (e.key === 'End') {
          e.preventDefault();
          setCurrentIndex(filteredLayouts.length - 1);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    isPresetsModalOpen,
    isSettingsModalOpen,
    isShortcutsModalOpen,
    isGenerating,
    workspaceMode,
    filteredLayouts.length,
    hasResults,
    handleGenerate,
  ]);

  const displayedLayout = workspaceMode === 'edit' ? emptyLayout : filteredLayouts[currentIndex] ?? emptyLayout;

  // Responsive sizing adapted cleanly to available stage dimensions
  const isLeftPanelStatic = isLeftPanelOpen && windowSize.w >= 1024;
  const isRightPanelStatic = isRightPanelOpen && hasResults && windowSize.w >= 1280;
  const availableCanvasWidth = windowSize.w - (isLeftPanelStatic ? 354 : 24) - (isRightPanelStatic ? 364 : 24) - 48;
  const availableCanvasHeight = windowSize.h - (workspaceMode === 'preview' && filteredLayouts.length > 0 ? 320 : 220);

  const canvasCellSize = Math.max(
    38,
    Math.min(
      Math.floor(availableCanvasWidth / Math.max(cols, 1)),
      Math.floor(availableCanvasHeight / Math.max(rows, 1)),
      136,
    ),
  );

  return (
    <div className="flex h-screen min-h-[600px] w-full flex-col overflow-hidden blueprint-canvas-bg text-[var(--text-primary)] font-sans select-none">
      {/* Native Drag & Drop Overlay */}
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-4 z-50 flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[var(--accent-cyan)] bg-[var(--surface-base)]/95 shadow-soft-elevated backdrop-blur-xl">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-cyan)]/20 text-[var(--accent-cyan)] border border-[var(--accent-cyan)]/40 shadow-glow-cyan animate-bounce">
            <FolderUp size={30} />
          </div>
          <p className="text-sm font-bold tracking-wider uppercase text-[var(--accent-cyan)]">
            {t.dropOverlayTitle}
          </p>
          <p className="text-xs text-[var(--text-muted)]">{t.dropOverlaySubtitle}</p>
        </div>
      )}

      {/* Top Application Header */}
      <header
        data-tauri-drag-region
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('button, input, select, .no-drag, [role="button"]')) return;
          handleToggleMaximize();
        }}
        className="app-header relative flex h-14 shrink-0 items-center justify-between px-3 sm:px-4 z-30 shadow-xs"
      >
        {/* Left Cluster: Logo + Theme/Skins + Panel Toggles + Tools */}
        <div
          data-tauri-drag-region="false"
          className="flex min-w-0 items-center gap-1 sm:gap-1.5 z-10 no-drag"
        >
          {/* Logo & Title */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl shadow-sm">
              <svg viewBox="0 0 512 512" fill="none" className="h-full w-full" aria-hidden="true">
                <defs>
                  <linearGradient id="headerIconGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="var(--accent-cyan)"/>
                    <stop offset="100%" stopColor="var(--accent-blue)"/>
                  </linearGradient>
                </defs>
                <rect width="512" height="512" rx="128" fill="url(#headerIconGrad)"/>
                <g transform="translate(59, 59) scale(16.4)" fill="none" stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 22V7a1 1 0 0 0-1-1H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5a1 1 0 0 0-1-1H2"/>
                  <rect x="14" y="2" width="8" height="8" rx="1"/>
                </g>
              </svg>
            </div>
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-xs sm:text-sm font-bold tracking-wider uppercase text-[var(--text-primary)]">
                NTE Console
              </h1>
              <span className="hidden md:inline-flex rounded-md bg-[var(--surface-input)] px-2 py-0.5 font-mono text-xs text-[var(--text-secondary)]">
                v1.0
              </span>
            </div>
          </div>

          <div className="mx-1 hidden sm:block" />

          {/* WinZen Theme & Module Skin Selector */}
          <ThemeSelector
            align="left"
            currentThemeId={currentTheme}
            onThemeChange={(newTheme) => {
              setCurrentTheme(newTheme);
              setStoredTheme(newTheme);
            }}
            windowEffect={windowEffect}
            onWindowEffectChange={handleSetWindowEffect}
            currentSkinId={moduleSkinId}
            onSkinChange={handleSetModuleSkin}
          />

          {/* Panel Toggles Pair: Left Configuration Rail & Right Solution Filter */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={`icon-button ${isLeftPanelOpen ? 'active' : ''}`}
              title={isLeftPanelOpen ? t.collapseConfigRail : t.expandConfigRail}
              aria-label={t.toggleConfigRailAria}
              onClick={() => setIsLeftPanelOpen((v) => !v)}
            >
              {isLeftPanelOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
            </button>

            <button
              type="button"
              disabled={!hasResults}
              className={`icon-button relative ${isRightPanelOpen ? 'active' : ''}`}
              title={isRightPanelOpen ? t.collapseSolutionFilter : t.expandSolutionFilter}
              aria-label={t.toggleSolutionFilterAria}
              onClick={() => setIsRightPanelOpen((v) => !v)}
            >
              {isRightPanelOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
              {activeFilterCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent-cyan)] opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-[var(--accent-cyan)] ring-2 ring-[var(--surface-base)]" />
                </span>
              )}
            </button>
          </div>

          <div className="mx-1 hidden sm:block" />

          {/* Tool Icons: Presets, Shortcuts, Engine Settings */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="icon-button relative"
              title={t.openPresetManagerTitle}
              aria-label={t.presetManagerAria}
              onClick={() => setIsPresetsModalOpen(true)}
            >
              <Bookmark size={15} />
              {Object.keys(presets).length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-cyan)] px-1 font-mono text-xs font-bold text-slate-900 ring-2 ring-[var(--surface-base)] tabular-nums">
                  {Object.keys(presets).length}
                </span>
              )}
            </button>

            <button
              type="button"
              className="icon-button"
              title={t.keyboardShortcutsTitle}
              aria-label={t.keyboardShortcutsAria}
              onClick={() => setIsShortcutsModalOpen(true)}
            >
              <Keyboard size={15} />
            </button>

            <button
              type="button"
              className="icon-button"
              title={t.engineSettingsTitle}
              aria-label={t.engineSettingsAria}
              onClick={() => setIsSettingsModalOpen(true)}
            >
              <Sliders size={15} />
            </button>
          </div>
        </div>

        {/* Central Segmented Workspace Switcher: Centered cleanly with safe clearance from left & window controls */}
        <div
          className="pointer-events-none absolute inset-y-0 flex items-center justify-center transition-all duration-200 z-20"
          style={{
            left: isLeftPanelOpen ? '465px' : '440px',
            right: '125px',
          }}
        >
          <div data-tauri-drag-region="false" className="pointer-events-auto no-drag">
            <div className="segmented-container">
              <button
                type="button"
                className={`segmented-tab ${workspaceMode === 'edit' ? 'segmented-tab-active' : ''}`}
                onClick={() => setWorkspaceMode('edit')}
                title={t.modeDesignerTitle}
              >
                <Grid3X3 size={14} className={workspaceMode === 'edit' ? 'text-[var(--accent-cyan)]' : ''} />
                <span>
                  <span className="hidden xl:inline">{t.modeDesignerFull}</span>
                  <span className="xl:hidden">{t.modeDesignerShort}</span>
                </span>
              </button>

              <button
                type="button"
                disabled={!hasResults}
                className={`segmented-tab ${workspaceMode === 'preview' ? 'segmented-tab-active' : ''}`}
                onClick={() => setWorkspaceMode('preview')}
                title={t.modeStudioTitle}
              >
                <Blocks size={14} className={workspaceMode === 'preview' ? 'text-[var(--accent-cyan)]' : ''} />
                <span>
                  <span className="hidden xl:inline">{t.modeStudioFull}</span>
                  <span className="xl:hidden">{t.modeStudioShort}</span>
                </span>
                {hasResults && (
                  <span className="ml-1 rounded-full bg-[var(--accent-cyan)] text-slate-950 px-1.5 py-0.2 font-mono text-xs font-black shadow-sm tabular-nums">
                    {filteredLayouts.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={!hasResults}
                className={`segmented-tab ${workspaceMode === 'gallery' ? 'segmented-tab-active' : ''}`}
                onClick={() => setWorkspaceMode('gallery')}
                title={t.modeGalleryTitle}
              >
                <Images size={14} className={workspaceMode === 'gallery' ? 'text-[var(--accent-cyan)]' : ''} />
                <span>{t.modeGalleryLabel}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Utility Cluster: Window Controls Only */}
        <div data-tauri-drag-region="false" className="flex items-center justify-end z-10 no-drag">
          <div className="window-controls">
            <button
              type="button"
              className="win-btn"
              onClick={handleMinimize}
              title={t.winMinimize}
              aria-label={t.winMinimizeAria}
            >
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1">
                <path d="M0.5 5.5H9.5" />
              </svg>
            </button>
            <button
              type="button"
              className="win-btn"
              onClick={handleToggleMaximize}
              title={isMaximized ? t.winRestore : t.winMaximize}
              aria-label={isMaximized ? t.winRestoreAria : t.winMaximizeAria}
            >
              {isMaximized ? (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1">
                  <path d="M3 1.5H8.5V7" />
                  <rect x="1.5" y="3" width="5.5" height="5.5" rx="0.5" />
                </svg>
              ) : (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1">
                  <rect x="1" y="1" width="8" height="8" rx="1" />
                </svg>
              )}
            </button>
            <button
              type="button"
              className="win-btn close"
              onClick={handleClose}
              title={t.winClose}
              aria-label={t.winCloseAria}
            >
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round">
                <path d="M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Body */}
      <main className="relative flex min-h-0 flex-1 gap-3 overflow-hidden p-3">
        {/* Left Rail: Configuration & Presets */}
        {isLeftPanelOpen && (
          <aside className="absolute inset-y-3 left-3 z-20 w-[330px] max-w-[calc(100%-1.5rem)] shadow-2xl lg:static lg:w-[330px] lg:shrink-0 lg:shadow-none transition-all duration-200">
            <LeftPanel
              cols={cols}
              setCols={setCols}
              rows={rows}
              setRows={setRows}
              boardMask={boardMask}
              specificCounts={specificCounts}
              setSpecificCounts={setSpecificCounts}
              excludedShapes={excludedShapes}
              setExcludedShapes={setExcludedShapes}
              generalQuotas={generalQuotas}
              setGeneralQuotas={setGeneralQuotas}
              timeout={timeout}
              setTimeoutVal={setTimeoutVal}
              onGenerate={handleGenerate}
              onCancelGenerate={handleCancelGenerate}
              onReset={handleReset}
              presets={presets}
              onSavePreset={handleSavePreset}
              onLoadPreset={handleLoadPreset}
              onDeletePreset={handleDeletePreset}
              onImportPresets={handleImportPresets}
              onExportPresets={handleExportPresets}
              useMultithreading={useMultithreading}
              setUseMultithreading={setUseMultithreading}
              minimizeToTray={minimizeToTray}
              setMinimizeToTray={setMinimizeToTray}
              isGenerating={isGenerating}
              onClose={() => setIsLeftPanelOpen(false)}
              onOpenPresetsModal={() => setIsPresetsModalOpen(true)}
              onOpenSettingsModal={() => setIsSettingsModalOpen(true)}
              colors={activeColors}
              badgeStyles={activeModuleSkin.badgeStyles}
            />
          </aside>
        )}

        {/* Center Stage: Interactive Matrix Studio */}
        <section className="panel-shell flex min-w-0 flex-1 flex-col overflow-hidden relative">
          {/* Stage Top Bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-[var(--surface-card)] px-4 py-2.5">
            <div>
              <p className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
                {workspaceMode === 'edit' ? (
                  <>
                    <Grid3X3 size={15} className="text-[var(--accent-cyan)]" />
                    {t.stageTitleDesigner}
                  </>
                ) : workspaceMode === 'gallery' ? (
                  <>
                    <Images size={15} className="text-[var(--accent-cyan)]" />
                    {t.stageTitleGallery}
                  </>
                ) : (
                  <>
                    <Blocks size={15} className="text-[var(--accent-cyan)]" />
                    {t.stageTitleInspector}
                  </>
                )}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {workspaceMode === 'edit'
                  ? t.stageSubtitleDesigner
                  : workspaceMode === 'gallery'
                  ? t.stageSubtitleGallery(filteredLayouts.length.toLocaleString(locale))
                  : t.stageSubtitleInspector(currentIndex + 1, filteredLayouts.length.toLocaleString(locale))}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Sort Order Selector (Preview / Gallery with >1 layout) */}
              {(workspaceMode === 'preview' || workspaceMode === 'gallery') && filteredLayouts.length > 1 && (
                <CustomSelect
                  value={sortMode}
                  onChange={(v) => setSortMode(v as SortMode)}
                  options={sortOptions}
                  width="w-[158px]"
                  align="right"
                />
              )}

              {/* Copy / Save PNG Actions (Preview Mode) */}
              {workspaceMode === 'preview' && filteredLayouts.length > 0 && (
                <>
                  <button
                    type="button"
                    className="subtle-button h-8 px-2.5"
                    onClick={handleCopySolutionPng}
                    title={t.copyPngTitle}
                    aria-label={t.copyPngAria}
                  >
                    {copiedPng ? (
                      <Check size={14} className="text-[var(--accent-teal)]" />
                    ) : (
                      <Copy size={14} />
                    )}
                    <span className="hidden xl:inline text-xs font-semibold">
                      {copiedPng ? t.copiedLabel : t.copyPngLabel}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="subtle-button h-8 px-2.5"
                    onClick={handleSaveSolutionPng}
                    title={t.savePngTitle}
                    aria-label={t.savePngAria}
                  >
                    <Download size={14} />
                    <span className="hidden xl:inline text-xs font-semibold">{t.savePngLabel}</span>
                  </button>
                </>
              )}

              {/* Module Skin Quick Selector */}
              <ModuleSkinSelector
                currentSkinId={moduleSkinId}
                onSkinChange={handleSetModuleSkin}
              />

              {/* Quick filter button if results exist */}
              {hasResults && (
                <button
                  type="button"
                  className={`subtle-button h-8 ${activeFilterCount > 0 ? 'bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)]' : ''}`}
                  onClick={() => setIsRightPanelOpen((v) => !v)}
                >
                  <SlidersHorizontal size={14} />
                  <span className="text-xs font-semibold">{t.filtersButtonLabel}</span>
                  {activeFilterCount > 0 && (
                    <span className="rounded-full bg-[var(--accent-cyan)]/20 text-[var(--accent-cyan)] px-2 py-0.5 font-mono text-xs font-bold tabular-nums">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Canvas Viewport */}
          <div className="blueprint-canvas-bg relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden p-4">
            {workspaceMode === 'gallery' ? (
              <GalleryView
                layouts={filteredLayouts}
                cols={cols}
                rows={rows}
                boardMask={boardMask}
                sharpBorders={sharpBorders}
                onSelectLayout={(idx) => {
                  setCurrentIndex(idx);
                  setWorkspaceMode('preview');
                }}
                onResetFilters={handleResetFilter}
                colors={activeColors}
                themeKey={currentTheme}
              />
            ) : workspaceMode === 'preview' && filteredLayouts.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-[var(--surface-card)] px-8 py-12 text-center shadow-soft-card max-w-md">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                  <SlidersHorizontal size={24} />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">{t.noMatchingSolutionsTitle}</p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {t.noMatchingSolutionsDesc}
                  </p>
                </div>
                <button
                  type="button"
                  className="subtle-button mt-2 text-xs"
                  onClick={handleResetFilter}
                >
                  {t.resetAllFilters}
                </button>
              </div>
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3">
                <div className="flex flex-1 items-center justify-center w-full min-h-0">
                  <GridCanvas
                    ref={stageCanvasRef}
                    cols={cols}
                    rows={rows}
                    boardMask={boardMask}
                    setBoardMask={setBoardMask}
                    layout={displayedLayout}
                    sharpBorders={sharpBorders}
                    cellSize={canvasCellSize}
                    interactive={workspaceMode === 'edit'}
                    onBoardEdit={handleBoardEdit}
                    colors={activeColors}
                    themeKey={currentTheme}
                  />
                </div>

                {/* Floating Solution Navigator Dock in Preview Mode */}
                {workspaceMode === 'preview' && filteredLayouts.length > 0 && (
                  <div className="w-full max-w-5xl shrink-0 animate-in fade-in slide-in-from-bottom-2 duration-150">
                    <SolutionNavigator
                      currentIndex={currentIndex}
                      totalLayouts={filteredLayouts.length}
                      onSelectIndex={setCurrentIndex}
                      currentLayout={filteredLayouts[currentIndex]}
                      allLayouts={filteredLayouts}
                      colors={activeColors}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Dock / Navigation Footer */}
          <footer className="app-footer flex shrink-0 flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs">
            {/* Status Indicator */}
            <div className="flex items-center gap-2.5 max-w-xl text-[var(--text-secondary)]" aria-live="polite">
              <span
                className={`inline-block h-2 w-2 shrink-0 rounded-full transition-colors ${
                  isGenerating
                    ? 'animate-pulse bg-[var(--accent-cyan)] shadow-[0_0_8px_rgba(0,229,255,0.8)]'
                    : hasResults
                    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                    : 'bg-slate-500'
                }`}
              />
              <span className="truncate text-sm font-medium text-[var(--text-primary)]">{statusMsg}</span>
            </div>

            {/* Geometry stats in Edit Mode */}
            {workspaceMode === 'edit' && (
              <div className="flex items-center gap-2 font-mono text-xs text-[var(--text-secondary)] font-semibold tabular-nums">
                <span className="rounded-lg bg-[var(--surface-input)] px-2.5 py-0.5">
                  {t.footerGridSize(cols, rows)}
                </span>
                <span className="rounded-lg bg-[var(--surface-input)] px-2.5 py-0.5">
                  {t.footerTotalCells(cols * rows)}
                </span>
              </div>
            )}

            {/* Solution index in Preview Mode */}
            {workspaceMode === 'preview' && filteredLayouts.length > 0 && (
              <div className="flex items-center gap-2 font-mono text-xs text-[var(--text-secondary)] font-semibold tabular-nums">
                <span className="rounded-lg bg-[var(--surface-input)] px-2.5 py-0.5">
                  {t.footerLayoutPrefix} <span className="text-[var(--accent-cyan)] font-bold">#{currentIndex + 1}</span>{' '}
                  {t.footerOfTotal(filteredLayouts.length.toLocaleString(locale))}
                </span>
              </div>
            )}

            {/* Total count in Gallery Mode */}
            {workspaceMode === 'gallery' && hasResults && (
              <div className="flex items-center gap-2 font-mono text-xs text-[var(--text-secondary)] font-semibold tabular-nums">
                <span className="rounded-lg bg-[var(--surface-input)] px-2.5 py-0.5">
                  {t.footerTotalSolutions(filteredLayouts.length.toLocaleString(locale))}
                </span>
              </div>
            )}
            {appVersion && (
              <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)]">v{appVersion}</span>
            )}
          </footer>
        </section>

        {/* Right Rail: Results Filter */}
        {isRightPanelOpen && hasResults && (
          <aside className="absolute inset-y-3 right-3 z-20 w-[340px] max-w-[calc(100%-1.5rem)] shadow-2xl xl:static xl:w-[340px] xl:shrink-0 xl:shadow-none transition-all duration-200">
            <RightPanel
              filterMin={filterMin}
              setFilterMin={setFilterMin}
              filterMax={filterMax}
              setFilterMax={setFilterMax}
              onResetFilter={handleResetFilter}
              onClose={() => setIsRightPanelOpen(false)}
              activeFilterCount={activeFilterCount}
              colors={activeColors}
              badgeStyles={activeModuleSkin.badgeStyles}
            />
          </aside>
        )}
      </main>

      {/* Dedicated Modals */}
      <PresetsModal
        isOpen={isPresetsModalOpen}
        onClose={() => setIsPresetsModalOpen(false)}
        presets={presets}
        currentCols={cols}
        currentRows={rows}
        onLoadPreset={(name) => {
          handleLoadPreset(name);
          setIsPresetsModalOpen(false);
        }}
        onSavePreset={handleSavePreset}
        onDeletePreset={handleDeletePreset}
        onImportPresets={handleImportPresets}
        onExportPresets={handleExportPresets}
      />

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        useMultithreading={useMultithreading}
        setUseMultithreading={setUseMultithreading}
        timeout={timeout}
        setTimeoutVal={setTimeoutVal}
        minimizeToTray={minimizeToTray}
        setMinimizeToTray={setMinimizeToTray}
        sharpBorders={sharpBorders}
        setSharpBorders={setSharpBorders}
        windowEffect={windowEffect}
        setWindowEffect={handleSetWindowEffect}
        currentSkinId={moduleSkinId}
        onSkinChange={handleSetModuleSkin}
      />

      <ShortcutsModal
        isOpen={isShortcutsModalOpen}
        onClose={() => setIsShortcutsModalOpen(false)}
      />
    </div>
  );
}
