import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { SnapshotResponse } from '../types/planner';
import { getTodayString } from '../domain/plannerDates';

const today = getTodayString();

const mockSnapshot: SnapshotResponse = {
  serverId: '11111111-1111-4111-8111-111111111111',
  lists: [
    { id: 1, name: '任务', kind: 'DEFAULT', sortOrder: 0 },
    { id: 2, name: '工作研发', kind: 'CUSTOM', sortOrder: 1 },
  ],
  tasks: [
    {
      id: 10,
      listId: 2,
      title: '完成 Web 前端脚手架',
      notes: '使用 React + Vite',
      important: true,
      dueDate: today,
      remindAt: null,
      completedAt: null,
      recurring: false,
      status: 'DOING',
      sortOrder: 0,
    },
  ],
  myDay: [{ taskId: 10, day: today, included: true }],
  steps: [
    {
      id: 100,
      taskId: 10,
      title: '搭建看板组件',
      sortOrder: 1,
      completedAt: null,
    },
  ],
};

describe('App', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('拉取后端快照并支持切换看板视图与打开任务详情子任务', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/v1/sync/snapshot')) {
        return new Response(JSON.stringify(mockSnapshot), { status: 200 });
      }
      return new Response(JSON.stringify({ operationId: 'op', resourceId: 10 }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    // 默认停留在「我的一天」并渲染任务卡片
    await waitFor(() => {
      expect(screen.getByText('完成 Web 前端脚手架')).toBeInTheDocument();
    });
    expect(screen.getByText('已连接后端')).toBeInTheDocument();

    // 点击任务卡片打开右侧详情面板，显示子任务步骤
    fireEvent.click(screen.getByText('完成 Web 前端脚手架'));
    expect(screen.getByLabelText('任务详情面板')).toBeInTheDocument();
    expect(screen.getByDisplayValue('搭建看板组件')).toBeInTheDocument();

    // 切换到看板视图
    fireEvent.click(screen.getByRole('button', { name: '看板' }));
    expect(screen.getByRole('heading', { name: '看板视图' })).toBeInTheDocument();
    expect(screen.getByLabelText('进行中 列')).toBeInTheDocument();
  });
});
