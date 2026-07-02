import React, { useState, useMemo } from 'react';
import { Candidat, Sala } from '../types';
import { Award, UserCheck, ShieldAlert, FileText, CheckCircle, Upload } from 'lucide-react';
import { dbService, syncService } from '../db';

interface EvaluareProps {
  candidati: Candidat[];
  sali: Sala[];
  discipline: string[];
  onUpdateNote: (id: string, examName: string, value: string) => void;
  onUpdatePrezenta: (id: string, prezenta: Candidat['prezenta']) => void;
  onOpenDocumentModal: (id: string, examName: string, name: string) => void;
  readOnly?: boolean;
}

export default function Evaluare({
  candidati,
  sali,
  discipline,
  onUpdateNote,
  onUpdatePrezenta,
  onOpenDocumentModal,
  readOnly = false
}: EvaluareProps) {
  const [selectedDisc, setSelectedDisc] = useState(discipline[0] || '');
  const [selectedStatus, setSelectedStatus] = useState('all');

  // Auto-Save and Recovery States
  const [lastAutoSaveTime, setLastAutoSaveTime] = useState<string>('');
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [backupAvailable, setBackupAvailable] = useState<{
    discipline: string;
    grades: Record<string, number | null>;
    timestamp: string;
  } | null>(null);

  // Sync state if initial discipline list was empty but now populated
  React.useEffect(() => {
    if (!selectedDisc && discipline.length > 0) {
      setSelectedDisc(discipline[0]);
    }
  }, [discipline, selectedDisc]);

  // Check for auto-saved backup for the selected discipline in direct grading
  React.useEffect(() => {
    const checkBackup = async () => {
      if (!selectedDisc || candidati.length === 0) {
        setBackupAvailable(null);
        return;
      }
      try {
        const backup = await dbService.getSetting<{
          discipline: string;
          grades: Record<string, number | null>;
          timestamp: string;
        } | null>(`autosave_direct_${selectedDisc}`, null);

        if (backup && backup.discipline === selectedDisc) {
          // Compare backup grades with current candidates' grades
          let hasDifference = false;
          const presentCands = candidati.filter(c => c.prezenta === 'Prezent');
          
          for (const c of presentCands) {
            const currentGrade = c.note?.[selectedDisc] ?? null;
            const backupGrade = backup.grades[c.id] ?? null;

            if (currentGrade !== backupGrade) {
              hasDifference = true;
              break;
            }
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
  }, [selectedDisc, candidati]);

  // 10-Second Auto-Save Interval for direct grading
  React.useEffect(() => {
    if (!selectedDisc) return;

    const interval = setInterval(async () => {
      const presentCands = candidati.filter(c => c.prezenta === 'Prezent');
      const gradesToSave: Record<string, number | null> = {};

      presentCands.forEach(c => {
        const gradeVal = c.note?.[selectedDisc];
        if (gradeVal !== undefined && gradeVal !== null) {
          gradesToSave[c.id] = gradeVal;
        }
      });

      const timestamp = new Date().toLocaleTimeString('ro-RO');

      await dbService.setSetting(`autosave_direct_${selectedDisc}`, {
        discipline: selectedDisc,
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
  }, [selectedDisc, candidati]);

  const handleRestoreBackup = async () => {
    if (!backupAvailable || !selectedDisc) return;

    try {
      const presentCands = candidati.filter(c => c.prezenta === 'Prezent');
      
      for (const c of presentCands) {
        const restoredGrade = backupAvailable.grades[c.id];
        const updatedNote = { ...(c.note || {}) };
        
        if (restoredGrade === undefined || restoredGrade === null) {
          delete updatedNote[selectedDisc];
        } else {
          updatedNote[selectedDisc] = restoredGrade;
        }

        const updatedCand = {
          ...c,
          note: updatedNote
        };

        await dbService.put('candidati', updatedCand);
      }

      syncService.broadcast('data_change', 'candidati');
      setBackupAvailable(null);
      setAutoSaveStatus('saved');
      alert(`✅ Progresul auto-salvat pentru "${selectedDisc}" a fost restaurat cu succes!`);
      await dbService.logAudit('NOTARE', 'Admin', `S-a restaurat progresul auto-salvat în catalogul de notare pentru disciplina ${selectedDisc}`);
    } catch (e) {
      console.error(e);
    }
  };

  const handleDismissBackup = async () => {
    if (!selectedDisc) return;
    await dbService.setSetting(`autosave_direct_${selectedDisc}`, null);
    setBackupAvailable(null);
  };

  const filteredCandidati = useMemo(() => {
    return candidati.filter(c => {
      const matchStatus = selectedStatus === 'all' || c.prezenta === selectedStatus;
      return matchStatus;
    });
  }, [candidati, selectedStatus]);

  const handleGradeChange = (id: string, value: string) => {
    onUpdateNote(id, selectedDisc, value);
  };

  return (
    <div className="space-y-6">
      {/* Filtering Header */}
      <div className="bg-slate-950/40 border border-slate-800/80 p-5 rounded-2xl flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="w-full sm:w-1/2">
          <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Alege Disciplina pentru Evaluare</label>
          <select
            value={selectedDisc}
            onChange={(e) => setSelectedDisc(e.target.value)}
            className="bg-slate-950 border border-slate-700 p-2.5 rounded-xl text-sm font-bold text-white outline-none focus:border-blue-500 w-full"
          >
            {discipline.length > 0 ? (
              discipline.map((d, i) => (
                <option key={i} value={d}>{d}</option>
              ))
            ) : (
              <option value="">Adăugați Discipline Întâi!</option>
            )}
          </select>
        </div>
        <div className="w-full sm:w-1/3">
          <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Filtru Stare Elev</label>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="bg-slate-950 border border-slate-700 p-2.5 rounded-xl text-sm font-bold text-white outline-none focus:border-blue-500 w-full"
          >
            <option value="all">Toate Stările</option>
            <option value="Prezent">Prezent</option>
            <option value="Absent">Absent</option>
            <option value="Eliminat">Eliminat</option>
          </select>
        </div>
      </div>

      {/* Catalog Table */}
      <div className="bg-slate-950/40 rounded-2xl shadow-xl overflow-hidden border border-slate-800/80">
        <div className="p-4 bg-slate-900 border-b border-slate-800 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="flex items-center gap-3">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Catalog Centralizat</h4>
            {selectedDisc && (
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1 text-[9px] font-bold tracking-wider text-blue-400 bg-blue-950/40 border border-blue-900/30 px-2 py-0.5 rounded-full uppercase">
                  <span className={`w-1.5 h-1.5 rounded-full bg-blue-500 ${autoSaveStatus === 'saving' ? 'animate-ping' : 'animate-pulse'}`} />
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
        </div>

        {/* Restore Backup Alert Banner */}
        {backupAvailable && (
          <div className="p-4 bg-amber-950/20 border-b border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-pulse">
            <div className="flex gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-white">Draft auto-salvat găsit pentru {selectedDisc}!</p>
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
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                <th className="p-4">Candidat</th>
                <th className="p-4">Sală Alocată</th>
                <th className="p-4 w-40">Stare Prezență</th>
                <th className="p-4 text-center">Lucrare Digitală</th>
                <th className="p-4 w-40 text-center">Notă Disciplină Curentă</th>
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-800/50">
              {filteredCandidati.length > 0 ? (
                filteredCandidati.map((c) => {
                  const hasLucrare = c.lucrari && c.lucrari[selectedDisc];
                  const gradeVal = c.note && c.note[selectedDisc] !== undefined ? c.note[selectedDisc] : '';

                  return (
                    <tr key={c.id} className="hover:bg-slate-800/20 border-b border-slate-800/40 text-slate-300">
                      <td className="p-4">
                        <p className="font-bold text-slate-200 text-sm">{c.nume}</p>
                        <p className="text-[10px] font-mono text-slate-500 mt-0.5">{c.codAnonim}</p>
                      </td>
                      <td className="p-4 text-xs font-semibold text-slate-400">{c.sala}</td>
                      <td className="p-4">
                        <select
                          value={c.prezenta}
                          onChange={(e) => onUpdatePrezenta(c.id, e.target.value as Candidat['prezenta'])}
                          className="bg-slate-950 border border-slate-700 rounded-lg p-1.5 text-xs text-white outline-none focus:border-blue-500"
                        >
                          <option value="Prezent">Prezent</option>
                          <option value="Absent">Absent</option>
                          <option value="Eliminat">Eliminat</option>
                        </select>
                      </td>
                      <td className="p-4 text-center">
                        {c.prezenta === 'Prezent' && selectedDisc ? (
                          <button
                            onClick={() => onOpenDocumentModal(c.id, selectedDisc, c.nume)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition inline-flex items-center gap-1.5 ${
                              hasLucrare
                                ? 'bg-indigo-950/60 text-indigo-300 border-indigo-800/50 hover:bg-indigo-900/60'
                                : 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800'
                            }`}
                          >
                            {hasLucrare ? (
                              <>
                                <CheckCircle className="w-3.5 h-3.5 text-indigo-400" /> Lucrare Încărcată
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" /> Adaugă Scanare
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-600 italic">N/A</span>
                        )}
                      </td>
                      <td className="p-4 text-center">
                        {c.prezenta === 'Prezent' && selectedDisc ? (
                          <input
                            type="number"
                            step="0.01"
                            min="1"
                            max="10"
                            value={gradeVal}
                            onChange={(e) => onUpdateNote(c.id, selectedDisc, e.target.value)}
                            placeholder="--"
                            className="w-20 bg-slate-950 border border-slate-700 rounded-lg p-1.5 text-center text-sm font-bold text-white outline-none focus:border-blue-500 font-mono"
                          />
                        ) : (
                          <span className="text-xs text-slate-600 font-mono">--</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-xs text-slate-500 italic">
                    Niciun candidat înscris.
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
