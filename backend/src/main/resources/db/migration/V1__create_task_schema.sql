CREATE TABLE task_list_groups (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(150) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE task_lists (
    id BIGINT NOT NULL AUTO_INCREMENT,
    group_id BIGINT NULL,
    name VARCHAR(150) NOT NULL,
    kind VARCHAR(8) NOT NULL DEFAULT 'CUSTOM',
    sort_order INT NOT NULL DEFAULT 0,
    deleted_at DATETIME(6) NULL,
    default_slot TINYINT GENERATED ALWAYS AS (CASE WHEN kind = 'DEFAULT' THEN 1 END) STORED,
    PRIMARY KEY (id),
    UNIQUE KEY uq_task_lists_default (default_slot),
    KEY ix_task_lists_group_order (group_id, deleted_at, sort_order),
    CONSTRAINT fk_task_lists_group FOREIGN KEY (group_id) REFERENCES task_list_groups (id) ON DELETE SET NULL,
    CONSTRAINT ck_task_lists_kind CHECK (kind IN ('DEFAULT', 'CUSTOM')),
    CONSTRAINT ck_task_lists_default_active CHECK (kind <> 'DEFAULT' OR deleted_at IS NULL)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE task_recurrences (
    id BIGINT NOT NULL AUTO_INCREMENT,
    frequency VARCHAR(10) NOT NULL,
    interval_count INT NOT NULL DEFAULT 1,
    anchor_date DATE NOT NULL,
    rule_details JSON NULL,
    PRIMARY KEY (id),
    CONSTRAINT ck_task_recurrences_frequency CHECK (frequency IN ('DAILY', 'WEEKDAYS', 'WEEKLY', 'MONTHLY', 'YEARLY')),
    CONSTRAINT ck_task_recurrences_interval CHECK (interval_count > 0 AND (frequency <> 'WEEKDAYS' OR interval_count = 1))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE tasks (
    id BIGINT NOT NULL AUTO_INCREMENT,
    list_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL,
    notes TEXT NULL,
    is_important BOOLEAN NOT NULL DEFAULT FALSE,
    due_date DATE NULL,
    remind_at DATETIME(6) NULL,
    completed_at DATETIME(6) NULL,
    deleted_at DATETIME(6) NULL,
    sort_order INT NOT NULL DEFAULT 0,
    recurrence_id BIGINT NULL,
    occurrence_no INT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_tasks_occurrence (recurrence_id, occurrence_no),
    KEY ix_tasks_list_order (list_id, deleted_at, sort_order),
    KEY ix_tasks_due (due_date, deleted_at, completed_at),
    KEY ix_tasks_remind (remind_at, deleted_at, completed_at),
    KEY ix_tasks_important (is_important, deleted_at, sort_order),
    CONSTRAINT fk_tasks_list FOREIGN KEY (list_id) REFERENCES task_lists (id),
    CONSTRAINT fk_tasks_recurrence FOREIGN KEY (recurrence_id) REFERENCES task_recurrences (id),
    CONSTRAINT ck_tasks_occurrence CHECK (
        (recurrence_id IS NULL AND occurrence_no IS NULL)
        OR (recurrence_id IS NOT NULL AND occurrence_no IS NOT NULL AND occurrence_no > 0 AND due_date IS NOT NULL)
    )
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE task_steps (
    id BIGINT NOT NULL AUTO_INCREMENT,
    task_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    completed_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    KEY ix_task_steps_task_order (task_id, sort_order),
    CONSTRAINT fk_task_steps_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE task_my_day (
    task_id BIGINT NOT NULL,
    day DATE NOT NULL,
    action VARCHAR(7) NOT NULL,
    PRIMARY KEY (task_id, day),
    KEY ix_task_my_day_date (day, action, task_id),
    CONSTRAINT fk_task_my_day_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
    CONSTRAINT ck_task_my_day_action CHECK (action IN ('INCLUDE', 'EXCLUDE'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE tags (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) COLLATE utf8mb4_0900_as_ci NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_tags_name (name)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE task_tags (
    task_id BIGINT NOT NULL,
    tag_id BIGINT NOT NULL,
    PRIMARY KEY (task_id, tag_id),
    KEY ix_task_tags_tag (tag_id, task_id),
    CONSTRAINT fk_task_tags_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
    CONSTRAINT fk_task_tags_tag FOREIGN KEY (tag_id) REFERENCES tags (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE task_attachments (
    id BIGINT NOT NULL AUTO_INCREMENT,
    task_id BIGINT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    storage_key VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    content_type VARCHAR(255) NULL,
    size_bytes BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY ix_task_attachments_task (task_id),
    KEY ix_task_attachments_storage (storage_key),
    CONSTRAINT fk_task_attachments_task FOREIGN KEY (task_id) REFERENCES tasks (id) ON DELETE CASCADE,
    CONSTRAINT ck_task_attachments_size CHECK (size_bytes >= 0)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT INTO task_lists (name, kind) VALUES ('任务', 'DEFAULT');
