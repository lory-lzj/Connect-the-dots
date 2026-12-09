import type { SqliteDriver } from './types';

/**
 * In-memory SQLite-compatible driver for browser Web Preview.
 *
 * This intentionally implements only the finite SQL subset that the Connect
 * Your Dots data layer actually emits. It is not a general-purpose SQLite
 * engine. Unsupported statements fail loudly instead of being silently
 * ignored, and each `createMemoryDriver()` call owns a fully isolated set of
 * tables so separate previews (or test fixtures) never share data.
 */

type ColumnDef = { name: string; type: string; notNull: boolean; primaryKey: boolean };
type Row = { values: Record<string, unknown>; rowid: number };
type Table = { name: string; columns: ColumnDef[]; pk: string; rows: Row[]; nextRowid: number };
type State = { tables: Map<string, Table>; lastChanges: number; closed: boolean; inTransaction: boolean };

type Token =
  | { t: 'word'; v: string }
  | { t: 'number'; v: number }
  | { t: 'string'; v: string }
  | { t: 'param' }
  | { t: 'symbol'; v: string };

type ResolvedValue = { kind: 'value'; value: unknown } | { kind: 'excluded'; column: string };
type Condition = { column: string; op: string; value: unknown };
type OrderBy = { column: string; desc: boolean };

function tokenize(sql: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === "'") {
      let j = i + 1;
      let out = '';
      while (j < n) {
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") {
            out += "'";
            j += 2;
            continue;
          }
          break;
        }
        out += sql[j];
        j += 1;
      }
      if (j >= n) throw new Error(`MemoryDriver: unterminated string literal (SQL: ${sql.slice(0, 120)})`);
      tokens.push({ t: 'string', v: out });
      i = j + 1;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i;
      let out = '';
      while (j < n && /[0-9]/.test(sql[j])) {
        out += sql[j];
        j += 1;
      }
      tokens.push({ t: 'number', v: Number(out) });
      i = j;
      continue;
    }
    if (ch === '?') {
      tokens.push({ t: 'param' });
      i += 1;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_]/.test(sql[j])) j += 1;
      tokens.push({ t: 'word', v: sql.slice(i, j) });
      i = j;
      continue;
    }
    const two = sql.slice(i, i + 2);
    if (two === '<>' || two === '<=' || two === '>=' || two === '!=') {
      tokens.push({ t: 'symbol', v: two });
      i += 2;
      continue;
    }
    if ('(),=*.<>;'.includes(ch)) {
      if (ch !== ';') tokens.push({ t: 'symbol', v: ch });
      i += 1;
      continue;
    }
    throw new Error(`MemoryDriver: unsupported character "${ch}" in SQL: ${sql.slice(0, 120)}`);
  }
  return tokens;
}

function compareValues(a: unknown, b: unknown): number {
  if (a === null && b === null) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const as = String(a);
  const bs = String(b);
  return as < bs ? -1 : as > bs ? 1 : 0;
}

function matchCondition(condition: Condition, row: Record<string, unknown>): boolean {
  const actual = row[condition.column] ?? null;
  const cmp = compareValues(actual, condition.value);
  switch (condition.op) {
    case '=': return cmp === 0;
    case '!=':
    case '<>': return cmp !== 0;
    case '>': return cmp > 0;
    case '<': return cmp < 0;
    case '>=': return cmp >= 0;
    case '<=': return cmp <= 0;
    default: throw new Error(`MemoryDriver: unsupported comparison operator "${condition.op}"`);
  }
}

class Parser {
  private pos = 0;
  private paramIndex = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly params: unknown[],
    private readonly sql: string,
  ) {}

  peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  next(): Token {
    const token = this.tokens[this.pos];
    if (!token) this.fail('unexpected end of SQL');
    this.pos += 1;
    return token;
  }

  isSymbol(value: string): boolean {
    const token = this.peek();
    return token?.t === 'symbol' && token.v === value;
  }

  isUpper(value: string): boolean {
    const token = this.peek();
    return token?.t === 'word' && token.v.toUpperCase() === value;
  }

  word(): string {
    const token = this.next();
    if (token.t !== 'word') this.fail(`expected an identifier but found ${describeToken(token)}`);
    return token.v;
  }

  upper(): string {
    return this.word().toUpperCase();
  }

  symbol(value: string): void {
    const token = this.next();
    if (token.t !== 'symbol' || token.v !== value) {
      this.fail(`expected "${value}" but found ${describeToken(token)}`);
    }
  }

  resolveValue(allowExcluded: boolean): ResolvedValue {
    const token = this.peek();
    if (!token) this.fail('expected a value but reached end of SQL');
    if (token.t === 'param') {
      this.next();
      return { kind: 'value', value: this.params[this.paramIndex++] };
    }
    if (token.t === 'string') {
      this.next();
      return { kind: 'value', value: token.v };
    }
    if (token.t === 'number') {
      this.next();
      return { kind: 'value', value: token.v };
    }
    if (token.t === 'word') {
      const upper = token.v.toUpperCase();
      if (upper === 'NULL') {
        this.next();
        return { kind: 'value', value: null };
      }
      if (upper === 'EXCLUDED' && allowExcluded) {
        this.next();
        this.symbol('.');
        return { kind: 'excluded', column: this.word() };
      }
    }
    this.fail(`expected a value but found ${describeToken(token)}`);
  }

  expectEnd(): void {
    if (this.pos !== this.tokens.length) {
      const trailing = this.tokens[this.pos];
      this.fail(`unexpected trailing input ${trailing ? describeToken(trailing) : ''}`);
    }
  }

  fail(message: string): never {
    throw new Error(`MemoryDriver: ${message} (SQL: ${this.sql.trim().slice(0, 120)})`);
  }
}

function describeToken(token: Token): string {
  switch (token.t) {
    case 'word': return `identifier "${token.v}"`;
    case 'number': return `number ${token.v}`;
    case 'string': return `string "${token.v}"`;
    case 'param': return 'parameter "?"';
    case 'symbol': return `"${token.v}"`;
  }
}

function cloneState(state: State): State {
  const tables = new Map<string, Table>();
  for (const [name, table] of state.tables) {
    tables.set(name, {
      name: table.name,
      columns: table.columns.map((column) => ({ ...column })),
      pk: table.pk,
      rows: table.rows.map((row) => ({ values: { ...row.values }, rowid: row.rowid })),
      nextRowid: table.nextRowid,
    });
  }
  return { tables, lastChanges: state.lastChanges, closed: false, inTransaction: false };
}

function requireTable(state: State, name: string): Table {
  const table = state.tables.get(name);
  if (!table) throw new Error(`MemoryDriver: no such table "${name}"`);
  return table;
}

function applyAssignments(
  row: Record<string, unknown>,
  assignments: { column: string; value: ResolvedValue }[],
  inserted: Record<string, unknown>,
): void {
  for (const assignment of assignments) {
    const resolved = assignment.value.kind === 'excluded'
      ? inserted[assignment.value.column] ?? null
      : assignment.value.value;
    row[assignment.column] = resolved;
  }
}

function executeCreateTable(parser: Parser, state: State): void {
  parser.upper(); // TABLE
  let ifNotExists = false;
  if (parser.isUpper('IF')) {
    parser.upper(); // IF
    parser.upper(); // NOT
    parser.upper(); // EXISTS
    ifNotExists = true;
  }
  const name = parser.word();
  parser.symbol('(');
  const columns: ColumnDef[] = [];
  while (!parser.isSymbol(')')) {
    const first = parser.word();
    const upperFirst = first.toUpperCase();
    if (upperFirst === 'FOREIGN' || upperFirst === 'CONSTRAINT' || upperFirst === 'UNIQUE' || upperFirst === 'CHECK' || upperFirst === 'PRIMARY') {
      // Table-level constraint: skip to the next top-level comma or closing paren.
      let depth = 0;
      for (;;) {
        const token = parser.peek();
        if (!token) parser.fail('unterminated table constraint');
        if (token.t === 'symbol' && token.v === '(') depth += 1;
        else if (token.t === 'symbol' && token.v === ')') {
          if (depth === 0) break;
          depth -= 1;
        } else if (token.t === 'symbol' && token.v === ',' && depth === 0) break;
        parser.next();
      }
      continue;
    }
    const type = parser.word();
    let primaryKey = false;
    let notNull = false;
    while (!parser.isSymbol(',') && !parser.isSymbol(')')) {
      const modifier = parser.upper();
      if (modifier === 'PRIMARY') primaryKey = true;
      else if (modifier === 'NOT') notNull = true;
    }
    columns.push({ name: first, type, notNull, primaryKey });
    if (parser.isSymbol(',')) parser.next();
  }
  parser.symbol(')');

  if (state.tables.has(name)) {
    if (ifNotExists) return;
    throw new Error(`MemoryDriver: table "${name}" already exists`);
  }
  const pkColumn = columns.find((column) => column.primaryKey);
  if (!pkColumn) throw new Error(`MemoryDriver: CREATE TABLE "${name}" has no primary key`);
  state.tables.set(name, { name, columns, pk: pkColumn.name, rows: [], nextRowid: 1 });
  state.lastChanges = 0;
}

function executeAlterTable(parser: Parser, state: State): void {
  parser.upper(); // TABLE
  const name = parser.word();
  parser.upper(); // ADD
  parser.upper(); // COLUMN
  const columnName = parser.word();
  const type = parser.word();
  const table = requireTable(state, name);
  if (table.columns.some((column) => column.name === columnName)) {
    throw new Error(`MemoryDriver: column "${columnName}" already exists on "${name}"`);
  }
  table.columns.push({ name: columnName, type, notNull: false, primaryKey: false });
  for (const row of table.rows) row.values[columnName] = null;
  state.lastChanges = 0;
}

function queryPragma(parser: Parser, state: State): Record<string, unknown>[] {
  const pragma = parser.word();
  if (pragma.toLowerCase() !== 'table_info') {
    throw new Error(`MemoryDriver: unsupported PRAGMA "${pragma}"`);
  }
  parser.symbol('(');
  const name = parser.word();
  parser.symbol(')');
  const table = requireTable(state, name);
  return table.columns.map((column, index) => ({
    cid: index,
    name: column.name,
    type: column.type,
    notnull: column.notNull ? 1 : 0,
    dflt_value: null,
    pk: column.primaryKey ? 1 : 0,
  }));
}

function executeInsert(parser: Parser, state: State): void {
  let orIgnore = false;
  if (parser.isUpper('OR')) {
    parser.upper(); // OR
    if (parser.upper() !== 'IGNORE') parser.fail('only INSERT OR IGNORE is supported');
    orIgnore = true;
  }
  parser.upper(); // INTO
  const name = parser.word();
  const table = requireTable(state, name);
  parser.symbol('(');
  const columns: string[] = [];
  while (!parser.isSymbol(')')) {
    columns.push(parser.word());
    if (parser.isSymbol(',')) parser.next();
  }
  parser.symbol(')');
  parser.upper(); // VALUES
  parser.symbol('(');
  const values: ResolvedValue[] = [];
  while (!parser.isSymbol(')')) {
    values.push(parser.resolveValue(false));
    if (parser.isSymbol(',')) parser.next();
  }
  parser.symbol(')');
  if (columns.length !== values.length) {
    throw new Error(`MemoryDriver: INSERT column/value count mismatch for "${name}"`);
  }

  const assignments: { column: string; value: ResolvedValue }[] = [];
  if (parser.isUpper('ON')) {
    parser.upper(); // ON
    parser.upper(); // CONFLICT
    parser.symbol('(');
    parser.word(); // conflict target column (must match primary key)
    parser.symbol(')');
    parser.upper(); // DO
    parser.upper(); // UPDATE
    parser.upper(); // SET
    do {
      const column = parser.word();
      parser.symbol('=');
      assignments.push({ column, value: parser.resolveValue(true) });
    } while (parser.isSymbol(',') && (parser.next(), true));
  }

  const inserted: Record<string, unknown> = {};
  for (const column of table.columns) inserted[column.name] = null;
  values.forEach((value, index) => {
    inserted[columns[index]] = value.kind === 'value' ? value.value : null;
  });

  const pkValue = inserted[table.pk];
  const existing = table.rows.find((row) => compareValues(row.values[table.pk], pkValue) === 0);
  if (existing) {
    if (orIgnore) {
      state.lastChanges = 0;
      return;
    }
    if (assignments.length === 0) {
      throw new Error(`MemoryDriver: duplicate primary key for "${name}" and no ON CONFLICT clause`);
    }
    applyAssignments(existing.values, assignments, inserted);
    state.lastChanges = 1;
    return;
  }
  table.rows.push({ values: inserted, rowid: table.nextRowid });
  table.nextRowid += 1;
  state.lastChanges = 1;
}

function executeUpdate(parser: Parser, state: State): void {
  const name = parser.word();
  const table = requireTable(state, name);
  parser.upper(); // SET
  const assignments: { column: string; value: ResolvedValue }[] = [];
  do {
    const column = parser.word();
    parser.symbol('=');
    assignments.push({ column, value: parser.resolveValue(false) });
  } while (parser.isSymbol(',') && (parser.next(), true));

  const conditions = parseWhere(parser);
  const matched: Row[] = [];
  for (const row of table.rows) {
    if (conditions.every((condition) => matchCondition(condition, row.values))) {
      applyAssignments(row.values, assignments, {});
      matched.push(row);
    }
  }
  state.lastChanges = matched.length;
}

function executeDelete(parser: Parser, state: State): void {
  parser.upper(); // FROM
  const name = parser.word();
  const table = requireTable(state, name);
  if (parser.isUpper('WHERE')) {
    const conditions = parseWhere(parser);
    const before = table.rows.length;
    table.rows = table.rows.filter((row) => !conditions.every((condition) => matchCondition(condition, row.values)));
    state.lastChanges = before - table.rows.length;
    return;
  }
  const removed = table.rows.length;
  table.rows = [];
  state.lastChanges = removed;
}

function parseWhere(parser: Parser): Condition[] {
  if (!parser.isUpper('WHERE')) return [];
  parser.upper(); // WHERE
  const conditions: Condition[] = [];
  do {
    const column = parser.word();
    const token = parser.next();
    if (token.t !== 'symbol' || !['=', '!=', '<>', '>', '<', '>=', '<='].includes(token.v)) {
      parser.fail(`unsupported WHERE operator ${describeToken(token)}`);
    }
    const resolved = parser.resolveValue(false);
    if (resolved.kind === 'excluded') parser.fail('excluded.column is not valid in a WHERE clause');
    conditions.push({ column, op: token.v, value: resolved.value });
  } while (parser.isUpper('AND') && (parser.next(), true));
  return conditions;
}

type Projection = { kind: 'star' } | { kind: 'columns'; names: string[] } | { kind: 'changes'; alias: string };

function querySelect(parser: Parser, state: State): Record<string, unknown>[] {
  let projection: Projection;
  if (parser.isSymbol('*')) {
    parser.next();
    projection = { kind: 'star' };
  } else if (parser.isUpper('CHANGES')) {
    parser.upper(); // changes
    parser.symbol('(');
    parser.symbol(')');
    let alias = 'changes()';
    if (parser.isUpper('AS')) {
      parser.upper(); // AS
      alias = parser.word();
    }
    projection = { kind: 'changes', alias };
  } else {
    const names: string[] = [];
    do {
      names.push(parser.word());
    } while (parser.isSymbol(',') && (parser.next(), true));
    projection = { kind: 'columns', names };
  }

  if (projection.kind === 'changes') return [{ [projection.alias]: state.lastChanges }];

  parser.upper(); // FROM
  const tableName = parser.word();
  const conditions = parseWhere(parser);
  const orderBy: OrderBy[] = [];
  if (parser.isUpper('ORDER')) {
    parser.upper(); // ORDER
    parser.upper(); // BY
    do {
      const column = parser.word();
      let desc = false;
      if (parser.isUpper('DESC')) {
        parser.next();
        desc = true;
      } else if (parser.isUpper('ASC')) {
        parser.next();
      }
      orderBy.push({ column, desc });
    } while (parser.isSymbol(',') && (parser.next(), true));
  }

  let rows: { values: Record<string, unknown>; rowid?: number }[];
  if (tableName === 'sqlite_master') {
    rows = [...state.tables.keys()].map((name) => ({ values: { name, type: 'table' } }));
  } else {
    const table = requireTable(state, tableName);
    rows = table.rows.map((row) => ({ values: row.values, rowid: row.rowid }));
  }

  const filtered = rows.filter((row) => conditions.every((condition) => matchCondition(condition, row.values)));
  if (orderBy.length > 0) {
    filtered.sort((a, b) => {
      for (const order of orderBy) {
        const av = order.column === 'rowid' ? a.rowid ?? null : a.values[order.column] ?? null;
        const bv = order.column === 'rowid' ? b.rowid ?? null : b.values[order.column] ?? null;
        const cmp = compareValues(av, bv);
        if (cmp !== 0) return order.desc ? -cmp : cmp;
      }
      return 0;
    });
  }

  return filtered.map((row) => {
    if (projection.kind === 'star') return { ...row.values };
    const out: Record<string, unknown> = {};
    for (const name of projection.names) out[name] = row.values[name] ?? null;
    return out;
  });
}

function runStatement(state: State, sql: string, values: unknown[]): Record<string, unknown>[] {
  const tokens = tokenize(sql);
  if (tokens.length === 0) throw new Error('MemoryDriver: empty SQL statement');
  const parser = new Parser(tokens, values, sql);
  const first = parser.upper();
  let result: Record<string, unknown>[];
  switch (first) {
    case 'CREATE': executeCreateTable(parser, state); result = []; break;
    case 'ALTER': executeAlterTable(parser, state); result = []; break;
    case 'INSERT': executeInsert(parser, state); result = []; break;
    case 'UPDATE': executeUpdate(parser, state); result = []; break;
    case 'DELETE': executeDelete(parser, state); result = []; break;
    case 'SELECT': result = querySelect(parser, state); break;
    case 'PRAGMA': result = queryPragma(parser, state); break;
    default:
      throw new Error(`MemoryDriver: unsupported SQL statement type "${first}" (SQL: ${sql.trim().slice(0, 120)})`);
  }
  parser.expectEnd();
  return result;
}

export function createMemoryDriver(): SqliteDriver {
  const state: State = { tables: new Map(), lastChanges: 0, closed: false, inTransaction: false };

  const ensureOpen = () => {
    if (state.closed) throw new Error('MemoryDriver: driver is closed');
  };

  return {
    execute: async (sql, values = []) => {
      ensureOpen();
      runStatement(state, sql, values);
    },
    query: async (sql, values = []) => {
      ensureOpen();
      return runStatement(state, sql, values);
    },
    transaction: async (operation) => {
      ensureOpen();
      if (state.inTransaction) return operation();
      state.inTransaction = true;
      const snapshot = cloneState(state);
      try {
        return await operation();
      } catch (error) {
        state.tables = snapshot.tables;
        state.lastChanges = snapshot.lastChanges;
        throw error;
      } finally {
        state.inTransaction = false;
      }
    },
    close: async () => {
      if (state.closed) return;
      state.closed = true;
      state.tables.clear();
    },
  };
}
