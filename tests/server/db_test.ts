import { assertEquals, assertExists } from "jsr:@std/assert@^1.0";
import "../_test_native_lib.ts";
import { openDb, insertHistory, listHistory, deleteHistory, clearHistory } from "../../server/db.ts";

async function tempDb() {
  const path = await Deno.makeTempFile({ suffix: ".db" });
  return { path, db: openDb(path) };
}

Deno.test("openDb creates mail_history table", async () => {
  const { path, db } = await tempDb();
  try {
    const row = db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='mail_history'",
    ).get();
    assertExists(row);
  } finally {
    db.close();
    await Deno.remove(path);
  }
});

Deno.test("insertHistory + listHistory", async () => {
  const { path, db } = await tempDb();
  try {
    const id = insertHistory(db, {
      fromAddr: "a@x.com",
      toAddrs: "b@x.com;c@x.com",
      subject: "Hi",
      bodySize: 100,
      attachmentCount: 0,
      attachmentNames: "",
      success: true,
      errorMessage: null,
    });
    assertEquals(id > 0, true);
    const { items, total } = listHistory(db, { page: 1, pageSize: 10 });
    assertEquals(total, 1);
    assertEquals(items.length, 1);
    assertEquals(items[0].subject, "Hi");
    assertEquals(items[0].toAddrs, "b@x.com;c@x.com");
    assertEquals(items[0].success, 1);
  } finally {
    db.close();
    await Deno.remove(path);
  }
});

Deno.test("listHistory: pagination", async () => {
  const { path, db } = await tempDb();
  try {
    for (let i = 0; i < 25; i++) {
      insertHistory(db, {
        fromAddr: "a@x.com",
        toAddrs: "b@x.com",
        subject: `s${i}`,
        bodySize: 0,
        attachmentCount: 0,
        attachmentNames: "",
        success: true,
        errorMessage: null,
      });
    }
    const p1 = listHistory(db, { page: 1, pageSize: 10 });
    assertEquals(p1.items.length, 10);
    assertEquals(p1.total, 25);
    const p3 = listHistory(db, { page: 3, pageSize: 10 });
    assertEquals(p3.items.length, 5);
  } finally {
    db.close();
    await Deno.remove(path);
  }
});

Deno.test("listHistory: filter by success", async () => {
  const { path, db } = await tempDb();
  try {
    insertHistory(db, { fromAddr: "a", toAddrs: "b", subject: "ok", bodySize: 0, attachmentCount: 0, attachmentNames: "", success: true, errorMessage: null });
    insertHistory(db, { fromAddr: "a", toAddrs: "b", subject: "fail", bodySize: 0, attachmentCount: 0, attachmentNames: "", success: false, errorMessage: "boom" });
    const ok = listHistory(db, { page: 1, pageSize: 10, success: 1 });
    assertEquals(ok.total, 1);
    assertEquals(ok.items[0].subject, "ok");
    const fail = listHistory(db, { page: 1, pageSize: 10, success: 0 });
    assertEquals(fail.total, 1);
    assertEquals(fail.items[0].errorMessage, "boom");
  } finally {
    db.close();
    await Deno.remove(path);
  }
});

Deno.test("listHistory: search query", async () => {
  const { path, db } = await tempDb();
  try {
    insertHistory(db, { fromAddr: "a", toAddrs: "alice@x.com", subject: "Meeting", bodySize: 0, attachmentCount: 0, attachmentNames: "", success: true, errorMessage: null });
    insertHistory(db, { fromAddr: "a", toAddrs: "bob@x.com", subject: "Lunch", bodySize: 0, attachmentCount: 0, attachmentNames: "", success: true, errorMessage: null });
    const r = listHistory(db, { page: 1, pageSize: 10, q: "alice" });
    assertEquals(r.total, 1);
    const r2 = listHistory(db, { page: 1, pageSize: 10, q: "Lunch" });
    assertEquals(r2.total, 1);
    assertEquals(r2.items[0].toAddrs, "bob@x.com");
  } finally {
    db.close();
    await Deno.remove(path);
  }
});

Deno.test("deleteHistory removes one", async () => {
  const { path, db } = await tempDb();
  try {
    const id = insertHistory(db, { fromAddr: "a", toAddrs: "b", subject: "x", bodySize: 0, attachmentCount: 0, attachmentNames: "", success: true, errorMessage: null });
    deleteHistory(db, id);
    const r = listHistory(db, { page: 1, pageSize: 10 });
    assertEquals(r.total, 0);
  } finally {
    db.close();
    await Deno.remove(path);
  }
});

Deno.test("clearHistory removes all", async () => {
  const { path, db } = await tempDb();
  try {
    for (let i = 0; i < 3; i++) {
      insertHistory(db, { fromAddr: "a", toAddrs: "b", subject: "x", bodySize: 0, attachmentCount: 0, attachmentNames: "", success: true, errorMessage: null });
    }
    clearHistory(db);
    const r = listHistory(db, { page: 1, pageSize: 10 });
    assertEquals(r.total, 0);
  } finally {
    db.close();
    await Deno.remove(path);
  }
});
