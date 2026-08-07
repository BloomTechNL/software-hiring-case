import { JSONObject } from '@technical/types';

import { AppendArrayElement, Table } from '../table';
import { DeleteRow, InsertRow, ReplaceArrayElement, UpdateRow, UpsertRow } from '../table';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SQLStatement = { sql: string; params: any[] };

interface PostgresSQLMutation {
  getStatement(): SQLStatement;
}

function valueMap(x: unknown) {
  if (typeof x === 'object' && x !== null) {
    return JSON.stringify(x);
  }
  return x;
}

class Insert<T extends JSONObject> implements PostgresSQLMutation {
  constructor(
    private readonly mutation: InsertRow<T>,
    private readonly projectionId: string
  ) {}

  getStatement(): SQLStatement {
    const cols = Object.keys(this.mutation.values);
    const placeholders = cols.map((_, i) => `$${i + 1}`).join(',');
    const sql = `INSERT INTO ${this.projectionId} (${cols.join(',')}) VALUES (${placeholders})`;
    return { sql, params: Object.values(this.mutation.values).map(valueMap) };
  }
}

class Update<T extends JSONObject> implements PostgresSQLMutation {
  constructor(
    private readonly mutation: UpdateRow<T>,
    private readonly projectionId: string
  ) {}

  getStatement(): SQLStatement {
    const setCols = Object.keys(this.mutation.values)
      .map((k, i) => `${k} = $${i + 1}`)
      .join(', ');
    if (setCols.length === 0) {
      return { sql: ';', params: [] };
    }
    const whereOffset = Object.keys(this.mutation.values).length;
    const whereCols = Object.keys(this.mutation.where)
      .map((k, i) => `${k} = $${i + 1 + whereOffset}`)
      .join(' AND ');
    const sql = `UPDATE ${this.projectionId} SET ${setCols} WHERE ${whereCols}`;
    return {
      sql,
      params: [
        ...Object.values(this.mutation.values).map(valueMap),
        ...Object.values(this.mutation.where),
      ],
    };
  }
}

class Upsert<T extends JSONObject> implements PostgresSQLMutation {
  private constructor(
    private readonly mutationMap: Map<string, UpsertRow<T>>,
    private readonly table: Table<T>,
    private readonly projectionId: string
  ) {}

  public addMutation(mutation: UpsertRow<T>): void {
    this.mutationMap.set(Upsert.mutationHash(mutation, this.table), mutation);
  }

  public static primaryCols<T extends JSONObject>(table: Table<T>): string[] {
    return Object.keys(table.columns).filter((key) => {
      if (!table.columns[key]) throw new Error();
      return table.columns[key].primaryKey;
    });
  }

  public static mutationHash<T extends JSONObject>(
    mutation: UpsertRow<T>,
    table: Table<T>
  ): string {
    return Object.keys(table.columns)
      .filter((key) => {
        if (!table.columns[key]) throw new Error();
        return table.columns[key].primaryKey;
      })
      .map((col) => (mutation.values[col] || '').toString())
      .join(',');
  }

  public static forMutation<T extends JSONObject>(
    mutation: UpsertRow<T>,
    table: Table<T>,
    projectionId: string
  ): Upsert<T> {
    const mutationIdHash = Upsert.mutationHash(mutation, table);

    return new Upsert(new Map().set(mutationIdHash, mutation), table, projectionId);
  }

  getStatement(): SQLStatement {
    const firstMutation = [...this.mutationMap.values()][0];
    if (!firstMutation) {
      throw new Error();
    }
    const cols = Object.keys(firstMutation.values);

    const placeholdersInsert = Array.from({ length: this.mutationMap.size }, (_, i) => {
      const start = i * cols.length + 1;
      const placeholders = Array.from({ length: cols.length }, (_, j) => `$${start + j}`);
      return `(${placeholders.join(',')})`;
    }).join(',');

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const placeholdersUpdate = cols.map((k, i) => `${k} = EXCLUDED.${k}`).join(',');

    const whereCols = Upsert.primaryCols(this.table);
    const conflictPart = whereCols.join(', ');

    if (whereCols.length === 0) {
      throw new Error('Using an upsert but table has no primary keys');
    }

    const sql = `INSERT INTO ${this.projectionId} (${cols.join(',')})
        VALUES ${placeholdersInsert}
        ON CONFLICT (${conflictPart}) DO UPDATE
        SET
          ${placeholdersUpdate}`;
    return {
      sql,
      params: [...this.mutationMap.values()]
        .map((mutation) => Object.values(mutation.values).map(valueMap))
        .flat(),
    };
  }
}

class Delete<T extends JSONObject> implements PostgresSQLMutation {
  constructor(
    private readonly mutation: DeleteRow<T>,
    private readonly projectionId: string
  ) {}

  getStatement(): SQLStatement {
    const whereCols = Object.keys(this.mutation.where)
      .map((k, i) => `${k} = $${i + 1}`)
      .join(' AND ');
    const sql = `DELETE FROM ${this.projectionId} WHERE ${whereCols}`;
    return { sql, params: Object.values(this.mutation.where) };
  }
}

class ReplaceArrayElementMutation<T extends JSONObject> implements PostgresSQLMutation {
  constructor(
    private readonly mutation: ReplaceArrayElement<T>,
    private readonly projectionId: string
  ) {}

  getStatement(): SQLStatement {
    const entries = Object.entries(this.mutation.columns);
    if (entries.length === 0) {
      return { sql: ';', params: [] };
    }

    const [column, { find: findValue, replace: replaceValue }] = entries[0] as [
      string,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { find: any; replace: any },
    ];

    // If find is an object, we need to match by containment (@>)
    if (typeof findValue === 'object' && findValue !== null && !Array.isArray(findValue)) {
      const sql = `UPDATE ${this.projectionId} SET ${column} = (
        SELECT jsonb_agg(
          CASE
            WHEN elem @> $1 THEN $2
            ELSE elem
          END
        )
        FROM jsonb_array_elements(${column}) elem
      )
      WHERE jsonb_typeof(${column}) = 'array'`;
      return {
        sql,
        params: [valueMap(findValue), valueMap(replaceValue)],
      };
    }

    // For primitive values, use exact equality
    const sql = `UPDATE ${this.projectionId} SET ${column} = (
      SELECT jsonb_agg(
        CASE
          WHEN elem = $1 THEN $2
          ELSE elem
        END
      )
      FROM jsonb_array_elements(${column}) elem
    )
    WHERE jsonb_typeof(${column}) = 'array'`;
    return {
      sql,
      params: [valueMap(findValue), valueMap(replaceValue)],
    };
  }
}

class AppendArrayElementMutation<T extends JSONObject> implements PostgresSQLMutation {
  constructor(
    private readonly mutation: AppendArrayElement<T>,
    private readonly projectionId: string
  ) {}

  getStatement(): SQLStatement {
    let whereClause = '';
    if (Object.keys(this.mutation.where).length > 0) {
      const whereCols = Object.keys(this.mutation.where)
        .map((k, i) => `${k} = $${i + 2}`)
        .join(' AND ');
      whereClause = `WHERE ${whereCols}`;
    }
    for (const [key, value] of Object.entries(this.mutation)) {
      if (key == 'where' || key == 'action') continue;

      const columnName = key;
      const sql = `UPDATE ${this.projectionId} SET ${columnName} = (
        jsonb_insert(${columnName}, '{-1}', $1, true)
      ) ${whereClause}`;
      return {
        sql,
        params: [valueMap(value), ...Object.values(this.mutation.where)],
      };
    }
    throw new Error('Invalid AppendArrayElementMutation: no or wrong column specified');
  }
}

export {
  Insert,
  Delete,
  Upsert,
  Update,
  ReplaceArrayElementMutation,
  AppendArrayElementMutation,
  valueMap,
};
export type { PostgresSQLMutation };
