import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
  Cell,
} from "recharts";
import { reportMoney } from "../../../shared/ownerFinance";
export default function FinancialChart({ groups }) {
  return (
    <div
      className="ow-profit-chart"
      role="img"
      aria-label="ပွဲအမြတ်၊ စုစုပေါင်းစရိတ်၊ အသားတင်အမြတ်နှင့် ငွေစီးဆင်းမှု"
    >
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart
          data={groups.map((g) => ({
            ...g,
            total_cost:
              Number(g.bonus) +
              Number(g.cashback) +
              Number(g.commission) +
              Number(g.operating_expenses),
            game_gross: Number(g.game_gross),
            net_profit: Number(g.net_profit),
            cash_flow: Number(g.cash_flow),
          }))}
        >
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="day" />
          <YAxis
            tickFormatter={(v) =>
              Number(v).toLocaleString("en-US", { notation: "compact" })
            }
          />
          <Tooltip formatter={(v, name) => [reportMoney(v), name]} />
          <Legend />
          <ReferenceLine y={0} stroke="#65776c" />
          <Bar
            dataKey="game_gross"
            name="ပွဲအမြတ်"
            fill="#3b7159"
            isAnimationActive={false}
          >
            {groups.map((g) => (
              <Cell
                key={g.day}
                fill={Number(g.game_gross) < 0 ? "#aa3845" : "#3b7159"}
              />
            ))}
          </Bar>
          <Bar
            dataKey="total_cost"
            name="စုစုပေါင်းစရိတ်"
            fill="#c6a45d"
            isAnimationActive={false}
          />
          <Line
            type="linear"
            dataKey="net_profit"
            name="အသားတင်အမြတ်"
            stroke="#a43e48"
            dot={groups.length === 1 ? { r: 4 } : false}
            isAnimationActive={false}
          />
          <Line
            type="linear"
            dataKey="cash_flow"
            name="ငွေစီးဆင်းမှု"
            stroke="#4b73a0"
            dot={groups.length === 1 ? { r: 4 } : false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
