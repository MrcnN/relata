import { create } from 'zustand';
import { projectsApi } from '../services/apiClient.js';
import { autoLayoutTables } from './autoLayout.js';
import {
  cloneSchemaSnapshot,
  createColumn,
  createTable,
  makeUniqueName,
} from './schemaConstants.js';
import {
  loadThemePreference,
  persistThemePreference,
} from './schemaStorage.js';

const MAX_HISTORY = 50;
const VALID_DIALECTS = new Set(['postgres', 'mysql', 'tsql']);

function normalizeDialect(dialect) {
  return VALID_DIALECTS.has(dialect) ? dialect : 'tsql';
}

function readInitialTheme() {
  const initialTheme = loadThemePreference();
  persistThemePreference(initialTheme);
  return initialTheme;
}

function pushHistory(state) {
  const nextPast = [...state.past, cloneSchemaSnapshot(state.tables, state.relations)];
  if (nextPast.length > MAX_HISTORY) {
    nextPast.shift();
  }
  return nextPast;
}

function applyMutation(set, get, mutator) {
  const state = get();
  const past = pushHistory(state);
  const patch = mutator(state);
  if (!patch) return;

  set({
    ...patch,
    past,
    future: [],
    isDirty: true,
    syncError: '',
  });
}

function findColumn(tables, tableId, columnId) {
  const table = tables.find((t) => t.id === tableId);
  if (!table) return { table: null, column: null };
  const column = table.columns.find((c) => c.id === columnId) || null;
  return { table, column };
}

function setColumnFkFlag(tables, tableId, columnId, isFk) {
  return tables.map((table) => {
    if (table.id !== tableId) return table;
    return {
      ...table,
      columns: table.columns.map((col) => (col.id === columnId ? { ...col, isFk } : col)),
    };
  });
}

function syncOrphanFkFlags(tables, relations) {
  const activeFkColumns = new Set(relations.map((rel) => `${rel.sourceTableId}:${rel.sourceColumnId}`));
  return tables.map((table) => ({
    ...table,
    columns: table.columns.map((col) => {
      const key = `${table.id}:${col.id}`;
      return col.isFk && !activeFkColumns.has(key) ? { ...col, isFk: false } : col;
    }),
  }));
}

const initialTheme = readInitialTheme();

export const useSchemaStore = create((set, get) => ({
  activeProjectId: null,
  projectName: '',
  projectDescription: '',
  shareSlug: null,
  isPublic: false,
  tables: [],
  relations: [],
  selectedId: null,
  selectedType: null,
  theme: initialTheme,
  dialect: 'tsql',
  isMinimapOpen: true,
  past: [],
  future: [],
  isDirty: false,
  isSavingToDb: false,
  syncError: '',
  lastSavedAt: null,

  loadProject: (project) => {
    const schema = project?.schemaJson || { tables: [], relations: [] };
    set({
      activeProjectId: project.id,
      projectName: project.name || 'Adsız Proje',
      projectDescription: project.description || '',
      shareSlug: project.shareSlug || null,
      isPublic: Boolean(project.isPublic),
      tables: Array.isArray(schema.tables) ? schema.tables : [],
      relations: Array.isArray(schema.relations) ? schema.relations : [],
      dialect: normalizeDialect(project.dialect),
      selectedId: null,
      selectedType: null,
      past: [],
      future: [],
      isDirty: false,
      isSavingToDb: false,
      syncError: '',
      lastSavedAt: project.updatedAt || null,
    });
  },

  setShareState: ({ shareSlug, isPublic }) =>
    set({
      shareSlug: shareSlug || null,
      isPublic: Boolean(isPublic),
    }),

  clearActiveProject: () =>
    set({
      activeProjectId: null,
      projectName: '',
      projectDescription: '',
      shareSlug: null,
      isPublic: false,
      tables: [],
      relations: [],
      selectedId: null,
      selectedType: null,
      past: [],
      future: [],
      isDirty: false,
      isSavingToDb: false,
      syncError: '',
      lastSavedAt: null,
    }),

  setSelected: (selectedId, selectedType = null) => set({ selectedId, selectedType }),
  clearSelection: () => set({ selectedId: null, selectedType: null }),

  toggleTheme: () => {
    const nextTheme = get().theme === 'dark' ? 'light' : 'dark';
    persistThemePreference(nextTheme);
    set({ theme: nextTheme });
  },

  setDialect: (dialect) => {
    const normalized = normalizeDialect(dialect);
    set({ dialect: normalized, isDirty: true, syncError: '' });
  },

  toggleMinimap: () => set((state) => ({ isMinimapOpen: !state.isMinimapOpen })),

  saveProjectToDb: async () => {
    const { activeProjectId, projectName, projectDescription, tables, relations, dialect } = get();
    if (!activeProjectId) return null;

    set({ isSavingToDb: true, syncError: '' });
    try {
      const data = await projectsApi.update(activeProjectId, {
        name: projectName,
        description: projectDescription,
        dialect,
        schemaJson: { tables, relations },
      });
      set({
        isSavingToDb: false,
        isDirty: false,
        syncError: '',
        lastSavedAt: data.project?.updatedAt || new Date().toISOString(),
      });
      return data.project;
    } catch (error) {
      set({
        isSavingToDb: false,
        syncError: error.message || 'Değişiklikler SQL Server veritabanına kaydedilemedi.',
      });
      return null;
    }
  },

  undo: () => {
    const { past, future, tables, relations, selectedId, selectedType } = get();
    if (!past.length) return false;

    const previous = past[past.length - 1];
    const nextPast = past.slice(0, -1);
    const nextFuture = [cloneSchemaSnapshot(tables, relations), ...future].slice(0, MAX_HISTORY);

    const stillExists =
      selectedType === 'table'
        ? previous.tables.some((t) => t.id === selectedId)
        : selectedType === 'relation'
          ? previous.relations.some((r) => r.id === selectedId)
          : false;

    set({
      tables: previous.tables,
      relations: previous.relations,
      past: nextPast,
      future: nextFuture,
      selectedId: stillExists ? selectedId : null,
      selectedType: stillExists ? selectedType : null,
      isDirty: true,
    });
    return true;
  },

  redo: () => {
    const { past, future, tables, relations, selectedId, selectedType } = get();
    if (!future.length) return false;

    const next = future[0];
    const nextFuture = future.slice(1);
    const nextPast = [...past, cloneSchemaSnapshot(tables, relations)].slice(-MAX_HISTORY);

    const stillExists =
      selectedType === 'table'
        ? next.tables.some((t) => t.id === selectedId)
        : selectedType === 'relation'
          ? next.relations.some((r) => r.id === selectedId)
          : false;

    set({
      tables: next.tables,
      relations: next.relations,
      past: nextPast,
      future: nextFuture,
      selectedId: stillExists ? selectedId : null,
      selectedType: stillExists ? selectedType : null,
      isDirty: true,
    });
    return true;
  },

  addTable: (position) => {
    let createdId = null;
    applyMutation(set, get, (state) => {
      const existingNames = state.tables.map((t) => t.name);
      const uniqueName = makeUniqueName('yeni_tablo', existingNames);
      const offset = state.tables.length * 36;
      const table = createTable({
        name: uniqueName,
        position: position || { x: 140 + (offset % 280), y: 120 + (offset % 200) },
      });
      createdId = table.id;
      return {
        tables: [...state.tables, table],
        selectedId: table.id,
        selectedType: 'table',
      };
    });
    return createdId;
  },

  renameTable: (tableId, name) => {
    applyMutation(set, get, (state) => ({
      tables: state.tables.map((t) => (t.id === tableId ? { ...t, name } : t)),
    }));
  },

  setTableAccent: (tableId, accent) => {
    applyMutation(set, get, (state) => ({
      tables: state.tables.map((t) => (t.id === tableId ? { ...t, accent } : t)),
    }));
  },

  /**
   * Sürükleme sırasında geçmişi kirletmeden anlık koordinat günceller.
   */
  updateTablePositionsLive: (positionMap) => {
    set((state) => ({
      tables: state.tables.map((table) => {
        const nextPos = positionMap.get(table.id);
        return nextPos ? { ...table, position: nextPos } : table;
      }),
    }));
  },

  /**
   * Sürükleme tamamlandığında önceki konumu Undo geçmişine tek adım olarak kaydeder.
   */
  commitTableDragHistory: (beforeTables) => {
    const state = get();
    const moved = state.tables.some((table) => {
      const prev = beforeTables.find((t) => t.id === table.id);
      return !prev || prev.position.x !== table.position.x || prev.position.y !== table.position.y;
    });
    if (!moved) return;

    const nextPast = [
      ...state.past,
      cloneSchemaSnapshot(beforeTables, state.relations),
    ].slice(-MAX_HISTORY);
    set({
      past: nextPast,
      future: [],
      isDirty: true,
    });
  },

  deleteTable: (tableId) => {
    applyMutation(set, get, (state) => {
      const remainingRelations = state.relations.filter(
        (rel) => rel.sourceTableId !== tableId && rel.targetTableId !== tableId
      );
      const remainingTables = syncOrphanFkFlags(
        state.tables.filter((t) => t.id !== tableId),
        remainingRelations
      );
      const clearSelected =
        state.selectedId === tableId ||
        (state.selectedType === 'relation' &&
          !remainingRelations.some((r) => r.id === state.selectedId));

      return {
        tables: remainingTables,
        relations: remainingRelations,
        selectedId: clearSelected ? null : state.selectedId,
        selectedType: clearSelected ? null : state.selectedType,
      };
    });
  },

  addColumn: (tableId, overrides = {}) => {
    applyMutation(set, get, (state) => ({
      tables: state.tables.map((table) => {
        if (table.id !== tableId) return table;
        const uniqueName = makeUniqueName(
          overrides.name || 'kolon',
          table.columns.map((c) => c.name)
        );
        return {
          ...table,
          columns: [...table.columns, createColumn({ ...overrides, name: uniqueName })],
        };
      }),
    }));
  },

  updateColumn: (tableId, columnId, patch) => {
    applyMutation(set, get, (state) => ({
      tables: state.tables.map((table) => {
        if (table.id !== tableId) return table;
        return {
          ...table,
          columns: table.columns.map((col) => {
            if (col.id !== columnId) return col;
            const next = { ...col, ...patch };
            // PK seçildiğinde otomatik NOT NULL aktifleşir
            if (patch.isPk === true) {
              next.isNotNull = true;
            }
            return next;
          }),
        };
      }),
    }));
  },

  moveColumn: (tableId, columnId, direction) => {
    applyMutation(set, get, (state) => {
      const delta = direction === 'up' ? -1 : 1;
      return {
        tables: state.tables.map((table) => {
          if (table.id !== tableId) return table;
          const idx = table.columns.findIndex((c) => c.id === columnId);
          const targetIdx = idx + delta;
          if (idx < 0 || targetIdx < 0 || targetIdx >= table.columns.length) return table;
          const reordered = [...table.columns];
          const [item] = reordered.splice(idx, 1);
          reordered.splice(targetIdx, 0, item);
          return { ...table, columns: reordered };
        }),
      };
    });
  },

  deleteColumn: (tableId, columnId) => {
    applyMutation(set, get, (state) => {
      const remainingRelations = state.relations.filter(
        (rel) =>
          !(
            (rel.sourceTableId === tableId && rel.sourceColumnId === columnId) ||
            (rel.targetTableId === tableId && rel.targetColumnId === columnId)
          )
      );
      const updatedTables = syncOrphanFkFlags(
        state.tables.map((table) =>
          table.id === tableId
            ? { ...table, columns: table.columns.filter((c) => c.id !== columnId) }
            : table
        ),
        remainingRelations
      );
      const clearRelSelection =
        state.selectedType === 'relation' &&
        !remainingRelations.some((r) => r.id === state.selectedId);

      return {
        tables: updatedTables,
        relations: remainingRelations,
        selectedId: clearRelSelection ? null : state.selectedId,
        selectedType: clearRelSelection ? null : state.selectedType,
      };
    });
  },

  /**
   * İki kolon arasında ilişki kurar.
   * Akıllı algılama: uçlardan biri PK ise diğer uç otomatik FK (`source`) olur;
   * ikisi de PK değilse bağlantıyı başlatan uç FK (`source`) olur.
   */
  addRelation: ({ sourceTableId, sourceColumnId, targetTableId, targetColumnId }) => {
    if (!sourceTableId || !sourceColumnId || !targetTableId || !targetColumnId) return null;
    if (sourceTableId === targetTableId && sourceColumnId === targetColumnId) return null;

    let createdRelationId = null;

    applyMutation(set, get, (state) => {
      const { column: srcCol } = findColumn(state.tables, sourceTableId, sourceColumnId);
      const { column: tgtCol } = findColumn(state.tables, targetTableId, targetColumnId);
      if (!srcCol || !tgtCol) return null;

      let fkTableId = sourceTableId;
      let fkColId = sourceColumnId;
      let refTableId = targetTableId;
      let refColId = targetColumnId;

      if (srcCol.isPk && !tgtCol.isPk) {
        fkTableId = targetTableId;
        fkColId = targetColumnId;
        refTableId = sourceTableId;
        refColId = sourceColumnId;
      }

      const duplicate = state.relations.some(
        (rel) =>
          (rel.sourceTableId === fkTableId &&
            rel.sourceColumnId === fkColId &&
            rel.targetTableId === refTableId &&
            rel.targetColumnId === refColId) ||
          (rel.sourceTableId === refTableId &&
            rel.sourceColumnId === refColId &&
            rel.targetTableId === fkTableId &&
            rel.targetColumnId === fkColId)
      );
      if (duplicate) return null;

      const relation = {
        id: crypto.randomUUID(),
        sourceTableId: fkTableId,
        sourceColumnId: fkColId,
        targetTableId: refTableId,
        targetColumnId: refColId,
        cardinality: '1:N',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      };
      createdRelationId = relation.id;

      const nextTables = setColumnFkFlag(state.tables, fkTableId, fkColId, true);

      return {
        tables: nextTables,
        relations: [...state.relations, relation],
        selectedId: relation.id,
        selectedType: 'relation',
      };
    });

    return createdRelationId;
  },

  updateRelation: (relationId, patch) => {
    applyMutation(set, get, (state) => ({
      relations: state.relations.map((rel) => (rel.id === relationId ? { ...rel, ...patch } : rel)),
    }));
  },

  swapRelationDirection: (relationId) => {
    applyMutation(set, get, (state) => {
      const targetRel = state.relations.find((r) => r.id === relationId);
      if (!targetRel) return null;

      const nextRelations = state.relations.map((rel) =>
        rel.id === relationId
          ? {
              ...rel,
              sourceTableId: rel.targetTableId,
              sourceColumnId: rel.targetColumnId,
              targetTableId: rel.sourceTableId,
              targetColumnId: rel.sourceColumnId,
            }
          : rel
      );

      let nextTables = syncOrphanFkFlags(state.tables, nextRelations);
      nextTables = setColumnFkFlag(
        nextTables,
        targetRel.targetTableId,
        targetRel.targetColumnId,
        true
      );

      return {
        tables: nextTables,
        relations: nextRelations,
      };
    });
  },

  deleteRelation: (relationId) => {
    applyMutation(set, get, (state) => {
      const remainingRelations = state.relations.filter((rel) => rel.id !== relationId);
      const nextTables = syncOrphanFkFlags(state.tables, remainingRelations);
      const clearSelected = state.selectedId === relationId;

      return {
        tables: nextTables,
        relations: remainingRelations,
        selectedId: clearSelected ? null : state.selectedId,
        selectedType: clearSelected ? null : state.selectedType,
      };
    });
  },

  /**
   * Seçili N:M ilişkiyi tek tıkla ara tabloya (junction table) ve iki adet 1:N ilişkiye dönüştürür.
   */
  createJunctionTable: (relationId) => {
    let createdTableId = null;

    applyMutation(set, get, (state) => {
      const rel = state.relations.find((r) => r.id === relationId);
      if (!rel) return null;

      const tableA = state.tables.find((t) => t.id === rel.sourceTableId);
      const tableB = state.tables.find((t) => t.id === rel.targetTableId);
      if (!tableA || !tableB) return null;

      const pkA =
        tableA.columns.find((c) => c.isPk) ||
        tableA.columns.find((c) => c.id === rel.sourceColumnId) ||
        tableA.columns[0];
      const pkB =
        tableB.columns.find((c) => c.isPk) ||
        tableB.columns.find((c) => c.id === rel.targetColumnId) ||
        tableB.columns[0];
      if (!pkA || !pkB) return null;

      const junctionName = makeUniqueName(
        `${tableA.name}_${tableB.name}`,
        state.tables.map((t) => t.name)
      );

      const fkColAName = `${tableA.name}_${pkA.name}`;
      const rawFkColBName = `${tableB.name}_${pkB.name}`;
      const fkColBName =
        rawFkColBName === fkColAName ? `${tableB.name}_target_${pkB.name}` : rawFkColBName;

      const colA = createColumn({
        name: fkColAName,
        type: pkA.type,
        typeParam: pkA.typeParam,
        isPk: true,
        isFk: true,
        isNotNull: true,
      });

      const colB = createColumn({
        name: fkColBName,
        type: pkB.type,
        typeParam: pkB.typeParam,
        isPk: true,
        isFk: true,
        isNotNull: true,
      });

      const createdAtCol = createColumn({
        name: 'created_at',
        type: 'TIMESTAMP',
        typeParam: '',
        isNotNull: true,
        defaultValue: 'NOW()',
      });

      const junctionTable = createTable({
        name: junctionName,
        accent: 'green',
        position: {
          x: Math.round((tableA.position.x + tableB.position.x) / 2),
          y: Math.round(Math.max(tableA.position.y, tableB.position.y) + 230),
        },
        columns: [colA, colB, createdAtCol],
      });
      createdTableId = junctionTable.id;

      const relToA = {
        id: crypto.randomUUID(),
        sourceTableId: junctionTable.id,
        sourceColumnId: colA.id,
        targetTableId: tableA.id,
        targetColumnId: pkA.id,
        cardinality: '1:N',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      };

      const relToB = {
        id: crypto.randomUUID(),
        sourceTableId: junctionTable.id,
        sourceColumnId: colB.id,
        targetTableId: tableB.id,
        targetColumnId: pkB.id,
        cardinality: '1:N',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      };

      const remainingRelations = state.relations.filter((r) => r.id !== relationId);
      const nextRelations = [...remainingRelations, relToA, relToB];
      const nextTables = syncOrphanFkFlags([...state.tables, junctionTable], nextRelations);

      return {
        tables: nextTables,
        relations: nextRelations,
        selectedId: junctionTable.id,
        selectedType: 'table',
      };
    });

    return createdTableId;
  },

  applyAutoLayout: () => {
    applyMutation(set, get, (state) => ({
      tables: autoLayoutTables(state.tables, state.relations),
    }));
  },

  clearCanvas: () => {
    applyMutation(set, get, () => ({
      tables: [],
      relations: [],
      selectedId: null,
      selectedType: null,
    }));
  },

  /**
   * JSON veya SQL içe aktarılan şemayı mevcut tuvalin üzerine yazar veya mevcut tablolarla birleştirir.
   * İşlem Undo geçmişine kaydedildiği için Ctrl+Z ile geri alınabilir.
   */
  importSchema: ({ tables: incomingTables, relations: incomingRelations = [], dialect, mode = 'replace' }) => {
    applyMutation(set, get, (state) => {
      if (mode !== 'merge' || state.tables.length === 0) {
        return {
          tables: incomingTables,
          relations: incomingRelations,
          dialect: VALID_DIALECTS.has(dialect) ? dialect : state.dialect,
          selectedId: incomingTables[0]?.id || null,
          selectedType: incomingTables[0] ? 'table' : null,
        };
      }

      const existingNames = state.tables.map((t) => t.name);
      const maxExistingY = state.tables.reduce((max, t) => Math.max(max, t.position?.y || 0), 0);
      const minIncomingY = incomingTables.reduce(
        (min, t) => Math.min(min, t.position?.y ?? 0),
        Infinity
      );
      const yShift = maxExistingY + 280 - (Number.isFinite(minIncomingY) ? minIncomingY : 0);

      const tableIdMap = new Map();
      const colIdMap = new Map();

      const clonedTables = incomingTables.map((table) => {
        const newTableId = crypto.randomUUID();
        tableIdMap.set(table.id, newTableId);
        const uniqueName = makeUniqueName(table.name || 'tablo', existingNames);
        existingNames.push(uniqueName);

        return {
          ...table,
          id: newTableId,
          name: uniqueName,
          position: {
            x: table.position?.x ?? 80,
            y: Math.round((table.position?.y ?? 80) + yShift),
          },
          columns: (table.columns || []).map((col) => {
            const newColId = crypto.randomUUID();
            colIdMap.set(`${table.id}:${col.id}`, newColId);
            return { ...col, id: newColId };
          }),
        };
      });

      const clonedRelations = incomingRelations
        .map((rel) => {
          const sourceTableId = tableIdMap.get(rel.sourceTableId);
          const targetTableId = tableIdMap.get(rel.targetTableId);
          const sourceColumnId = colIdMap.get(`${rel.sourceTableId}:${rel.sourceColumnId}`);
          const targetColumnId = colIdMap.get(`${rel.targetTableId}:${rel.targetColumnId}`);
          if (!sourceTableId || !targetTableId || !sourceColumnId || !targetColumnId) return null;
          return {
            ...rel,
            id: crypto.randomUUID(),
            sourceTableId,
            sourceColumnId,
            targetTableId,
            targetColumnId,
          };
        })
        .filter(Boolean);

      return {
        tables: [...state.tables, ...clonedTables],
        relations: [...state.relations, ...clonedRelations],
        selectedId: clonedTables[0]?.id || state.selectedId,
        selectedType: clonedTables[0] ? 'table' : state.selectedType,
      };
    });
  },
}));
