import { addDays, getTodayString } from '../domain/plannerDates';
import type { SnapshotResponse } from '../types/planner';

/** 当后端未启动时，供用户主动切入的本地演示快照数据。 */
export function createDemoSnapshot(): SnapshotResponse {
  const today = getTodayString();
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);
  const inThreeDays = addDays(today, 3);

  return {
    serverId: 'demo-local-server',
    lists: [
      { id: 1, name: '任务', kind: 'DEFAULT', sortOrder: 0 },
      { id: 2, name: '产品迭代', kind: 'CUSTOM', sortOrder: 1 },
      { id: 3, name: '生活手帐', kind: 'CUSTOM', sortOrder: 2 },
    ],
    tasks: [
      {
        id: 101,
        listId: 2,
        title: '联调 Web 端看板拖拽与离线幂等回执',
        notes: '确认 set-status 与 set-sort-order 联动 completedAt 的时区格式。',
        important: true,
        dueDate: today,
        remindAt: null,
        completedAt: null,
        recurring: false,
        status: 'DOING',
        sortOrder: 0,
      },
      {
        id: 102,
        listId: 2,
        title: '补充 Flyway V3 状态迁移说明文档',
        notes: '记录 TODO / DOING / DONE 约束与历史数据回填逻辑。',
        important: false,
        dueDate: tomorrow,
        remindAt: null,
        completedAt: null,
        recurring: false,
        status: 'TODO',
        sortOrder: 0,
      },
      {
        id: 103,
        listId: 1,
        title: '整理本周团队周报要点',
        notes: null,
        important: true,
        dueDate: yesterday,
        remindAt: null,
        completedAt: null,
        recurring: false,
        status: 'TODO',
        sortOrder: 1,
      },
      {
        id: 104,
        listId: 3,
        title: '每天傍晚散步 30 分钟',
        notes: '沿着河滨步道走一圈，保持轻度有氧节奏。',
        important: false,
        dueDate: today,
        remindAt: null,
        completedAt: null,
        recurring: true,
        status: 'TODO',
        sortOrder: 2,
      },
      {
        id: 105,
        listId: 3,
        title: '采购手冲咖啡滤纸与浅烘豆',
        notes: 'V60 02 规格，埃塞俄比亚日晒优先。',
        important: false,
        dueDate: inThreeDays,
        remindAt: null,
        completedAt: null,
        recurring: false,
        status: 'TODO',
        sortOrder: 3,
      },
      {
        id: 106,
        listId: 2,
        title: '校验 MySQL DATETIME(6) 纳秒余数对齐',
        notes: '已通过 V2 sync_mutations 校验。',
        important: false,
        dueDate: today,
        remindAt: null,
        completedAt: new Date().toISOString(),
        recurring: false,
        status: 'DONE',
        sortOrder: 0,
      },
    ],
    myDay: [
      { taskId: 101, day: today, included: true },
      { taskId: 103, day: yesterday, included: true },
    ],
    steps: [
      {
        id: 1001,
        taskId: 101,
        title: '核对 SnapshotTaskDto 字段映射',
        sortOrder: 1,
        completedAt: new Date().toISOString(),
      },
      {
        id: 1002,
        taskId: 101,
        title: '验证跨列拖拽同时触发 set-status 与 set-sort-order',
        sortOrder: 2,
        completedAt: null,
      },
      {
        id: 1003,
        taskId: 101,
        title: '测试 409 serverId 变更自动拉取新快照',
        sortOrder: 3,
        completedAt: null,
      },
      {
        id: 1004,
        taskId: 102,
        title: '更新 README 环境变量章节',
        sortOrder: 1,
        completedAt: null,
      },
    ],
  };
}
