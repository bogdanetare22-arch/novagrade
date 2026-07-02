import React, { useState, useMemo } from 'react';
import { Candidat, ItemiDisciplina } from '../types';
import { Table, Plus, Trash2, Save, ChartBar, HelpCircle, AlertTriangle, ShieldAlert } from 'lucide-react';
import { computeUnifiedGrade } from '../utils';
import { dbService, syncService } from '../db';

interface BorderouItemiProps {
  candidati: Candidat[];
  discipline: string[];
  disciplineItems: Record<string, ItemiDisciplina[]>;
  onSaveDisciplineItems: (disc: string, items: ItemiDisciplina[]) => void;
  onSaveItemGrade: (id: string, disc: string, itemIdx: number, val: string, totalMax: number) => void;
  readOnly?: boolean;
}

export default function BorderouItemi({
  candidati,
  discipline,
  disciplineItems,
  onSaveDisciplineItems,
  onSaveItemGrade,
  readOnly = false
}: BorderouItemiProps) {
  // Definition state
  const [selectedDisc, setSelectedDisc] = useState(discipline[0] || '');
  const [localItems, setLocalItems] = useState<ItemiDisciplina[]>([]);

  // Statistics state
  const [selectedStatsDisc, setSelectedStatsDisc] = useState(discipline[0] || '');

  // Grading state
  const [selectedEvalDisc, setSelectedEvalDisc] = useState(discipline[0] || '');

  // Auto-Save and Recovery States
  const [lastAutoSaveTime, setLastAutoSaveTime] = useState<string>('');
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [backupAvailable, setBackupAvailable] = useState<{
    discipline: string;
    grades: Record<string, Record<number, number | null>>;
    timestamp: string;
  } | null>(null);

  // Sync state when selection is empty
  React.useEffect(() => {
    if (!selectedDisc && discipline.length > 0) {
      setSelectedDisc(discipline[0]);
    }
    if (!selectedStatsDisc && discipline.length > 0) {
      setSelectedStatsDisc(discipline[0]);
    }
    if (!selectedEvalDisc && discipline.length > 0) {
      setSelectedEvalDisc(discipline[0]);
    }
  }, [discipline, selectedDisc, selectedStatsDisc, selectedEvalDisc]);

  // Load items when discipline changes in configuration
  React.useEffect(() => {
    if (selectedDisc) {
      setLocalItems(disciplineItems[selectedDisc] || []);
    } else {
      setLocalItems([]);
    }
  }, [selectedDisc, disciplineItems]);

  // Check for auto-saved backup for the selected discipline
  React.useEffect(() => {
    const checkBackup = async () => {
      if (!selectedEvalDisc || candidati.length === 0) {
        setBackupAvailable(null);
        return;
      }
      try {
        const backup = await dbService.getSetting<{
          discipline: string;
          grades: Record<string, Record<number, number | null>>;
          timestamp: string;
        } | null>(`autosave_matrix_${selectedEvalDisc}`, null);

        if (backup && backup.discipline === selectedEvalDisc) {
          let hasDifference = false;
          const presentCands = candidati.filter(c => c.prezenta === 'Prezent');
          
          for (const c of presentCands) {
            const currentGrades = c.noteItemi?.[selectedEvalDisc] || {};
            const backupGrades = backup.grades[c.id];

            if (!backupGrades) {
              if (Object.values(currentGrades).some(v => v !== undefined && v !== null)) {
                hasDifference = true;
                break;
              }
              continue;
            }

            const keys = new Set([...Object.keys(currentGrades), ...Object.keys(backupGrades)]);
            for (const key of keys) {
              const idx = parseInt(key);
              if (currentGrades[idx] !== backupGrades[idx]) {
                hasDifference = true;
                break;
              }
            }
            if (hasDifference) break;
          }

          if (hasDifference) {
            setBackupAvailable(backup);
          } else {
            setBackupAvailable(null);
          }
        } else {
          setBackupAvailable(null);
        }
      } catch (e) {
        console.error(e);
      }
    };
    checkBackup();
  }, [selectedEvalDisc, candidati]);

  // 10-Second Auto-Save Interval
  React.useEffect(() => {
    if (!selectedEvalDisc) return;

    const interval = setInterval(async () => {
      const presentCands = candidati.filter(c => c.prezenta === 'Prezent');
      const gradesToSave: Record<string, Record<number, number | null>> = {};

      presentCands.forEach(c => {
        if (c.noteItemi?.[selectedEvalDisc]) {
          gradesToSave[c.id] = { ...c.noteItemi[selectedEvalDisc] };
        }
      });

      const timestamp = new Date().toLocaleTimeString('ro-RO');

      await dbService.setSetting(`autosave_matrix_${selectedEvalDisc}`, {
        discipline: selectedEvalDisc,
        grades: gradesToSave,
        timestamp
      });

      setAutoSaveStatus('saving');
      setTimeout(() => {
        setAutoSaveStatus('saved');
        setLastAutoSaveTime(timestamp);
      }, 600);
    }, 10000);

    return () => clearInterval(interval);
  }, [selectedEvalDisc, candidati]);

  const handleRestoreBackup = async () => {
    if (!backupAvailable || !selectedEvalDisc) return;

    try {
      const presentCands = candidati.filter(c => c.prezenta === 'Prezent');
      
      for (const c of presentCands) {
        const restoredGrades = backupAvailable.grades[c.id];
        if (!restoredGrades) continue;

        if (!c.noteItemi) c.noteItemi = {};
        c.noteItemi[selectedEvalDisc] = { ...restoredGrades };

        const unified = computeUnifiedGrade(selectedEvalDisc, disciplineItems, restoredGrades);
        if (unified.grade !== '—') {
          const calcGrade = parseFloat(unified.grade);
          if (!c.note) c.note = {};
          c.note[selectedEvalDisc] = calcGrade;
        } else {
          if (c.note && c.note[selectedEvalDisc] !== undefined) {
            delete c.note[selectedEvalDisc];
          }
        }

        await dbService.put('candidati', c);
      }

      syncService.broadcast('data_change', 'candidati');
      setBackupAvailable(null);
      setAutoSaveStatus('saved');
      alert(`✅ Progresul auto-salvat pentru "${selectedEvalDisc}" a fost restaurat cu succes!`);
      await dbService.logAudit('NOTARE', 'Admin', `S-a restaurat progresul auto-salvat în tabelul matrice pe itemi pentru disciplina ${selectedEvalDisc}`);
    } catch (e) {
      console.error(e);
    }
  };

  const handleDismissBackup = async () => {
    if (!selectedEvalDisc) return;
    await dbService.setSetting(`autosave_matrix_${selectedEvalDisc}`, null);
    setBackupAvailable(null);
  };

  const handleAddItem = () => {
    if (!selectedDisc) {
      alert('Selectați o disciplină mai întâi!');
      return;
    }
    setLocalItems([
      ...localItems,
      { name: `Subiect ${localItems.length + 1}`, maxPoints: 30 }
    ]);
  };

  const handleRemoveItem = (idx: number) => {
    setLocalItems(localItems.filter((_, i) => i !== idx));
  };

  const handleUpdateItem = (idx: number, field: keyof ItemiDisciplina, value: any) => {
    const updated = [...localItems];
    updated[idx] = {
      ...updated[idx],
      [field]: field === 'maxPoints' ? parseInt(value) || 0 : value
    };
    setLocalItems(updated);
  };

  const handleSaveItems = () => {
    if (!selectedDisc) return;
    onSaveDisciplineItems(selectedDisc, localItems);
    alert(`✅ Structura itemilor pentru "${selectedDisc}" a fost salvată!`);
  };

  const localTotalMax = localItems.reduce((s, it) => s + it.maxPoints, 0);

  // Statistics Calculation
  const statsList = useMemo(() => {
    if (!selectedStatsDisc) return [];
    const items = disciplineItems[selectedStatsDisc] || [];
    const presenters = candidati.filter(c => c.prezenta === 'Prezent');

    return items.map((item, idx) => {
      const grades = presenters
        .map(c => c.noteItemi?.[selectedStatsDisc]?.[idx])
        .filter((g): g is number => g !== undefined && g !== null);

      if (grades.length === 0) {
        return { item, idx, avg: 0, pct: 0, totalGraded: 0, belowHalfPct: 0 };
      }

      const avg = grades.reduce((s, v) => s + v, 0) / grades.length;
      const pct = Math.round((avg / item.maxPoints) * 100);
      const belowHalf = grades.filter(v => v < item.maxPoints * 0.5).length;
      const belowHalfPct = Math.round((belowHalf / grades.length) * 100);

      return {
        item,
        idx,
        avg,
        pct,
        totalGraded: grades.length,
        belowHalfPct
      };
    });
  }, [selectedStatsDisc, disciplineItems, candidati]);

  // Matrix grading table calculations
  const { items: evalItems, hasOficiu: evalHasOficiu, totalMax: evalTotalMax } = useMemo(() => {
    return computeUnifiedGrade(selectedEvalDisc, disciplineItems, {});
  }, [selectedEvalDisc, disciplineItems]);
  const presentCandidati = useMemo(() => {
    return candidati.filter(c => c.prezenta === 'Prezent');
  }, [candidati]);

  return (
    <div className="space-y-6">
      <div className="bg-lime-950/20 border border-lime-800/40 p-6 rounded-2xl">
        <h3 className="text-sm font-extrabold text-lime-300 uppercase tracking-wider mb-1 flex items-center gap-2">
          <Table className="w-5 h-5 text-lime-400" /> Borderou Electronic pe Itemi Subiect
        </h3>
        <p className="text-xs text-lime-200/60">
          Definiți structura pe itemi a fiecărui examen. Profesorii evaluatori vor introduce puncte per exercițiu, iar nota finală este calculată automat.
        </p>
      </div>

      {/* Grid for definition & stats */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Definition Column */}
        <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-4">
          <h4 className="text-xs font-bold text-white uppercase tracking-wider border-b border-slate-800 pb-2 flex items-center gap-1.5">
            <Save className="w-4.5 h-4.5 text-lime-400" /> Definire Structură Itemi per Disciplină
          </h4>
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Disciplina</label>
              <select
                value={selectedDisc}
                onChange={(e) => setSelectedDisc(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-lime-500"
              >
                <option value="">— Selectează disciplina —</option>
                {discipline.map((d, i) => (
                  <option key={i} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2 max-h-[250px] overflow-y-auto custom-scrollbar pr-1">
              {localItems.length > 0 ? (
                localItems.map((it, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <input
                      type="text"
                      value={it.name}
                      onChange={(e) => handleUpdateItem(i, 'name', e.target.value)}
                      disabled={readOnly}
                      placeholder="Subiect / Item (ex: Subiect I)"
                      className="flex-1 bg-slate-950 border border-slate-700 p-2 rounded-lg text-xs text-white outline-none focus:border-lime-500 disabled:opacity-50"
                    />
                    <input
                      type="number"
                      value={it.maxPoints}
                      onChange={(e) => handleUpdateItem(i, 'maxPoints', e.target.value)}
                      disabled={readOnly}
                      min="1"
                      max="100"
                      placeholder="Max pct"
                      className="w-20 bg-slate-950 border border-slate-700 p-2 rounded-lg text-xs text-white outline-none focus:border-lime-500 text-center disabled:opacity-50"
                    />
                    {!readOnly && (
                      <button
                        onClick={() => handleRemoveItem(i)}
                        className="text-rose-400 hover:text-rose-300 px-1.5 py-1 transition shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500 italic text-center py-4">Niciun item definit. Apăsați Adaugă Item.</p>
              )}
            </div>

            {localItems.length > 0 && (
              <div className="text-[10px] font-bold text-lime-400 border-t border-slate-800 pt-2 flex justify-between items-center">
                <span>PUNCTAJ MAXIM TOTAL:</span>
                <span className="font-mono text-xs">{localTotalMax}p</span>
              </div>
            )}

            {!readOnly ? (
              <div className="flex gap-2 pt-2">
                <button
                  onClick={handleAddItem}
                  className="flex-1 border border-lime-800/40 hover:border-lime-500 text-lime-400 hover:bg-lime-950/20 rounded-xl text-xs font-bold py-2 transition flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Adaugă Item/Subiect
                </button>
                <button
                  onClick={handleSaveItems}
                  className="flex-1 bg-lime-600 hover:bg-lime-500 text-white font-bold py-2 rounded-xl text-xs transition flex items-center justify-center gap-1"
                >
                  <Save className="w-3.5 h-3.5" /> Salvează Structura
                </button>
              </div>
            ) : (
              <div className="bg-slate-900 border border-slate-800/60 p-2.5 rounded-xl text-center text-slate-400 text-xs font-bold flex items-center justify-center gap-2 mt-2">
                <ShieldAlert className="w-4 h-4 text-amber-500" /> Sesiune Arhivată (Lectură)
              </div>
            )}
          </div>
        </div>

        {/* Stats Column */}
        <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-4">
          <h4 className="text-xs font-bold text-white uppercase tracking-wider border-b border-slate-800 pb-2 flex items-center gap-1.5">
            <ChartBar className="w-4.5 h-4.5 text-lime-400" /> Analiză Statistici pe Itemi
          </h4>
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Selectează Disciplina</label>
              <select
                value={selectedStatsDisc}
                onChange={(e) => setSelectedStatsDisc(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-lime-500"
              >
                <option value="">— Selectează —</option>
                {discipline.map((d, i) => (
                  <option key={i} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="space-y-3 max-h-[250px] overflow-y-auto custom-scrollbar pr-1">
              {statsList.length > 0 ? (
                statsList.map((stat, i) => {
                  const barColor = stat.pct >= 70 ? 'bg-emerald-500' : stat.pct >= 50 ? 'bg-amber-500' : 'bg-rose-500';
                  const labelColor = stat.pct >= 70 ? 'text-emerald-400' : stat.pct >= 50 ? 'text-amber-400' : 'text-rose-400';

                  return (
                    <div key={i} className="bg-slate-900 rounded-xl p-3 space-y-2 border border-slate-850">
                      <div className="flex justify-between items-center text-xs">
                        <p className="font-bold text-slate-300">{stat.item.name}</p>
                        <span className="text-[10px] text-slate-500 font-mono">max {stat.item.maxPoints}p | n={stat.totalGraded}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                          <div className={`${barColor} h-1.5 rounded-full`} style={{ width: `${stat.pct}%` }} />
                        </div>
                        <span className={`text-xs font-mono font-bold ${labelColor} shrink-0`}>
                          {stat.avg.toFixed(1)}p ({stat.pct}%)
                        </span>
                      </div>
                      {stat.totalGraded > 0 && stat.belowHalfPct > 50 && (
                        <p className="text-[10px] text-rose-400 font-bold flex items-center gap-1 leading-tight">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          {stat.belowHalfPct}% din elevi au luat sub jumătate din punctaj. Item critic!
                        </p>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-slate-500 italic text-center py-8">Selectați o disciplină cu itemi definiți pentru a vedea analiza.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Matrix Grading Table */}
      <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 bg-slate-900 border-b border-slate-800 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="flex items-center gap-3">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Notare pe Itemi — Toți Candidații</h4>
            {selectedEvalDisc && (
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1 text-[9px] font-bold tracking-wider text-lime-400 bg-lime-950/40 border border-lime-900/30 px-2 py-0.5 rounded-full uppercase">
                  <span className={`w-1.5 h-1.5 rounded-full bg-lime-500 ${autoSaveStatus === 'saving' ? 'animate-ping' : 'animate-pulse'}`} />
                  Auto-Save
                </span>
                {lastAutoSaveTime && (
                  <span className="text-[9px] text-slate-500 font-mono">
                    ({lastAutoSaveTime})
                  </span>
                )}
              </div>
            )}
          </div>
          <select
            value={selectedEvalDisc}
            onChange={(e) => setSelectedEvalDisc(e.target.value)}
            className="bg-slate-950 border border-slate-700 text-xs text-white rounded-lg px-3 py-1.5 outline-none focus:border-lime-500"
          >
            <option value="">Selectează disciplina...</option>
            {discipline.map((d, i) => (
              <option key={i} value={d}>{d}</option>
            ))}
          </select>
        </div>

        {/* Restore Backup Alert Banner */}
        {backupAvailable && (
          <div className="p-4 bg-amber-950/20 border-b border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-pulse">
            <div className="flex gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-white">Draft auto-salvat găsit pentru {selectedEvalDisc}!</p>
                <p className="text-[10px] text-amber-400">
                  Există modificări mai noi din {backupAvailable.timestamp} stocate în IndexedDB care diferă de registrul curent.
                </p>
              </div>
            </div>
            <div className="flex gap-2 text-[11px] font-bold shrink-0">
              <button
                onClick={handleRestoreBackup}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-1.5 rounded-lg transition cursor-pointer"
              >
                Restaurează Draft
              </button>
              <button
                onClick={handleDismissBackup}
                className="px-3 py-1.5 border border-slate-700 hover:border-slate-500 text-slate-300 rounded-lg transition cursor-pointer"
              >
                Ignoră
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-950/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <th className="p-3 sticky left-0 bg-slate-950 z-10">Cod Anonim</th>
                {evalItems.map((it, i) => (
                  <th key={i} className="p-3 text-center whitespace-nowrap">
                    {it.name} <br />
                    <span className="text-lime-400 font-mono">(max {it.maxPoints}p)</span>
                  </th>
                ))}
                <th className="p-3 text-center text-amber-400">Total Pct</th>
                <th className="p-3 text-center text-emerald-400">Notă (1-10)</th>
              </tr>
            </thead>
            <tbody className="text-xs divide-y divide-slate-800/50">
              {selectedEvalDisc && evalItems.length > 0 ? (
                presentCandidati.length > 0 ? (
                  presentCandidati.map((c) => {
                    const studentGrades = c.noteItemi?.[selectedEvalDisc] || {};
                    const unified = computeUnifiedGrade(selectedEvalDisc, disciplineItems, studentGrades);
                    const totalPts = unified.totalPts;
                    const finalNota = unified.grade;

                    return (
                      <tr key={c.id} className="hover:bg-slate-900/40 border-b border-slate-800/40">
                        <td className="p-3 sticky left-0 bg-slate-950 font-mono text-xs text-blue-400 font-bold border-r border-slate-850">
                          {c.codAnonim}
                        </td>
                        {evalItems.map((it, i) => {
                          const val = studentGrades[i] ?? '';
                          return (
                            <td key={i} className="p-2 text-center">
                              <input
                                type="number"
                                min="0"
                                max={it.maxPoints}
                                value={val}
                                onChange={(e) => onSaveItemGrade(c.id, selectedEvalDisc, i, e.target.value, evalTotalMax)}
                                disabled={readOnly}
                                className="w-14 bg-slate-900 border border-slate-700 rounded-lg py-1 px-1.5 text-xs text-center font-mono text-white outline-none focus:border-lime-400 disabled:opacity-50"
                              />
                            </td>
                          );
                        })}
                        <td className="p-2 text-center font-mono font-bold text-xs text-amber-400">
                          {totalPts}/{evalTotalMax}
                        </td>
                        <td className={`p-2 text-center font-mono font-black text-sm ${
                          finalNota !== '—' && parseFloat(finalNota) >= 5 ? 'text-emerald-400' : finalNota !== '—' ? 'text-rose-400' : 'text-slate-500'
                        }`}>
                          {finalNota}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={evalItems.length + 3} className="p-8 text-center text-slate-500">
                      Niciun candidat prezent pentru notare.
                    </td>
                  </tr>
                )
              ) : (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-500">
                    Selectați o disciplină cu itemi definiți pentru a afișa tabelul de notare.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
