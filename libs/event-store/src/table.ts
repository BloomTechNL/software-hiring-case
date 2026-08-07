import { JSONObject, JSONValue } from '@technical/types';

interface ColumnDefinition {
  type: 'TEXT' | 'INTEGER' | 'BIGINTEGER' | 'BOOLEAN' | 'JSON';
  primaryKey?: boolean;
}

interface Table<RecordType extends JSONObject> {
  columns: Record<keyof RecordType, ColumnDefinition>;
}

export type StringFilter = { contains?: string; containsAll?: string[]; containsCI?: string };
export type ArrayFilter = { containsElement?: string | number | boolean; notEmpty?: boolean };
export type NestedMatch = { key: string; value: string | number | boolean };
export type RangeFilter = {
  gte?: string | number;
  lte?: string | number;
  gt?: string | number;
  lt?: string | number;
};

type WhereClause<RecordType> = Partial<{
  [K in keyof RecordType]:
    | string
    | StringFilter
    | ArrayFilter
    | number
    | boolean
    | NestedMatch
    | RangeFilter
    | string[]
    | number[];
}>;

type Ordering<RecordType> = {
  key: Extract<keyof RecordType, string>;
  direction: 'asc' | 'desc';
};

export interface InsertRow<T extends JSONObject> {
  action: 'insert';
  values: T;
}

export interface UpdateRow<T extends JSONObject> {
  action: 'update';
  values: Partial<T>;
  where: WhereClause<T>;
}

export interface ReplaceArrayElement<T extends JSONObject> {
  action: 'replaceArrayElement';
  columns: Partial<{
    [K in keyof T]: {
      find: JSONValue;
      replace: T[K] extends (infer U)[] ? U : T[K];
    };
  }>;
}

export type AppendArrayElement<T extends JSONObject> = {
  [K in keyof T]: {
    action: 'appendArrayElement';
    where: WhereClause<T>;
  } & {
    [P in K]: T[P] extends (infer U)[] ? U : T[P];
  } & Partial<Record<Exclude<keyof T, K>, never>>;
}[keyof T];

export interface DeleteRow<T extends JSONObject> {
  action: 'delete';
  where: WhereClause<T>;
}

export interface UpsertRow<T extends JSONObject> {
  action: 'upsert';
  values: T;
}

export type TableMutation<T extends JSONObject> =
  | InsertRow<T>
  | UpdateRow<T>
  | ReplaceArrayElement<T>
  | AppendArrayElement<T>
  | DeleteRow<T>
  | UpsertRow<T>;

export type { Table, ColumnDefinition, WhereClause, Ordering };
