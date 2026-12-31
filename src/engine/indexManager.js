class IndexManager {
  constructor() {
    this.indexes = new Map();
    this.invalidDatabases = new Set();
  }

  key(databaseId, collection, field) {
    return [databaseId, collection, field].join("::");
  }

  build(databaseId, collection, field, rows) {
    const values = new Map();
    for (const row of rows) {
      const value = row.data?.[field];
      if (value === undefined) continue;
      const token = JSON.stringify(value);
      if (!values.has(token)) values.set(token, new Set());
      values.get(token).add(row.id);
    }
    this.indexes.set(this.key(databaseId, collection, field), values);
    this.invalidDatabases.delete(databaseId);
  }

  findCandidates(databaseId, collection, filter) {
    if (this.invalidDatabases.has(databaseId)) return null;
    let result = null;
    for (const [field, value] of Object.entries(filter || {})) {
      const index = this.indexes.get(this.key(databaseId, collection, field));
      if (!index) continue;
      const matches = index.get(JSON.stringify(value)) || new Set();
      result = result === null ? new Set(matches) : new Set([...result].filter(id => matches.has(id)));
    }
    return result;
  }

  invalidate(databaseId) {
    this.invalidDatabases.add(databaseId);
  }
}

module.exports = { IndexManager };
