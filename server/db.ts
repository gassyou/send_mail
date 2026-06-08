import { Database } from "@db/sqlite";

export interface HistoryInsert {
  fromAddr: string;
  toAddrs: string;
  subject: string;
  bodySize: number;
  attachmentCount: number;
  attachmentNames: string;
  success: boolean;
  errorMessage: string | null;
}

export interface HistoryRow {
  id: number;
  createdAt: string;
  fromAddr: string;
  toAddrs: string;
  subject: string;
  bodySize: number;
  attachmentCount: number;
  attachmentNames: string;
  success: number;
  errorMessage: string | null;
}

export interface ListQuery {
  page: number;
  pageSize: number;
  success?: 0 | 1;
  q?: string;
}

export interface ListResult {
  items: HistoryRow[];
  total: number;
  page: number;
  pageSize: number;
}

export function openDb(path: string): Database {
  const db = new Database(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS mail_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      from_addr TEXT NOT NULL,
      to_addrs TEXT NOT NULL,
      subject TEXT,
      body_size INTEGER NOT NULL,
      attachment_count INTEGER NOT NULL,
      attachment_names TEXT,
      success INTEGER NOT NULL,
      error_message TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_mail_history_created_at ON mail_history(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_mail_history_success ON mail_history(success);
  `);
  return db;
}

export function insertHistory(db: Database, h: HistoryInsert): number {
  const stmt = db.prepare(`
    INSERT INTO mail_history
      (created_at, from_addr, to_addrs, subject, body_size, attachment_count, attachment_names, success, error_message)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    new Date().toISOString(),
    h.fromAddr,
    h.toAddrs,
    h.subject,
    h.bodySize,
    h.attachmentCount,
    h.attachmentNames,
    h.success ? 1 : 0,
    h.errorMessage,
  );
  stmt.finalize();
  // lastInsertRowId is on the Database; cast through unknown to access.
  return Number((db as unknown as { lastInsertRowId: number }).lastInsertRowId);
}

export function listHistory(db: Database, q: ListQuery): ListResult {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (q.success !== undefined) {
    where.push("success = ?");
    params.push(q.success);
  }
  if (q.q && q.q.trim()) {
    where.push("(subject LIKE ? OR to_addrs LIKE ?)");
    const like = `%${q.q.trim()}%`;
    params.push(like, like);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const totalRow = db.prepare(`SELECT COUNT(*) AS c FROM mail_history ${whereSql}`).get(...params) as { c: number };
  const total = totalRow.c;

  const offset = (q.page - 1) * q.pageSize;
  const rows = db.prepare(
    `SELECT id, created_at, from_addr, to_addrs, subject, body_size, attachment_count, attachment_names, success, error_message
     FROM mail_history ${whereSql}
     ORDER BY datetime(created_at) DESC, id DESC
     LIMIT ? OFFSET ?`,
  ).all(...params, q.pageSize, offset) as Array<{
    id: number;
    created_at: string;
    from_addr: string;
    to_addrs: string;
    subject: string;
    body_size: number;
    attachment_count: number;
    attachment_names: string;
    success: number;
    error_message: string | null;
  }>;

  const items: HistoryRow[] = rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    fromAddr: r.from_addr,
    toAddrs: r.to_addrs,
    subject: r.subject,
    bodySize: r.body_size,
    attachmentCount: r.attachment_count,
    attachmentNames: r.attachment_names,
    success: r.success,
    errorMessage: r.error_message,
  }));

  return { items, total, page: q.page, pageSize: q.pageSize };
}

export function deleteHistory(db: Database, id: number): void {
  const stmt = db.prepare("DELETE FROM mail_history WHERE id = ?");
  stmt.run(id);
  stmt.finalize();
}

export function clearHistory(db: Database): void {
  db.exec("DELETE FROM mail_history");
}
