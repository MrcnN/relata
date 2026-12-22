const LEVEL_ORDER = { danger: 0, warning: 1, tip: 2, info: 3 };

function normalizeColumnTypeForComparison(col) {
  const type = String(col.type || '').toUpperCase();
  let param = String(col.typeParam || '').trim();
  if (type === 'VARCHAR' && !param) param = '255';
  if (type === 'DECIMAL' && !param) param = '10,2';
  return param ? `${type}(${param})` : type;
}

/**
 * Verilen tablolar ve ilişkiler üzerinde 4 seviyeli şema doğrulaması yapar.
 * @param {Array} tables
 * @param {Array} relations
 */
export function validateSchema(tables = [], relations = []) {
  const diagnostics = [];
  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const seenTableNames = new Map();

  // İlişkiler üzerinden gerçek FK uçlarını topla
  const relationFkColumnKeys = new Set();
  for (const rel of relations) {
    if (rel.cardinality !== 'N:M') {
      relationFkColumnKeys.add(`${rel.sourceTableId}:${rel.sourceColumnId}`);
    }
  }

  for (const table of tables) {
    const trimmedTableName = String(table.name || '').trim();
    if (!trimmedTableName) {
      diagnostics.push({
        id: `empty-table-${table.id}`,
        level: 'danger',
        title: 'Boş Tablo Adı',
        message: 'Adsız bir tablo SQL üretimini bloklar. Tabloya geçerli bir ad verin.',
        tableId: table.id,
      });
    } else {
      const lowerName = trimmedTableName.toLowerCase();
      if (seenTableNames.has(lowerName)) {
        diagnostics.push({
          id: `dup-table-${table.id}`,
          level: 'danger',
          title: 'Tekrar Eden Tablo Adı',
          message: `"${trimmedTableName}" tablo adı şemada birden fazla kez kullanılmış.`,
          tableId: table.id,
        });
      } else {
        seenTableNames.set(lowerName, table.id);
      }
    }

    if (!table.columns || table.columns.length === 0) {
      diagnostics.push({
        id: `no-cols-${table.id}`,
        level: 'danger',
        title: 'Kolonsuz Tablo',
        message: `"${trimmedTableName || 'adsız'}" tablosunda hiç kolon yok.`,
        tableId: table.id,
      });
      continue;
    }

    const seenColumnNames = new Map();
    let hasPrimaryKey = false;
    let hasCreatedAt = false;

    for (const col of table.columns) {
      if (col.isPk) hasPrimaryKey = true;
      const trimmedColName = String(col.name || '').trim();

      if (!trimmedColName) {
        diagnostics.push({
          id: `empty-col-${table.id}-${col.id}`,
          level: 'danger',
          title: 'Boş Kolon Adı',
          message: `"${trimmedTableName || 'adsız'}" tablosunda adı boş bırakılmış kolon var.`,
          tableId: table.id,
          columnId: col.id,
        });
      } else {
        const lowerCol = trimmedColName.toLowerCase();
        if (lowerCol === 'created_at') {
          hasCreatedAt = true;
        }
        if (seenColumnNames.has(lowerCol)) {
          diagnostics.push({
            id: `dup-col-${table.id}-${col.id}`,
            level: 'danger',
            title: 'Tekrar Eden Kolon Adı',
            message: `"${trimmedTableName}" tablosunda "${trimmedColName}" kolonu birden fazla kez tanımlı.`,
            tableId: table.id,
            columnId: col.id,
          });
        } else {
          seenColumnNames.set(lowerCol, col.id);
        }
      }

      const isFkCol = Boolean(col.isFk || relationFkColumnKeys.has(`${table.id}:${col.id}`));
      if (isFkCol && !col.isIndexed && !col.isPk && !col.isUnique) {
        diagnostics.push({
          id: `fk-index-tip-${table.id}-${col.id}`,
          level: 'tip',
          title: 'FK İndeks Önerisi',
          message: `"${trimmedTableName}.${trimmedColName || 'fk'}" yabancı anahtar kolonuna indeks eklemek JOIN sorgularını hızlandırır.`,
          tableId: table.id,
          columnId: col.id,
          actionType: 'add_index',
        });
      }
    }

    if (!hasPrimaryKey) {
      diagnostics.push({
        id: `missing-pk-${table.id}`,
        level: 'warning',
        title: 'Primary Key Eksik',
        message: `"${trimmedTableName || 'adsız'}" tablosunda Primary Key (PK) tanımlı değil.`,
        tableId: table.id,
      });
    }

    if (!hasCreatedAt) {
      diagnostics.push({
        id: `missing-created-at-${table.id}`,
        level: 'tip',
        title: 'Zaman Damgası Önerisi',
        message: `"${trimmedTableName || 'adsız'}" tablosuna denetim için "created_at" kolonu ekleyebilirsiniz.`,
        tableId: table.id,
        actionType: 'add_created_at',
      });
    }
  }

  let manyToManyCount = 0;

  for (const rel of relations) {
    const srcTable = tableMap.get(rel.sourceTableId);
    const tgtTable = tableMap.get(rel.targetTableId);
    const srcCol = srcTable?.columns.find((c) => c.id === rel.sourceColumnId);
    const tgtCol = tgtTable?.columns.find((c) => c.id === rel.targetColumnId);

    if (!srcTable || !tgtTable || !srcCol || !tgtCol) {
      diagnostics.push({
        id: `broken-fk-${rel.id}`,
        level: 'danger',
        title: 'Kopuk FK Referansı',
        message: 'Hedef tablo veya kolon silindiği için kopmuş bir ilişki referansı mevcut.',
        tableId: srcTable?.id || tgtTable?.id || null,
        relationId: rel.id,
      });
      continue;
    }

    if (rel.cardinality === 'N:M') {
      manyToManyCount += 1;
      diagnostics.push({
        id: `nm-warning-${rel.id}`,
        level: 'warning',
        title: 'Doğrudan N:M İlişki',
        message: `"${srcTable.name}" ↔ "${tgtTable.name}" arasındaki N:M ilişki doğrudan SQL FK'ye çevrilemez; ara tablo oluşturun.`,
        tableId: srcTable.id,
        relationId: rel.id,
        actionType: 'create_junction',
      });
      continue;
    }

    const srcType = normalizeColumnTypeForComparison(srcCol);
    const tgtType = normalizeColumnTypeForComparison(tgtCol);
    if (srcType !== tgtType) {
      diagnostics.push({
        id: `type-mismatch-${rel.id}`,
        level: 'warning',
        title: 'FK Veri Tipi Uyuşmazlığı',
        message: `"${srcTable.name}.${srcCol.name}" (${srcType}) ile "${tgtTable.name}.${tgtCol.name}" (${tgtType}) tipleri uyuşmuyor.`,
        tableId: srcTable.id,
        columnId: srcCol.id,
        relationId: rel.id,
      });
    }
  }

  const totalColumns = tables.reduce((sum, t) => sum + (t.columns?.length || 0), 0);
  const totalIndexes = tables.reduce(
    (sum, t) => sum + (t.columns?.filter((c) => c.isIndexed).length || 0),
    0
  );
  const junctionTablesCount = tables.filter(
    (t) => t.columns.filter((c) => c.isPk && c.isFk).length >= 2
  ).length;

  diagnostics.push({
    id: 'schema-stats',
    level: 'info',
    title: 'Şema İstatistikleri',
    message: `${tables.length} tablo, ${totalColumns} kolon, ${relations.length} ilişki ve ${totalIndexes} özel indeks tanımlı.${
      junctionTablesCount > 0 ? ` (${junctionTablesCount} N:M ara tablo tespit edildi.)` : ''
    }${manyToManyCount > 0 ? ` (${manyToManyCount} adet dönüştürülmemiş N:M ilişki var.)` : ''}`,
  });

  diagnostics.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);

  const summary = {
    danger: diagnostics.filter((d) => d.level === 'danger').length,
    warning: diagnostics.filter((d) => d.level === 'warning').length,
    tip: diagnostics.filter((d) => d.level === 'tip').length,
    info: diagnostics.filter((d) => d.level === 'info').length,
  };

  return {
    diagnostics,
    summary,
    hasBlockingErrors: summary.danger > 0,
  };
}
