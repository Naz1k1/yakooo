CREATE TABLE IF NOT EXISTS planner_settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_lists (
    id INTEGER PRIMARY KEY,
    server_id INTEGER UNIQUE,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('DEFAULT', 'CUSTOM')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
    CHECK (kind <> 'DEFAULT' OR deleted = 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS task_lists_default ON task_lists (kind) WHERE kind = 'DEFAULT';

CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY,
    server_id INTEGER UNIQUE,
    list_id INTEGER NOT NULL REFERENCES task_lists (id),
    title TEXT NOT NULL,
    notes TEXT,
    important INTEGER NOT NULL DEFAULT 0 CHECK (important IN (0, 1)),
    due_date TEXT,
    remind_at TEXT,
    completed_at TEXT,
    recurring INTEGER NOT NULL DEFAULT 0 CHECK (recurring IN (0, 1)),
    sort_order INTEGER NOT NULL DEFAULT 0,
    deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
    CHECK (recurring = 0 OR due_date IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS tasks_list ON tasks (list_id, deleted, sort_order);

CREATE TABLE IF NOT EXISTS task_my_day (
    task_id INTEGER NOT NULL REFERENCES tasks (id),
    day TEXT NOT NULL,
    included INTEGER NOT NULL CHECK (included IN (0, 1)),
    PRIMARY KEY (task_id, day)
);

CREATE TABLE IF NOT EXISTS outbox (
    sequence INTEGER PRIMARY KEY,
    operation_id TEXT UNIQUE NOT NULL,
    action TEXT NOT NULL,
    task_id INTEGER REFERENCES tasks (id),
    list_id INTEGER REFERENCES task_lists (id),
    fields TEXT NOT NULL
);

INSERT INTO task_lists (name, kind)
SELECT '任务', 'DEFAULT' WHERE NOT EXISTS (SELECT 1 FROM task_lists WHERE kind = 'DEFAULT');
