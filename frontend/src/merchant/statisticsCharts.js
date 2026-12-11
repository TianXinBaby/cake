import { init, use } from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { DataZoomComponent, GridComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { formatAmount } from '../utils/presentation.js'

use([BarChart, LineChart, DataZoomComponent, GridComponent, TooltipComponent, SVGRenderer])

// ChartContainer 统一负责 resize、错误反馈和销毁；SVG 随容器尺寸绘制。
export function createStatisticsChart(element) {
  return init(element, null, { renderer: 'svg' })
}

export function salesChartOptions(series, metric) {
  const amount = metric === 'salesAmount'
  const dense = series.length > 31
  return {
    animation: !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    color: [amount ? '#3567d4' : '#1b7153'],
    textStyle: { fontFamily: 'Microsoft YaHei, PingFang SC, sans-serif', color: '#5b6577' },
    grid: { top: 35, left: 12, right: 16, bottom: dense ? 48 : 12, containLabel: true },
    tooltip: {
      trigger: 'axis', renderMode: 'richText',
      valueFormatter: (value) => amount ? `¥${formatAmount(String(value))}` : `${value} 单`,
    },
    xAxis: {
      type: 'category', data: series.map((row) => row.period), boundaryGap: !amount,
      axisLabel: { hideOverlap: true }, axisLine: { lineStyle: { color: '#d9dfe8' } },
    },
    yAxis: {
      type: 'value', name: amount ? '销售额（元）' : '订单量（单）', min: 0,
      ...(amount ? {} : { minInterval: 1 }),
      splitLine: { lineStyle: { color: '#e6eaf0' } },
    },
    dataZoom: dense ? [{ type: 'inside', filterMode: 'none' }, { type: 'slider', height: 18, bottom: 0, filterMode: 'none' }] : [],
    series: [{
      name: amount ? '销售额' : '已完成订单量', type: amount ? 'line' : 'bar',
      data: series.map((row) => row[metric]),
      ...(amount ? { showSymbol: series.length <= 31, smooth: false } : { barMaxWidth: 36 }),
    }],
  }
}
