import React, { useMemo, useState, useEffect } from 'react';
import { Candidat, ItemiDisciplina } from '../types';
import { dbService } from '../db';
import { Award, TrendingUp, AlertCircle, BarChart3, TrendingDown, Grid, Layers, Activity } from 'lucide-react';

interface GraficeProps {
  candidati: Candidat[];
  discipline: string[];
}

export default function Grafice({ candidati, discipline }: GraficeProps) {
  const [disciplineItems, setDisciplineItems] = useState<Record<string, ItemiDisciplina[]>>({});
  const [selectedDiscipline, setSelectedDiscipline] = useState('');

  useEffect(() => {
    const fetchItems = async () => {
      try {
        const items = await dbService.getSetting<Record<string, ItemiDisciplina[]>>('discipline_items', {});
        setDisciplineItems(items);
        if (discipline.length > 0) {
          setSelectedDiscipline(discipline[0]);
        }
      } catch (err) {
        console.error('Error fetching discipline items in Grafice:', err);
      }
    };
    fetchItems();
  }, [discipline]);

  const presenters = useMemo(() => candidati.filter(c => c.prezenta === 'Prezent'), [candidati]);

  // Averages list
  const medii = useMemo(() => {
    return presenters.map(c => {
      if (discipline.length === 0) return 0;
      let sum = 0;
      let count = 0;
      discipline.forEach(d => {
        if (c.note[d] !== undefined) {
          sum += c.note[d];
          count++;
        }
      });
      return count === discipline.length ? sum / discipline.length : null;
    }).filter((m): m is number => m !== null);
  }, [presenters, discipline]);

  // Statistics calculation for Gauss Curve
  const gaussStats = useMemo(() => {
    if (medii.length < 2) return { mean: 0, std: 0, skew: '0.00', skewLabel: 'Echilibrat' };
    const n = medii.length;
    const mean = medii.reduce((s, v) => s + v, 0) / n;
    const variance = medii.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / n;
    const std = Math.sqrt(variance);

    // Skewness
    let skew = 0;
    if (std > 0) {
      skew = medii.reduce((s, v) => s + Math.pow((v - mean) / std, 3), 0) / n;
    }

    let skewLabel = 'Echilibrat';
    if (skew < -0.5) skewLabel = 'Examen Dificil (Asimetric stânga)';
    else if (skew > 0.5) skewLabel = 'Examen Ușor (Asimetric dreapta)';

    return {
      mean,
      std,
      skew: skew.toFixed(2),
      skewLabel
    };
  }, [medii]);

  // 1. Distribution of notes (grades 1-10)
  const gradesDistribution: Record<string, number> = useMemo(() => {
    const buckets: Record<string, number> = { '<5': 0, '5': 0, '6': 0, '7': 0, '8': 0, '9': 0, '10': 0 };
    presenters.forEach(c => {
      discipline.forEach(d => {
        if (c.note[d] !== undefined) {
          const val = c.note[d];
          if (val < 5) buckets['<5']++;
          else if (val >= 10) buckets['10']++;
          else buckets[Math.floor(val).toString() as keyof typeof buckets]++;
        }
      });
    });
    return buckets;
  }, [presenters, discipline]);

  // 2. Pass rate per subject
  const passRates = useMemo(() => {
    return discipline.map(ex => {
      const candidatesWithNote = presenters.filter(c => c.note[ex] !== undefined);
      if (candidatesWithNote.length === 0) return { exam: ex, rate: 0, count: 0 };
      const passed = candidatesWithNote.filter(c => c.note[ex] >= 5).length;
      return {
        exam: ex,
        rate: Math.round((passed / candidatesWithNote.length) * 100),
        count: candidatesWithNote.length
      };
    });
  }, [presenters, discipline]);

  // 3. Averages distribution
  const averageDistribution: Record<string, number> = useMemo(() => {
    const buckets: Record<string, number> = { '<5': 0, '5-5.99': 0, '6-6.99': 0, '7-7.99': 0, '8-8.99': 0, '9-10': 0 };
    medii.forEach(m => {
      if (m < 5) buckets['<5']++;
      else if (m < 6) buckets['5-5.99']++;
      else if (m < 7) buckets['6-6.99']++;
      else if (m < 8) buckets['7-7.99']++;
      else if (m < 9) buckets['8-8.99']++;
      else buckets['9-10']++;
    });
    return buckets;
  }, [medii]);

  // School Rankings
  const schoolRanking = useMemo(() => {
    const map: Record<string, { total: number; passed: number; sum: number; count: number; de10: number }> = {};
    candidati.forEach(c => {
      if (!map[c.scoala]) {
        map[c.scoala] = { total: 0, passed: 0, sum: 0, count: 0, de10: 0 };
      }
      const s = map[c.scoala];
      s.total++;
      
      if (c.prezenta === 'Prezent') {
        let studentSum = 0;
        let studentHasAllNotes = true;
        discipline.forEach(d => {
          if (c.note[d] === undefined) {
            studentHasAllNotes = false;
          } else {
            studentSum += c.note[d];
          }
        });

        if (studentHasAllNotes && discipline.length > 0) {
          const avg = studentSum / discipline.length;
          s.sum += avg;
          s.count++;
          if (avg >= 5) s.passed++;
          if (avg >= 9.5) s.de10++;
        }
      }
    });

    return Object.entries(map).map(([name, s]) => ({
      name,
      total: s.total,
      passed: s.passed,
      de10: s.de10,
      avg: s.count > 0 ? (s.sum / s.count).toFixed(2) : '—',
      passRate: s.total > 0 && s.count > 0 ? Math.round((s.passed / s.count) * 100) : 0
    })).sort((a, b) => {
      const avgA = a.avg === '—' ? 0 : parseFloat(a.avg);
      const avgB = b.avg === '—' ? 0 : parseFloat(b.avg);
      return avgB - avgA;
    });
  }, [candidati, discipline]);

  // Histogram calculation for Gauss Curve (0.5 steps from 1.0 to 10.0)
  const gaussHistogram: Record<string, number> = useMemo(() => {
    const buckets: Record<string, number> = {};
    for (let b = 1.0; b <= 10.0; b += 0.5) {
      buckets[b.toFixed(1)] = 0;
    }
    medii.forEach(m => {
      const bucket = (Math.floor(m * 2) / 2).toFixed(1);
      if (buckets[bucket] !== undefined) {
        buckets[bucket]++;
      }
    });
    return buckets;
  }, [medii]);

  // Generate SVG path for the normal Gauss distribution curve
  const gaussLinePath = useMemo(() => {
    const keys = Object.keys(gaussHistogram);
    if (keys.length === 0 || gaussStats.std === 0) return '';
    const points: string[] = [];
    const n = medii.length;

    const width = 600;
    const height = 150;
    const padding = 20;

    keys.forEach((key, index) => {
      const xVal = parseFloat(key);
      // Gauss formula: f(x) = (1 / (std * sqrt(2*PI))) * e^(-0.5 * ((x - mean)/std)^2)
      // Multiply by constant for better visual rendering
      const exponents = -0.5 * Math.pow((xVal - gaussStats.mean) / gaussStats.std, 2);
      const yVal = (1 / (gaussStats.std * Math.sqrt(2 * Math.PI))) * Math.exp(exponents);

      // Map values to coordinates
      const x = padding + (index / (keys.length - 1)) * (width - padding * 2);
      const y = height - padding - (yVal * (height - padding * 2) * (n * 0.1)); // scaled with sample size
      
      points.push(`${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${Math.max(10, Math.min(height - padding, y)).toFixed(1)}`);
    });

    return points.join(' ');
  }, [gaussHistogram, gaussStats, medii]);

  return (
    <div className="space-y-6">
      {/* Header Info */}
      <div className="flex items-center justify-between bg-sky-950/20 border border-sky-800/40 p-5 rounded-2xl">
        <div>
          <h3 className="text-sm font-extrabold text-sky-300 uppercase tracking-wider flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-sky-400" /> Grafice & Statistici Sesiune
          </h3>
          <p className="text-xs text-sky-200/60 mt-0.5">
            Analiză vizuală detaliată a rezultatelor obținute la examenele curente.
          </p>
        </div>
      </div>

      {/* Main Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Note Distribution */}
        <div className="bg-slate-950/40 border border-slate-800 p-5 rounded-2xl space-y-4">
          <h4 className="text-xs font-bold text-slate-300 uppercase">Distribuția Notelor pe Discipline</h4>
          <div className="h-[200px] flex items-end gap-3.5 pt-6 pb-2 border-b border-slate-800 relative">
            {Object.entries(gradesDistribution).map(([label, count], idx) => {
              const maxCount = Math.max(...Object.values(gradesDistribution), 1);
              const heightPct = (count / maxCount) * 100;
              const barColors = ['bg-rose-500', 'bg-amber-500', 'bg-yellow-500', 'bg-cyan-500', 'bg-blue-500', 'bg-indigo-500', 'bg-emerald-500'];

              return (
                <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                  {/* Tooltip */}
                  <span className="absolute -top-6 bg-slate-900 border border-slate-800 text-[10px] text-white px-1.5 py-0.5 rounded font-mono font-bold opacity-0 group-hover:opacity-100 transition duration-150 z-20 pointer-events-none">
                    {count} note
                  </span>
                  {/* Bar */}
                  <div
                    className={`${barColors[idx % barColors.length]} w-full rounded-t-lg transition-all duration-700 min-h-[4px]`}
                    style={{ height: `${heightPct}%` }}
                  />
                  {/* Label */}
                  <span className="text-[10px] font-bold text-slate-500 font-mono mt-2 select-none">{label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chart 2: Pass rate per subject */}
        <div className="bg-slate-950/40 border border-slate-800 p-5 rounded-2xl space-y-4">
          <h4 className="text-xs font-bold text-slate-300 uppercase">Rata de Promovare per Disciplină</h4>
          <div className="space-y-4 pt-2">
            {passRates.length > 0 ? (
              passRates.map((pr, idx) => (
                <div key={idx} className="space-y-1.5">
                  <div className="flex justify-between text-xs items-center">
                    <span className="font-bold text-slate-300 uppercase truncate pr-4">{pr.exam}</span>
                    <span className="font-mono text-xs font-black text-emerald-400">{pr.rate}% <span className="text-slate-500 font-normal">({pr.count} elevi)</span></span>
                  </div>
                  <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-800">
                    <div
                      className="bg-emerald-500 h-2.5 rounded-full transition-all duration-700"
                      style={{ width: `${pr.rate}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500 italic text-center py-12">Nicio notă înregistrată.</p>
            )}
          </div>
        </div>

        {/* Chart 3: Averages Distribution doughnut */}
        <div className="bg-slate-950/40 border border-slate-800 p-5 rounded-2xl space-y-4">
          <h4 className="text-xs font-bold text-slate-300 uppercase">Medii Generale — Grupaj Proporțional</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            {/* Legend table */}
            <div className="space-y-2">
              {Object.entries(averageDistribution).map(([label, count], idx) => {
                const total = medii.length || 1;
                const pct = Math.round((count / total) * 100);
                const colors = ['bg-rose-500', 'bg-amber-500', 'bg-yellow-500', 'bg-blue-500', 'bg-indigo-500', 'bg-emerald-500'];

                return (
                  <div key={idx} className="flex justify-between items-center text-xs font-medium">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <span className={`w-2.5 h-2.5 rounded-sm ${colors[idx % colors.length]}`} /> {label}
                    </span>
                    <span className="font-mono font-bold text-slate-300">{count} <span className="text-[10px] text-slate-500 font-normal">({pct}%)</span></span>
                  </div>
                );
              })}
            </div>
            {/* Visual presentation */}
            <div className="flex justify-center">
              <div className="w-36 h-36 rounded-full border-4 border-slate-800/40 flex items-center justify-center relative">
                <div className="text-center">
                  <p className="text-2xl font-black font-mono text-white">{medii.length}</p>
                  <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wide">Medii calculate</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Chart 4: Gauss Normal Distribution Curve Overlay */}
        <div className="bg-slate-950/40 border border-fuchsia-900/40 p-5 rounded-2xl space-y-4">
          <div className="flex justify-between items-start gap-4 flex-wrap">
            <div>
              <h4 className="text-xs font-bold text-fuchsia-300 uppercase">Distribuție Gauss — Clopotul de Medii</h4>
              <p className="text-[10px] text-slate-500 mt-0.5">Histogramă cu curbă normală suprapusă în timp real.</p>
            </div>
            {medii.length >= 2 && (
              <div className="text-right text-[10px] text-slate-500 space-y-0.5 font-mono">
                <div>Medie generală: <span className="text-white font-bold">{gaussStats.mean.toFixed(2)}</span></div>
                <div>Deviație standard: <span className="text-white font-bold">{gaussStats.std.toFixed(2)}</span></div>
                <div>Coef. asimetrie: <span className="text-amber-400 font-bold">{gaussStats.skew}</span></div>
              </div>
            )}
          </div>

          {medii.length >= 2 ? (
            <div className="relative pt-6">
              <svg viewBox="0 0 600 150" className="w-full h-auto overflow-visible select-none">
                {/* Background Grid */}
                <line x1="20" y1="130" x2="580" y2="130" stroke="#1e293b" strokeWidth="1" />
                <line x1="20" y1="10" x2="20" y2="130" stroke="#1e293b" strokeWidth="1" />

                {/* Histogram Bars */}
                {Object.entries(gaussHistogram).map(([key, count], index) => {
                  const maxCount = Math.max(...Object.values(gaussHistogram), 1);
                  const barH = (count / maxCount) * 110;
                  const keys = Object.keys(gaussHistogram);
                  const x = 20 + (index / (keys.length - 1)) * 560;
                  const barW = Math.max(2, 560 / keys.length - 4);

                  return (
                    <rect
                      key={key}
                      x={x - barW / 2}
                      y={130 - barH}
                      width={barW}
                      height={barH}
                      fill={parseFloat(key) < 5 ? 'rgba(239, 68, 68, 0.4)' : 'rgba(99, 102, 241, 0.4)'}
                      stroke={parseFloat(key) < 5 ? '#ef4444' : '#6366f1'}
                      strokeWidth="0.5"
                    />
                  );
                })}

                {/* Gauss Line Overlay */}
                {gaussLinePath && (
                  <path
                    d={gaussLinePath}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                )}

                {/* Vertical Mean Dashed Line */}
                {gaussStats.mean > 0 && (
                  <>
                    <line
                      x1={20 + ((gaussStats.mean - 1.0) / 9.0) * 560}
                      y1="10"
                      x2={20 + ((gaussStats.mean - 1.0) / 9.0) * 560}
                      y2="130"
                      stroke="#f59e0b"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={20 + ((gaussStats.mean - 1.0) / 9.0) * 560 + 4}
                      y="25"
                      fill="#f59e0b"
                      fontSize="8"
                      fontWeight="bold"
                    >
                      Medie: {gaussStats.mean.toFixed(2)}
                    </text>
                  </>
                )}

                {/* X Axis ticks */}
                {Object.keys(gaussHistogram).filter((_, idx) => idx % 2 === 0).map((key, index) => {
                  const idx = index * 2;
                  const keys = Object.keys(gaussHistogram);
                  const x = 20 + (idx / (keys.length - 1)) * 560;
                  return (
                    <g key={key}>
                      <line x1={x} y1="130" x2={x} y2="134" stroke="#1e293b" />
                      <text x={x} y="145" fill="#576f8a" fontSize="7" fontWeight="bold" textAnchor="middle">
                        {key}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <p className="text-[10px] text-slate-500 font-bold text-center mt-3 uppercase tracking-wider flex items-center justify-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 text-fuchsia-400" /> Indicator asimetrie: <span className="text-slate-300 font-mono">{gaussStats.skewLabel} ({gaussStats.skew})</span>
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 italic text-center py-16">Se cer minim 2 medii calculate pentru afișarea clopotului Gauss.</p>
          )}
        </div>
      </div>

      {/* Interactive Leaderboard ranking per school */}
      <div className="bg-slate-950/40 border border-amber-900/30 rounded-2xl overflow-hidden mt-6">
        <div className="p-4 bg-slate-900 border-b border-amber-900/30 flex items-center gap-2">
          <span className="text-lg">🏆</span>
          <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wider">Clasament Interactiv — Top Școli după Medie</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[560px]">
            <thead>
              <tr className="bg-slate-950/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <th className="p-3 w-12 text-center">#</th>
                <th className="p-3">Unitate Școlară</th>
                <th className="p-3 text-center">Candidați total</th>
                <th className="p-3 text-center">Promovați</th>
                <th className="p-3 text-center">% Promovabilitate</th>
                <th className="p-3 text-center">Note de 10 (Aproape de zece)</th>
                <th className="p-3 text-center">Medie Generală</th>
              </tr>
            </thead>
            <tbody className="text-xs divide-y divide-slate-800/40">
              {schoolRanking.length > 0 ? (
                schoolRanking.map((s, i) => {
                  const medals = ['🥇', '🥈', '🥉'];
                  const rankColor = i === 0 ? 'text-yellow-400' : i === 1 ? 'text-slate-300' : i === 2 ? 'text-amber-600' : 'text-slate-500';
                  
                  return (
                    <tr key={i} className="hover:bg-slate-900/40 border-b border-slate-800/40 text-slate-300">
                      <td className={`p-3 text-center text-lg font-black ${rankColor}`}>
                        {i < 3 ? medals[i] : `#${i + 1}`}
                      </td>
                      <td className="p-3 font-semibold text-xs text-white">{s.name}</td>
                      <td className="p-3 text-center font-mono font-bold text-xs text-slate-400">{s.total}</td>
                      <td className="p-3 text-center font-mono font-bold text-xs text-emerald-400">{s.passed}</td>
                      <td className="p-3 text-center">
                        <div className="flex items-center gap-2 justify-center">
                          <div className="w-16 bg-slate-850 rounded-full h-1.5 overflow-hidden">
                            <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: `${s.passRate}%` }} />
                          </div>
                          <span className="font-mono text-xs font-bold text-slate-300">{s.passRate}%</span>
                        </div>
                      </td>
                      <td className="p-3 text-center font-mono font-bold text-xs text-amber-400">{s.de10}</td>
                      <td className="p-3 text-center font-mono font-black text-sm text-fuchsia-400">{s.avg}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500 text-xs italic">Nicio dată disponibilă.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Hartă Termică pentru Dificultatea Itemilor */}
      <HeatmapSection 
        selectedDiscipline={selectedDiscipline}
        setSelectedDiscipline={setSelectedDiscipline}
        discipline={discipline}
        disciplineItems={disciplineItems}
        presenters={presenters}
      />
    </div>
  );
}

interface HeatmapSectionProps {
  selectedDiscipline: string;
  setSelectedDiscipline: (d: string) => void;
  discipline: string[];
  disciplineItems: Record<string, ItemiDisciplina[]>;
  presenters: Candidat[];
}

function HeatmapSection({
  selectedDiscipline,
  setSelectedDiscipline,
  discipline,
  disciplineItems,
  presenters
}: HeatmapSectionProps) {
  const [activeHeatmapItem, setActiveHeatmapItem] = useState<any>(null);

  const heatmapData = useMemo(() => {
    if (!selectedDiscipline || !disciplineItems[selectedDiscipline]) return [];
    const items = disciplineItems[selectedDiscipline];
    
    return items.map((item, idx) => {
      let totalScore = 0;
      let evaluatedCount = 0;
      const scoreCounts: Record<number, number> = {};
      
      presenters.forEach(c => {
        const score = c.noteItemi?.[selectedDiscipline]?.[idx];
        if (score !== undefined && score !== null) {
          totalScore += score;
          evaluatedCount++;
          scoreCounts[score] = (scoreCounts[score] || 0) + 1;
        }
      });
      
      const average = evaluatedCount > 0 ? totalScore / evaluatedCount : 0;
      const percentage = item.maxPoints > 0 ? (average / item.maxPoints) * 100 : 0;
      
      return {
        index: idx + 1,
        name: item.name,
        maxPoints: item.maxPoints,
        average,
        percentage,
        count: evaluatedCount,
        scoreCounts
      };
    });
  }, [selectedDiscipline, disciplineItems, presenters]);

  const heatmapStats = useMemo(() => {
    if (heatmapData.length === 0) return null;
    
    const sorted = [...heatmapData].sort((a, b) => a.percentage - b.percentage);
    const hardest = sorted[0];
    const easiest = sorted[sorted.length - 1];
    
    const overallSum = heatmapData.reduce((acc, item) => acc + item.percentage, 0);
    const overallAvg = overallSum / heatmapData.length;
    
    return {
      hardest,
      easiest,
      overallAvg
    };
  }, [heatmapData]);

  return (
    <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden mt-6">
      <div className="p-5 bg-slate-900 border-b border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-lg">🔥</span>
          <div>
            <h4 className="text-xs font-bold text-rose-400 uppercase tracking-wider">Hartă Termică — Dificultatea Itemilor pe Discipline</h4>
            <p className="text-[10px] text-slate-500 mt-0.5">Analiza nivelului de dificultate per subiect/item (Roșu: &lt;30% succes, Galben: 30%-70%, Verde: &gt;70%).</p>
          </div>
        </div>
        
        <div className="w-full sm:w-auto shrink-0">
          <select
            value={selectedDiscipline}
            onChange={(e) => {
              setSelectedDiscipline(e.target.value);
              setActiveHeatmapItem(null);
            }}
            className="w-full sm:w-60 bg-slate-950 border border-slate-800 text-xs text-white py-1.5 px-3 rounded-lg focus:outline-none focus:border-rose-500 cursor-pointer"
          >
            {discipline.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="p-6">
        {heatmapData.length > 0 ? (
          <div className="space-y-6">
            {heatmapStats && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">Rata Medie de Succes</span>
                    <h5 className="text-lg font-black font-mono text-white mt-1">{heatmapStats.overallAvg.toFixed(1)}%</h5>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-indigo-500/10 flex items-center justify-center">
                    <Activity className="w-5 h-5 text-indigo-400" />
                  </div>
                </div>

                <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">Cel Mai Dificil Subiect</span>
                    <h5 className="text-xs font-bold text-rose-400 mt-1 truncate max-w-[180px]">{heatmapStats.hardest.name} ({heatmapStats.hardest.percentage.toFixed(1)}%)</h5>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-rose-500/10 flex items-center justify-center">
                    <TrendingDown className="w-5 h-5 text-rose-400" />
                  </div>
                </div>

                <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">Cel Mai Facil Subiect</span>
                    <h5 className="text-xs font-bold text-emerald-400 mt-1 truncate max-w-[180px]">{heatmapStats.easiest.name} ({heatmapStats.easiest.percentage.toFixed(1)}%)</h5>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                    <TrendingUp className="w-5 h-5 text-emerald-400" />
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3.5">
                  {heatmapData.map((item) => {
                    let cellClass = '';
                    if (item.percentage < 30) {
                      cellClass = 'bg-rose-950/20 text-rose-400 border-rose-950/50 hover:bg-rose-900/40 hover:border-rose-700/60 ring-rose-500/10';
                    } else if (item.percentage <= 70) {
                      cellClass = 'bg-amber-950/20 text-amber-400 border-amber-950/50 hover:bg-amber-900/40 hover:border-amber-700/60 ring-amber-500/10';
                    } else {
                      cellClass = 'bg-emerald-950/20 text-emerald-400 border-emerald-950/50 hover:bg-emerald-900/40 hover:border-emerald-700/60 ring-emerald-500/10';
                    }

                    return (
                      <button
                        key={item.index}
                        onClick={() => setActiveHeatmapItem(item)}
                        className={`p-3 border rounded-xl flex flex-col justify-between h-20 text-left transition-all duration-200 cursor-pointer relative group ring-1 ${cellClass} ${
                          activeHeatmapItem?.name === item.name ? 'ring-2 ring-white scale-[1.03]' : ''
                        }`}
                      >
                        <span className="text-[10px] font-black uppercase tracking-wider block opacity-70 truncate w-full">{item.name}</span>
                        <span className="text-base font-black font-mono block mt-1">{item.percentage.toFixed(0)}%</span>
                        
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block bg-slate-950 text-white border border-slate-800 text-[10px] p-2.5 rounded-lg shadow-xl z-30 pointer-events-none w-48 text-center">
                          <div className="font-extrabold uppercase mb-1 text-slate-300">{item.name}</div>
                          <div className="font-mono text-slate-400">Medie: {item.average.toFixed(2)} / {item.maxPoints} p</div>
                          <div className="font-mono text-slate-400">Succes: {item.percentage.toFixed(1)}%</div>
                          <div className="font-mono text-slate-500 mt-0.5">({item.count} candidați evaluați)</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4">
                {activeHeatmapItem ? (
                  <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-4">
                    <div>
                      <span className="text-[9px] font-extrabold uppercase text-slate-500 tracking-wider">Detalii Analitice Subiect</span>
                      <h5 className="text-sm font-extrabold text-white mt-0.5">{activeHeatmapItem.name}</h5>
                    </div>

                    <div className="space-y-3.5 text-xs">
                      <div className="flex justify-between border-b border-slate-800 pb-1.5">
                        <span className="text-slate-400">Punctaj maxim posibil:</span>
                        <span className="font-mono font-bold text-white">{activeHeatmapItem.maxPoints} p</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-800 pb-1.5">
                        <span className="text-slate-400">Medie obținută:</span>
                        <span className="font-mono font-bold text-rose-400">{activeHeatmapItem.average.toFixed(2)} p</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-800 pb-1.5">
                        <span className="text-slate-400">Rată de succes:</span>
                        <span className={`font-mono font-bold ${
                          activeHeatmapItem.percentage < 30 ? 'text-rose-400' :
                          activeHeatmapItem.percentage <= 70 ? 'text-amber-400' : 'text-emerald-400'
                        }`}>{activeHeatmapItem.percentage.toFixed(1)}%</span>
                      </div>
                      <div className="flex justify-between pb-1.5">
                        <span className="text-slate-400">Candidați evaluați:</span>
                        <span className="font-mono font-bold text-slate-300">{activeHeatmapItem.count}</span>
                      </div>
                    </div>

                    {Object.keys(activeHeatmapItem.scoreCounts).length > 0 && (
                      <div className="pt-2">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block mb-2">Frecvența punctajelor:</span>
                        <div className="space-y-1.5">
                          {Object.entries(activeHeatmapItem.scoreCounts).map(([score, count]: [string, any]) => {
                            const pct = Math.round((count / activeHeatmapItem.count) * 100);
                            return (
                              <div key={score} className="space-y-1 text-[10px]">
                                <div className="flex justify-between text-slate-400">
                                  <span>Punctaj {score} p:</span>
                                  <span className="font-mono font-bold">{count} ({pct}%)</span>
                                </div>
                                <div className="w-full bg-slate-950 rounded-full h-1">
                                  <div className="bg-rose-500 h-1 rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="h-full min-h-[160px] p-6 bg-slate-900/40 border border-dashed border-slate-800 rounded-xl flex flex-col items-center justify-center text-center">
                    <Layers className="w-7 h-7 text-slate-600 mb-2" />
                    <p className="text-xs text-slate-500">Faceți click pe oricare celulă de item pentru o analiză statistică detaliată a frecvențelor de notare.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-10 text-slate-500 text-xs italic flex flex-col items-center justify-center gap-2">
            <Grid className="w-8 h-8 text-slate-600" />
            <span>Nu s-au configurat sau notat itemi pentru proba {selectedDiscipline || 'selectată'}.</span>
            <span className="text-[10px] text-slate-600 font-normal">Configurați itemi în secțiunea structură examen și introduceți note din portalul evaluatori.</span>
          </div>
        )}
      </div>
    </div>
  );
}
