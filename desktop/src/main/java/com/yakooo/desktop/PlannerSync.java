package com.yakooo.desktop;

import java.io.IOException;
import java.sql.SQLException;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.BiConsumer;

final class PlannerSync implements AutoCloseable {

    enum State { WAITING, SYNCING, SYNCED, OFFLINE, BLOCKED }

    record Status(State state, int pending, String detail) {
    }

    private static final int BATCH_SIZE = 100;
    private static final System.Logger LOG = System.getLogger(PlannerSync.class.getName());

    private final LocalPlanner local;
    private final BiConsumer<Status, Boolean> listener;
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor(
            Thread.ofPlatform().daemon().name("planner-sync").factory());
    private final AtomicBoolean requested = new AtomicBoolean();
    private volatile String address;
    private volatile boolean closed;
    private SyncProtocol.Snapshot lastSnapshot;

    PlannerSync(LocalPlanner local, String address, BiConsumer<Status, Boolean> listener) {
        this.local = local;
        this.address = address;
        this.listener = listener;
    }

    void start() {
        worker.scheduleWithFixedDelay(this::synchronize, 0, 15, TimeUnit.SECONDS);
    }

    void useAddress(String value) {
        address = value;
        request();
    }

    synchronized void request() {
        if (!closed && requested.compareAndSet(false, true)) {
            worker.execute(() -> {
                requested.set(false);
                synchronize();
            });
        }
    }

    private void synchronize() {
        String target = address;
        int pending = 0;
        try (PlannerApi remote = new PlannerApi(target)) {
            pending = local.pendingCount();
            if (pending > 0) {
                publish(target, new Status(State.SYNCING, pending, "正在上传本地改动。"), false);
            }
            var snapshot = remote.snapshot();
            if (!current(target)) {
                return;
            }
            bind(snapshot);
            int uploaded = 0;
            while (current(target) && uploaded < BATCH_SIZE) {
                var change = local.nextMutation();
                if (change == null) {
                    break;
                }
                var receipt = remote.send(change);
                if (receipt == null || !change.operationId().equals(receipt.operationId()) || receipt.resourceId() <= 0) {
                    throw new IllegalStateException("后端返回了无效的同步回执。");
                }
                local.acknowledge(receipt);
                lastSnapshot = null;
                uploaded++;
            }
            if (!current(target)) {
                return;
            }
            if (uploaded > 0) {
                snapshot = remote.snapshot();
                if (!current(target)) {
                    return;
                }
                bind(snapshot);
            }
            boolean changed = false;
            if (uploaded > 0 || !snapshot.equals(lastSnapshot)) {
                changed = local.applySnapshot(snapshot);
                if (changed) {
                    lastSnapshot = snapshot;
                }
            }
            pending = local.pendingCount();
            publish(target, new Status(pending == 0 ? State.SYNCED : State.SYNCING, pending,
                    pending == 0 ? "本地数据已与后端同步。" : "正在等待下一批本地改动上传。"), changed);
            if (pending > 0 && current(target)) {
                request();
            }
        } catch (PlannerApi.RequestFailed failure) {
            String detail = switch (failure.status()) {
                case 404, 409 -> "同步发生冲突，请检查服务器中的任务状态。改动已保存在本机。";
                case 400 -> "后端拒绝了待同步的操作。改动已保存在本机。";
                default -> "同步请求失败（HTTP " + failure.status() + "）。";
            };
            publish(target, new Status(State.BLOCKED, currentPending(pending), detail), false);
        } catch (IOException failure) {
            publish(target, new Status(State.OFFLINE, currentPending(pending), "暂时无法连接后端，本地任务可以继续使用。"), false);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } catch (IllegalStateException failure) {
            publish(target, new Status(State.BLOCKED, currentPending(pending), failure.getMessage()), false);
        } catch (RuntimeException | SQLException failure) {
            LOG.log(System.Logger.Level.DEBUG, "Synchronization could not finish", failure);
            publish(target, new Status(State.BLOCKED, currentPending(pending), "同步未完成，请检查本地数据库和后端版本。"), false);
        }
    }

    private void bind(SyncProtocol.Snapshot snapshot) throws SQLException {
        if (snapshot == null || snapshot.serverId() == null || snapshot.serverId().isBlank()
                || snapshot.lists() == null || snapshot.tasks() == null || snapshot.myDay() == null) {
            throw new IllegalStateException("后端返回了不完整的同步数据。");
        }
        var defaults = snapshot.lists().stream().filter(list -> "DEFAULT".equals(list.kind())).toList();
        if (defaults.size() != 1 || defaults.getFirst().id() <= 0) {
            throw new IllegalStateException("后端的默认任务清单不可用。");
        }
        local.bindServer(snapshot.serverId(), defaults.getFirst().id());
    }

    private boolean current(String target) {
        return !closed && target.equals(address);
    }

    private void publish(String target, Status status, boolean changed) {
        if (current(target)) {
            listener.accept(status, changed);
        }
    }

    private int currentPending(int fallback) {
        try {
            return closed ? fallback : local.pendingCount();
        } catch (SQLException failure) {
            return fallback;
        }
    }

    @Override
    public synchronized void close() {
        closed = true;
        worker.shutdownNow();
    }
}
