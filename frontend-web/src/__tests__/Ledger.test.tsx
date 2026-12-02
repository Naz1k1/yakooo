import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

describe('Toolbox Ledger MVP', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('支持在离线状态下切换至记账本、通过一句话秒记入账并联动账户余额', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
    );

    render(<App />);

    // 切换到功能箱「记账」模块
    const ledgerTab = screen.getByRole('tab', { name: '记账' });
    fireEvent.click(ledgerTab);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '记账流水' })).toBeInTheDocument();
      expect(screen.getByText(/离线本地记账模式/)).toBeInTheDocument();
    });

    // 打开极速记账面板并使用一句话秒记
    const addButtons = screen.getAllByRole('button', { name: '记一笔' });
    fireEvent.click(addButtons[0]);

    const quickInput = screen.getByLabelText('一句话记账');
    fireEvent.change(quickInput, { target: { value: '午饭黄焖鸡66微信' } });
    fireEvent.click(screen.getByRole('button', { name: '秒记' }));

    await waitFor(() => {
      expect(screen.getByText('-¥66.00')).toBeInTheDocument();
    });

    // 切换到「资产账户」验证微信钱包余额从 2486.50 扣减为 2420.50
    fireEvent.click(screen.getByRole('button', { name: '资产账户' }));
    expect(screen.getByRole('heading', { name: '资产账户' })).toBeInTheDocument();
    expect(screen.getByText('¥2,420.50')).toBeInTheDocument();

    // 切换到「预算与统计」验证图表与预算模块正常渲染
    fireEvent.click(screen.getByRole('button', { name: '预算与统计' }));
    expect(screen.getByRole('heading', { name: '预算与统计' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '导出 CSV' })).toBeInTheDocument();
  });
});
