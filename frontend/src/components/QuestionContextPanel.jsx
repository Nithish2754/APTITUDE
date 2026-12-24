import React, { useMemo, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';
import { Bar, Line, Pie } from 'react-chartjs-2';
import { FiBookOpen, FiBarChart2, FiLayers, FiChevronDown, FiChevronUp } from 'react-icons/fi';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

const PALETTE = [
  '#3B4FE8',
  '#7B3FF2',
  '#00C4CC',
  '#F59E0B',
  '#10B981',
  '#EF4444',
  '#6366F1'
];

const renderFormattedPassage = (text) => {
  if (!text) return null;
  const paragraphs = String(text)
    .split(/\n+/)
    .map(p => p.trim())
    .filter(Boolean);

  return paragraphs.map((para, pIdx) => {
    const tokens = para.split(/(\[\s*(?:Blank\s*)?\d+\s*\]|_{3,})/gi);
    return (
      <p key={pIdx} className="text-sm text-slate-700 leading-relaxed mb-3 last:mb-0">
        {tokens.map((tok, tIdx) => {
          if (/^\[\s*(?:Blank\s*)?\d+\s*\]$/i.test(tok) || /^_{3,}$/.test(tok)) {
            return (
              <span
                key={tIdx}
                className="inline-block mx-1 px-2 py-0.5 rounded-md bg-cyan-50 border border-cyan-300 text-cyan-800 font-extrabold text-xs"
              >
                {tok}
              </span>
            );
          }
          return <React.Fragment key={tIdx}>{tok}</React.Fragment>;
        })}
      </p>
    );
  });
};

const PuzzleDiagram = ({ diagram }) => {
  if (!diagram || typeof diagram !== 'object') return null;

  if (diagram.type === 'circular') {
    const seats = Number(diagram.seats) || 8;
    const radius = 58;
    const cx = 80;
    const cy = 80;
    return (
      <div className="p-3 rounded-2xl bg-emerald-50/50 border border-emerald-200/70 flex flex-col items-center">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 mb-1">
          Circular Table Layout ({seats} Seats{diagram.facing ? ` • Facing ${diagram.facing}` : ''})
        </span>
        <svg viewBox="0 0 160 160" className="w-40 h-40">
          <circle cx={cx} cy={cy} r={radius - 16} fill="#FFFFFF" stroke="#10B981" strokeWidth="2" />
          {Array.from({ length: seats }).map((_, idx) => {
            const angle = (idx * 2 * Math.PI) / seats - Math.PI / 2;
            const x = cx + radius * Math.cos(angle);
            const y = cy + radius * Math.sin(angle);
            const label = diagram.labels?.[idx] || `S${idx + 1}`;
            return (
              <g key={idx}>
                <circle cx={x} cy={y} r="12" fill="#ECFDF5" stroke="#059669" strokeWidth="1.5" />
                <text
                  x={x}
                  y={y + 3.5}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="#065F46"
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  if (diagram.type === 'floor') {
    const floors = Array.isArray(diagram.floors)
      ? diagram.floors
      : Array.from({ length: Number(diagram.count) || 5 }, (_, i) => `Floor ${(Number(diagram.count) || 5) - i}`);
    return (
      <div className="p-3 rounded-2xl bg-emerald-50/50 border border-emerald-200/70 space-y-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
          Building Floor Structure (Top → Bottom)
        </span>
        <div className="space-y-1">
          {floors.map((fl, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-xs font-semibold text-slate-700"
            >
              <span>{fl}</span>
              <span className="text-[10px] font-mono text-slate-400">
                {diagram.slots ? diagram.slots.join(' | ') : '?'}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (diagram.type === 'linear' || diagram.type === 'double_row') {
    const rows = Array.isArray(diagram.rows)
      ? diagram.rows
      : [Array.from({ length: Number(diagram.seats) || 6 }, (_, i) => `P${i + 1}`)];
    return (
      <div className="p-3 rounded-2xl bg-emerald-50/50 border border-emerald-200/70 space-y-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
          Row Seating Reference ({diagram.facing || 'Linear'})
        </span>
        {rows.map((row, rIdx) => (
          <div key={rIdx} className="flex flex-wrap gap-1.5">
            {row.map((cell, cIdx) => (
              <div
                key={cIdx}
                className="min-w-10 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-center text-[11px] font-bold text-emerald-800"
              >
                {cell}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  return null;
};

const DatasetTable = ({ columns = [], rows = [], unit = '' }) => {
  if (!columns.length || !rows.length) return null;
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table className="w-full text-xs text-left text-slate-700">
        <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase font-bold text-slate-500">
          <tr>
            {columns.map((col, idx) => (
              <th key={idx} className="px-3.5 py-2.5 whitespace-nowrap">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, rIdx) => (
            <tr key={rIdx} className="hover:bg-slate-50/70">
              {row.map((cell, cIdx) => (
                <td
                  key={cIdx}
                  className={`px-3.5 py-2 whitespace-nowrap ${cIdx === 0 ? 'font-bold text-slate-800' : 'font-medium'}`}
                >
                  {cell === null || cell === undefined || cell === '' ? '—' : String(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {unit && (
        <div className="px-3.5 py-1.5 bg-slate-50 border-t border-slate-100 text-[10px] font-semibold text-slate-500">
          Unit: {unit}
        </div>
      )}
    </div>
  );
};

const QuestionContextPanel = ({ group, collapsible = true }) => {
  const [collapsed, setCollapsed] = useState(false);

  const chartConfig = useMemo(() => {
    if (!group || group.groupType !== 'dataset') return null;
    const labels = Array.isArray(group.labels) ? group.labels : [];
    const series = Array.isArray(group.series) ? group.series : [];
    if (!labels.length || !series.length) return null;

    const isPie = group.chartType === 'pie';
    const data = {
      labels,
      datasets: series.map((s, idx) => ({
        label: s.name || `Series ${idx + 1}`,
        data: Array.isArray(s.values) ? s.values.map(Number) : [],
        backgroundColor: isPie
          ? labels.map((_, lIdx) => PALETTE[lIdx % PALETTE.length])
          : PALETTE[idx % PALETTE.length],
        borderColor: isPie ? '#FFFFFF' : PALETTE[idx % PALETTE.length],
        borderWidth: isPie ? 2 : 2,
        tension: 0.25,
        borderRadius: group.chartType === 'bar' || group.chartType === 'stacked_bar' ? 6 : 0
      }))
    };

    const isStacked = group.chartType === 'stacked_bar';
    const options = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'bottom',
          labels: { boxWidth: 12, font: { size: 11 } }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const val = ctx.parsed?.y ?? ctx.parsed;
              const unitSuffix = group.unit ? ` ${group.unit}` : '';
              return `${ctx.dataset?.label || ctx.label}: ${val}${unitSuffix}`;
            }
          }
        }
      },
      ...(isPie
        ? {}
        : {
            scales: {
              x: {
                stacked: isStacked,
                title: group.xLabel ? { display: true, text: group.xLabel, font: { size: 11, weight: 'bold' } } : undefined
              },
              y: {
                stacked: isStacked,
                beginAtZero: true,
                title: group.yLabel ? { display: true, text: group.yLabel, font: { size: 11, weight: 'bold' } } : undefined
              }
            }
          })
    };

    return { data, options, kind: group.chartType };
  }, [group]);

  if (!group) return null;

  const groupType =
    group.groupType ||
    (group.chartType || group.tableRows || group.columns ? 'dataset' : group.clues ? 'puzzle' : 'passage');

  const metaByType = {
    passage: {
      icon: FiBookOpen,
      badge: 'Shared Reading / Cloze Context',
      badgeCls: 'bg-cyan-500/10 text-cyan-700 border-cyan-200',
      borderCls: 'border-cyan-200/70'
    },
    dataset: {
      icon: FiBarChart2,
      badge: 'Data Interpretation Dataset',
      badgeCls: 'bg-amber-500/10 text-amber-700 border-amber-200',
      borderCls: 'border-amber-200/70'
    },
    puzzle: {
      icon: FiLayers,
      badge: 'Practice Puzzle Scenario',
      badgeCls: 'bg-emerald-500/10 text-emerald-700 border-emerald-200',
      borderCls: 'border-emerald-200/70'
    }
  }[groupType] || {
    icon: FiBookOpen,
    badge: 'Reference Context',
    badgeCls: 'bg-slate-100 text-slate-600 border-slate-200',
    borderCls: 'border-slate-200'
  };

  const Icon = metaByType.icon;

  return (
    <div className={`glass rounded-3xl border ${metaByType.borderCls} shadow-premium p-5 sm:p-6 text-left space-y-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center space-x-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${metaByType.badgeCls}`}>
              <Icon className="w-3 h-3" />
              <span>{metaByType.badge}</span>
            </span>
            {group.topic && (
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {group.topic}
              </span>
            )}
          </div>
          {group.title && <h3 className="text-base font-extrabold text-slate-800">{group.title}</h3>}
          {group.instructions && <p className="text-xs text-slate-500 font-medium">{group.instructions}</p>}
        </div>
        {collapsible && (
          <button
            type="button"
            onClick={() => setCollapsed(c => !c)}
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-slate-800 shrink-0"
            title={collapsed ? 'Expand reference material' : 'Collapse reference material'}
          >
            {collapsed ? <FiChevronDown className="w-4 h-4" /> : <FiChevronUp className="w-4 h-4" />}
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="space-y-4">
          {groupType === 'passage' && (
            <div className="max-h-96 overflow-y-auto pr-2 bg-white/80 p-4 rounded-2xl border border-slate-200/70">
              {renderFormattedPassage(group.content || group.passage || group.description)}
            </div>
          )}

          {groupType === 'dataset' && (
            <div className="space-y-4">
              {group.description && (
                <div className="p-3.5 rounded-2xl bg-amber-50/40 border border-amber-200/60 text-xs text-slate-700 leading-relaxed">
                  {group.description}
                </div>
              )}

              {(group.columns?.length > 0 && group.rows?.length > 0) && (
                <DatasetTable columns={group.columns} rows={group.rows} unit={group.unit} />
              )}

              {chartConfig && (
                <div className="p-4 rounded-2xl bg-white border border-slate-200">
                  <div className="h-64 w-full">
                    {(chartConfig.kind === 'bar' || chartConfig.kind === 'stacked_bar' || chartConfig.kind === 'mixed_bar') && (
                      <Bar data={chartConfig.data} options={chartConfig.options} />
                    )}
                    {(chartConfig.kind === 'line' || chartConfig.kind === 'mixed_line') && (
                      <Line data={chartConfig.data} options={chartConfig.options} />
                    )}
                    {(chartConfig.kind === 'pie' || chartConfig.kind === 'mixed_pie') && (
                      <Pie data={chartConfig.data} options={chartConfig.options} />
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {groupType === 'puzzle' && (
            <div className="space-y-4">
              {(group.content || group.description) && (
                <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed bg-white/80 p-3.5 rounded-2xl border border-slate-200/70">
                  {group.content || group.description}
                </p>
              )}
              {Array.isArray(group.clues) && group.clues.length > 0 && (
                <div className="bg-white/90 p-4 rounded-2xl border border-slate-200 space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Conditions & Clues
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                    {group.clues.map((clue, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {clue}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {group.diagram && <PuzzleDiagram diagram={group.diagram} />}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default QuestionContextPanel;
