import { BarChart } from "echarts/charts";
import {
  AriaComponent,
  GridComponent,
  TooltipComponent,
} from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";
echarts.use([
  BarChart,
  GridComponent,
  TooltipComponent,
  AriaComponent,
  CanvasRenderer,
]);
export function MissingChart({ values }: { values: Record<string, number> }) {
  const ref = useRef<HTMLDivElement>(null);
  const serialized = JSON.stringify(values);
  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current);
    const entries = Object.entries(
      JSON.parse(serialized) as Record<string, number>,
    );
    chart.setOption({
      aria: { enabled: true },
      tooltip: { trigger: "axis" },
      grid: { left: 12, right: 35, top: 12, bottom: 20, containLabel: true },
      xAxis: {
        type: "value",
        axisLabel: { color: "#91a0a8" },
        splitLine: { lineStyle: { color: "#293237" } },
      },
      yAxis: {
        type: "category",
        data: entries.map(([k]) => k),
        axisLabel: { color: "#c0cbce" },
      },
      series: [
        {
          type: "bar",
          data: entries.map(([, v]) => v),
          itemStyle: { color: "#e3ae59" },
          barMaxWidth: 22,
        },
      ],
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [serialized]);
  return (
    <div
      ref={ref}
      role="img"
      aria-label={
        "Missing fields: " +
        Object.entries(values)
          .map(([k, v]) => k + " " + v)
          .join(", ")
      }
      style={{ height: 150, width: "100%" }}
    />
  );
}
