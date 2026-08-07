import { JSONObject, UUID } from '@technical/types';

import { AppendArrayElement, Ordering, Table, TableMutation, WhereClause } from '../table';

class InMemoryTable<RecordType extends JSONObject> {
  private records = new Map<string, RecordType>();
  private readonly primaryKey: keyof RecordType | undefined;

  constructor(table: Table<RecordType>) {
    const primaryKeyEntry = Object.entries(table.columns).find(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ([_, def]) => (def as any).primaryKey === true
    );
    if (primaryKeyEntry) {
      this.primaryKey = primaryKeyEntry[0] as keyof RecordType;
    }
  }

  update(mutation: TableMutation<RecordType>) {
    switch (mutation.action) {
      case 'insert':
        this.insert(mutation.values);
        break;
      case 'update':
        this.updateRecords(mutation.where, mutation.values);
        break;
      case 'delete':
        this.deleteRecords(mutation.where);
        break;
      case 'replaceArrayElement':
        this.replaceArrayElements(mutation.columns);
        break;
      case 'appendArrayElement':
        this.appendArrayElements(mutation);
        break;
      case 'upsert':
        this.upsert(mutation.values);
        break;
    }
  }

  private insert(values: RecordType): void {
    let key: string;
    if (this.primaryKey) {
      key = String(values[this.primaryKey]);
    } else {
      key = UUID.generate().toString();
    }

    this.records.set(key, { ...values });
  }

  private upsert(values: RecordType): void {
    if (!this.primaryKey) {
      throw new Error('Cannot upsert without primaryKey');
    }
    const key = String(values[this.primaryKey]);
    this.records.set(key, { ...values });
  }

  private updateRecords(where: WhereClause<RecordType>, values: Partial<RecordType>): void {
    for (const [key, record] of this.records) {
      if (this.matchesWhere(record, where)) {
        this.records.set(key, { ...record, ...values });
      }
    }
  }

  private deleteRecords(where: WhereClause<RecordType>): void {
    for (const [key, record] of this.records) {
      if (this.matchesWhere(record, where)) {
        this.records.delete(key);
      }
    }
  }

  private replaceArrayElements(
    columns: Partial<{
      [K in keyof RecordType]: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        find: any;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        replace: any;
      };
    }>
  ): void {
    for (const [columnKey, replacement] of Object.entries(columns)) {
      if (!replacement) continue;
      const column = columnKey as keyof RecordType;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { find, replace } = replacement as { find: any; replace: any };

      for (const [key, record] of this.records) {
        const value = record[column];
        if (Array.isArray(value)) {
          const newArray = value.map((element) => {
            // If find is an object, check if element contains all properties of find
            if (typeof find === 'object' && find !== null && !Array.isArray(find)) {
              if (typeof element === 'object' && element !== null && !Array.isArray(element)) {
                const matches = Object.keys(find).every((key) => element[key] === find[key]);
                return matches ? replace : element;
              }
              return element;
            }
            // For primitive values, use exact equality
            return element === find ? replace : element;
          });
          this.records.set(key, { ...record, [column]: newArray });
        }
      }
    }
  }

  private appendArrayElements(mutation: AppendArrayElement<RecordType>): void {
    let column: keyof RecordType;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let element: any;

    for (const [key, value] of Object.entries(mutation)) {
      if (key == 'where' || key == 'action') continue;
      column = key;
      element = value;

      for (const record of this.records.values()) {
        if (!this.matchesWhere(record, mutation.where)) continue;
        const value = record[column];
        if (Array.isArray(value)) {
          value.push(element);
        }
      }
      return;
    }
    throw new Error('Invalid appendArrayElement mutation, incorrect or no column specified');
  }

  query(
    where: WhereClause<RecordType>,
    pagination?: { limit: number; offset?: number },
    ordering?: Ordering<RecordType>
  ): RecordType[] {
    let results = Array.from(this.records.values()).filter((record) =>
      this.matchesWhere(record, where)
    );

    if (ordering) {
      results = this.orderResults(results, ordering);
    }

    if (pagination?.limit !== undefined) {
      const actualOffset = pagination.offset ?? 0;
      results = results.slice(actualOffset, actualOffset + pagination.limit);
    }

    return results;
  }

  private matchesWhere(record: RecordType, where: WhereClause<RecordType>): boolean {
    for (const key in where) {
      const filterValue = where[key];
      const recordValue = record[key];

      if (!this.matchesFilter(recordValue, filterValue)) {
        return false;
      }
    }
    return true;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private matchesFilter(recordValue: any, filterValue: any): boolean {
    if (filterValue === undefined) {
      return true;
    }

    // Handle array of values (OR condition)
    if (Array.isArray(filterValue)) {
      return filterValue.includes(recordValue);
    }

    // Handle object filters
    if (typeof filterValue === 'object' && filterValue !== null) {
      // String filters
      if ('containsCI' in filterValue) {
        return (
          typeof recordValue === 'string' &&
          recordValue.toLowerCase().includes((filterValue.containsCI as string).toLowerCase())
        );
      }

      if ('contains' in filterValue) {
        return (
          typeof recordValue === 'string' && recordValue.includes(filterValue.contains as string)
        );
      }

      if ('containsAll' in filterValue) {
        const terms = filterValue.containsAll as string[];
        if (terms.length === 0) {
          return true;
        }
        return typeof recordValue === 'string' && terms.every((term) => recordValue.includes(term));
      }

      // Array filters
      if ('containsElement' in filterValue) {
        return (
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          Array.isArray(recordValue) && recordValue.includes(filterValue.containsElement as any)
        );
      }

      if ('notEmpty' in filterValue && filterValue.notEmpty === true) {
        return Array.isArray(recordValue) && recordValue.length > 0;
      }

      // Nested match
      if ('key' in filterValue && 'value' in filterValue) {
        return (
          typeof recordValue === 'object' &&
          recordValue !== null &&
          recordValue[filterValue.key as string] === filterValue.value
        );
      }

      // Range filters
      if (
        'gte' in filterValue ||
        'lte' in filterValue ||
        'gt' in filterValue ||
        'lt' in filterValue
      ) {
        if ('gte' in filterValue && recordValue < filterValue.gte) {
          return false;
        }
        if ('lte' in filterValue && recordValue > filterValue.lte) {
          return false;
        }
        if ('gt' in filterValue && recordValue <= filterValue.gt) {
          return false;
        }
        if ('lt' in filterValue && recordValue >= filterValue.lt) {
          return false;
        }
        return true;
      }
    }

    // Direct equality check
    return recordValue === filterValue;
  }

  private orderResults(results: RecordType[], ordering: Ordering<RecordType>): RecordType[] {
    return results.sort((a, b) => {
      const aVal = a[ordering.key]!;
      const bVal = b[ordering.key]!;

      let comparison = 0;
      if (aVal < bVal) {
        comparison = -1;
      } else if (aVal > bVal) {
        comparison = 1;
      }

      return ordering.direction === 'asc' ? comparison : -comparison;
    });
  }
}

export { InMemoryTable };
