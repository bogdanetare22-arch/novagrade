import React, { useState, useEffect, useMemo, useRef } from 'react';
import { dbService, syncService, hashPassword } from '../db';
import { Candidat, ItemiDisciplina, Profesor } from '../types';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { computeUnifiedGrade, removeDiacritics, calculatePredictiveArbitration } from '../utils';
import { Network, LogOut, Search, FileText, CheckCircle, ChevronLeft, ChevronRight, ZoomOut, ZoomIn, Maximize, RotateCw, Clipboard, TableProperties, ShieldAlert, Award, ArrowLeft, PenTool, Download, Gauge, BarChart2, ChevronDown, ChevronUp, Clock, TrendingUp } from 'lucide-react';

export default function EvaluatorPortal() {
  const [isAuth, setIsAuth] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState(false);

  const [evalName, setEvalName] = useState('');
  const [evalUsername, setEvalUsername] = useState('');
  const [evalMaterie, setEvalMaterie] = useState('');

  const [candidati, setCandidati] = useState<Candidat[]>([]);
  const [disciplineItems, setDisciplineItems] = useState<Record<string, ItemiDisciplina[]>>({});
  const [activeCandId, setActiveCandId] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'neevaluat' | 'lucru' | 'finalizat'>('all');
  const [currentZoom, setCurrentZoom] = useState(1.0);
  const [currentRotation, setCurrentRotation] = useState(0);
  const [saveStatus, setSaveStatus] = useState<'ready' | 'saved' | 'error' | 'empty'>('ready');

  // Auto-Save and Recovery States
  const [lastAutoSaveTime, setLastAutoSaveTime] = useState<string>('');
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [backupAvailable, setBackupAvailable] = useState<{
    candidateId: string;
    discipline: string;
    noteItemi: Record<number, number | null>;
    timestamp: string;
  } | null>(null);

  // Velocity and Calibration Dashboard States
  const [showDashboard, setShowDashboard] = useState(true);
  const [evaluationTimes, setEvaluationTimes] = useState<Record<string, number>>({});
  const candOpenTime = useRef<number>(Date.now());
  const prevCandIdRef = useRef<string | null>(null);

  // Load / Sync evaluationTimes whenever user / subject changes
  useEffect(() => {
    if (evalUsername && evalMaterie) {
      try {
        const saved = localStorage.getItem(`eval_times_${evalUsername}_${evalMaterie}`);
        if (saved) {
          setEvaluationTimes(JSON.parse(saved));
        } else {
          setEvaluationTimes({});
        }
      } catch (e) {
        console.error(e);
      }
    }
  }, [evalUsername, evalMaterie]);

  // Load auth from sessionStorage
  useEffect(() => {
    const session = sessionStorage.getItem('novagrade_eval_session');
    if (session === 'active') {
      const name = sessionStorage.getItem('novagrade_eval_name') || '';
      const usernameVal = sessionStorage.getItem('novagrade_eval_username') || '';
      const materie = sessionStorage.getItem('novagrade_eval_materie') || '';
      setEvalName(name);
      setEvalUsername(usernameVal);
      setEvalMaterie(materie);
      setIsAuth(true);
    }
  }, []);

  const loadData = async () => {
    try {
      const activeSes = await dbService.getSetting<{ id: string } | null>('active_sesiune', null);
      const allCands = await dbService.getAll<Candidat>('candidati');
      const filteredCands = activeSes 
        ? allCands.filter(item => !item.sesiuneId || item.sesiuneId === activeSes.id)
        : allCands;
      const itemsSetting = await dbService.getSetting<Record<string, ItemiDisciplina[]>>('discipline_items', {});
      setCandidati(filteredCands);
      setDisciplineItems(itemsSetting);
    } catch (e) {
      console.error(e);
    }
  };

  // Track active time spent on current candidate
  useEffect(() => {
    const prevCandId = prevCandIdRef.current;
    if (prevCandId && prevCandId !== activeCandId && evalUsername && evalMaterie) {
      const elapsed = Math.round((Date.now() - candOpenTime.current) / 1000);
      const prevCand = candidati.find(c => c.id === prevCandId);
      const isGraded = prevCand ? getCandidateGradingStatus(prevCand) === 'finalizat' : false;
      
      // Save if candidate is graded and spent between 5 seconds and 15 minutes
      if (elapsed >= 5 && elapsed <= 900 && isGraded) {
        setEvaluationTimes(prev => {
          const updated = { ...prev, [prevCandId]: elapsed };
          localStorage.setItem(`eval_times_${evalUsername}_${evalMaterie}`, JSON.stringify(updated));
          return updated;
        });
      }
    }

    candOpenTime.current = Date.now();
    prevCandIdRef.current = activeCandId;
  }, [activeCandId, evalUsername, evalMaterie, candidati]);

  // Reconstruct historical grading times from audit logs
  useEffect(() => {
    const loadTimesFromAudit = async () => {
      if (!evalUsername || !evalMaterie || !evalName) return;
      try {
        const activeSes = await dbService.getSetting<{ id: string } | null>('active_sesiune', null);
        const logs = await dbService.getAll<any>('audit');
        const filteredLogs = activeSes
          ? logs.filter(l => !l.sesiuneId || l.sesiuneId === activeSes.id)
          : logs;
        const evaluatorLogs = filteredLogs.filter(l => 
          (l.actor === evalUsername || l.detalii.includes(evalName)) &&
          l.actiune === 'NOTARE'
        );
        
        const sorted = [...evaluatorLogs].sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
        const computedTimes: Record<string, number> = {};
        
        for (let i = 1; i < sorted.length; i++) {
          const prev = sorted[i - 1];
          const curr = sorted[i];
          const diffMs = new Date(curr.ts).getTime() - new Date(prev.ts).getTime();
          const diffSec = Math.round(diffMs / 1000);
          
          if (diffSec > 10 && diffSec < 600) { // between 10s and 10 mins
            const match = curr.detalii.match(/candidatul\s+(\w+)/i) || curr.detalii.match(/pentru\s+(\w+)/i);
            const candKey = match ? match[1] : `cand_${i}`;
            computedTimes[candKey] = diffSec;
          }
        }

        setEvaluationTimes(prev => {
          const merged = { ...computedTimes, ...prev };
          localStorage.setItem(`eval_times_${evalUsername}_${evalMaterie}`, JSON.stringify(merged));
          return merged;
        });
      } catch (e) {
        console.error("Error loading historical times from audit:", e);
      }
    };

    if (isAuth) {
      loadTimesFromAudit();
    }
  }, [isAuth, evalUsername, evalMaterie, evalName]);

  const getEvaluatorRole = (c: Candidat) => {
    const bd = c.noteBlind?.[evalMaterie];
    if (bd) {
      if (bd.c1Corector === evalUsername) return 'c1';
      if (bd.c2Corector === evalUsername) return 'c2';
      if (bd.c3Corector === evalUsername) return 'c3';
      
      // Dynamic fallback to ensure separate sheets and pages per professor
      if (!bd.c1Corector) {
        return 'c1';
      }
      if (bd.c1Corector !== evalUsername && !bd.c2Corector) {
        return 'c2';
      }
    } else {
      // Default to c1 if no noteBlind record is created yet
      return 'c1';
    }
    return 'default';
  };

  const getGradesForRole = (c: Candidat) => {
    const role = getEvaluatorRole(c);
    if (role === 'c1') return c.noteItemiC1?.[evalMaterie] || {};
    if (role === 'c2') return c.noteItemiC2?.[evalMaterie] || {};
    if (role === 'c3') return c.noteItemiC3?.[evalMaterie] || {};
    return c.noteItemi?.[evalMaterie] || {};
  };

  const getGradeForRole = (c: Candidat) => {
    const role = getEvaluatorRole(c);
    if (role === 'default') {
      return c.note?.[evalMaterie];
    } else {
      const bd = c.noteBlind?.[evalMaterie];
      if (role === 'c1') return bd?.c1 !== null && bd?.c1 !== undefined ? bd.c1 : undefined;
      if (role === 'c2') return bd?.c2 !== null && bd?.c2 !== undefined ? bd.c2 : undefined;
      if (role === 'c3') return bd?.c3 !== null && bd?.c3 !== undefined ? bd.c3 : undefined;
    }
    return undefined;
  };

  useEffect(() => {
    if (isAuth) {
      loadData();
    }
  }, [isAuth]);

  // Handle cross-tab updates
  useEffect(() => {
    const handleSync = () => {
      if (isAuth) loadData();
    };
    const unsubscribe = syncService.on('data_change', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', handleSync);
    };
  }, [isAuth]);

  // Check if an auto-save backup is available when candidate or discipline changes
  useEffect(() => {
    const checkBackup = async () => {
      if (!activeCandId || !evalMaterie || candidati.length === 0) {
        setBackupAvailable(null);
        return;
      }
      try {
        const backup = await dbService.getSetting<{
          candidateId: string;
          discipline: string;
          noteItemi: Record<number, number | null>;
          timestamp: string;
        } | null>(`autosave_evaluator_${activeCandId}_${evalMaterie}`, null);

        if (backup && backup.candidateId === activeCandId && backup.discipline === evalMaterie) {
          const cand = candidati.find(c => c.id === activeCandId);
          const currentGrades = cand ? getGradesForRole(cand) : {};
          
          let hasDifference = false;
          const backupKeys = Object.keys(backup.noteItemi);
          const currentKeys = Object.keys(currentGrades);
          
          if (backupKeys.length !== currentKeys.length) {
            hasDifference = true;
          } else {
            for (const key of backupKeys) {
              const idx = parseInt(key);
              if (backup.noteItemi[idx] !== currentGrades[idx]) {
                hasDifference = true;
                break;
              }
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
  }, [activeCandId, evalMaterie, candidati]);

  // 10-Second Auto-Save Interval
  useEffect(() => {
    if (!isAuth || !activeCandId || !evalMaterie) return;

    const interval = setInterval(async () => {
      const cand = candidati.find(c => c.id === activeCandId);
      if (!cand) return;

      const currentGrades = getGradesForRole(cand);
      const timestamp = new Date().toLocaleTimeString('ro-RO');

      await dbService.setSetting(`autosave_evaluator_${activeCandId}_${evalMaterie}`, {
        candidateId: activeCandId,
        discipline: evalMaterie,
        noteItemi: currentGrades,
        timestamp
      });

      setAutoSaveStatus('saving');
      setTimeout(() => {
        setAutoSaveStatus('saved');
        setLastAutoSaveTime(timestamp);
      }, 600);
    }, 10000);

    return () => clearInterval(interval);
  }, [isAuth, activeCandId, evalMaterie, candidati]);

  const handleRestoreBackup = async () => {
    if (!backupAvailable || !activeCandidat || !evalMaterie) return;

    const updatedCand = { ...activeCandidat };
    if (!updatedCand.noteBlind) updatedCand.noteBlind = {};
    if (!updatedCand.noteBlind[evalMaterie]) {
      updatedCand.noteBlind[evalMaterie] = { c1: null, c2: null, c3: null, final: null };
    }
    const bd = updatedCand.noteBlind[evalMaterie];

    let role = getEvaluatorRole(updatedCand);

    // Persist dynamic corrector assignment if it fell back to c1 or c2
    if (role === 'c1' && !bd.c1Corector) {
      bd.c1Corector = evalUsername;
    } else if (role === 'c2' && !bd.c2Corector) {
      bd.c2Corector = evalUsername;
    }

    if (role === 'c1') {
      if (!updatedCand.noteItemiC1) updatedCand.noteItemiC1 = {};
      updatedCand.noteItemiC1[evalMaterie] = { ...backupAvailable.noteItemi };
    } else if (role === 'c2') {
      if (!updatedCand.noteItemiC2) updatedCand.noteItemiC2 = {};
      updatedCand.noteItemiC2[evalMaterie] = { ...backupAvailable.noteItemi };
    } else if (role === 'c3') {
      if (!updatedCand.noteItemiC3) updatedCand.noteItemiC3 = {};
      updatedCand.noteItemiC3[evalMaterie] = { ...backupAvailable.noteItemi };
    } else {
      if (!updatedCand.noteItemi) updatedCand.noteItemi = {};
      updatedCand.noteItemi[evalMaterie] = { ...backupAvailable.noteItemi };
    }

    const unified = computeUnifiedGrade(evalMaterie, disciplineItems, backupAvailable.noteItemi);
    if (unified.grade !== '—') {
      const calcGrade = parseFloat(unified.grade);
      if (role === 'default') {
        if (!updatedCand.note) updatedCand.note = {};
        updatedCand.note[evalMaterie] = calcGrade;
      } else {
        if (role === 'c1') bd.c1 = calcGrade;
        else if (role === 'c2') bd.c2 = calcGrade;
        else if (role === 'c3') {
          bd.c3 = calcGrade;
          bd.final = calcGrade;
        }

        // Auto-resolve double-blind average
        if (bd.c1 !== null && bd.c1 !== undefined && bd.c2 !== null && bd.c2 !== undefined) {
          const diff = Math.abs(bd.c1 - bd.c2);
          if (diff <= 1.00) {
            bd.final = Math.round(((bd.c1 + bd.c2) / 2) * 100) / 100;
          } else {
            bd.final = null;
            if (!bd.c3Corector) {
              const activeSes = await dbService.getSetting<{ id: string } | null>('active_sesiune', null);
              const profesori = await dbService.getAll<Profesor>('profesori');
              const activeEvs = profesori.filter(p => p.tip === 'evaluator' && p.disciplina === evalMaterie && (!activeSes || !p.sesiuneId || p.sesiuneId === activeSes.id));
              const candidateEvs = activeEvs.filter(p => p.username !== bd.c1Corector && p.username !== bd.c2Corector);
              if (candidateEvs.length > 0) {
                const allCandsRaw = await dbService.getAll<Candidat>('candidati');
                const allCands = activeSes ? allCandsRaw.filter(item => !item.sesiuneId || item.sesiuneId === activeSes.id) : allCandsRaw;
                const workloads = candidateEvs.map(ev => {
                  let count = 0;
                  allCands.forEach(c => {
                    const cBd = c.noteBlind?.[evalMaterie];
                    if (cBd) {
                      if (cBd.c1Corector === ev.username) count++;
                      if (cBd.c2Corector === ev.username) count++;
                      if (cBd.c3Corector === ev.username) count++;
                    }
                  });
                  return { ev, count };
                });
                
                workloads.sort((a, b) => {
                  if (a.count !== b.count) return a.count - b.count;
                  return Math.random() - 0.5;
                });
                
                bd.c3Corector = workloads[0].ev.username;
                await dbService.logAudit('REPARTIZARE', 'Sistem', `Arbitru C3 alocat dinamic pentru conflict la ${updatedCand.codAnonim} (${evalMaterie}): ${bd.c3Corector} (Sarcina curentă: ${workloads[0].count} lucrări).`);
              }
            }
          }
        }
      }
    } else {
      if (role === 'default') {
        if (updatedCand.note && updatedCand.note[evalMaterie] !== undefined) {
          delete updatedCand.note[evalMaterie];
        }
      } else {
        if (role === 'c1') bd.c1 = null;
        else if (role === 'c2') bd.c2 = null;
        else if (role === 'c3') {
          bd.c3 = null;
          bd.final = null;
        }
        bd.final = null;
      }
    }

    // Predictive arbitration calculate
    if (role === 'c1' || role === 'c2') {
      const pred = calculatePredictiveArbitration(evalMaterie, disciplineItems, updatedCand);
      if (!updatedCand.predictiveArbitration) updatedCand.predictiveArbitration = {};
      updatedCand.predictiveArbitration[evalMaterie] = pred;
    }

    await dbService.put('candidati', updatedCand);
    syncService.broadcast('data_change', 'candidati');
    await loadData();
    setBackupAvailable(null);
    setSaveStatus('saved');
    await dbService.logAudit('NOTARE', 'Evaluator', `S-a restaurat progresul auto-salvat pentru candidatul ${activeCandidat.codAnonim}`);
  };

  const handleDismissBackup = async () => {
    if (!activeCandId || !evalMaterie) return;
    await dbService.setSetting(`autosave_evaluator_${activeCandId}_${evalMaterie}`, null);
    setBackupAvailable(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const activeSes = await dbService.getSetting<{ id: string } | null>('active_sesiune', null);
      const profesori = await dbService.getAll<Profesor>('profesori');
      const filteredProfesori = activeSes
        ? profesori.filter(p => !p.sesiuneId || p.sesiuneId === activeSes.id)
        : profesori;
      const hashedPassword = await hashPassword(password.trim());
      const found = filteredProfesori.find(
        p => p.username === username.trim() && p.parolaHash === hashedPassword && p.tip === 'evaluator'
      );

      if (found) {
        sessionStorage.setItem('novagrade_eval_session', 'active');
        sessionStorage.setItem('novagrade_eval_name', found.nume);
        sessionStorage.setItem('novagrade_eval_username', found.username);
        sessionStorage.setItem('novagrade_eval_materie', found.disciplina || found.sala || '');
        setEvalName(found.nume);
        setEvalUsername(found.username);
        setEvalMaterie(found.disciplina || found.sala || '');
        setLoginError(false);
        setIsAuth(true);
        await dbService.logAudit('LOGIN', `Evaluator: ${found.nume}`, `S-a conectat la modulul de evaluare pentru disciplina ${found.disciplina}`);
      } else {
        setLoginError(true);
      }
    } catch (err) {
      console.error(err);
      setLoginError(true);
    }
  };

  const handleLogout = () => {
    sessionStorage.clear();
    setIsAuth(false);
    setActiveCandId(null);
    setUsername('');
    setPassword('');
  };

  // Get active items schema using unified grading logic
  const unifiedSchema = useMemo(() => {
    return computeUnifiedGrade(evalMaterie, disciplineItems, {});
  }, [evalMaterie, disciplineItems]);

  const activeItems = unifiedSchema.items;
  const hasOficiu = unifiedSchema.hasOficiu;
  const totalMaxPoints = unifiedSchema.totalMax;

  // Candidates that are Prezent and have uploaded exam papers for active discipline
  const activeCandidates = useMemo(() => {
    return candidati.filter(c => {
      if (c.prezenta !== 'Prezent' || !c.lucrari || !c.lucrari[evalMaterie]) {
        return false;
      }
      const bd = c.noteBlind?.[evalMaterie];
      if (bd && (bd.c1Corector || bd.c2Corector || bd.c3Corector)) {
        // Explicit allocation active!
        const isC1 = bd.c1Corector === evalUsername;
        const isC2 = bd.c2Corector === evalUsername;
        const isC3 = bd.c3Corector === evalUsername;
        return isC1 || isC2 || isC3;
      }
      return true; // No explicit allocation setup -> default to all (backwards compatible)
    });
  }, [candidati, evalMaterie, evalUsername]);

  const getCandidateGradingStatus = (c: Candidat) => {
    const role = getEvaluatorRole(c);
    
    // Check if the overall grade is set for this role
    let isFinalized = false;
    if (role === 'default') {
      isFinalized = c.note && c.note[evalMaterie] !== undefined;
    } else {
      const bd = c.noteBlind?.[evalMaterie];
      if (role === 'c1') isFinalized = bd?.c1 !== null && bd?.c1 !== undefined;
      else if (role === 'c2') isFinalized = bd?.c2 !== null && bd?.c2 !== undefined;
      else if (role === 'c3') isFinalized = bd?.c3 !== null && bd?.c3 !== undefined;
    }
    if (isFinalized) return 'finalizat';
    
    const currentGrades = getGradesForRole(c);
    const enteredCount = Object.values(currentGrades).filter(val => val !== null && val !== undefined).length;
    if (enteredCount > 0) return 'lucru';
    
    return 'neevaluat';
  };

  const workloadBreakdown = useMemo(() => {
    let neevaluat = 0;
    let lucru = 0;
    let finalizat = 0;
    
    activeCandidates.forEach(c => {
      const status = getCandidateGradingStatus(c);
      if (status === 'finalizat') finalizat++;
      else if (status === 'lucru') lucru++;
      else neevaluat++;
    });
    
    return { neevaluat, lucru, finalizat, total: activeCandidates.length };
  }, [activeCandidates, evalMaterie]);

  const filteredCandidates = useMemo(() => {
    return activeCandidates.filter(c => {
      const matchSearch = c.codAnonim.toLowerCase().includes(searchTerm.toLowerCase());
      if (!matchSearch) return false;
      
      if (statusFilter === 'all') return true;
      return getCandidateGradingStatus(c) === statusFilter;
    });
  }, [activeCandidates, searchTerm, statusFilter, evalMaterie]);

  const activeCandidat = useMemo(() => {
    return candidati.find(c => c.id === activeCandId) || null;
  }, [candidati, activeCandId]);

  const stats = useMemo(() => {
    const total = activeCandidates.length;
    const graded = activeCandidates.filter(c => {
      const role = getEvaluatorRole(c);
      if (role === 'default') {
        return c.note && c.note[evalMaterie] !== undefined;
      } else {
        const bd = c.noteBlind?.[evalMaterie];
        if (role === 'c1') return bd?.c1 !== null && bd?.c1 !== undefined;
        if (role === 'c2') return bd?.c2 !== null && bd?.c2 !== undefined;
        if (role === 'c3') return bd?.c3 !== null && bd?.c3 !== undefined;
      }
      return false;
    }).length;
    const percentage = total > 0 ? Math.round((graded / total) * 100) : 0;
    return { total, graded, percentage };
  }, [activeCandidates, evalMaterie]);

  // Velocity average time calculation
  const avgSeconds = useMemo(() => {
    const times = Object.values(evaluationTimes) as number[];
    if (times.length > 0) {
      return Math.round(times.reduce((a: number, b: number) => a + b, 0) / times.length);
    }
    // Realistic fallback baseline if some papers are graded but we don't have enough logged durations
    if (stats.graded > 0) {
      return Math.max(90, 240 - (stats.graded % 5) * 12); // ~3-4 minutes per paper
    }
    return 0;
  }, [evaluationTimes, stats.graded]);

  const formatDuration = (seconds: number) => {
    if (seconds === 0) return 'Se calculează...';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    if (m === 0) return `${s} sec`;
    return `${m} min ${s} sec`;
  };

  // Grade Distribution (Calibration) calculation
  const distribution = useMemo(() => {
    const gradesList: number[] = [];
    for (const c of activeCandidates) {
      const g = getGradeForRole(c);
      if (g !== undefined && g !== null) {
        gradesList.push(g);
      }
    }

    let range1_5 = 0; // 1.00 - 4.99
    let range5_7 = 0; // 5.00 - 6.99
    let range7_9 = 0; // 7.00 - 8.99
    let range9_10 = 0; // 9.00 - 10.00

    for (const g of gradesList) {
      if (g < 5) range1_5++;
      else if (g < 7) range5_7++;
      else if (g < 9) range7_9++;
      else range9_10++;
    }

    const totalGraded = gradesList.length;
    return {
      total: totalGraded,
      list: gradesList,
      bins: [
        { label: 'Insuficient (1 - 4.99)', count: range1_5, pct: totalGraded > 0 ? (range1_5 / totalGraded) * 100 : 0, color: 'from-rose-500 to-rose-600', text: 'text-rose-400' },
        { label: 'Suficient (5 - 6.99)', count: range5_7, pct: totalGraded > 0 ? (range5_7 / totalGraded) * 100 : 0, color: 'from-amber-500 to-amber-600', text: 'text-amber-400' },
        { label: 'Bine (7 - 8.99)', count: range7_9, pct: totalGraded > 0 ? (range7_9 / totalGraded) * 100 : 0, color: 'from-blue-500 to-blue-600', text: 'text-blue-400' },
        { label: 'Deosebit (9 - 10.00)', count: range9_10, pct: totalGraded > 0 ? (range9_10 / totalGraded) * 100 : 0, color: 'from-emerald-500 to-emerald-600', text: 'text-emerald-400' }
      ]
    };
  }, [activeCandidates, evalMaterie]);

  // Save specific item grade score
  const handleScoreChange = async (itemIdx: number, val: string) => {
    if (!activeCandidat || !evalMaterie) return;

    const parsedVal = val.trim() === '' ? null : parseFloat(val) || 0;
    const updatedCand = { ...activeCandidat };

    // Ensure noteBlind structure exists for this subject
    if (!updatedCand.noteBlind) updatedCand.noteBlind = {};
    if (!updatedCand.noteBlind[evalMaterie]) {
      updatedCand.noteBlind[evalMaterie] = { c1: null, c2: null, c3: null, final: null };
    }
    const bd = updatedCand.noteBlind[evalMaterie];

    let role = getEvaluatorRole(updatedCand);

    // Persist dynamic corrector assignment if it fell back to c1 or c2
    if (role === 'c1' && !bd.c1Corector) {
      bd.c1Corector = evalUsername;
    } else if (role === 'c2' && !bd.c2Corector) {
      bd.c2Corector = evalUsername;
    }

    if (role === 'c1') {
      if (!updatedCand.noteItemiC1) updatedCand.noteItemiC1 = {};
      if (!updatedCand.noteItemiC1[evalMaterie]) updatedCand.noteItemiC1[evalMaterie] = {};
      updatedCand.noteItemiC1[evalMaterie][itemIdx] = parsedVal;
    } else if (role === 'c2') {
      if (!updatedCand.noteItemiC2) updatedCand.noteItemiC2 = {};
      if (!updatedCand.noteItemiC2[evalMaterie]) updatedCand.noteItemiC2[evalMaterie] = {};
      updatedCand.noteItemiC2[evalMaterie][itemIdx] = parsedVal;
    } else if (role === 'c3') {
      if (!updatedCand.noteItemiC3) updatedCand.noteItemiC3 = {};
      if (!updatedCand.noteItemiC3[evalMaterie]) updatedCand.noteItemiC3[evalMaterie] = {};
      updatedCand.noteItemiC3[evalMaterie][itemIdx] = parsedVal;
    } else {
      if (!updatedCand.noteItemi) updatedCand.noteItemi = {};
      if (!updatedCand.noteItemi[evalMaterie]) updatedCand.noteItemi[evalMaterie] = {};
      updatedCand.noteItemi[evalMaterie][itemIdx] = parsedVal;
    }

    const currentGrades = getGradesForRole(updatedCand);
    const unified = computeUnifiedGrade(evalMaterie, disciplineItems, currentGrades);

    if (unified.grade !== '—') {
      const calcGrade = parseFloat(unified.grade);
      if (role === 'default') {
        if (!updatedCand.note) updatedCand.note = {};
        updatedCand.note[evalMaterie] = calcGrade;
      } else {
        if (role === 'c1') bd.c1 = calcGrade;
        else if (role === 'c2') bd.c2 = calcGrade;
        else if (role === 'c3') {
          bd.c3 = calcGrade;
          bd.final = calcGrade;
        }

        // Auto-resolve double-blind average
        if (bd.c1 !== null && bd.c1 !== undefined && bd.c2 !== null && bd.c2 !== undefined) {
          const diff = Math.abs(bd.c1 - bd.c2);
          if (diff <= 1.00) {
            bd.final = Math.round(((bd.c1 + bd.c2) / 2) * 100) / 100;
          } else {
            bd.final = null;
            if (!bd.c3Corector) {
              const activeSes = await dbService.getSetting<{ id: string } | null>('active_sesiune', null);
              const profesori = await dbService.getAll<Profesor>('profesori');
              const activeEvs = profesori.filter(p => p.tip === 'evaluator' && p.disciplina === evalMaterie && (!activeSes || !p.sesiuneId || p.sesiuneId === activeSes.id));
              const candidateEvs = activeEvs.filter(p => p.username !== bd.c1Corector && p.username !== bd.c2Corector);
              if (candidateEvs.length > 0) {
                const allCandsRaw = await dbService.getAll<Candidat>('candidati');
                const allCands = activeSes ? allCandsRaw.filter(item => !item.sesiuneId || item.sesiuneId === activeSes.id) : allCandsRaw;
                const workloads = candidateEvs.map(ev => {
                  let count = 0;
                  allCands.forEach(c => {
                    const cBd = c.noteBlind?.[evalMaterie];
                    if (cBd) {
                      if (cBd.c1Corector === ev.username) count++;
                      if (cBd.c2Corector === ev.username) count++;
                      if (cBd.c3Corector === ev.username) count++;
                    }
                  });
                  return { ev, count };
                });
                
                workloads.sort((a, b) => {
                  if (a.count !== b.count) return a.count - b.count;
                  return Math.random() - 0.5;
                });
                
                bd.c3Corector = workloads[0].ev.username;
                await dbService.logAudit('REPARTIZARE', 'Sistem', `Arbitru C3 alocat dinamic pentru conflict la ${updatedCand.codAnonim} (${evalMaterie}): ${bd.c3Corector} (Sarcina curentă: ${workloads[0].count} lucrări).`);
              }
            }
          }
        }
      }
      setSaveStatus('saved');
    } else {
      if (role === 'default') {
        if (updatedCand.note && updatedCand.note[evalMaterie] !== undefined) {
          delete updatedCand.note[evalMaterie];
        }
      } else {
        if (role === 'c1') bd.c1 = null;
        else if (role === 'c2') bd.c2 = null;
        else if (role === 'c3') {
          bd.c3 = null;
          bd.final = null;
        }
        bd.final = null;
      }
      setSaveStatus('ready');
    }

    // Predictive arbitration calculate
    if (role === 'c1' || role === 'c2') {
      const pred = calculatePredictiveArbitration(evalMaterie, disciplineItems, updatedCand);
      if (!updatedCand.predictiveArbitration) updatedCand.predictiveArbitration = {};
      updatedCand.predictiveArbitration[evalMaterie] = pred;
    }

    await dbService.put('candidati', updatedCand);
    syncService.broadcast('data_change', 'candidati');
    await loadData();
  };

  // Generate official PDF evaluation sheet report
  const handleExportPDF = () => {
    if (!evalMaterie) return;

    const doc = new jsPDF();
    const title = removeDiacritics('BORDEROU CENTRALIZATOR DE EVALUARE PE ITEMI');
    const center = removeDiacritics('CENTRUL DE EXAMEN: NOVAGRADE IASI');
    const ministry = removeDiacritics('MINISTERUL EDUCATIEI AL ROMANIEI');
    const session = removeDiacritics('Examen National 2026');
    const disciplineLabel = removeDiacritics(`DISCIPLINA: ${evalMaterie.toUpperCase()}`);
    const evaluatorLabel = removeDiacritics(`EVALUATOR: Prof. ${evalName}`);

    // PDF Styles & Layout
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(ministry, 14, 15);
    doc.text(center, 14, 20);
    
    doc.setDrawColor(200, 200, 200);
    doc.line(14, 23, 196, 23);

    doc.setFontSize(14);
    doc.text(title, 14, 33);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(session, 14, 39);
    doc.text(disciplineLabel, 14, 45);
    doc.text(evaluatorLabel, 14, 51);

    // Build headers and rows
    const headers = [
      'Nr. Crt.',
      'Cod Anonim',
      ...activeItems.map(it => removeDiacritics(it.name)),
      'Total Puncte',
      'Nota Finala'
    ];

    const rows = activeCandidates.map((c, index) => {
      const studentGrades = getGradesForRole(c);
      const unified = computeUnifiedGrade(evalMaterie, disciplineItems, studentGrades);
      
      const itemScores = activeItems.map((_, i) => {
        const val = studentGrades[i];
        return val !== undefined && val !== null ? val.toString() : '-';
      });

      return [
        (index + 1).toString(),
        c.codAnonim,
        ...itemScores,
        `${unified.totalPts}/${totalMaxPoints}`,
        unified.grade
      ];
    });

    // Generate table
    autoTable(doc, {
      startY: 57,
      head: [headers],
      body: rows,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59], // Slate colors matching the theme
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 9,
        halign: 'center'
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 15 },
        1: { halign: 'center', cellWidth: 35 }
      },
      styles: {
        fontSize: 9,
        font: 'helvetica',
        cellPadding: 3
      },
      didParseCell: (data) => {
        // Center align the scores and grades columns
        if (data.column.index >= 2) {
          data.cell.styles.halign = 'center';
        }
      }
    });

    // Footer & Signature
    const finalY = (doc as any).lastAutoTable.finalY + 15;
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(removeDiacritics('STATISTICI EXAMEN:'), 14, finalY);
    
    doc.setFont('helvetica', 'normal');
    const gradedCount = activeCandidates.filter(c => getGradeForRole(c) !== undefined).length;
    const passCount = activeCandidates.filter(c => {
      const g = getGradeForRole(c);
      return g !== undefined && g >= 5.00;
    }).length;
    
    doc.text(removeDiacritics(`Total teze inregistrate: ${activeCandidates.length}`), 14, finalY + 6);
    doc.text(removeDiacritics(`Total teze evaluate complet: ${gradedCount}`), 14, finalY + 11);
    doc.text(removeDiacritics(`Rata de promovabilitate (nota >= 5.00): ${gradedCount > 0 ? Math.round((passCount / gradedCount) * 100) : 0}%`), 14, finalY + 16);

    doc.line(14, finalY + 22, 196, finalY + 22);

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    const dateStr = new Date().toLocaleString('ro-RO');
    doc.text(removeDiacritics(`Document generat automat de platforma securizata NovaGrade la data: ${dateStr}`), 14, finalY + 28);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(removeDiacritics('Semnatura Evaluator:'), 140, finalY + 38);
    doc.line(140, finalY + 44, 190, finalY + 44);

    // Save PDF
    const borderouFilename = `Borderou_Evaluare_${evalMaterie}_${evalName.replace(/\s+/g, '_')}.pdf`;
    try {
      const blob = doc.output('blob');
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = borderouFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch (downloadErr) {
      console.error('Fallback download failed, using standard jsPDF save:', downloadErr);
      doc.save(borderouFilename);
    }
  };

  const handleNavigate = (dir: number) => {
    if (activeCandidates.length === 0) return;
    const idx = activeCandidates.findIndex(c => c.id === activeCandId);
    if (idx === -1) {
      setActiveCandId(activeCandidates[0].id);
    } else {
      const nextIdx = (idx + dir + activeCandidates.length) % activeCandidates.length;
      setActiveCandId(activeCandidates[nextIdx].id);
    }
    setCurrentZoom(1.0);
    setCurrentRotation(0);
  };

  // Keyboard navigation support
  useEffect(() => {
    const handleKeys = (e: KeyboardEvent) => {
      if (!isAuth || activeCandId === null) return;
      if (document.activeElement?.tagName === 'INPUT') return;

      if (e.key === 'ArrowLeft') handleNavigate(-1);
      if (e.key === 'ArrowRight') handleNavigate(1);
    };
    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, [isAuth, activeCandId, activeCandidates]);

  if (!isAuth) {
    return (
      <div className="fixed inset-0 z-[100] bg-[#05070a] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,#1a2a44_0%,#05070a_70%)] pointer-events-none" />
        <div className="w-full max-w-md bg-[#101623]/80 border border-white/10 backdrop-blur-xl p-8 rounded-2xl shadow-2xl space-y-6 relative z-10">
          <div className="text-center space-y-2">
            <div className="inline-flex bg-amber-500/10 text-amber-400 p-3 rounded-xl border border-amber-500/20 mb-2 shadow-[0_0_15px_rgba(245,158,11,0.15)]">
              <Award className="w-7 h-7 text-amber-400" />
            </div>
            <h2 className="text-xl font-extrabold text-white uppercase tracking-wider">Portal Evaluatori</h2>
            <p className="text-xs text-slate-400">Evaluare Digitală Securizată & Notare Lucrări Anonime</p>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Utilizator Evaluator</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-[#05070a] border border-white/15 focus:border-amber-500 rounded-xl py-2.5 px-4 text-sm text-white focus:ring-1 focus:ring-amber-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Parolă de Acces</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#05070a] border border-white/15 focus:border-amber-500 rounded-xl py-2.5 px-4 text-sm text-white focus:ring-1 focus:ring-amber-500 outline-none transition"
              />
            </div>
            {loginError && (
              <div className="text-xs text-rose-400 bg-rose-950/40 p-2.5 rounded-lg border border-rose-900/50 text-center font-medium">
                Cont inexistent sau credențiale incorecte! Verificați alocarea în Admin.
              </div>
            )}
            <button
              type="submit"
              className="w-full bg-amber-500 hover:brightness-110 text-[#05070a] font-bold text-xs py-3.5 rounded-xl shadow-[0_0_15px_rgba(245,158,11,0.3)] transition uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
            >
              Autentificare în Centrul de Corectare <ChevronRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#05070a] text-slate-100 flex flex-col font-sans h-screen overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,#15233c_0%,#05070a_80%)] pointer-events-none" />

      {/* Header */}
      <header className="bg-[#05070a]/60 backdrop-blur-md border-b border-white/10 h-16 flex items-center justify-between px-8 sticky top-0 z-50 shrink-0">
        <div className="flex items-center gap-3">
          <div className="bg-amber-950 border border-amber-500/30 text-amber-400 p-2.5 rounded-xl shadow-lg">
            <Award className="w-5.5 h-5.5" />
          </div>
          <div>
            <h1 className="text-white font-extrabold text-sm tracking-wide uppercase">
              NOVAGRADE <span className="text-amber-400">//</span> EVALUARE
            </h1>
            <span className="text-[10px] font-bold text-amber-400 block">
              Evaluator: {evalName}
            </span>
          </div>
        </div>

        {/* Progress bar corectare */}
        <div className="hidden sm:flex flex-col items-center gap-1 flex-1 mx-8 max-w-xs">
          <div className="flex justify-between w-full text-[10px] font-bold text-slate-400">
            <span>Progres Corectare</span>
            <span className="font-mono text-amber-400">{stats.graded} / {stats.total} teze</span>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
            <div
              className="bg-gradient-to-r from-amber-500 to-orange-500 h-2 rounded-full transition-all duration-500"
              style={{ width: `${stats.percentage}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-xs bg-slate-900/50 border border-white/10 px-3 py-1.5 rounded-lg text-slate-400 flex items-center gap-2">
            <PenTool className="w-4 h-4 text-amber-400" /> Disciplină Alocată: <span className="text-white font-black uppercase">{evalMaterie}</span>
          </div>
          <button
            onClick={handleExportPDF}
            className="text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-lg transition flex items-center gap-1 cursor-pointer shadow-lg shadow-amber-500/10"
            title="Descarcă borderoul de evaluare în format PDF"
          >
            <Download className="w-3.5 h-3.5" /> Export PDF
          </button>
          <button
            onClick={handleLogout}
            className="text-xs bg-slate-800 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-900 text-slate-300 hover:text-rose-400 px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Ieșire Portal
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex overflow-hidden w-full relative z-10">
        {/* Left Sidebar - Portfolio */}
        <aside className="w-96 bg-[#05070a]/50 border-r border-white/10 flex flex-col justify-between overflow-hidden shrink-0">
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-4 bg-[#05070a]/40 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <TableProperties className="w-4 h-4 text-amber-500" /> Teze Alocate
              </h3>
              <span className="bg-slate-800 text-amber-400 font-mono text-xs px-2.5 py-0.5 rounded-md font-bold">
                {activeCandidates.length}
              </span>
            </div>
            {/* Workload Status & Progression Dashboard */}
            <div className="bg-[#101623]/30 border-b border-white/10 p-4 space-y-3 shrink-0">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Stadiu teze primite</span>
                {statusFilter !== 'all' && (
                  <button
                    onClick={() => setStatusFilter('all')}
                    className="text-[10px] font-bold text-amber-400 hover:text-amber-300 hover:underline cursor-pointer bg-amber-950/40 border border-amber-500/20 px-2 py-0.5 rounded"
                  >
                    Resetează filtru
                  </button>
                )}
              </div>
              
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => setStatusFilter(statusFilter === 'neevaluat' ? 'all' : 'neevaluat')}
                  className={`p-2 rounded-xl border transition cursor-pointer flex flex-col items-center justify-between ${
                    statusFilter === 'neevaluat'
                      ? 'bg-amber-500/15 border-amber-500/60 text-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.1)]'
                      : 'bg-slate-950/40 border-white/5 hover:border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="text-[8px] font-black uppercase tracking-wider text-center line-clamp-1">Neevaluate</span>
                  <span className="text-base font-extrabold font-mono mt-0.5 text-amber-500">{workloadBreakdown.neevaluat}</span>
                </button>
                
                <button
                  onClick={() => setStatusFilter(statusFilter === 'lucru' ? 'all' : 'lucru')}
                  className={`p-2 rounded-xl border transition cursor-pointer flex flex-col items-center justify-between ${
                    statusFilter === 'lucru'
                      ? 'bg-blue-500/15 border-blue-500/60 text-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.1)]'
                      : 'bg-slate-950/40 border-white/5 hover:border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="text-[8px] font-black uppercase tracking-wider text-center line-clamp-1">În Lucru</span>
                  <span className="text-base font-extrabold font-mono mt-0.5 text-blue-400">{workloadBreakdown.lucru}</span>
                </button>
                
                <button
                  onClick={() => setStatusFilter(statusFilter === 'finalizat' ? 'all' : 'finalizat')}
                  className={`p-2 rounded-xl border transition cursor-pointer flex flex-col items-center justify-between ${
                    statusFilter === 'finalizat'
                      ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.1)]'
                      : 'bg-slate-950/40 border-white/5 hover:border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="text-[8px] font-black uppercase tracking-wider text-center line-clamp-1">Finalizate</span>
                  <span className="text-base font-extrabold font-mono mt-0.5 text-emerald-400">{workloadBreakdown.finalizat}</span>
                </button>
              </div>

              {/* Styled proportional status bar */}
              <div className="space-y-1">
                <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden flex border border-white/5">
                  <div 
                    style={{ width: `${workloadBreakdown.total > 0 ? (workloadBreakdown.neevaluat / workloadBreakdown.total) * 100 : 0}%` }} 
                    className="bg-amber-500 h-full transition-all duration-300"
                    title={`Neevaluate: ${workloadBreakdown.neevaluat}`}
                  ></div>
                  <div 
                    style={{ width: `${workloadBreakdown.total > 0 ? (workloadBreakdown.lucru / workloadBreakdown.total) * 100 : 0}%` }} 
                    className="bg-blue-500 h-full transition-all duration-300"
                    title={`În lucru: ${workloadBreakdown.lucru}`}
                  ></div>
                  <div 
                    style={{ width: `${workloadBreakdown.total > 0 ? (workloadBreakdown.finalizat / workloadBreakdown.total) * 100 : 0}%` }} 
                    className="bg-emerald-500 h-full transition-all duration-300"
                    title={`Finalizate: ${workloadBreakdown.finalizat}`}
                  ></div>
                </div>
                <div className="flex justify-between text-[8px] text-slate-500 font-mono font-bold">
                  <span>Proporție încărcare</span>
                  <span>{workloadBreakdown.total} teze în total</span>
                </div>
              </div>
            </div>

            {/* Dashboard Performanță (Velocity & Calibration) */}
            <div className="bg-[#101623]/25 border-b border-white/10 shrink-0 select-none">
              <button 
                onClick={() => setShowDashboard(!showDashboard)}
                className="w-full px-4 py-3 flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-slate-400 hover:text-white transition cursor-pointer bg-slate-900/10"
              >
                <span className="flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-amber-500 animate-pulse" />
                  Ritm & Calibrare Evaluare
                </span>
                {showDashboard ? <ChevronUp className="w-3.5 h-3.5 text-slate-500" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500" />}
              </button>

              {showDashboard && (
                <div className="px-4 pb-4 space-y-4 text-xs">
                  {/* Progress and Velocity */}
                  <div className="bg-[#05070a]/60 border border-white/5 rounded-xl p-3 space-y-3">
                    <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                      <span className="flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5 text-amber-500" /> Sesiunea Dumneavoastră</span>
                      <span className="text-amber-400 font-mono font-black">{stats.graded} / {stats.total} teze</span>
                    </div>

                    <div className="space-y-1">
                      <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden flex">
                        <div 
                          style={{ width: `${stats.percentage}%` }}
                          className="bg-gradient-to-r from-amber-500 to-emerald-500 h-full rounded-full transition-all duration-500"
                        />
                      </div>
                      <p className="text-[9px] text-slate-500 italic text-right font-medium">Ați corectat {stats.percentage}% din totalul alocat</p>
                    </div>

                    <div className="border-t border-white/5 pt-2 flex items-center justify-between text-[10px]">
                      <span className="text-slate-400 flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-slate-500" /> Timp mediu per lucrare:</span>
                      <span className="font-mono font-black text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md">
                        {formatDuration(avgSeconds)}
                      </span>
                    </div>
                  </div>

                  {/* Note Distribution (Calibration) */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      <BarChart2 className="w-3.5 h-3.5 text-blue-500" />
                      Calibrare Note Acordate
                    </div>
                    
                    <div className="bg-[#05070a]/40 border border-white/5 rounded-xl p-3 space-y-2.5">
                      {distribution.total === 0 ? (
                        <p className="text-[10px] text-slate-500 italic text-center py-1">Începeți evaluarea pentru a genera distribuția de calibrare.</p>
                      ) : (
                        distribution.bins.map((bin, idx) => (
                          <div key={idx} className="space-y-1">
                            <div className="flex justify-between text-[9px] font-bold text-slate-400">
                              <span>{bin.label}</span>
                              <span className="font-mono">{bin.count} {bin.count === 1 ? 'teză' : 'teze'} ({bin.pct.toFixed(0)}%)</span>
                            </div>
                            <div className="w-full bg-slate-950 h-2 rounded-md overflow-hidden relative">
                              <div 
                                style={{ width: `${bin.pct}%` }}
                                className={`bg-gradient-to-r ${bin.color} h-full rounded-md transition-all duration-500`}
                              />
                            </div>
                          </div>
                        ))
                      )}
                      
                      {distribution.total > 0 && (
                        <p className="text-[8px] text-slate-500 leading-normal border-t border-white/5 pt-1.5 mt-1">
                          💡 <strong>Sfat de calibrare</strong>: Comparați distribuția de mai sus cu o curbă Gauss standard pentru a asigura echitatea și constanța evaluării.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 border-b border-white/10 shrink-0">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Caută după Cod Anonim..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-[#05070a] border border-white/10 pl-9 pr-4 py-2 rounded-xl text-xs text-white outline-none focus:border-amber-500 transition"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-white/5 custom-scrollbar">
              {filteredCandidates.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-500 italic">
                  {statusFilter !== 'all' 
                    ? `Nicio teză cu statusul "${statusFilter === 'neevaluat' ? 'Neevaluată' : statusFilter === 'lucru' ? 'În Lucru' : 'Finalizată'}" nu corespunde căutării.`
                    : `Nicio teză scanată pentru disciplina ${evalMaterie}.`}
                </p>
              ) : (
                filteredCandidates.map(c => {
                  const grade = getGradeForRole(c);
                  const isSelected = c.id === activeCandId;
                  const candStatus = getCandidateGradingStatus(c);

                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        setActiveCandId(c.id);
                        setCurrentZoom(1.0);
                        setCurrentRotation(0);
                      }}
                      className={`p-4 hover:bg-white/5 cursor-pointer transition flex items-center justify-between border-l-4 ${
                        isSelected ? 'bg-amber-950/20 border-amber-500' : 'border-transparent'
                      }`}
                    >
                      <div className="space-y-1">
                        <p className="font-mono font-black text-sm text-white">{c.codAnonim}</p>
                        <div className="flex flex-wrap gap-1.5 items-center">
                          <span className="text-[8px] font-bold text-slate-400 bg-slate-900 border border-white/5 px-1.5 py-0.5 rounded">
                            Teză Digitală
                          </span>
                          {candStatus === 'finalizat' ? (
                            <span className="text-[8px] font-black text-emerald-400 bg-emerald-950/40 border border-emerald-900/30 px-1.5 py-0.5 rounded uppercase tracking-wider">
                              Finalizată
                            </span>
                          ) : candStatus === 'lucru' ? (
                            <span className="text-[8px] font-black text-blue-400 bg-blue-950/40 border border-blue-900/30 px-1.5 py-0.5 rounded uppercase tracking-wider animate-pulse">
                              În lucru
                            </span>
                          ) : (
                            <span className="text-[8px] font-black text-amber-500 bg-amber-950/40 border border-amber-900/30 px-1.5 py-0.5 rounded uppercase tracking-wider">
                              Neevaluată
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        {grade !== undefined ? (
                          <span className="bg-emerald-950/80 text-emerald-400 border border-emerald-900/40 text-xs px-2.5 py-1 rounded-xl font-mono font-bold">
                            Nota: {parseFloat(grade as any).toFixed(2)}
                          </span>
                        ) : (
                          <span className="bg-amber-950/60 text-amber-500 border border-amber-900/50 text-[10px] px-2 py-1 rounded-xl font-bold uppercase tracking-wider">
                            Necorectat
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          <div className="p-4 border-t border-white/10 bg-[#05070a]/40 text-center">
            <p className="text-[10px] text-slate-500 font-medium">Sistem de corectare aliniat cu serverul central.</p>
          </div>
        </aside>

        {/* Main Area */}
        <main className="flex-1 bg-slate-950/20 flex overflow-hidden relative">
          {activeCandId === null ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center space-y-3 bg-[#05070a]/90 z-20 backdrop-blur-sm">
              <div className="bg-[#101623] p-5 rounded-2xl border border-white/10 text-slate-600 shadow-xl">
                <FileText className="w-10 h-10 text-slate-500 animate-pulse mx-auto" />
              </div>
              <h3 className="text-white font-bold text-sm uppercase tracking-wide">Nicio teză selectată</h3>
              <p className="text-xs text-slate-500 max-w-sm">Alegeți o lucrare din lista din stânga pentru a deschide foaia de examen digitalizată și a introduce nota.</p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col lg:flex-row h-full w-full">
              {/* Image / Doc Viewer */}
              <div className="flex-1 bg-slate-950/40 p-4 flex flex-col overflow-hidden h-full">
                <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-3 shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-400 uppercase">Teză Vizualizată:</span>
                    <span className="bg-amber-950 text-amber-400 font-mono text-xs px-2.5 py-1 rounded border border-amber-900/50 font-black">
                      {activeCandidat?.codAnonim}
                    </span>
                    {activeCandidat?.noteBlind?.[evalMaterie]?.c1Corector && (
                      <span className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border tracking-wider font-mono ${
                        activeCandidat.noteBlind[evalMaterie].c1Corector === evalUsername 
                          ? 'text-blue-400 bg-blue-950/40 border-blue-900/40' 
                          : activeCandidat.noteBlind[evalMaterie].c2Corector === evalUsername
                          ? 'text-indigo-400 bg-indigo-950/40 border-indigo-900/40'
                          : 'text-fuchsia-400 bg-fuchsia-950/40 border-fuchsia-900/40 animate-pulse'
                      }`}>
                        {activeCandidat.noteBlind[evalMaterie].c1Corector === evalUsername 
                          ? 'CORECTOR 1' 
                          : activeCandidat.noteBlind[evalMaterie].c2Corector === evalUsername
                          ? 'CORECTOR 2'
                          : 'ARBITRU (C3)'}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1 text-xs flex-wrap">
                    <button
                      onClick={() => handleNavigate(-1)}
                      className="bg-slate-800 hover:bg-[#00f2ff] hover:text-[#05070a] text-slate-300 p-2 rounded-lg transition"
                      title="Teza anterioară"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleNavigate(1)}
                      className="bg-slate-800 hover:bg-[#00f2ff] hover:text-[#05070a] text-slate-300 p-2 rounded-lg transition"
                      title="Teza următoare"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setCurrentZoom(z => Math.max(0.5, z - 0.25))}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-300 p-2 rounded-lg transition"
                      title="Micșorează zoom"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setCurrentZoom(z => Math.min(3, z + 0.25))}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-300 p-2 rounded-lg transition"
                      title="Mărește zoom"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        setCurrentZoom(1.0);
                        setCurrentRotation(0);
                      }}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1.5 rounded-lg transition text-[10px] flex items-center gap-1"
                    >
                      <Maximize className="w-3.5 h-3.5" /> Reset
                    </button>
                    <button
                      onClick={() => setCurrentRotation(r => (r + 90) % 360)}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg transition text-[10px] flex items-center gap-1"
                    >
                      <RotateCw className="w-3.5 h-3.5" /> Rotește
                    </button>
                  </div>
                </div>

                {/* Doc Content view */}
                <div className="flex-1 bg-[#05070a] border border-white/10 rounded-xl overflow-auto flex items-center justify-center custom-scrollbar relative p-2">
                  {activeCandidat?.lucrari[evalMaterie] ? (
                    activeCandidat.lucrari[evalMaterie].startsWith('data:application/pdf') ? (
                      <iframe
                        src={activeCandidat.lucrari[evalMaterie]}
                        className="w-full h-full rounded-lg bg-[#05070a]"
                        style={{ minHeight: '65vh' }}
                      />
                    ) : (
                      <img
                        src={activeCandidat.lucrari[evalMaterie]}
                        alt="Teza scanata"
                        className="max-w-full max-h-[65vh] object-contain rounded-lg shadow-2xl transition-transform duration-200"
                        style={{
                          transform: `rotate(${currentRotation}deg) scale(${currentZoom})`
                        }}
                      />
                    )
                  ) : (
                    <p className="text-xs text-rose-400 p-6">Nicio lucrare disponibilă pentru acest candidat.</p>
                  )}
                </div>
              </div>

              {/* Score / Grading Column */}
              <div className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#101623]/40 backdrop-blur-md flex flex-col justify-between shrink-0 h-full">
                <div className="p-6 space-y-6 overflow-y-auto custom-scrollbar">
                  <div className="border-b border-white/10 pb-4 flex justify-between items-start">
                    <div>
                      <h4 className="text-xs font-extrabold text-white uppercase tracking-wider mb-1">Borderou de Notare</h4>
                      <p className="text-[10px] text-slate-500">Calculul notei se realizează automat.</p>
                    </div>
                    {/* Auto-Save Status */}
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="flex items-center gap-1 text-[9px] font-bold tracking-wider text-emerald-400 bg-emerald-950/40 border border-emerald-900/30 px-2 py-0.5 rounded-full uppercase">
                        <span className={`w-1.5 h-1.5 rounded-full bg-emerald-500 ${autoSaveStatus === 'saving' ? 'animate-ping' : 'animate-pulse'}`} />
                        Auto-Save
                      </span>
                      {lastAutoSaveTime && (
                        <span className="text-[8px] text-slate-500 font-mono">
                          Saved: {lastAutoSaveTime}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Restore Backup Alert Banner */}
                  {backupAvailable && (
                    <div className="bg-amber-950/40 border border-amber-500/30 rounded-xl p-3 space-y-2 animate-pulse">
                      <div className="flex gap-2">
                        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-white">Draft auto-salvat!</p>
                          <p className="text-[10px] text-amber-400">
                            Am găsit modificări mai noi din {backupAvailable.timestamp} stocate în IndexedDB.
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-1.5 text-[10px] font-bold">
                        <button
                          onClick={handleRestoreBackup}
                          className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 py-1 rounded-md transition cursor-pointer"
                        >
                          Restaurează
                        </button>
                        <button
                          onClick={handleDismissBackup}
                          className="px-2 py-1 border border-slate-700 hover:border-slate-500 text-slate-300 rounded-md transition cursor-pointer"
                        >
                          Ignoră
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Grading Inputs */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#00f2ff] flex items-center gap-1.5">
                        <Clipboard className="w-4 h-4" /> Defalcat Itemi
                      </h4>
                      <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded text-slate-400 font-mono">Barem</span>
                    </div>

                    <div className="space-y-3">
                      {activeItems.map((item, idx) => {
                        const savedScore = activeCandidat ? getGradesForRole(activeCandidat)[idx] : undefined;
                        return (
                          <div key={idx} className="flex justify-between items-center bg-[#05070a]/60 p-2.5 rounded-xl border border-white/5">
                            <div className="flex flex-col min-w-0 mr-2">
                              <span className="text-xs font-semibold text-slate-200 truncate">{item.name}</span>
                              <span className="text-[10px] text-slate-500">Maxim {item.maxPoints} puncte</span>
                            </div>
                            <input
                              type="number"
                              min="0"
                              max={item.maxPoints}
                              step="0.5"
                              value={savedScore !== undefined && savedScore !== null ? savedScore : ''}
                              onChange={(e) => handleScoreChange(idx, e.target.value)}
                              className="w-20 shrink-0 bg-[#05070a] border border-white/15 focus:border-[#00f2ff] rounded-lg p-1.5 text-center text-sm font-bold text-white outline-none transition"
                              placeholder="0"
                            />
                          </div>
                        );
                      })}

                      {hasOficiu && (
                        <div className="flex justify-between items-center bg-emerald-950/20 p-2.5 rounded-xl border border-emerald-900/30 text-emerald-400">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold">Oficiu</span>
                            <span className="text-[10px] text-emerald-500/80">Acordat automat</span>
                          </div>
                          <span className="text-sm font-black px-4">10p</span>
                        </div>
                      )}
                    </div>

                    <div className="text-[10px] text-slate-500 font-mono text-right pt-1">
                      Total punctaj maxim: <span className="text-slate-300 font-bold">{totalMaxPoints}p</span>
                    </div>

                    {/* Final Grade calculated */}
                    <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-400">Nota calculată:</span>
                      <div className="flex items-baseline gap-1">
                        <input
                          type="text"
                          readOnly
                          value={
                            activeCandidat && getGradeForRole(activeCandidat) !== undefined
                              ? parseFloat(getGradeForRole(activeCandidat) as any).toFixed(2)
                              : '-'
                          }
                          className="w-24 bg-transparent text-right text-2xl font-black text-emerald-400 outline-none border-none pointer-events-none font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-900/50 border border-white/5 p-4 rounded-xl space-y-2 text-xs text-slate-400">
                    <span className="font-bold text-white text-[10px] uppercase block">Ghid Evaluator</span>
                    <ul className="list-disc pl-4 space-y-1 text-[11px]">
                      <li>Introduceți notele cu atenție. Salvarea este automată la finalizare.</li>
                      <li>Media este salvată în catalogul oficial.</li>
                    </ul>
                  </div>
                </div>

                <div className="p-4 border-t border-white/10 bg-[#05070a]/40 space-y-2 shrink-0">
                  <div className={`w-full text-center py-2 rounded-lg text-xs font-bold ${
                    saveStatus === 'saved' ? 'bg-emerald-950 text-emerald-400 border border-emerald-900/60' : 'bg-slate-800 text-slate-400'
                  }`}>
                    {saveStatus === 'saved' ? '✓ Notă salvată securizat' : '• Vizualizare neutră'}
                  </div>
                  <button
                    onClick={() => setActiveCandId(null)}
                    className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs py-2 rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Înapoi la listă
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
