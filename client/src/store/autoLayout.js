const START_X = 72;
const START_Y = 72;
const COLUMN_GAP = 370;
const ROW_GAP = 48;
const BASE_CARD_HEIGHT = 76;
const COLUMN_ROW_HEIGHT = 30;

function estimateTableHeight(table) {
  const count = Math.max(1, table.columns?.length || 0);
  return BASE_CARD_HEIGHT + count * COLUMN_ROW_HEIGHT;
}

/**
 * İlişki yönüne (referans verilen hedef tablo -> bağlı FK tablo) göre
 * tabloları katmanlı ızgara düzenine yerleştiren saf JavaScript algoritması.
 * @param {Array} tables
 * @param {Array} relations
 */
export function autoLayoutTables(tables, relations) {
  if (!tables.length) return tables;

  const tableIds = new Set(tables.map((t) => t.id));
  // parentId -> childIds (targetTableId -> sourceTableId)
  const childrenMap = new Map();
  const inDegree = new Map();

  for (const table of tables) {
    childrenMap.set(table.id, new Set());
    inDegree.set(table.id, 0);
  }

  for (const rel of relations) {
    const parentId = rel.targetTableId;
    const childId = rel.sourceTableId;
    if (!tableIds.has(parentId) || !tableIds.has(childId) || parentId === childId) continue;

    const children = childrenMap.get(parentId);
    if (!children.has(childId)) {
      children.add(childId);
      inDegree.set(childId, (inDegree.get(childId) || 0) + 1);
    }
  }

  // Kahn + BFS benzeri katman ataması (döngü varsa kalan düğümler sonraki katmana alınır)
  const levelMap = new Map();
  const queue = [];

  for (const table of tables) {
    if ((inDegree.get(table.id) || 0) === 0) {
      levelMap.set(table.id, 0);
      queue.push(table.id);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const currentId = queue[head++];
    const currentLevel = levelMap.get(currentId) || 0;
    for (const childId of childrenMap.get(currentId) || []) {
      const nextDegree = (inDegree.get(childId) || 0) - 1;
      inDegree.set(childId, nextDegree);
      const prevLevel = levelMap.get(childId) ?? 0;
      levelMap.set(childId, Math.max(prevLevel, currentLevel + 1));
      if (nextDegree === 0) {
        queue.push(childId);
      }
    }
  }

  // Döngü içinde kalan düğümler için emniyetli seviye ataması
  for (const table of tables) {
    if (!levelMap.has(table.id)) {
      levelMap.set(table.id, 0);
    }
  }

  // Seviyelere göre grupla; çok kalabalık seviye varsa alt satırlara böl
  const columns = new Map();
  for (const table of tables) {
    const level = levelMap.get(table.id) || 0;
    if (!columns.has(level)) columns.set(level, []);
    columns.get(level).push(table);
  }

  const positionMap = new Map();
  const sortedLevels = Array.from(columns.keys()).sort((a, b) => a - b);

  for (const level of sortedLevels) {
    const group = columns.get(level);
    let currentY = START_Y;

    for (const table of group) {
      positionMap.set(table.id, {
        x: START_X + level * COLUMN_GAP,
        y: currentY,
      });
      currentY += estimateTableHeight(table) + ROW_GAP;
    }
  }

  return tables.map((table) => ({
    ...table,
    position: positionMap.get(table.id) || { ...table.position },
  }));
}
