ALTER TABLE tasks
    ADD COLUMN status VARCHAR(12) NOT NULL DEFAULT 'TODO',
    ADD CONSTRAINT ck_tasks_status CHECK (status IN ('TODO', 'DOING', 'DONE'));

UPDATE tasks SET status = 'DONE' WHERE completed_at IS NOT NULL;
