import { createColumn, createTable } from '../../store/schemaConstants.js';

export function makeSampleSchema() {
  const usersId = createColumn({
    name: 'id',
    type: 'UUID',
    typeParam: '',
    isPk: true,
    isNotNull: true,
  });
  const usersTable = createTable({
    name: 'users',
    accent: 'navy',
    position: { x: 100, y: 110 },
    columns: [
      usersId,
      createColumn({
        name: 'email',
        type: 'VARCHAR',
        typeParam: '255',
        isUnique: true,
        isNotNull: true,
      }),
      createColumn({
        name: 'created_at',
        type: 'TIMESTAMP',
        typeParam: '',
        isNotNull: true,
        defaultValue: 'NOW()',
      }),
    ],
  });

  const ordersId = createColumn({
    name: 'id',
    type: 'UUID',
    typeParam: '',
    isPk: true,
    isNotNull: true,
  });
  const ordersUserId = createColumn({
    name: 'user_id',
    type: 'UUID',
    typeParam: '',
    isFk: true,
    isNotNull: true,
  });
  const ordersTable = createTable({
    name: 'orders',
    accent: 'blue',
    position: { x: 480, y: 110 },
    columns: [
      ordersId,
      ordersUserId,
      createColumn({
        name: 'total_amount',
        type: 'DECIMAL',
        typeParam: '10,2',
        isNotNull: true,
        defaultValue: '0.00',
      }),
    ],
  });

  return {
    tables: [usersTable, ordersTable],
    relations: [
      {
        id: crypto.randomUUID(),
        sourceTableId: ordersTable.id,
        sourceColumnId: ordersUserId.id,
        targetTableId: usersTable.id,
        targetColumnId: usersId.id,
        cardinality: '1:N',
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
    ],
  };
}
