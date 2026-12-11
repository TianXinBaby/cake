import { afterEach, describe, expect, it, vi } from 'vitest'
import { salesChartOptions } from './statisticsCharts.js'

afterEach(() => vi.unstubAllGlobals())
describe('统计图表使用 API 已补零序列，金额保持原始十进制字符串', () => {
  const series = [{ period: '2026-12-01', salesAmount: '120.10', orderCount: 2 }, { period: '2026-12-02', salesAmount: '0.00', orderCount: 0 }]
  it('销售额折线图保留缺失日零值，按服务端周期顺序绘制', () => {
    const options = salesChartOptions(series, 'salesAmount')
    expect(options.xAxis.data).toEqual(['2026-12-01', '2026-12-02'])
    expect(options.series[0]).toMatchObject({ type: 'line', data: ['120.10', '0.00'] })
    expect(options.yAxis.name).toBe('销售额（元）')
    expect(options.tooltip.valueFormatter('9007199254740993.19')).toBe('¥9,007,199,254,740,993.19')
    expect(options.tooltip.renderMode).toBe('richText')
  })
  it('订单量柱状图保留零值与整数刻度', () => {
    const options = salesChartOptions(series, 'orderCount')
    expect(options.series[0]).toMatchObject({ type: 'bar', data: [2, 0] })
    expect(options.yAxis).toMatchObject({ min: 0, minInterval: 1 })
    expect(options.tooltip.valueFormatter(2)).toBe('2 单')
  })
  it('超过31个周期提供缩放，月序列不改写为每日数据', () => {
    expect(salesChartOptions(Array.from({ length: 366 }, (_, index) => ({ period: String(index), salesAmount: '0.00' })), 'salesAmount').dataZoom).toHaveLength(2)
    expect(salesChartOptions([{ period: '2026-11', salesAmount: '0.00' }], 'salesAmount').xAxis.data).toEqual(['2026-11'])
    expect(salesChartOptions(series, 'orderCount').dataZoom).toEqual([])
  })
  it('尊重减少动态效果偏好', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
    expect(salesChartOptions(series, 'salesAmount').animation).toBe(false)
  })
})
