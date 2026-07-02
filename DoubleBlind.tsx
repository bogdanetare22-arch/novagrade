import React, { useState, useMemo } from 'react';
import { Candidat, Profesor, DoubleBlindRole } from '../types';
import { Users, Gavel, Scale, Check, Filter, RotateCw, AlertTriangle, Sparkles, Activity, ShieldAlert, RefreshCw, BarChart3, TrendingUp, HeartHandshake, UserCheck, PieChart, Info, HelpCircle } from 'lucide-react';
import { dbService, syncService } from '../db';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

interface DoubleBlindProps {
  candidati: Candidat[];
  discipline: string[];
  profesori: Profesor[];
  doubleBlindRoles: Record<string, DoubleBlindRole>;
  onSaveDoubleBlindRole: (disc: string, role: 'c1' | 'c2' | 'arbitru', value: string) => void;
  onSaveDoubleBlindGrade: (id: string, disc: string, role: 'c1' | 'c2', val: string) => void;
  onSaveArbitruGrade: (id: string, disc: string, valC3: number, valC4: number) => void;
  onApplyDoubleBlindFinal: (id: string, disc: string) => void;
  readOnly?: boolean;
}

export default function DoubleBlind({
  candidati,
  discipline,
  profesori,
  doubleBlindRoles,
  onSaveDoubleBlindRole,
  onSaveDoubleBlindGrade,
  onSaveArbitruGrade,
  onApplyDoubleBlindFinal,
  readOnly = false
}: DoubleBlindProps) {
  const [filterDisc, setFilterDisc] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isBalancing, setIsBalancing] = useState(false);
  const [balanceSuccess, setBalanceSuccess] = useState<string | null>(null);

  // Arbitration modal state
  const [arbitruModal, setArbitruModal] = useState<{ id: string; disc: string; c1: number; c2: number } | null>(null);
  const [arbitruNotaC3, setArbitruNotaC3] = useState('');
  const [arbitruNotaC4, setArbitruNotaC4] = useState('');

  // Innovative dashboard states
  const [activeTab, setActiveTab] = useState<'monitorizare' | 'calibrare'>('monitorizare');
  const [calibrationSortField, setCalibrationSortField] = useState<'nume' | 'totalGraded' | 'avgBias' | 'avgAbsDev' | 'c3Assignments'>('totalGraded');
  const [calibrationSortDirection, setCalibrationSortDirection] = useState<'asc' | 'desc'>('desc');

  const evaluatori = useMemo(() => profesori.filter(p => p.tip === 'evaluator'), [profesori]);

  // Innovative Evaluator Calibration & Grading Analytics data computation
  const calibrationData = useMemo(() => {
    const teacherStats: Record<string, {
      username: string;
      nume: string;
      totalGraded: number;
      totalC1: number;
      totalC2: number;
      totalC3: number;
      totalC4: number;
      deviations: number[]; // (myGrade - otherGrade)
      absDeviations: number[]; // abs(myGrade - otherGrade)
      c3Assignments: number; // how many times this teacher's grading triggered a C3
      c4Assignments: number; // how many times this teacher's grading triggered a C4
    }> = {};

    // Seed with all evaluatori
    evaluatori.forEach(ev => {
      teacherStats[ev.username] = {
        username: ev.username,
        nume: ev.nume,
        totalGraded: 0,
        totalC1: 0,
        totalC2: 0,
        totalC3: 0,
        totalC4: 0,
        deviations: [],
        absDeviations: [],
        c3Assignments: 0,
        c4Assignments: 0
      };
    });

    candidati.forEach(c => {
      if (c.prezenta !== 'Prezent') return;
      discipline.forEach(disc => {
        const bd = c.noteBlind?.[disc];
        if (!bd) return;

        const c1Val = bd.c1;
        const c2Val = bd.c2;
        const c1Name = bd.c1Corector;
        const c2Name = bd.c2Corector;

        if (c1Val !== null && c1Val !== undefined && c1Name) {
          if (!teacherStats[c1Name]) {
            teacherStats[c1Name] = { username: c1Name, nume: c1Name, totalGraded: 0, totalC1: 0, totalC2: 0, totalC3: 0, totalC4: 0, deviations: [], absDeviations: [], c3Assignments: 0, c4Assignments: 0 };
          }
          teacherStats[c1Name].totalC1++;
          teacherStats[c1Name].totalGraded++;
        }

        if (c2Val !== null && c2Val !== undefined && c2Name) {
          if (!teacherStats[c2Name]) {
            teacherStats[c2Name] = { username: c2Name, nume: c2Name, totalGraded: 0, totalC1: 0, totalC2: 0, totalC3: 0, totalC4: 0, deviations: [], absDeviations: [], c3Assignments: 0, c4Assignments: 0 };
          }
          teacherStats[c2Name].totalC2++;
          teacherStats[c2Name].totalGraded++;
        }

        if (bd.c3 !== null && bd.c3 !== undefined && bd.c3Corector) {
          if (!teacherStats[bd.c3Corector]) {
            teacherStats[bd.c3Corector] = { username: bd.c3Corector, nume: bd.c3Corector, totalGraded: 0, totalC1: 0, totalC2: 0, totalC3: 0, totalC4: 0, deviations: [], absDeviations: [], c3Assignments: 0, c4Assignments: 0 };
          }
          teacherStats[bd.c3Corector].totalC3++;
          teacherStats[bd.c3Corector].totalGraded++;
        }

        if (bd.c4 !== null && bd.c4 !== undefined && bd.c4Corector) {
          if (!teacherStats[bd.c4Corector]) {
            teacherStats[bd.c4Corector] = { username: bd.c4Corector, nume: bd.c4Corector, totalGraded: 0, totalC1: 0, totalC2: 0, totalC3: 0, totalC4: 0, deviations: [], absDeviations: [], c3Assignments: 0, c4Assignments: 0 };
          }
          teacherStats[bd.c4Corector].totalC4++;
          teacherStats[bd.c4Corector].totalGraded++;
        }

        // If both C1 and C2 graded, analyze the deviation
        if (c1Val !== null && c1Val !== undefined && c2Val !== null && c2Val !== undefined && c1Name && c2Name) {
          const diff = c1Val - c2Val; // C1 is higher by `diff`
          
          teacherStats[c1Name].deviations.push(diff);
          teacherStats[c1Name].absDeviations.push(Math.abs(diff));
          
          teacherStats[c2Name].deviations.push(-diff);
          teacherStats[c2Name].absDeviations.push(Math.abs(diff));

          if (Math.abs(diff) > 1.00) {
            teacherStats[c1Name].c3Assignments++;
            teacherStats[c2Name].c3Assignments++;
            teacherStats[c1Name].c4Assignments++;
            teacherStats[c2Name].c4Assignments++;
          }
        }
      });
    });

    const parsedStats = Object.values(teacherStats).map(stat => {
      const avgBias = stat.deviations.length > 0 
        ? stat.deviations.reduce((sum, v) => sum + v, 0) / stat.deviations.length 
        : 0;
      const avgAbsDev = stat.absDeviations.length > 0
        ? stat.absDeviations.reduce((sum, v) => sum + v, 0) / stat.absDeviations.length
        : 0;

      let alignmentStatus: 'calibrated' | 'lenient' | 'harsh' | 'none' = 'none';
      if (stat.deviations.length > 0) {
        if (avgBias > 0.40) alignmentStatus = 'lenient';
        else if (avgBias < -0.40) alignmentStatus = 'harsh';
        else alignmentStatus = 'calibrated';
      }

      return {
        ...stat,
        avgBias,
        avgAbsDev,
        alignmentStatus
      };
    });

    // Calculate grade distribution intervals for Recharts
    const gradeDistribution = [
      { name: '1.0 - 2.9p', count: 0 },
      { name: '3.0 - 4.9p', count: 0 },
      { name: '5.0 - 6.9p', count: 0 },
      { name: '7.0 - 8.9p', count: 0 },
      { name: '9.0 - 10.0p', count: 0 },
    ];

    let totalFinalGraded = 0;
    let totalC3Resolved = 0;
    let totalDoubleGraded = 0;

    candidati.forEach(c => {
      if (c.prezenta !== 'Prezent') return;
      discipline.forEach(disc => {
        const bd = c.noteBlind?.[disc];
        if (!bd) return;

        if (bd.c1 !== null && bd.c1 !== undefined && bd.c2 !== null && bd.c2 !== undefined) {
          totalDoubleGraded++;
        }

        if (bd.final !== null && bd.final !== undefined) {
          totalFinalGraded++;
          const grade = bd.final;
          if (grade >= 1 && grade < 3) gradeDistribution[0].count++;
          else if (grade >= 3 && grade < 5) gradeDistribution[1].count++;
          else if (grade >= 5 && grade < 7) gradeDistribution[2].count++;
          else if (grade >= 7 && grade < 9) gradeDistribution[3].count++;
          else if (grade >= 9 && grade <= 10) gradeDistribution[4].count++;
        }

        if (bd.c3 !== null && bd.c3 !== undefined) {
          totalC3Resolved++;
        }
      });
    });

    const globalCoherence = totalDoubleGraded > 0
      ? ((totalDoubleGraded - totalC3Resolved) / totalDoubleGraded) * 100
      : 100;

    return {
      teachers: parsedStats,
      gradeDistribution,
      totalFinalGraded,
      totalDoubleGraded,
      globalCoherence,
      totalC3Resolved
    };
  }, [candidati, discipline, evaluatori]);

  const sortedTeachers = useMemo(() => {
    return [...calibrationData.teachers].sort((a, b) => {
      let valA: any = a[calibrationSortField];
      let valB: any = b[calibrationSortField];
      if (typeof valA === 'string') {
        return calibrationSortDirection === 'asc' 
          ? valA.localeCompare(valB) 
          : valB.localeCompare(valA);
      }
      return calibrationSortDirection === 'asc' ? valA - valB : valB - valA;
    });
  }, [calibrationData.teachers, calibrationSortField, calibrationSortDirection]);

  // Compute live flagged candidates that require or are predicted to require arbitration (difference > 10 points out of 100)
  const flaggedRows = useMemo(() => {
    const list: {
      c: Candidat;
      disc: string;
      c1Val: string;
      c2Val: string;
      diffPoints: number;
      diff100: number;
      details: string;
      isActive: boolean;
      status: string;
    }[] = [];

    candidati.forEach(c => {
      if (c.prezenta !== 'Prezent') return;
      discipline.forEach(disc => {
        const hasWork = c.lucrari && c.lucrari[disc];
        if (!hasWork) return;

        const bd = c.noteBlind?.[disc] || { c1: null, c2: null };
        const pred = c.predictiveArbitration?.[disc];
        
        let isFlagged = false;
        let diffPoints = 0;
        let details = '';
        let status = 'monitorizare';

        if (pred) {
          isFlagged = pred.active;
          diffPoints = pred.discrepancy || 0;
          details = pred.details || '';
          if (pred.active) {
            status = 'predictiv';
          }
        }

        // Check overall current grade differences
        if (bd.c1 !== null && bd.c1 !== undefined && bd.c2 !== null && bd.c2 !== undefined) {
          const currentDiff = Math.abs(bd.c1 - bd.c2);
          if (currentDiff > 1.0) { // > 10 points out of 100 (which is > 1.0p)
            isFlagged = true;
            if (currentDiff > diffPoints) {
              diffPoints = currentDiff;
            }
            status = 'conflict';
            details = `Diferență confirmată critică de ${currentDiff.toFixed(2)}p (> 1.00p). Necesită arbitru (C3)!`;
          } else if (currentDiff > 0.5) {
            isFlagged = true;
            if (currentDiff > diffPoints) {
              diffPoints = currentDiff;
            }
            status = 'atentionare';
            details = `Atenționare: Diferență cumulată de ${currentDiff.toFixed(2)}p (≤ 1.00p).`;
          }
        }

        if (isFlagged) {
          const diff100 = diffPoints * 10; // Convert 1-10 grade diff to 0-100 scale points
          list.push({
            c,
            disc,
            c1Val: bd.c1 !== null && bd.c1 !== undefined ? bd.c1.toFixed(2) : 'În curs',
            c2Val: bd.c2 !== null && bd.c2 !== undefined ? bd.c2.toFixed(2) : 'În curs',
            diffPoints,
            diff100,
            details,
            isActive: status === 'conflict' || status === 'predictiv' || status === 'atentionare',
            status
          });
        }
      });
    });

    return list;
  }, [candidati, discipline]);

  // Compute candidates with critical grading difference (> 1.0p)
  const criticalAlerts = useMemo(() => {
    const list: {
      c: Candidat;
      disc: string;
      c1: number;
      c2: number;
      c3: number | null;
      final: number | null;
      diff: number;
      isResolved: boolean;
    }[] = [];

    candidati.forEach(c => {
      if (c.prezenta !== 'Prezent') return;
      discipline.forEach(disc => {
        const hasWork = c.lucrari && c.lucrari[disc];
        if (!hasWork) return;

        const bd = (c.noteBlind && c.noteBlind[disc]) || { c1: null, c2: null, c3: null, final: null };
        if (bd.c1 !== null && bd.c1 !== undefined && bd.c2 !== null && bd.c2 !== undefined) {
          const diff = Math.abs(bd.c1 - bd.c2);
          if (diff > 1.00) {
            list.push({
              c,
              disc,
              c1: bd.c1,
              c2: bd.c2,
              c3: bd.c3 ?? null,
              final: bd.final ?? null,
              diff,
              isResolved: bd.final !== null && bd.final !== undefined
            });
          }
        }
      });
    });

    return list;
  }, [candidati, discipline]);

  const workloadsByDisc = useMemo(() => {
    const map: Record<string, Record<string, { c1: number; c2: number; c3: number; total: number }>> = {};
    
    discipline.forEach(disc => {
      map[disc] = {};
      const activeEvs = evaluatori.filter(e => e.disciplina === disc);
      activeEvs.forEach(e => {
        map[disc][e.username] = { c1: 0, c2: 0, c3: 0, total: 0 };
      });
      
      candidati.forEach(c => {
        if (c.prezenta !== 'Prezent') return;
        const bd = c.noteBlind?.[disc];
        if (!bd) return;
        
        if (bd.c1Corector && map[disc][bd.c1Corector]) {
          map[disc][bd.c1Corector].c1++;
          map[disc][bd.c1Corector].total++;
        }
        if (bd.c2Corector && map[disc][bd.c2Corector]) {
          map[disc][bd.c2Corector].c2++;
          map[disc][bd.c2Corector].total++;
        }
        if (bd.c3Corector && map[disc][bd.c3Corector]) {
          map[disc][bd.c3Corector].c3++;
          map[disc][bd.c3Corector].total++;
        }
      });
    });
    
    return map;
  }, [candidati, discipline, evaluatori]);

  const handleAutoBalanceWorkload = async (disc: string) => {
    setIsBalancing(true);
    setBalanceSuccess(null);
    
    try {
      const activeEvs = evaluatori.filter(e => e.disciplina === disc);
      if (activeEvs.length < 2) {
        alert(`Sunt necesari cel puțin 2 evaluatori asociați disciplinei ${disc} pentru a putea efectua corectarea double-blind.`);
        setIsBalancing(false);
        return;
      }
      
      const targetCands = candidati.filter(c => c.prezenta === 'Prezent' && c.lucrari && c.lucrari[disc]);
      if (targetCands.length === 0) {
        alert(`Nu există teze scanate/încărcate pentru disciplina ${disc} care să necesite repartizare.`);
        setIsBalancing(false);
        return;
      }
      
      // Initialize temporary workloads for greedy allocation
      const tempWorkloads = new Map<string, { c1: number; c2: number; c3: number; total: number }>();
      activeEvs.forEach(e => tempWorkloads.set(e.username, { c1: 0, c2: 0, c3: 0, total: 0 }));
      
      const updatedCands = targetCands.map(c => {
        // Sort evaluators by their current total workload ascending
        const sorted = [...activeEvs].sort((a, b) => {
          const wA = tempWorkloads.get(a.username)?.total || 0;
          const wB = tempWorkloads.get(b.username)?.total || 0;
          if (wA !== wB) return wA - wB;
          return Math.random() - 0.5; // randomize ties to create beautiful dynamic blind mix combinations!
        });
        
        const c1 = sorted[0];
        const c2 = sorted.find(e => e.username !== c1.username) || sorted[1];
        
        // Update local loads to balance next iterations
        const wl1 = tempWorkloads.get(c1.username)!;
        wl1.c1++;
        wl1.total++;
        
        const wl2 = tempWorkloads.get(c2.username)!;
        wl2.c2++;
        wl2.total++;
        
        const currentBlind = c.noteBlind?.[disc] || { c1: null, c2: null, c3: null, final: null };
        const updatedBlind = {
          ...currentBlind,
          c1Corector: c1.username,
          c2Corector: c2.username,
          c3Corector: null // C3 is strictly dynamic, selected from remaining evaluators only upon conflict (>1.0p)
        };
        
        return {
          ...c,
          noteBlind: {
            ...(c.noteBlind || {}),
            [disc]: updatedBlind
          }
        };
      });
      
      // Save all updated candidates to local IndexedDB
      for (const updatedCand of updatedCands) {
        await dbService.put('candidati', updatedCand);
      }
      
      // Broadcast updates
      syncService.broadcast('data_change', 'candidati');
      
      await dbService.logAudit('REPARTIZARE', 'Admin', `Repartizare echilibrată automată a tezelor pentru disciplina ${disc}: ${targetCands.length} lucrări distribuite egal între ${activeEvs.length} evaluatori.`);
      setBalanceSuccess(`S-au distribuit echitabil ${targetCands.length} lucrări la ${disc} între ${activeEvs.length} evaluatori.`);
      setTimeout(() => setBalanceSuccess(null), 6000);
    } catch (err) {
      console.error(err);
      alert("A apărut o eroare la salvarea repartizării.");
    } finally {
      setIsBalancing(false);
    }
  };

  const getStatus = (c: Candidat, disc: string) => {
    const bd = c.noteBlind && c.noteBlind[disc];
    if (!bd) return 'pending';
    if (bd.final !== null && bd.final !== undefined) return 'final';
    if (bd.c1 !== null && bd.c1 !== undefined && bd.c2 !== null && bd.c2 !== undefined) {
      const diff = Math.abs(bd.c1 - bd.c2);
      if (diff > 1.00) return 'conflict';
      return 'final';
    }
    if ((bd.c1 !== null && bd.c1 !== undefined) || (bd.c2 !== null && bd.c2 !== undefined)) return 'partial';
    return 'pending';
  };

  const dbRows = useMemo(() => {
    const list: { c: Candidat; disc: string; status: string; c1: number | null; c2: number | null; c3: number | null; c4: number | null; final: number | null; diff: string; diffClass: string }[] = [];

    candidati.forEach(c => {
      if (c.prezenta !== 'Prezent') return;
      discipline.forEach(disc => {
        const hasWork = c.lucrari && c.lucrari[disc];
        if (!hasWork) return; // double blind only for scanned papers

        if (filterDisc && disc !== filterDisc) return;
        if (searchQuery && !c.codAnonim.toLowerCase().includes(searchQuery.toLowerCase())) return;

        const bd = (c.noteBlind && c.noteBlind[disc]) || { c1: null, c2: null, c3: null, c4: null, final: null };
        const status = getStatus(c, disc);

        if (filterStatus && status !== filterStatus) return;

        let diff = '—';
        let diffClass = 'text-slate-500';
        if (bd.c1 !== null && bd.c1 !== undefined && bd.c2 !== null && bd.c2 !== undefined) {
          const d = Math.abs(bd.c1 - bd.c2);
          diff = d.toFixed(2);
          diffClass = d > 1.00 ? 'text-fuchsia-400 font-black animate-pulse' : d > 0.5 ? 'text-amber-400 font-bold' : 'text-emerald-400';
        }

        list.push({
          c,
          disc,
          status,
          c1: bd.c1 ?? null,
          c2: bd.c2 ?? null,
          c3: bd.c3 ?? null,
          c4: bd.c4 ?? null,
          final: bd.final ?? null,
          diff,
          diffClass
        });
      });
    });

    return list;
  }, [candidati, discipline, filterDisc, filterStatus, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    let pending = 0, partial = 0, conflict = 0, final = 0, predictiveArbitrationCount = 0;
    dbRows.forEach(row => {
      const st = row.status;
      if (st === 'pending') pending++;
      else if (st === 'partial') {
        partial++;
        if (row.c.predictiveArbitration?.[row.disc]?.active) {
          predictiveArbitrationCount++;
        }
      }
      else if (st === 'conflict') conflict++;
      else if (st === 'final') final++;
    });
    return { pending, partial, conflict, final, predictiveArbitrationCount };
  }, [dbRows]);

  const handleOpenArbitru = (id: string, disc: string, c1: number, c2: number) => {
    setArbitruModal({ id, disc, c1, c2 });
    setArbitruNotaC3('');
    setArbitruNotaC4('');
  };

  const handleSaveArbitru = () => {
    if (!arbitruModal) return;
    const scoreC3 = parseFloat(arbitruNotaC3);
    const scoreC4 = parseFloat(arbitruNotaC4);
    if (isNaN(scoreC3) || scoreC3 < 1 || scoreC3 > 10 || isNaN(scoreC4) || scoreC4 < 1 || scoreC4 > 10) {
      alert('Notele arbitrilor sunt invalide! Introduceți valori între 1 și 10.');
      return;
    }
    onSaveArbitruGrade(arbitruModal.id, arbitruModal.disc, scoreC3, scoreC4);
    setArbitruModal(null);
  };

  return (
    <div className="space-y-6">
      {/* Description header */}
      <div className="bg-fuchsia-950/30 border border-fuchsia-800/40 p-6 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-extrabold text-fuchsia-300 uppercase tracking-wider flex items-center gap-2">
            <Users className="w-5 h-5 text-fuchsia-400" /> Sistem Corectare Double-Blind
          </h3>
          <p className="text-xs text-fuchsia-200/60 mt-1">
            Corector 1 și 2 notează independent. Dacă diferența &le; 1.0p → media = nota finală. Dacă &gt; 1.0p → trimis la Arbitru (C3).
          </p>
        </div>
        <div className="flex gap-2 flex-wrap shrink-0">
          <input
            type="text"
            placeholder="Caută cod anonim..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-slate-950 border border-fuchsia-800/50 text-xs text-white rounded-xl px-3 py-2 outline-none focus:border-fuchsia-400 w-44"
          />
          <select
            value={filterDisc}
            onChange={(e) => setFilterDisc(e.target.value)}
            className="bg-slate-950 border border-fuchsia-800/50 text-xs text-white rounded-xl px-3 py-2 outline-none focus:border-fuchsia-400"
          >
            <option value="">Toate disciplinele</option>
            {discipline.map((d, i) => (
              <option key={i} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-slate-950 border border-fuchsia-800/50 text-xs text-white rounded-xl px-3 py-2 outline-none focus:border-fuchsia-400"
          >
            <option value="">Toate statusurile</option>
            <option value="pending">Așteptare</option>
            <option value="partial">Parțial corectat</option>
            <option value="conflict">Conflict → Arbitru</option>
            <option value="final">Finalizat</option>
          </select>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex border-b border-slate-800/80 gap-6 pb-0 mb-2">
        <button
          onClick={() => setActiveTab('monitorizare')}
          className={`pb-3 px-1 text-xs font-black uppercase tracking-wider transition-all relative cursor-pointer ${
            activeTab === 'monitorizare' 
              ? 'text-fuchsia-400 border-b-2 border-fuchsia-500' 
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <Activity className="w-4 h-4" /> Monitorizare & Alerte Active
          </span>
        </button>
        <button
          onClick={() => setActiveTab('calibrare')}
          className={`pb-3 px-1 text-xs font-black uppercase tracking-wider transition-all relative cursor-pointer ${
            activeTab === 'calibrare' 
              ? 'text-fuchsia-400 border-b-2 border-fuchsia-500' 
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" /> Calibrare Corectori & Analize Statice
          </span>
        </button>
      </div>

      {activeTab === 'monitorizare' ? (
        <>
          {/* Stats row */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4 text-center">
          <p className="text-[10px] font-bold text-slate-400 uppercase">Așteptare</p>
          <p className="text-2xl font-black text-slate-400 font-mono mt-1">{stats.pending}</p>
        </div>
        <div className="bg-blue-950/20 border border-blue-900/30 rounded-xl p-4 text-center">
          <p className="text-[10px] font-bold text-slate-400 uppercase">Parțial</p>
          <p className="text-2xl font-black text-blue-400 font-mono mt-1">{stats.partial}</p>
        </div>
        <div className="bg-fuchsia-950/20 border border-fuchsia-900/30 rounded-xl p-4 text-center">
          <p className="text-[10px] font-bold text-slate-400 uppercase">Conflict → Arbitru</p>
          <p className="text-2xl font-black text-fuchsia-400 font-mono mt-1 animate-pulse">{stats.conflict}</p>
        </div>
        <div className="bg-emerald-950/20 border border-emerald-900/30 rounded-xl p-4 text-center">
          <p className="text-[10px] font-bold text-slate-400 uppercase">Finalizat</p>
          <p className="text-2xl font-black text-emerald-400 font-mono mt-1">{stats.final}</p>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-rose-950/25 border border-rose-900/40 rounded-xl p-4 text-center relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-1 bg-rose-500 text-slate-950 text-[7px] font-black uppercase tracking-widest rounded-bl-lg animate-pulse">Live</div>
          <p className="text-[10px] font-bold text-rose-400 uppercase">Arbitraje Estimate</p>
          <p className="text-2xl font-black text-rose-500 font-mono mt-1">{stats.predictiveArbitrationCount}</p>
        </div>
      </div>

      {/* Panou Alerte Critice: Diferențe Corectori > 1.0p */}
      <div className="bg-slate-950/75 border-2 border-red-900/40 rounded-2xl p-5 space-y-4 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-red-500/5 rounded-full blur-2xl pointer-events-none"></div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/60 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-red-950/60 border border-red-800/40 rounded-xl text-red-400 animate-pulse shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-red-400 uppercase tracking-wider flex items-center gap-1.5">
                Alerte Discrepanțe Critice (&gt; 1.0p) <span className="text-[10px] bg-red-900 text-white font-mono px-2 py-0.5 rounded-full font-bold">{criticalAlerts.filter(a => !a.isResolved).length} active</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Lista candidaților cu note de la primii doi corectori care diferă cu mai mult de <strong className="text-red-300">1.00 punct standard</strong> (10 puncte în sistemul unitar de 100). Arbitrajul C3 este obligatoriu.
              </p>
            </div>
          </div>
        </div>

        {criticalAlerts.length > 0 ? (
          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {criticalAlerts.map((row, idx) => {
              return (
                <div 
                  key={idx} 
                  className={`border rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition hover:border-red-500/40 ${
                    row.isResolved 
                      ? 'bg-emerald-950/5 border-emerald-900/20 text-emerald-300' 
                      : 'bg-red-950/15 border-red-900/30 text-red-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-4">
                    {/* Pulsing indicator */}
                    <div className="flex items-center gap-2 shrink-0">
                      {row.isResolved ? (
                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                      ) : (
                        <span className="relative flex h-3 w-3">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]"></span>
                        </span>
                      )}
                      <span className="text-xs font-mono font-black text-blue-400 bg-blue-950/50 px-2.5 py-1 rounded border border-blue-900/40">
                        {row.c.codAnonim}
                      </span>
                    </div>

                    <div className="text-xs">
                      <span className="text-slate-400 font-medium">Disciplină: </span>
                      <span className="font-bold text-white uppercase tracking-wider">{row.disc}</span>
                    </div>

                    <div className="flex items-center gap-2 bg-slate-950/60 border border-slate-900 px-3 py-1 rounded-lg text-xs font-mono">
                      <span className="text-slate-500">C1: <strong className="text-slate-300 font-bold">{row.c1.toFixed(2)}</strong></span>
                      <span className="text-slate-800">|</span>
                      <span className="text-slate-500">C2: <strong className="text-slate-300 font-bold">{row.c2.toFixed(2)}</strong></span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-5 border-t md:border-t-0 border-slate-900/50 pt-3 md:pt-0">
                    <div className="text-left md:text-right font-mono">
                      <p className="text-[9px] text-slate-500 uppercase tracking-widest font-extrabold">Diferență</p>
                      <p className={`text-sm font-black ${row.isResolved ? 'text-emerald-400' : 'text-rose-400 animate-pulse'}`}>
                        {row.diff.toFixed(2)}p
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => {
                          setSearchQuery(row.c.codAnonim);
                          const el = document.getElementById('register-table-title');
                          if (el) el.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 hover:border-slate-700 text-[10px] font-bold py-2 px-3 rounded-lg transition text-center cursor-pointer"
                      >
                        Localizează
                      </button>
                      {row.isResolved ? (
                        <span className="inline-flex items-center gap-1 bg-emerald-900/40 border border-emerald-800/40 text-emerald-300 px-3 py-2 rounded-lg text-[10px] font-black tracking-wide">
                          <Check className="w-3.5 h-3.5 text-emerald-400" /> REZOLVAT ({row.final?.toFixed(2)})
                        </span>
                      ) : (
                        <button
                          onClick={() => handleOpenArbitru(row.c.id, row.disc, row.c1, row.c2)}
                          className="bg-red-600 hover:bg-red-500 text-white text-[10px] font-black py-2 px-3 rounded-lg transition flex items-center justify-center gap-1 shadow-lg shadow-red-950/20 cursor-pointer uppercase tracking-wider"
                        >
                          <Gavel className="w-3.5 h-3.5" /> Arbitrează C3 + C4
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-emerald-950/15 border border-emerald-900/25 rounded-xl p-5 text-center space-y-2 max-w-lg mx-auto">
            <div className="w-9 h-9 rounded-full bg-emerald-950/60 border border-emerald-800/40 text-emerald-400 flex items-center justify-center mx-auto shadow-inner">
              <Check className="w-5 h-5" />
            </div>
            <h4 className="text-xs font-bold text-emerald-300 uppercase tracking-wide">Excelent: Nicio alertă activă</h4>
            <p className="text-[11px] text-emerald-400/60 leading-relaxed">
              Toate lucrările corectate din sistem respectă pragul legal de congruență. Nicio diferență între corectori nu depășește 1.00 punct standard. Nu sunt necesare arbitraje de urgență.
            </p>
          </div>
        )}
      </div>

      {/* Monitorizare Arbitraj - Live Discrepancy Watcher Dashboard */}
      <div className="bg-slate-950/50 border-2 border-rose-900/30 rounded-2xl p-5 space-y-4 relative overflow-hidden">
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-rose-500/5 rounded-full blur-2xl pointer-events-none"></div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/60 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-rose-950/60 border border-rose-800/40 rounded-xl text-rose-400 animate-pulse shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                Dashboard: Monitorizare Arbitraj <span className="text-[10px] bg-rose-900/60 text-white font-mono px-1.5 py-0.5 rounded-md font-bold">{flaggedRows.length} alerte</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                <span className="text-rose-300 font-bold">Live Discrepancy Watcher</span> scanează automat corectările pentru a depista discrepanțe mari (&gt; 10 puncte din 100 / &ge; 1.00p standard) sau abateri predictive.
              </p>
            </div>
          </div>
        </div>

        {flaggedRows.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {flaggedRows.map((row, idx) => {
              const statusConfig = {
                conflict: {
                  bg: 'bg-fuchsia-950/40 border-fuchsia-900/40 text-fuchsia-300',
                  badge: 'bg-fuchsia-900 text-white border-fuchsia-700 animate-pulse',
                  label: 'Conflict Confirmat (C3+C4)'
                },
                predictiv: {
                  bg: 'bg-rose-950/20 border-rose-900/30 text-rose-300',
                  badge: 'bg-rose-900/60 text-rose-300 border-rose-800',
                  label: 'Arbitraj Predictiv Semnalat'
                },
                atentionare: {
                  bg: 'bg-amber-950/20 border-amber-900/30 text-amber-300',
                  badge: 'bg-amber-900/60 text-amber-300 border-amber-800',
                  label: 'Atenționare Diferență'
                }
              }[row.status as 'conflict' | 'predictiv' | 'atentionare'] || {
                bg: 'bg-slate-900/40 border-slate-800 text-slate-300',
                badge: 'bg-slate-800 text-slate-400 border-slate-700',
                label: 'Monitorizare'
              };

              return (
                <div key={idx} className={`border rounded-xl p-4 space-y-3 transition hover:scale-[1.01] ${statusConfig.bg}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-mono font-extrabold text-blue-400 bg-blue-950/40 px-2 py-0.5 rounded border border-blue-900/30">
                        {row.c.codAnonim}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
                        {row.disc}
                      </span>
                    </div>
                    <span className={`text-[8px] font-extrabold uppercase px-1.5 py-0.5 rounded border tracking-wider ${statusConfig.badge}`}>
                      {statusConfig.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-slate-950/40 p-2.5 rounded-lg border border-slate-900/60 text-center font-mono">
                    <div className="border-r border-slate-800/50">
                      <p className="text-[8px] font-extrabold text-slate-500 uppercase">Notă C1</p>
                      <p className="text-xs font-bold text-slate-200 mt-0.5">{row.c1Val}</p>
                    </div>
                    <div>
                      <p className="text-[8px] font-extrabold text-slate-500 uppercase">Notă C2</p>
                      <p className="text-xs font-bold text-slate-200 mt-0.5">{row.c2Val}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center text-[10px]">
                      <span className="text-slate-400">Diferență Calculată:</span>
                      <span className="font-mono font-black text-white">
                        {row.diffPoints.toFixed(2)}p <span className="text-rose-400">({row.diff100.toFixed(1)}p / 100)</span>
                      </span>
                    </div>
                    {/* Visual bar progress representing difference out of maximum 10 points grade (equivalent 100) */}
                    <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden">
                      <div 
                        style={{ width: `${Math.min((row.diffPoints / 3) * 100, 100)}%` }} 
                        className={`h-full rounded-full ${row.status === 'conflict' ? 'bg-fuchsia-500 animate-pulse' : row.status === 'predictiv' ? 'bg-rose-500' : 'bg-amber-500'}`}
                      />
                    </div>
                    {row.details && (
                      <p className="text-[9px] text-slate-400 italic bg-slate-950/20 p-1.5 rounded border border-white/5 leading-relaxed">
                        {row.details}
                      </p>
                    )}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => {
                        setSearchQuery(row.c.codAnonim);
                        // Smooth scroll to register table
                        const el = document.getElementById('register-table-title');
                        if (el) el.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="flex-1 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-850 hover:border-slate-700 text-[10px] font-bold py-1.5 px-2 rounded-lg transition text-center cursor-pointer"
                    >
                      Examinează în Registru
                    </button>
                    {row.status === 'conflict' && (
                      <button
                        onClick={() => handleOpenArbitru(row.c.id, row.disc, row.c1Val !== 'În curs' ? parseFloat(row.c1Val) : 0, row.c2Val !== 'În curs' ? parseFloat(row.c2Val) : 0)}
                        className="bg-fuchsia-700 hover:bg-fuchsia-600 text-white text-[10px] font-bold py-1.5 px-2 rounded-lg transition flex items-center justify-center gap-1 shadow-lg cursor-pointer"
                      >
                        <Gavel className="w-3.5 h-3.5" /> Arbitrează C3 + C4
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-emerald-950/15 border border-emerald-900/30 rounded-xl p-6 text-center space-y-2 max-w-xl mx-auto">
            <div className="w-10 h-10 rounded-full bg-emerald-950/60 border border-emerald-800/40 text-emerald-400 flex items-center justify-center mx-auto shadow-inner">
              <Check className="w-5 h-5" />
            </div>
            <h4 className="text-xs font-bold text-emerald-300 uppercase">Congruență deplină a corectării</h4>
            <p className="text-[11px] text-emerald-400/60">
              Live Discrepancy Watcher nu a raportat abateri. Toate tezele evaluate au o diferență a notelor &lt; 10 puncte din 100 (&lt; 1.00p standard). Nu este necesară intervenția de arbitraj.
            </p>
          </div>
        )}
      </div>

      {/* Evaluator Roles Configuration & Auto-Balancing */}
      <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-3">
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-teal-400" /> Configurare Roluri & Algoritm Auto-Echilibrare
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Configurați repartizarea clasică per disciplină sau lăsați algoritmul Greedy să împartă lucrările egal, evitând supraîncărcarea.
            </p>
          </div>
          
          {filterDisc && (
            <button
              onClick={() => handleAutoBalanceWorkload(filterDisc)}
              disabled={isBalancing}
              className="bg-teal-950/60 hover:bg-teal-900 text-teal-300 border border-teal-800/60 disabled:opacity-50 font-bold px-4 py-2 rounded-xl text-xs transition flex items-center gap-2 cursor-pointer shadow-lg"
            >
              {isBalancing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Se distribuie...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-teal-400 animate-pulse" /> Auto-Echilibrează {filterDisc}
                </>
              )}
            </button>
          )}
        </div>

        {balanceSuccess && (
          <div className="bg-emerald-950/30 border border-emerald-800/40 p-4 rounded-xl flex items-center gap-3 animate-fadeIn">
            <Sparkles className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="text-xs text-emerald-300">
              <span className="font-extrabold text-white">REPARTIZARE REUȘITĂ:</span> {balanceSuccess} Evaluatorii își pot accesa portalele pentru a corecta tezele desemnate criptografic.
            </div>
          </div>
        )}

        <div className="space-y-3">
          {discipline.length > 0 ? (
            discipline.map((disc, dIdx) => {
              const roles = doubleBlindRoles[disc] || { c1: '', c2: '', arbitru: '' };
              const currentWorkloads = workloadsByDisc[disc] || {};
              const activeEvsCount = evaluatori.filter(e => e.disciplina === disc).length;
              
              return (
                <div key={dIdx} className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-900/50 border border-slate-800/80 rounded-xl p-4 hover:border-slate-700/60 transition">
                  <div className="space-y-1">
                    <span className="text-xs font-extrabold text-white bg-slate-800/80 px-2.5 py-1 rounded-lg border border-slate-700/40 font-mono inline-block">
                      {disc}
                    </span>
                    <div className="text-[10px] text-slate-500 font-bold flex items-center gap-1">
                      <Activity className="w-3 h-3 text-slate-500" /> {activeEvsCount} evaluatori înregistrați
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 flex-1 max-w-2xl justify-end">
                    <div className="space-y-0.5">
                      <label className="text-[9px] font-bold text-blue-400 uppercase block">Corector 1 Implicit</label>
                      <select
                        value={roles.c1}
                        onChange={(e) => onSaveDoubleBlindRole(disc, 'c1', e.target.value)}
                        disabled={readOnly}
                        className="bg-slate-950 border border-blue-800/30 text-xs text-white rounded-lg px-2.5 py-1.5 outline-none focus:border-blue-500 disabled:opacity-50"
                      >
                        <option value="">— Neasignat —</option>
                        {evaluatori.map((e, idx) => (
                          <option key={idx} value={e.username}>{e.nume}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-0.5">
                      <label className="text-[9px] font-bold text-indigo-400 uppercase block">Corector 2 Implicit</label>
                      <select
                        value={roles.c2}
                        onChange={(e) => onSaveDoubleBlindRole(disc, 'c2', e.target.value)}
                        disabled={readOnly}
                        className="bg-slate-950 border border-indigo-800/30 text-xs text-white rounded-lg px-2.5 py-1.5 outline-none focus:border-indigo-500 disabled:opacity-50"
                      >
                        <option value="">— Neasignat —</option>
                        {evaluatori.map((e, idx) => (
                          <option key={idx} value={e.username}>{e.nume}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-0.5">
                      <label className="text-[9px] font-bold text-fuchsia-400 uppercase block">Arbitru (C3) Implicit</label>
                      <select
                        value={roles.arbitru}
                        onChange={(e) => onSaveDoubleBlindRole(disc, 'arbitru', e.target.value)}
                        disabled={readOnly}
                        className="bg-slate-950 border border-fuchsia-800/30 text-xs text-white rounded-lg px-2.5 py-1.5 outline-none focus:border-fuchsia-500 disabled:opacity-50"
                      >
                        <option value="">— Neasignat —</option>
                        {evaluatori.map((e, idx) => (
                          <option key={idx} value={e.username}>{e.nume}</option>
                        ))}
                      </select>
                    </div>

                    {!readOnly && (
                      <div className="flex items-end">
                        <button
                          onClick={() => handleAutoBalanceWorkload(disc)}
                          disabled={isBalancing || activeEvsCount < 2}
                          className="bg-teal-950/40 hover:bg-teal-900/60 text-teal-300 border border-teal-900/40 hover:border-teal-700 disabled:opacity-40 disabled:cursor-not-allowed font-extrabold px-3 py-1.5 rounded-lg text-[11px] transition flex items-center gap-1.5 cursor-pointer"
                          title={activeEvsCount < 2 ? "Sunt necesari minim 2 evaluatori asociați acestei discipline." : "Echilibrează automat toate tezele pe itemi din baza de date"}
                        >
                          <Sparkles className="w-3.5 h-3.5 text-teal-400 shrink-0 animate-pulse" />
                          Echilibrare Greedy
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <p className="text-xs text-slate-500 italic text-center">Nicio disciplină de examen configurată.</p>
          )}
        </div>

        {/* Real-Time Workload Balancing Analytics Dashboard */}
        <div className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800/60 pb-2">
            <h5 className="text-[11px] font-bold text-slate-300 uppercase tracking-widest flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-blue-400" /> Monitorizare Distribuție Încărcare Evaluatori
            </h5>
            <span className="text-[9px] font-bold text-slate-500 bg-slate-950 px-2 py-0.5 rounded uppercase tracking-wider font-mono">
              {filterDisc ? `Filtru activ: ${filterDisc}` : 'Toate Disciplinele'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {evaluatori.filter(e => !filterDisc || e.disciplina === filterDisc).length > 0 ? (
              evaluatori
                .filter(e => !filterDisc || e.disciplina === filterDisc)
                .map((ev, idx) => {
                  const disc = ev.disciplina || '';
                  const wl = workloadsByDisc[disc]?.[ev.username] || { c1: 0, c2: 0, c3: 0, total: 0 };
                  
                  // Calculate average workload for the discipline to show deviation
                  const discEvs = evaluatori.filter(e => e.disciplina === disc);
                  const totalDiscCands = candidati.filter(c => c.prezenta === 'Prezent' && c.lucrari && c.lucrari[disc]).length;
                  const targetLoad = discEvs.length > 0 ? (totalDiscCands * 2) / discEvs.length : 0;
                  const isBalanced = Math.abs(wl.total - targetLoad) <= 1;

                  return (
                    <div key={idx} className="bg-slate-950/40 border border-slate-800/50 p-3 rounded-lg space-y-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-xs font-bold text-slate-200">{ev.nume}</div>
                          <div className="text-[9px] font-semibold text-slate-500 font-mono">user: {ev.username} • {disc}</div>
                        </div>
                        <div className="text-right">
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${isBalanced && wl.total > 0 ? 'text-emerald-400 bg-emerald-950/40' : 'text-slate-400 bg-slate-900'}`}>
                            {wl.total} teze repartizate
                          </span>
                        </div>
                      </div>

                      {/* Stacked bar or stats breakdown */}
                      <div className="flex gap-1 text-[9px] font-mono font-bold text-slate-400">
                        <span className="bg-blue-950/40 text-blue-400 px-1.5 py-0.5 rounded border border-blue-900/30">C1: {wl.c1}</span>
                        <span className="bg-indigo-950/40 text-indigo-400 px-1.5 py-0.5 rounded border border-indigo-900/30">C2: {wl.c2}</span>
                        <span className="bg-fuchsia-950/40 text-fuchsia-400 px-1.5 py-0.5 rounded border border-fuchsia-900/30">C3: {wl.c3}</span>
                      </div>

                      {/* Visual Load Bar */}
                      <div className="space-y-1">
                        <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden flex">
                          <div style={{ width: `${wl.total > 0 && targetLoad > 0 ? Math.min((wl.c1 / (targetLoad || 1)) * 50, 50) : 0}%` }} className="bg-blue-500 h-full"></div>
                          <div style={{ width: `${wl.total > 0 && targetLoad > 0 ? Math.min((wl.c2 / (targetLoad || 1)) * 50, 50) : 0}%` }} className="bg-indigo-500 h-full"></div>
                          <div style={{ width: `${wl.total > 0 && targetLoad > 0 ? Math.min((wl.c3 / (targetLoad || 1)) * 20, 20) : 0}%` }} className="bg-fuchsia-500 h-full"></div>
                        </div>
                        <div className="flex justify-between text-[8px] text-slate-500 font-mono">
                          <span>Sarcini primite: {wl.total}</span>
                          <span>Țintă medie per corector: {targetLoad.toFixed(1)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
            ) : (
              <div className="col-span-2 text-center py-4 text-xs text-slate-500 italic">
                Niciun evaluator înregistrat pentru disciplina selectată.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main double blind register */}
      <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <h4 id="register-table-title" className="text-xs font-bold text-slate-300 uppercase tracking-wider">Registru Corectare Double-Blind</h4>
          <span className="bg-slate-800 text-xs text-slate-300 font-mono px-2 py-0.5 rounded">{dbRows.length} lucrări</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-slate-950/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <th className="p-3">Cod Anonim</th>
                <th className="p-3">Disciplina</th>
                <th className="p-3 text-center">Notă C1</th>
                <th className="p-3 text-center">Notă C2</th>
                <th className="p-3 text-center">Diferență</th>
                <th className="p-3 text-center">Note C3 / C4</th>
                <th className="p-3 text-center">Notă Finală</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-center">Acțiuni</th>
              </tr>
            </thead>
            <tbody className="text-xs divide-y divide-slate-800/50">
              {dbRows.length > 0 ? (
                dbRows.map((row, rIdx) => {
                  const statusLabel = { pending: 'Așteptare', partial: 'Parțial', conflict: 'Conflict → Arbitru', final: 'Finalizat' };
                  const statusColors = {
                    pending: 'text-slate-400 bg-slate-900 border-slate-700',
                    partial: 'text-blue-400 bg-blue-950/40 border-blue-900/40',
                    conflict: 'text-fuchsia-400 bg-fuchsia-950/40 border-fuchsia-900/40 animate-pulse',
                    final: 'text-emerald-400 bg-emerald-950/40 border-emerald-900/40'
                  };

                  return (
                    <tr key={rIdx} className="hover:bg-slate-900/50 border-b border-slate-800/40 text-slate-300">
                      <td className="p-3">
                        <div className="font-mono text-blue-400 font-bold text-xs">{row.c.codAnonim}</div>
                        {row.c.noteBlind?.[row.disc]?.c1Corector && (
                          <div className="flex flex-wrap gap-1 mt-1 text-[8px] font-mono font-bold">
                            <span className="bg-blue-950/40 text-blue-400 px-1 py-0.5 rounded border border-blue-900/30">C1: {row.c.noteBlind[row.disc].c1Corector}</span>
                            <span className="bg-indigo-950/40 text-indigo-400 px-1 py-0.5 rounded border border-indigo-900/30">C2: {row.c.noteBlind[row.disc].c2Corector}</span>
                            {row.c.noteBlind[row.disc].c3Corector && (
                              <span className="bg-fuchsia-950/40 text-fuchsia-400 px-1 py-0.5 rounded border border-fuchsia-900/30">C3: {row.c.noteBlind[row.disc].c3Corector}</span>
                            )}
                          </div>
                        )}
                        {row.status === 'partial' && row.c.predictiveArbitration?.[row.disc] && (
                          <div className="mt-1.5">
                            {row.c.predictiveArbitration[row.disc].active ? (
                              <span 
                                title={row.c.predictiveArbitration[row.disc].details}
                                className="inline-flex items-center gap-1 bg-rose-950/60 text-rose-400 border border-rose-800/40 px-1.5 py-0.5 rounded text-[8px] font-bold cursor-help animate-pulse"
                              >
                                <span className="w-1 h-1 rounded-full bg-rose-500" />
                                Arbitraj Predictiv Semnalat
                              </span>
                            ) : (
                              <span 
                                title={row.c.predictiveArbitration[row.disc].details}
                                className="inline-flex items-center gap-1 bg-slate-900 text-slate-400 border border-slate-800 px-1.5 py-0.5 rounded text-[8px] font-medium cursor-help"
                              >
                                <span className="w-1 h-1 rounded-full bg-slate-500" />
                                Monitorizare Live
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-xs text-slate-300 font-semibold">{row.disc}</td>
                      <td className="p-3 text-center">
                        <input
                          type="number"
                          min="1"
                          max="10"
                          step="0.01"
                          value={row.c1 !== null ? row.c1 : ''}
                          onChange={(e) => onSaveDoubleBlindGrade(row.c.id, row.disc, 'c1', e.target.value)}
                          placeholder="—"
                          className="w-16 bg-slate-900 border border-blue-800/50 rounded-lg py-1 px-2 text-xs text-center font-mono font-bold text-white outline-none focus:border-blue-400"
                        />
                      </td>
                      <td className="p-3 text-center">
                        <input
                          type="number"
                          min="1"
                          max="10"
                          step="0.01"
                          value={row.c2 !== null ? row.c2 : ''}
                          onChange={(e) => onSaveDoubleBlindGrade(row.c.id, row.disc, 'c2', e.target.value)}
                          placeholder="—"
                          className="w-16 bg-slate-900 border border-indigo-800/50 rounded-lg py-1 px-2 text-xs text-center font-mono font-bold text-white outline-none focus:border-indigo-400"
                        />
                      </td>
                      <td className={`p-3 text-center font-mono font-bold text-xs ${row.diffClass}`}>{row.diff}</td>
                      <td className="p-3 text-center">
                        {row.status === 'conflict' ? (
                          <button
                            onClick={() => handleOpenArbitru(row.c.id, row.disc, row.c1 || 0, row.c2 || 0)}
                            className="bg-fuchsia-700 hover:bg-fuchsia-600 text-white text-[10px] font-bold px-2 py-1 rounded-lg transition flex items-center gap-1.5 mx-auto"
                          >
                            <Gavel className="w-3.5 h-3.5" /> Arbitru
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-500 italic">
                            {row.c3 !== null ? row.c3.toFixed(2) : '—'} / {row.c4 !== null ? row.c4.toFixed(2) : '—'}
                          </span>
                        )}
                      </td>
                      <td className={`p-3 text-center font-mono font-black text-sm ${row.final !== null ? 'text-amber-300' : 'text-slate-600'}`}>
                        {row.final !== null ? row.final.toFixed(2) : '—'}
                      </td>
                      <td className="p-3 text-center">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${statusColors[row.status]}`}>
                          {statusLabel[row.status]}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        {row.status === 'final' && (
                          <button
                            onClick={() => onApplyDoubleBlindFinal(row.c.id, row.disc)}
                            className="bg-emerald-700 hover:bg-emerald-600 text-white text-[10px] font-bold px-2 py-1 rounded-lg transition flex items-center gap-0.5 mx-auto"
                          >
                            <Check className="w-3.5 h-3.5" /> Aplică
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-xs text-slate-500 italic">
                    Nicio lucrare digitalizată nu necesită corectare dublă momentan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      ) : (
        <div className="space-y-6 animate-fadeIn">
          {/* Dashboard Calibration Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-2 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-3 bg-fuchsia-500/5 text-fuchsia-400 rounded-bl-xl">
                <PieChart className="w-5 h-5" />
              </div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Rată Coerență Comisii</p>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black text-fuchsia-400 font-mono">
                  {calibrationData.globalCoherence.toFixed(1)}%
                </span>
                <span className="text-[10px] text-slate-500 font-medium">fără arbitraj</span>
              </div>
              <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                <div 
                  style={{ width: `${calibrationData.globalCoherence}%` }} 
                  className="bg-fuchsia-500 h-full rounded-full"
                />
              </div>
              <p className="text-[9px] text-slate-500 italic">
                Proporția evaluărilor unde C1 și C2 s-au încadrat în limita legală (&le; 1.00p).
              </p>
            </div>

            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-2 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-3 bg-blue-500/5 text-blue-400 rounded-bl-xl">
                <Check className="w-5 h-5" />
              </div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Teze Corectate Complet</p>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black text-blue-400 font-mono">
                  {calibrationData.totalDoubleGraded}
                </span>
                <span className="text-[10px] text-slate-500 font-medium">dublă evaluare</span>
              </div>
              <p className="text-[9px] text-slate-500">
                Din care <strong className="text-fuchsia-400 font-black font-mono">{calibrationData.totalC3Resolved} teze</strong> au necesitat intervenția comisiei C3 de arbitraj.
              </p>
            </div>

            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-2 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-3 bg-emerald-500/5 text-emerald-400 rounded-bl-xl">
                <Activity className="w-5 h-5" />
              </div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Deviație Medie Globală</p>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black text-emerald-400 font-mono">
                  {(calibrationData.teachers.reduce((sum, t) => sum + t.avgAbsDev, 0) / Math.max(calibrationData.teachers.filter(t => t.totalGraded > 0).length, 1)).toFixed(2)}p
                </span>
                <span className="text-[10px] text-slate-500 font-medium">ecart mediu</span>
              </div>
              <p className="text-[9px] text-slate-500">
                Diferența medie absolută între notele acordate de corectorii pereche.
              </p>
            </div>

            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-2 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-3 bg-amber-500/5 text-amber-400 rounded-bl-xl">
                <UserCheck className="w-5 h-5" />
              </div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Cel mai calibrat corector</p>
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-extrabold text-amber-400 truncate max-w-[170px] inline-block">
                  {calibrationData.teachers
                    .filter(t => t.totalGraded >= 2)
                    .sort((a, b) => a.avgAbsDev - b.avgAbsDev)[0]?.nume || 'N/A'}
                </span>
                <span className="text-[9px] text-slate-500 font-mono">
                  {calibrationData.teachers.filter(t => t.totalGraded >= 2).sort((a, b) => a.avgAbsDev - b.avgAbsDev)[0] 
                    ? `(${calibrationData.teachers.filter(t => t.totalGraded >= 2).sort((a, b) => a.avgAbsDev - b.avgAbsDev)[0].avgAbsDev.toFixed(2)}p)` 
                    : ''}
                </span>
              </div>
              <p className="text-[9px] text-slate-500">
                Evaluatorul cu cel mai mic ecart față de corectorii pereche (min. 2 corecturi).
              </p>
            </div>
          </div>

          {/* Interactive Visualizations Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Grade Distribution Chart */}
            <div className="bg-slate-950/50 border border-slate-800/80 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800/60 pb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-fuchsia-400" />
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">Distribuția Notelor Finale (Gausiană)</h4>
                </div>
                <span className="text-[9px] bg-slate-900 px-2 py-1 rounded text-slate-400 font-mono uppercase font-bold">Histograme examene</span>
              </div>
              
              <div className="h-[240px] w-full">
                {calibrationData.totalFinalGraded > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={calibrationData.gradeDistribution} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.3} />
                      <XAxis dataKey="name" stroke="#64748b" fontSize={10} tickLine={false} />
                      <YAxis stroke="#64748b" fontSize={10} tickLine={false} allowDecimals={false} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#090d16', borderColor: '#334155', borderRadius: '12px' }}
                        labelStyle={{ color: '#94a3b8', fontSize: '11px', fontWeight: 'bold' }}
                        itemStyle={{ color: '#d946ef', fontSize: '12px' }}
                      />
                      <Bar dataKey="count" fill="#d946ef" radius={[6, 6, 0, 0]} name="Lucrări finalizate">
                        {calibrationData.gradeDistribution.map((entry, idx) => (
                          <Cell 
                            key={`cell-${idx}`} 
                            fill={idx === 4 ? '#10b981' : idx === 3 ? '#3b82f6' : idx === 2 ? '#a855f7' : idx === 1 ? '#f59e0b' : '#ef4444'} 
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500 italic">
                    Nicio notă finală acordată momentan pentru generarea distribuției.
                  </div>
                )}
              </div>
              <p className="text-[10px] text-slate-500 leading-relaxed text-center">
                Distribuția notelor finale calculate automat sau arbitrate de comisia C3.
              </p>
            </div>

            {/* Evaluator Bias Chart */}
            <div className="bg-slate-950/50 border border-slate-800/80 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800/60 pb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">Deviația Medie (Indice de Severitate)</h4>
                </div>
                <span className="text-[9px] bg-slate-900 px-2 py-1 rounded text-slate-400 font-mono uppercase font-bold">Calibration Index</span>
              </div>

              <div className="h-[240px] w-full">
                {calibrationData.teachers.filter(t => t.totalGraded > 0).length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart 
                      data={calibrationData.teachers.filter(t => t.totalGraded > 0)} 
                      margin={{ top: 10, right: 10, left: -25, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.3} />
                      <XAxis dataKey="nume" stroke="#64748b" fontSize={9} tickLine={false} />
                      <YAxis stroke="#64748b" fontSize={9} tickLine={false} domain={[-1.5, 1.5]} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#090d16', borderColor: '#334155', borderRadius: '12px' }}
                        labelStyle={{ color: '#94a3b8', fontSize: '11px', fontWeight: 'bold' }}
                        formatter={(val: number) => [`${val > 0 ? '+' : ''}${val.toFixed(2)}p`, 'Bias Medie']}
                      />
                      <Bar dataKey="avgBias" radius={[4, 4, 4, 4]} name="Deviație medie">
                        {calibrationData.teachers.filter(t => t.totalGraded > 0).map((entry, idx) => {
                          const bias = entry.avgBias;
                          const color = bias > 0.40 ? '#f59e0b' : bias < -0.40 ? '#f43f5e' : '#10b981';
                          return <Cell key={`cell-${idx}`} fill={color} />;
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500 italic">
                    Nicio corectare dublă efectuată pentru a calcula deviațiile corectorilor.
                  </div>
                )}
              </div>
              <div className="flex justify-center gap-6 text-[10px] text-slate-400 font-medium">
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-rose-500" /> Exigent (Negativ)</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-emerald-500" /> Calibrat (&plusmn;0.4p)</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-amber-500" /> Indulgent (Pozitiv)</span>
              </div>
            </div>
          </div>

          {/* Interactive Detailed Calibration Table */}
          <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="p-4 bg-slate-900 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-fuchsia-400" /> Analiza Comportamentală și Severitatea Corectorilor
                </h4>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Click pe capul de tabel pentru sortarea indicatorilor. Comparație directă a calibrării corectorilor.
                </p>
              </div>
              <span className="bg-slate-800 text-[10px] font-mono text-slate-300 px-2.5 py-1 rounded border border-slate-700/40 uppercase tracking-wider font-bold">
                {calibrationData.teachers.length} Evaluatori activi
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[800px]">
                <thead>
                  <tr className="bg-slate-950/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                    <th 
                      onClick={() => {
                        if (calibrationSortField === 'nume') {
                          setCalibrationSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
                        } else {
                          setCalibrationSortField('nume');
                          setCalibrationSortDirection('asc');
                        }
                      }}
                      className="p-3.5 cursor-pointer hover:bg-slate-900/60 transition select-none"
                    >
                      <div className="flex items-center gap-1">
                        Evaluator {calibrationSortField === 'nume' && (calibrationSortDirection === 'asc' ? '↑' : '↓')}
                      </div>
                    </th>
                    <th 
                      onClick={() => {
                        if (calibrationSortField === 'totalGraded') {
                          setCalibrationSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
                        } else {
                          setCalibrationSortField('totalGraded');
                          setCalibrationSortDirection('desc');
                        }
                      }}
                      className="p-3.5 text-center cursor-pointer hover:bg-slate-900/60 transition select-none"
                    >
                      <div className="flex items-center justify-center gap-1">
                        Lucrări Evaluate {calibrationSortField === 'totalGraded' && (calibrationSortDirection === 'asc' ? '↑' : '↓')}
                      </div>
                    </th>
                    <th className="p-3.5 text-center">Roluri Comisii</th>
                    <th 
                      onClick={() => {
                        if (calibrationSortField === 'avgBias') {
                          setCalibrationSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
                        } else {
                          setCalibrationSortField('avgBias');
                          setCalibrationSortDirection('desc');
                        }
                      }}
                      className="p-3.5 text-center cursor-pointer hover:bg-slate-900/60 transition select-none"
                    >
                      <div className="flex items-center justify-center gap-1">
                        Deviație Medie (Bias) {calibrationSortField === 'avgBias' && (calibrationSortDirection === 'asc' ? '↑' : '↓')}
                      </div>
                    </th>
                    <th 
                      onClick={() => {
                        if (calibrationSortField === 'avgAbsDev') {
                          setCalibrationSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
                        } else {
                          setCalibrationSortField('avgAbsDev');
                          setCalibrationSortDirection('desc');
                        }
                      }}
                      className="p-3.5 text-center cursor-pointer hover:bg-slate-900/60 transition select-none"
                    >
                      <div className="flex items-center justify-center gap-1">
                        Ecart Pereche {calibrationSortField === 'avgAbsDev' && (calibrationSortDirection === 'asc' ? '↑' : '↓')}
                      </div>
                    </th>
                    <th 
                      onClick={() => {
                        if (calibrationSortField === 'c3Assignments') {
                          setCalibrationSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
                        } else {
                          setCalibrationSortField('c3Assignments');
                          setCalibrationSortDirection('desc');
                        }
                      }}
                      className="p-3.5 text-center cursor-pointer hover:bg-slate-900/60 transition select-none"
                    >
                      <div className="flex items-center justify-center gap-1">
                        Alerte C3 Generate {calibrationSortField === 'c3Assignments' && (calibrationSortDirection === 'asc' ? '↑' : '↓')}
                      </div>
                    </th>
                    <th className="p-3.5 text-center">
                      Alerte C4 Generate
                    </th>
                    <th className="p-3.5 text-center">Diagnostic Calibrare</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/60 text-xs">
                  {sortedTeachers.map((t, idx) => {
                    const hasData = t.totalGraded > 0;
                    
                    let statusBadge = (
                      <span className="bg-slate-900/60 text-slate-500 border border-slate-800 px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider animate-fadeIn">
                        Fără Date Eval
                      </span>
                    );
                    
                    if (hasData) {
                      if (t.totalGraded < 2) {
                        statusBadge = (
                          <span className="bg-slate-900/80 text-blue-400 border border-blue-900/30 px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider">
                            Date Insuficiente
                          </span>
                        );
                      } else if (t.alignmentStatus === 'calibrated') {
                        statusBadge = (
                          <span className="bg-emerald-950/40 text-emerald-400 border border-emerald-900/30 px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider">
                            Echilibrat / Calibrat
                          </span>
                        );
                      } else if (t.alignmentStatus === 'lenient') {
                        statusBadge = (
                          <span className="bg-amber-950/40 text-amber-400 border border-amber-900/30 px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider">
                            Indulgent (+{t.avgBias.toFixed(2)}p)
                          </span>
                        );
                      } else if (t.alignmentStatus === 'harsh') {
                        statusBadge = (
                          <span className="bg-red-950/40 text-rose-400 border border-red-900/30 px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider">
                            Exigent / Sever ({t.avgBias.toFixed(2)}p)
                          </span>
                        );
                      }
                    }

                    return (
                      <tr key={idx} className="hover:bg-slate-900/30 transition text-slate-300">
                        <td className="p-3.5">
                          <div>
                            <div className="font-bold text-white">{t.nume}</div>
                            <div className="text-[9px] text-slate-500 font-mono">user: {t.username}</div>
                          </div>
                        </td>
                        <td className="p-3.5 text-center font-mono font-black text-slate-200">
                          {t.totalGraded}
                        </td>
                        <td className="p-3.5 text-center text-[10px]">
                          <div className="flex justify-center items-center gap-1.5">
                            <span className="bg-blue-950/40 text-blue-400 border border-blue-900/20 px-1.5 py-0.5 rounded font-mono" title="Corector 1">C1: {t.totalC1}</span>
                            <span className="bg-indigo-950/40 text-indigo-400 border border-indigo-900/20 px-1.5 py-0.5 rounded font-mono" title="Corector 2">C2: {t.totalC2}</span>
                            <span className="bg-fuchsia-950/40 text-fuchsia-400 border border-fuchsia-900/20 px-1.5 py-0.5 rounded font-mono" title="Arbitru C3">C3: {t.totalC3}</span>
                            <span className="bg-fuchsia-950/40 text-fuchsia-400 border border-fuchsia-900/20 px-1.5 py-0.5 rounded font-mono" title="Arbitru C4">C4: {t.totalC4}</span>
                          </div>
                        </td>
                        <td className="p-3.5 text-center font-mono">
                          {hasData ? (
                            <span className={`font-black ${t.avgBias > 0.40 ? 'text-amber-400' : t.avgBias < -0.40 ? 'text-rose-400' : 'text-emerald-400'}`}>
                              {t.avgBias > 0 ? '+' : ''}{t.avgBias.toFixed(2)}p
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                        <td className="p-3.5 text-center font-mono">
                          {hasData ? (
                            <span className={`font-bold ${t.avgAbsDev > 0.80 ? 'text-rose-400 font-black animate-pulse' : 'text-slate-300'}`}>
                              {t.avgAbsDev.toFixed(2)}p
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                        <td className="p-3.5 text-center font-mono">
                          {hasData ? (
                            <span className={`px-2 py-0.5 rounded font-bold ${t.c3Assignments > 0 ? 'bg-red-950/50 text-red-400 border border-red-900/30' : 'text-slate-500'}`}>
                              {t.c3Assignments}
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                        <td className="p-3.5 text-center font-mono">
                          {hasData ? (
                            <span className={`px-2 py-0.5 rounded font-bold ${t.c4Assignments > 0 ? 'bg-red-950/50 text-red-400 border border-red-900/30' : 'text-slate-500'}`}>
                              {t.c4Assignments}
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                        <td className="p-3.5 text-center">
                          {statusBadge}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            
            <div className="bg-slate-900/60 p-4 border-t border-slate-800 flex items-center gap-2.5 text-[10px] text-slate-400">
              <Info className="w-4 h-4 text-fuchsia-400 shrink-0" />
              <span>
                <strong>Cum interpretăm datele?</strong> Deviația Medie (Bias) arată înclinația sistematică a corectorului de a acorda note mai mari sau mai mici comparativ cu al doilea corector. Ecartul arată consistența generală; valori mari ale ecartului indică discrepanțe constante care necesită monitorizare sau un efort suplimentar de calibrare legislativă.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Arbitru Dialog */}
      {arbitruModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-fuchsia-800/50 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-slate-950 rounded-t-2xl">
              <div className="flex items-center gap-2">
                <Gavel className="w-5 h-5 text-fuchsia-400" />
                <h3 className="font-bold text-white text-sm">Decizie Arbitri (C3 + C4)</h3>
              </div>
              <button
                onClick={() => setArbitruModal(null)}
                className="text-slate-400 hover:text-rose-400 bg-slate-800 px-3 py-1 rounded-lg text-xs"
              >
                X
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-slate-950 rounded-xl p-3.5 text-xs text-slate-400 space-y-2 border border-slate-800">
                <p><span className="font-bold text-white">Disciplina:</span> {arbitruModal.disc}</p>
                <div className="flex justify-between items-center bg-slate-900/40 p-2 rounded border border-slate-850">
                  <span className="text-blue-300">Nota C1: <strong>{arbitruModal.c1.toFixed(2)}</strong></span>
                  <span className="text-indigo-300">Nota C2: <strong>{arbitruModal.c2.toFixed(2)}</strong></span>
                </div>
                <p className="text-fuchsia-400 font-bold flex items-center gap-1">
                  <AlertTriangle className="w-4 h-4 text-fuchsia-400 shrink-0" /> Diferență de {(Math.abs(arbitruModal.c1 - arbitruModal.c2)).toFixed(2)} puncte!
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-fuchsia-400 mb-1.5 uppercase">Nota Arbitru C3</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    step="0.01"
                    placeholder="ex: 7.50"
                    value={arbitruNotaC3}
                    onChange={(e) => setArbitruNotaC3(e.target.value)}
                    className="w-full bg-slate-950 border-2 border-fuchsia-800/50 focus:border-fuchsia-400 rounded-xl py-3 px-4 text-center text-xl font-black text-white outline-none transition font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-fuchsia-400 mb-1.5 uppercase">Nota Arbitru C4</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    step="0.01"
                    placeholder="ex: 7.50"
                    value={arbitruNotaC4}
                    onChange={(e) => setArbitruNotaC4(e.target.value)}
                    className="w-full bg-slate-950 border-2 border-fuchsia-800/50 focus:border-fuchsia-400 rounded-xl py-3 px-4 text-center text-xl font-black text-white outline-none transition font-mono"
                  />
                </div>
              </div>
              <button
                onClick={handleSaveArbitru}
                className="w-full bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-bold py-3 rounded-xl text-sm transition flex items-center justify-center gap-1.5"
              >
                <Gavel className="w-4.5 h-4.5" /> Salvează Decizia Arbitrilor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
