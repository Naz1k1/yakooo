CREATE TABLE sync_server (
    id TINYINT NOT NULL,
    server_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT ck_sync_server_singleton CHECK (id = 1)
) ENGINE = InnoDB;

INSERT INTO sync_server (id, server_id) VALUES (1, UUID());

CREATE TABLE sync_mutations (
    operation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    request_hash BINARY(32) NOT NULL,
    resource_id BIGINT NULL,
    PRIMARY KEY (operation_id)
) ENGINE = InnoDB;

ALTER TABLE tasks
    ADD COLUMN completed_at_nano_remainder SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    ADD CONSTRAINT ck_tasks_completed_at_nano_remainder CHECK (completed_at_nano_remainder <= 999);
