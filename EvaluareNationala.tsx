import React, { useState, useMemo } from 'react';
import { Candidat, Profesor, ItemiDisciplina, StatusEvaluare, Sesiune, AuditLogEntry, NotareCorector, EvaluareNationala as EvaluareNationalaType } from '../types';
import { 
  QrCode, Clipboard, UserCheck, Shield, Users, Edit3, 
  CheckCircle2, FileSpreadsheet, Eye, Scale, Download, 
  AlertTriangle, Check, RefreshCw, Lock, HelpCircle, GraduationCap, Copy, Calendar
} from 'lucide-react';
import { motion } from 'motion/react';
import { calculeazaNotaRunda, genereazaCodScanare } from '../utils';
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';

// Setup pdfMake Fonts
const getVfs = (fontsObj: any): any => {
  if (!fontsObj) return {};
  if (fontsObj.pdfMake && fontsObj.pdfMake.vfs) return fontsObj.pdfMake.vfs;
  if (fontsObj.vfs) return fontsObj.vfs;
  if (fontsObj.default) {
    const def = fontsObj.default;
    if (def.pdfMake && def.pdfMake.vfs) return def.pdfMake.vfs;
    if (def.vfs) return def.vfs;
  }
  return {};
};
const pdfMakeActual = (pdfMake as any)?.default || pdfMake;
const vfs = getVfs(pdfFonts);

if (pdfMakeActual) {
  (pdfMakeActual as any).vfs = vfs;
}

if (pdfMake) {
  (pdfMake as any).vfs = vfs;
}

const statusRO: Record<string, string> = {
  nescanata: 'Nescanată',
  scanata: 'Scanată',
  in_evaluare: 'În Evaluare (C1/C2)',
  diferenta_mare: 'Diferență Mare (Arbitraj C3/C4)',
  evaluata: 'Evaluată',
  in_evaluare_contestatie: 'În Evaluare Contestație',
  diferenta_mare_contestatie: "Diferență Contestație (C3'/C4')",
  finalizata: 'Notă Finală Stabilită',
  resecretizata: 'Resecretizată / Reevaluare',
  definitiva: 'Notă Finală Stabilită',
  in_contestatie: 'În Evaluare Contestație',
  contestata: 'Contestată',
  afisata: 'Afișată'
};

interface EvaluareNationalaProps {
  candidati: Candidat[];
  discipline: string[];
  profesori: Profesor[];
  disciplineItems: Record<string, ItemiDisciplina[]>;
  dezvaluireActiva: boolean;
  activeSesiune: Sesiune | null;
  onUpdateCandidat: (updated: Candidat) => Promise<void>;
  onLogAudit: (actiune: AuditLogEntry['actiune'], actor: string, detalii: string) => Promise<void>;
  onAddNotification: (msg: string, type: 'info' | 'warning' | 'error') => Promise<void>;
  readOnly?: boolean;
}

export default function EvaluareNationala({
  candidati,
  discipline,
  profesori,
  disciplineItems,
  dezvaluireActiva,
  activeSesiune,
  onUpdateCandidat,
  onLogAudit,
  onAddNotification,
  readOnly = false
}: EvaluareNationalaProps) {
  const [activeStage, setActiveStage] = useState<number>(0);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Corector selections for each stage
  const [selectedC1C2Corector, setSelectedC1C2Corector] = useState<string>('');
  const [selectedContCorector, setSelectedContCorector] = useState<string>('');
  const [selectedResecCorector, setSelectedResecCorector] = useState<string>('');

  // Sub-tabs for stages 2, 4, 5
  const [subTab2, setSubTab2] = useState<'repartizare' | 'notare'>('repartizare');
  const [subTab4, setSubTab4] = useState<'depunere' | 'repartizare' | 'notare'>('depunere');
  const [subTab5, setSubTab5] = useState<'repartizare' | 'notare'>('repartizare');

  // Public Search Section State
  const [publicSearchCode, setPublicSearchCode] = useState<string>('');
  const [publicResult, setPublicResult] = useState<Candidat | null>(null);
  const [publicSearchError, setPublicSearchError] = useState<string>('');

  // Timeline Modal State
  const [timelineCandidat, setTimelineCandidat] = useState<Candidat | null>(null);
  const [timelineDisc, setTimelineDisc] = useState<string>('');

  // Candidates who are marked as present
  const presentCandidati = useMemo(() => {
    return candidati.filter(c => c.prezenta === 'Prezent');
  }, [candidati]);

  // Evaluator teachers
  const evaluatori = useMemo(() => {
    return profesori.filter(p => p.tip === 'evaluator');
  }, [profesori]);

  // Handle Copy of codScanare
  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1500);
    onAddNotification(`Cod scanare ${code} copiat în clipboard!`, 'info');
  };

  // Stage 1: Individual Scan
  const handleScanSingle = async (candidat: Candidat, disc: string) => {
    const updated = JSON.parse(JSON.stringify(candidat)) as Candidat;
    if (!updated.codScanare) {
      updated.codScanare = genereazaCodScanare('IS');
    }
    if (!updated.evaluariNationale) {
      updated.evaluariNationale = {};
    }
    
    const now = new Date().toISOString();
    updated.evaluariNationale[disc] = {
      disciplina: disc,
      status: 'scanata',
      istoricStatus: [
        {
          status: 'scanata',
          timestamp: now,
          actor: 'Operator Scanare',
          motiv: 'Lucrare înregistrată și scanată'
        }
      ]
    };

    await onUpdateCandidat(updated);
    await onLogAudit('CANDIDAT', 'Operator Scanare', `Scanat lucrare candidat ${candidat.codAnonim}, disciplina ${disc}, cod scanare ${updated.codScanare}`);
    onAddNotification(`Lucrare scanată cu succes pentru ${candidat.codAnonim} (${disc})`, 'info');
  };

  // Stage 1: Scan All Bulk
  const handleScanAll = async () => {
    let count = 0;
    for (const c of presentCandidati) {
      const updated = JSON.parse(JSON.stringify(c)) as Candidat;
      let changed = false;

      if (!updated.codScanare) {
        updated.codScanare = genereazaCodScanare('IS');
      }

      for (const disc of discipline) {
        if (!updated.evaluariNationale) {
          updated.evaluariNationale = {};
        }
        if (!updated.evaluariNationale[disc] || updated.evaluariNationale[disc].status === 'nescanata') {
          const now = new Date().toISOString();
          updated.evaluariNationale[disc] = {
            disciplina: disc,
            status: 'scanata',
            istoricStatus: [
              {
                status: 'scanata',
                timestamp: now,
                actor: 'Operator Scanare',
                motiv: 'Scanare în masă automată'
              }
            ]
          };
          changed = true;
          count++;
        }
      }

      if (changed) {
        await onUpdateCandidat(updated);
      }
    }

    if (count > 0) {
      onAddNotification(`Scanare în masă finalizată: ${count} lucrări înregistrate.`, 'info');
      await onLogAudit('CANDIDAT', 'Operator Scanare', `Scanat bulk ${count} lucrări în comisie.`);
    } else {
      onAddNotification(`Toate lucrările sunt deja scanate.`, 'warning');
    }
  };

  // Stage 2 & 4 & 5: Auto-allocations
  const handleAutoRepartizare = async (disc: string, type: 'initial' | 'contestatie' | 'resecretizare') => {
    let count = 0;
    const now = new Date().toISOString();

    for (const cand of presentCandidati) {
      const evalNat = cand.evaluariNationale?.[disc];
      if (!evalNat) continue;

      const candJudet = cand.codScanare?.substring(0, 2) || (cand as any).judet || 'IS';
      const availableEvaluatori = evaluatori.filter(p => p.disciplina === disc);

      if (type === 'initial' && evalNat.status === 'scanata') {
        let filtered = availableEvaluatori.filter(p => p.judet && p.judet !== candJudet);
        if (filtered.length < 2) filtered = availableEvaluatori;

        if (filtered.length >= 2) {
          const c1Prof = filtered[0];
          const c2Prof = filtered[1];

          const updated = JSON.parse(JSON.stringify(cand)) as Candidat;
          updated.evaluariNationale![disc] = {
            ...updated.evaluariNationale![disc],
            status: 'in_evaluare',
            c1: {
              corectorUsername: c1Prof.username,
              corectorNume: c1Prof.nume,
              judet: c1Prof.judet || 'IS',
              noteItemi: {},
              total: null,
              timestamp: now,
              finalizata: false
            },
            c2: {
              corectorUsername: c2Prof.username,
              corectorNume: c2Prof.nume,
              judet: c2Prof.judet || 'IS',
              noteItemi: {},
              total: null,
              timestamp: now,
              finalizata: false
            },
            istoricStatus: [
              ...(updated.evaluariNationale![disc].istoricStatus || []),
              {
                status: 'in_evaluare',
                timestamp: now,
                actor: 'Distribuitor Automat',
                motiv: `Repartizat C1: ${c1Prof.nume} (${c1Prof.judet || 'IS'}) și C2: ${c2Prof.nume} (${c2Prof.judet || 'IS'})`
              }
            ]
          };
          await onUpdateCandidat(updated);
          count++;
        }
      } else if (type === 'contestatie' && evalNat.status === 'contestata') {
        const origC1 = evalNat.c1?.corectorUsername;
        const origC2 = evalNat.c2?.corectorUsername;
        const origC3 = evalNat.c3?.corectorUsername;
        const origC4 = evalNat.c4?.corectorUsername;

        // Exclude original corectors
        const possibleContestEvs = availableEvaluatori.filter(p => 
          p.username !== origC1 && p.username !== origC2 && p.username !== origC3 && p.username !== origC4
        );

        let filtered = possibleContestEvs.filter(p => p.judet && p.judet !== candJudet);
        if (filtered.length < 2) filtered = possibleContestEvs;

        if (filtered.length >= 2) {
          const c1pProf = filtered[0];
          const c2pProf = filtered[1];

          const updated = JSON.parse(JSON.stringify(cand)) as Candidat;
          updated.evaluariNationale![disc] = {
            ...updated.evaluariNationale![disc],
            status: 'in_contestatie',
            c1p: {
              corectorUsername: c1pProf.username,
              corectorNume: c1pProf.nume,
              judet: c1pProf.judet || 'IS',
              noteItemi: {},
              total: null,
              timestamp: now,
              finalizata: false
            },
            c2p: {
              corectorUsername: c2pProf.username,
              corectorNume: c2pProf.nume,
              judet: c2pProf.judet || 'IS',
              noteItemi: {},
              total: null,
              timestamp: now,
              finalizata: false
            },
            istoricStatus: [
              ...(updated.evaluariNationale![disc].istoricStatus || []),
              {
                status: 'in_contestatie',
                timestamp: now,
                actor: 'Distribuitor Automat',
                motiv: `Repartizat contestații C1': ${c1pProf.nume} și C2': ${c2pProf.nume}`
              }
            ]
          };
          await onUpdateCandidat(updated);
          count++;
        }
      } else if (type === 'resecretizare' && evalNat.status === 'resecretizata' && !evalNat.c1r) {
        const origUsers = [
          evalNat.c1?.corectorUsername, evalNat.c2?.corectorUsername,
          evalNat.c3?.corectorUsername, evalNat.c4?.corectorUsername,
          evalNat.c1p?.corectorUsername, evalNat.c2p?.corectorUsername,
          evalNat.c3p?.corectorUsername, evalNat.c4p?.corectorUsername
        ].filter(Boolean);

        const possibleResecEvs = availableEvaluatori.filter(p => !origUsers.includes(p.username));

        let filtered = possibleResecEvs.filter(p => p.judet && p.judet !== candJudet);
        if (filtered.length < 2) filtered = possibleResecEvs;

        if (filtered.length >= 2) {
          const c1rProf = filtered[0];
          const c2rProf = filtered[1];

          const updated = JSON.parse(JSON.stringify(cand)) as Candidat;
          updated.evaluariNationale![disc] = {
            ...updated.evaluariNationale![disc],
            c1r: {
              corectorUsername: c1rProf.username,
              corectorNume: c1rProf.nume,
              judet: c1rProf.judet || 'IS',
              noteItemi: {},
              total: null,
              timestamp: now,
              finalizata: false
            },
            c2r: {
              corectorUsername: c2rProf.username,
              corectorNume: c2rProf.nume,
              judet: c2rProf.judet || 'IS',
              noteItemi: {},
              total: null,
              timestamp: now,
              finalizata: false
            },
            istoricStatus: [
              ...(updated.evaluariNationale![disc].istoricStatus || []),
              {
                status: 'resecretizata',
                timestamp: now,
                actor: 'Distribuitor Automat',
                motiv: `Repartizat resecretizare C1r: ${c1rProf.nume} și C2r: ${c2rProf.nume}`
              }
            ]
          };
          await onUpdateCandidat(updated);
          count++;
        }
      }
    }

    if (count > 0) {
      onAddNotification(`S-au repartizat automat ${count} lucrări pentru ${disc}!`, 'info');
      await onLogAudit('REPARTIZARE', 'Admin', `Repartizat automat ${count} lucrări la ${disc} (${type})`);
    } else {
      onAddNotification(`Nu s-au găsit lucrări eligibile de repartizat pentru ${disc}.`, 'warning');
    }
  };

  // Stage 2, 4, 5: Manual scoring input changes
  const handleSaveItemGrade = async (
    candidat: Candidat, 
    disc: string, 
    roleKey: 'c1' | 'c2' | 'c3' | 'c4' | 'c1p' | 'c2p' | 'c3p' | 'c4p' | 'c1r' | 'c2r' | 'c3r' | 'c4r', 
    itemIdx: number, 
    valStr: string
  ) => {
    const maxPts = disciplineItems[disc]?.[itemIdx]?.maxPoints ?? 30;
    const numVal = valStr === '' ? null : Math.min(maxPts, Math.max(0, parseInt(valStr) || 0));

    const updated = JSON.parse(JSON.stringify(candidat)) as Candidat;
    if (!updated.evaluariNationale) updated.evaluariNationale = {};
    if (!updated.evaluariNationale[disc]) {
      updated.evaluariNationale[disc] = { disciplina: disc, status: 'in_evaluare', istoricStatus: [] };
    }

    const r = updated.evaluariNationale[disc][roleKey];
    if (r) {
      r.noteItemi[itemIdx] = numVal;

      const items = disciplineItems[disc] || [
        { name: 'Subiectul I', maxPoints: 30 },
        { name: 'Subiectul II', maxPoints: 30 },
        { name: 'Subiectul III', maxPoints: 30 }
      ];

      let sum = 0;
      let allFilled = true;
      items.forEach((_, idx) => {
        const score = r.noteItemi[idx];
        if (score === undefined || score === null) {
          allFilled = false;
        } else {
          sum += score;
        }
      });
      r.total = allFilled ? sum : null;
    }

    await onUpdateCandidat(updated);
  };

  // Stage 2, 4, 5: Finalize scoring block
  const handleFinalizeGrading = async (
    candidat: Candidat, 
    disc: string, 
    roleKey: 'c1' | 'c2' | 'c3' | 'c4' | 'c1p' | 'c2p' | 'c3p' | 'c4p' | 'c1r' | 'c2r' | 'c3r' | 'c4r'
  ) => {
    const updated = JSON.parse(JSON.stringify(candidat)) as Candidat;
    const evalNat = updated.evaluariNationale?.[disc];
    if (!evalNat) return;

    const r = evalNat[roleKey];
    if (!r) return;

    r.finalizata = true;
    r.timestamp = new Date().toISOString();
    const now = new Date().toISOString();

    // 1. Initial Evaluation Checks
    if (['c1', 'c2', 'c3', 'c4'].includes(roleKey)) {
      if (evalNat.c1?.finalizata && evalNat.c2?.finalizata) {
        const n1 = evalNat.c1.total ?? 0;
        const n2 = evalNat.c2.total ?? 0;
        const diff = Math.abs(n1 - n2);

        if (diff <= 1) {
          const res = calculeazaNotaRunda(evalNat.c1, evalNat.c2);
          if (res) {
            evalNat.notaInitiala = res.nota;
            evalNat.status = 'evaluata';
            evalNat.istoricStatus.push({
              status: 'evaluata',
              timestamp: now,
              actor: 'Sistem',
              motiv: `Evaluare inițială finalizată conform Scenariului A (nota: ${res.nota.toFixed(2)})`
            });
            onAddNotification(`Lucrare evaluată: ${updated.codAnonim} (${disc}) -> Nota inițială ${res.nota.toFixed(2)}`, 'info');
          }
        } else {
          if (evalNat.c3?.finalizata && evalNat.c4?.finalizata) {
            const res = calculeazaNotaRunda(evalNat.c1, evalNat.c2, evalNat.c3, evalNat.c4);
            if (res) {
              evalNat.notaInitiala = res.nota;
              evalNat.status = 'evaluata';
              evalNat.istoricStatus.push({
                status: 'evaluata',
                timestamp: now,
                actor: 'Sistem',
                motiv: `Arbitraj finalizat conform Scenariului B cu C3/C4 (nota: ${res.nota.toFixed(2)})`
              });
              onAddNotification(`Arbitraj finalizat pentru ${updated.codAnonim} (${disc}) -> Nota ${res.nota.toFixed(2)}`, 'info');
            }
          } else {
            evalNat.status = 'diferenta_mare';
            evalNat.istoricStatus.push({
              status: 'diferenta_mare',
              timestamp: now,
              actor: 'Sistem',
              motiv: `Diferență mare detected între C1 (${n1}p) și C2 (${n2}p). Necesită arbitraj.`
            });
            onAddNotification(`Lucrarea ${updated.codAnonim} (${disc}) are diferență mare (>1p). Necesită arbitraj.`, 'warning');
          }
        }
      }
    }

    // 2. Contestation Checks
    else if (['c1p', 'c2p', 'c3p', 'c4p'].includes(roleKey)) {
      if (evalNat.c1p?.finalizata && evalNat.c2p?.finalizata) {
        const n1 = evalNat.c1p.total ?? 0;
        const n2 = evalNat.c2p.total ?? 0;
        const diff = Math.abs(n1 - n2);

        if (diff <= 1) {
          const res = calculeazaNotaRunda(evalNat.c1p, evalNat.c2p);
          if (res) {
            evalNat.notaContestatie = res.nota;
            const notaInit = evalNat.notaInitiala ?? 0;
            const absoluteDiff = Math.abs(notaInit - res.nota);

            if (absoluteDiff > 1.5) {
              evalNat.status = 'resecretizata';
              evalNat.istoricStatus.push({
                status: 'resecretizata',
                timestamp: now,
                actor: 'Sistem',
                motiv: `Diferență contestație > 1.5p (Inițială: ${notaInit.toFixed(2)} vs Contestație: ${res.nota.toFixed(2)}). Necesită resecretizare.`
              });
              onAddNotification(`Lucrarea ${updated.codAnonim} (${disc}) merge la resecretizare (dif ${absoluteDiff.toFixed(2)}p).`, 'error');
            } else {
              evalNat.status = 'definitiva';
              evalNat.istoricStatus.push({
                status: 'definitiva',
                timestamp: now,
                actor: 'Sistem',
                motiv: `Contestație soluționată definitiv conform Scenariului A (nota: ${res.nota.toFixed(2)})`
              });
              onAddNotification(`Contestație soluționată: ${updated.codAnonim} (${disc}) -> Nota ${res.nota.toFixed(2)}`, 'info');
            }
          }
        } else {
          if (evalNat.c3p?.finalizata && evalNat.c4p?.finalizata) {
            const res = calculeazaNotaRunda(evalNat.c1p, evalNat.c2p, evalNat.c3p, evalNat.c4p);
            if (res) {
              evalNat.notaContestatie = res.nota;
              const notaInit = evalNat.notaInitiala ?? 0;
              const absoluteDiff = Math.abs(notaInit - res.nota);

              if (absoluteDiff > 1.5) {
                evalNat.status = 'resecretizata';
                evalNat.istoricStatus.push({
                  status: 'resecretizata',
                  timestamp: now,
                  actor: 'Sistem',
                  motiv: `Diferență contestație > 1.5p din arbitraj. Necesită resecretizare.`
                });
                onAddNotification(`Lucrarea ${updated.codAnonim} (${disc}) merge la resecretizare după arbitraj contestație.`, 'error');
              } else {
                evalNat.status = 'definitiva';
                evalNat.istoricStatus.push({
                  status: 'definitiva',
                  timestamp: now,
                  actor: 'Sistem',
                  motiv: `Contestație soluționată prin arbitraj Scenariul B (nota: ${res.nota.toFixed(2)})`
                });
                onAddNotification(`Contestație soluționată (arbitraj): ${updated.codAnonim} (${disc}) -> Nota ${res.nota.toFixed(2)}`, 'info');
              }
            }
          } else {
            evalNat.status = 'diferenta_mare_contestatie';
            evalNat.istoricStatus.push({
              status: 'diferenta_mare_contestatie',
              timestamp: now,
              actor: 'Sistem',
              motiv: `Diferență mare contestație între C1' (${n1}p) și C2' (${n2}p). Necesită arbitraj.`
            });
            onAddNotification(`Diferență mare contestații pentru ${updated.codAnonim} (${disc}). Necesită arbitraj (C3'/C4').`, 'warning');
          }
        }
      }
    }

    // 3. Resecretization Checks
    else if (['c1r', 'c2r', 'c3r', 'c4r'].includes(roleKey)) {
      if (evalNat.c1r?.finalizata && evalNat.c2r?.finalizata) {
        const n1 = evalNat.c1r.total ?? 0;
        const n2 = evalNat.c2r.total ?? 0;
        const diff = Math.abs(n1 - n2);

        if (diff <= 1) {
          const res = calculeazaNotaRunda(evalNat.c1r, evalNat.c2r);
          if (res) {
            evalNat.notaResecretizare = res.nota;
            evalNat.status = 'definitiva';
            evalNat.istoricStatus.push({
              status: 'definitiva',
              timestamp: now,
              actor: 'Sistem',
              motiv: `Resecretizare finalizată conform Scenariului A (nota: ${res.nota.toFixed(2)})`
            });
            onAddNotification(`Resecretizare finalizată: ${updated.codAnonim} (${disc}) -> Nota ${res.nota.toFixed(2)}`, 'info');
          }
        } else {
          if (evalNat.c3r?.finalizata && evalNat.c4r?.finalizata) {
            const res = calculeazaNotaRunda(evalNat.c1r, evalNat.c2r, evalNat.c3r, evalNat.c4r);
            if (res) {
              evalNat.notaResecretizare = res.nota;
              evalNat.status = 'definitiva';
              evalNat.istoricStatus.push({
                status: 'definitiva',
                timestamp: now,
                actor: 'Sistem',
                motiv: `Resecretizare finalizată conform Scenariului B cu arbitraj (nota: ${res.nota.toFixed(2)})`
              });
              onAddNotification(`Resecretizare finalizată cu arbitraj: ${updated.codAnonim} (${disc}) -> Nota ${res.nota.toFixed(2)}`, 'info');
            }
          } else {
            // Note: stay in resecretizata but with difference flag or keep as is for C3r/C4r assignment
            evalNat.istoricStatus.push({
              status: 'resecretizata',
              timestamp: now,
              actor: 'Sistem',
              motiv: `Diferență mare la resecretizare între C1r (${n1}p) și C2r (${n2}p). Necesită arbitraj resecretizare.`
            });
            onAddNotification(`Diferență mare la resecretizare pentru ${updated.codAnonim} (${disc}). Necesită arbitraj (C3r/C4r).`, 'warning');
          }
        }
      }
    }

    await onUpdateCandidat(updated);
    await onLogAudit('NOTARE', 'Evaluator', `Corectorul ${r.corectorNume} a finalizat și sigilat borderoul electronic pentru lucrarea ${updated.codAnonim} la ${disc}`);
  };

  // Stage 2: Nominate C3 & C4 (Admin Arbitrator selection)
  const handleNominateC3C4 = async (candidat: Candidat, disc: string) => {
    const evalNat = candidat.evaluariNationale?.[disc];
    if (!evalNat) return;

    const candJudet = candidat.codScanare?.substring(0, 2) || (candidat as any).judet || 'IS';
    const c1User = evalNat.c1?.corectorUsername;
    const c2User = evalNat.c2?.corectorUsername;

    const available = evaluatori.filter(p => p.disciplina === disc && p.username !== c1User && p.username !== c2User);
    let filtered = available.filter(p => p.judet && p.judet !== candJudet);
    if (filtered.length < 2) filtered = available;

    if (filtered.length < 2) {
      onAddNotification(`Nu există suficienți evaluatori diferiți pentru C3 și C4 la ${disc}!`, 'error');
      return;
    }

    const c3Prof = filtered[0];
    const c4Prof = filtered[1];
    const now = new Date().toISOString();

    const updated = JSON.parse(JSON.stringify(candidat)) as Candidat;
    updated.evaluariNationale![disc] = {
      ...updated.evaluariNationale![disc],
      c3: {
        corectorUsername: c3Prof.username,
        corectorNume: c3Prof.nume,
        judet: c3Prof.judet || 'IS',
        noteItemi: {},
        total: null,
        timestamp: now,
        finalizata: false
      },
      c4: {
        corectorUsername: c4Prof.username,
        corectorNume: c4Prof.nume,
        judet: c4Prof.judet || 'IS',
        noteItemi: {},
        total: null,
        timestamp: now,
        finalizata: false
      },
      status: 'in_evaluare', // reset to in_evaluare to allow grading in UI
      istoricStatus: [
        ...(updated.evaluariNationale![disc].istoricStatus || []),
        {
          status: 'in_evaluare',
          timestamp: now,
          actor: 'Operator Arbitraj',
          motiv: `Nominalizat arbitraj C3: ${c3Prof.nume} și C4: ${c4Prof.nume}`
        }
      ]
    };

    await onUpdateCandidat(updated);
    onAddNotification(`S-au nominalizat arbitrii C3 (${c3Prof.nume}) și C4 (${c4Prof.nume}) pentru ${candidat.codAnonim}.`, 'info');
    await onLogAudit('REPARTIZARE', 'Admin', `Nominalizat C3/C4 pentru candidatul ${candidat.codAnonim}, disciplina ${disc}`);
  };

  // Stage 4: Nominate C3' & C4' Contestation Arbitrators
  const handleNominateC3pC4p = async (candidat: Candidat, disc: string) => {
    const evalNat = candidat.evaluariNationale?.[disc];
    if (!evalNat) return;

    const candJudet = candidat.codScanare?.substring(0, 2) || (candidat as any).judet || 'IS';
    const c1User = evalNat.c1?.corectorUsername;
    const c2User = evalNat.c2?.corectorUsername;
    const c1pUser = evalNat.c1p?.corectorUsername;
    const c2pUser = evalNat.c2p?.corectorUsername;

    const excluded = [c1User, c2User, c1pUser, c2pUser];
    const available = evaluatori.filter(p => p.disciplina === disc && !excluded.includes(p.username));
    let filtered = available.filter(p => p.judet && p.judet !== candJudet);
    if (filtered.length < 2) filtered = available;

    if (filtered.length < 2) {
      onAddNotification(`Nu există suficienți evaluatori independenți pentru C3' și C4' la contestații!`, 'error');
      return;
    }

    const c3pProf = filtered[0];
    const c4pProf = filtered[1];
    const now = new Date().toISOString();

    const updated = JSON.parse(JSON.stringify(candidat)) as Candidat;
    updated.evaluariNationale![disc] = {
      ...updated.evaluariNationale![disc],
      c3p: {
        corectorUsername: c3pProf.username,
        corectorNume: c3pProf.nume,
        judet: c3pProf.judet || 'IS',
        noteItemi: {},
        total: null,
        timestamp: now,
        finalizata: false
      },
      c4p: {
        corectorUsername: c4pProf.username,
        corectorNume: c4pProf.nume,
        judet: c4pProf.judet || 'IS',
        noteItemi: {},
        total: null,
        timestamp: now,
        finalizata: false
      },
      status: 'in_contestatie',
      istoricStatus: [
        ...(updated.evaluariNationale![disc].istoricStatus || []),
        {
          status: 'in_contestatie',
          timestamp: now,
          actor: 'Operator Arbitraj',
          motiv: `Nominalizat arbitraj contestație C3': ${c3pProf.nume} și C4': ${c4pProf.nume}`
        }
      ]
    };

    await onUpdateCandidat(updated);
    onAddNotification(`S-au nominalizat arbitrii de contestație C3' (${c3pProf.nume}) și C4' (${c4pProf.nume}) pentru ${candidat.codAnonim}.`, 'info');
    await onLogAudit('REPARTIZARE', 'Admin', `Nominalizat C3'/C4' contestație pentru ${candidat.codAnonim}, disciplina ${disc}`);
  };

  // Stage 5: Nominate C3r & C4r Resecretization Arbitrators
  const handleNominateC3rC4r = async (candidat: Candidat, disc: string) => {
    const evalNat = candidat.evaluariNationale?.[disc];
    if (!evalNat) return;

    const candJudet = candidat.codScanare?.substring(0, 2) || (candidat as any).judet || 'IS';
    const excluded = [
      evalNat.c1?.corectorUsername, evalNat.c2?.corectorUsername,
      evalNat.c3?.corectorUsername, evalNat.c4?.corectorUsername,
      evalNat.c1p?.corectorUsername, evalNat.c2p?.corectorUsername,
      evalNat.c3p?.corectorUsername, evalNat.c4p?.corectorUsername,
      evalNat.c1r?.corectorUsername, evalNat.c2r?.corectorUsername
    ].filter(Boolean);

    const available = evaluatori.filter(p => p.disciplina === disc && !excluded.includes(p.username));
    let filtered = available.filter(p => p.judet && p.judet !== candJudet);
    if (filtered.length < 2) filtered = available;

    if (filtered.length < 2) {
      onAddNotification(`Nu există suficienți evaluatori independenți pentru C3r și C4r la resecretizare!`, 'error');
      return;
    }

    const c3rProf = filtered[0];
    const c4rProf = filtered[1];
    const now = new Date().toISOString();

    const updated = JSON.parse(JSON.stringify(candidat)) as Candidat;
    updated.evaluariNationale![disc] = {
      ...updated.evaluariNationale![disc],
      c3r: {
        corectorUsername: c3rProf.username,
        corectorNume: c3rProf.nume,
        judet: c3rProf.judet || 'IS',
        noteItemi: {},
        total: null,
        timestamp: now,
        finalizata: false
      },
      c4r: {
        corectorUsername: c4rProf.username,
        corectorNume: c4rProf.nume,
        judet: c4rProf.judet || 'IS',
        noteItemi: {},
        total: null,
        timestamp: now,
        finalizata: false
      },
      status: 'resecretizata',
      istoricStatus: [
        ...(updated.evaluariNationale![disc].istoricStatus || []),
        {
          status: 'resecretizata',
          timestamp: now,
          actor: 'Operator Arbitraj',
          motiv: `Nominalizat arbitraj resecretizare C3r: ${c3rProf.nume} și C4r: ${c4rProf.nume}`
        }
      ]
    };

    await onUpdateCandidat(updated);
    onAddNotification(`S-au nominalizat arbitrii de resecretizare C3r (${c3rProf.nume}) și C4r (${c4rProf.nume}) pentru ${candidat.codAnonim}.`, 'info');
    await onLogAudit('REPARTIZARE', 'Admin', `Nominalizat C3r/C4r resecretizare pentru ${candidat.codAnonim}, disciplina ${disc}`);
  };

  // Stage 3: Publish Results
  const handlePublishResults = async (disc: string) => {
    let count = 0;
    const now = new Date().toISOString();

    for (const cand of presentCandidati) {
      const evalNat = cand.evaluariNationale?.[disc];
      if (evalNat && evalNat.status === 'evaluata') {
        const updated = JSON.parse(JSON.stringify(cand)) as Candidat;
        updated.evaluariNationale![disc] = {
          ...updated.evaluariNationale![disc],
          status: 'afisata',
          istoricStatus: [
            ...(updated.evaluariNationale![disc].istoricStatus || []),
            {
              status: 'afisata',
              timestamp: now,
              actor: 'Comisia de Examen',
              motiv: 'Note inițiale publicate oficial în catalogul public anonimizat'
            }
          ]
        };
        await onUpdateCandidat(updated);
        count++;
      }
    }

    onAddNotification(`S-au publicat rezultatele pentru ${count} candidați la disciplina ${disc}!`, 'info');
    await onLogAudit('EXPORT', 'Admin', `Publicat rezultate inițiale pentru disciplina ${disc}`);
  };

  // Stage 3: Public Search
  const handlePublicSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPublicSearchError('');
    setPublicResult(null);

    const cleanCode = publicSearchCode.trim().toUpperCase();
    if (!cleanCode) {
      setPublicSearchError('Vă rugăm să introduceți un cod valid.');
      return;
    }

    const found = candidati.find(c => c.codScanare === cleanCode);
    if (!found) {
      setPublicSearchError('Codul individual introdus nu a fost găsit sau rezultatele nu au fost publicate.');
      return;
    }

    setPublicResult(found);
  };

  // Stage 4: File contestation
  const handleDepuneContestatie = async (candidat: Candidat, disc: string, motivatie: string) => {
    const updated = JSON.parse(JSON.stringify(candidat)) as Candidat;
    const evalNat = updated.evaluariNationale?.[disc];
    if (!evalNat) return;

    const now = new Date().toISOString();
    updated.evaluariNationale![disc] = {
      ...evalNat,
      status: 'contestata',
      declaratieRiscAcceptata: true,
      motivatieContestatie: motivatie,
      istoricStatus: [
        ...(evalNat.istoricStatus || []),
        {
          status: 'contestata',
          timestamp: now,
          actor: 'Candidat Portal',
          motiv: `Contestație înregistrată. Motivație: ${motivatie || 'Nesolicitată'}`
        }
      ]
    };

    await onUpdateCandidat(updated);
    onAddNotification(`Contestație depusă pentru ${candidat.codAnonim} (${disc})`, 'info');
    await onLogAudit('CONTESTATIE', 'Operator Contestații', `Înregistrat contestație pentru candidatul ${candidat.codAnonim}, disciplina ${disc}`);
  };

  // Stage 6: Final Apply to main catalog
  const handleApplyFinalToCatalog = async (candidat: Candidat, disc: string, finalGrade: number) => {
    const updated = JSON.parse(JSON.stringify(candidat)) as Candidat;
    if (!updated.note) updated.note = {};
    updated.note[disc] = finalGrade;
    updated.stareDosar = 'Stabilizat';

    if (updated.evaluariNationale?.[disc]) {
      const now = new Date().toISOString();
      updated.evaluariNationale[disc] = {
        ...updated.evaluariNationale[disc],
        status: 'definitiva',
        notaFinala: finalGrade,
        istoricStatus: [
          ...(updated.evaluariNationale[disc].istoricStatus || []),
          {
            status: 'definitiva',
            timestamp: now,
            actor: 'Comisia Centrală',
            motiv: `Nota finală stabilizată: ${finalGrade.toFixed(2)}. Status dosar actualizat în catalog.`
          }
        ]
      };
    }

    await onUpdateCandidat(updated);
    onAddNotification(`Catalog actualizat definitiv pentru ${candidat.codAnonim} (${disc}) cu nota ${finalGrade.toFixed(2)}`, 'info');
    await onLogAudit('NOTARE', 'Admin', `Nota definitivă aplicată pentru ${candidat.codAnonim} la disciplina ${disc}: ${finalGrade.toFixed(2)}`);
  };

  // Stage 6: PDF Export with SHA-256
  const handleExportCatalogPDF = async () => {
    try {
      const dataToHash = presentCandidati.map(c => ({
        codAnonim: c.codAnonim,
        codScanare: c.codScanare,
        note: c.note,
        evalNationala: c.evaluariNationale
      }));

      // Calculate SHA-256 Cryptographic Hash of the grade ledger
      const jsonString = JSON.stringify(dataToHash);
      const encoder = new TextEncoder();
      const encoded = encoder.encode(jsonString);
      const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const sha256Hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

      const tableBody: any[] = [
        [
          { text: 'Nr. Crt', style: 'tableHeader', bold: true, fillColor: '#1e293b', color: '#ffffff' },
          { text: 'Cod Anonim', style: 'tableHeader', bold: true, fillColor: '#1e293b', color: '#ffffff' },
          { text: 'Cod Scanare', style: 'tableHeader', bold: true, fillColor: '#1e293b', color: '#ffffff' },
          ...discipline.map(d => ({ text: `Nota: ${d}`, style: 'tableHeader', bold: true, fillColor: '#1e293b', color: '#ffffff' })),
          { text: 'Medie Finală', style: 'tableHeader', bold: true, fillColor: '#1e293b', color: '#ffffff' }
        ]
      ];

      presentCandidati.forEach((c, idx) => {
        const notesRow = discipline.map(d => {
          const evalNat = c.evaluariNationale?.[d];
          const finalGrade = evalNat?.notaResecretizare ?? evalNat?.notaContestatie ?? evalNat?.notaInitiala;
          return finalGrade !== undefined ? finalGrade.toFixed(2) : '—';
        });

        // Compute local average
        const gradesVal = discipline.map(d => {
          const evalNat = c.evaluariNationale?.[d];
          return evalNat?.notaResecretizare ?? evalNat?.notaContestatie ?? evalNat?.notaInitiala;
        }).filter((g): g is number => g !== undefined);

        const average = gradesVal.length > 0 ? (gradesVal.reduce((a, b) => a + b, 0) / gradesVal.length).toFixed(2) : '—';

        tableBody.push([
          { text: String(idx + 1), style: 'normal' },
          { text: c.codAnonim, style: 'normal', bold: true },
          { text: c.codScanare || '—', style: 'normal' },
          ...notesRow.map(n => ({ text: n, style: 'normal', alignment: 'center' })),
          { text: average, style: 'normal', bold: true, color: '#0f766e' }
        ]);
      });

      const docDefinition: any = {
        pageSize: 'A4',
        pageMargins: [40, 60, 40, 60],
        header: {
          columns: [
            { text: 'Sistem Gestiune Examene - Catalog Oficial Final', fontSize: 9, bold: true, margin: [40, 20, 0, 0], color: '#64748b' },
            { text: `Sesiune: ${activeSesiune?.nume || 'Examen Național 2026'}`, alignment: 'right', margin: [0, 20, 40, 0], fontSize: 9, color: '#64748b' }
          ]
        },
        footer: (currentPage: number, pageCount: number) => ({
          stack: [
            { text: `Hash Securitate Ledger (SHA-256): ${sha256Hash}`, fontSize: 6.5, bold: true, color: '#ef4444', alignment: 'center' },
            { text: `Document securizat criptografic împotriva falsificării. Pagina ${currentPage} din ${pageCount} | Generat la: ${new Date().toLocaleString('ro-RO')}`, style: 'footer', alignment: 'center', margin: [0, 2, 0, 10] }
          ]
        }),
        content: [
          { text: 'REPUBLICA ROMÂNIA • MINISTERUL EDUCAȚIEI', fontSize: 8, alignment: 'center', color: '#64748b', margin: [0, 0, 0, 2] },
          { text: 'COMISIA JUDEȚEANĂ DE EXAMEN IAȘI', fontSize: 8, alignment: 'center', color: '#64748b', margin: [0, 0, 0, 15] },
          { text: 'CATALOG NOMINAL FINAL CU NOTELE DEFINITIVE', fontSize: 14, bold: true, alignment: 'center', color: '#0f172a', margin: [0, 0, 0, 10] },
          { text: 'Evaluare Națională conform Regulamentului Oficial al Ministerului Educației', fontSize: 9, alignment: 'center', italic: true, color: '#475569', margin: [0, 0, 0, 20] },
          {
            table: {
              headerRows: 1,
              widths: ['auto', '*', '*', ...discipline.map(() => '*'), 'auto'],
              body: tableBody
            },
            layout: {
              fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
              hLineColor: () => '#cbd5e1',
              vLineColor: () => '#cbd5e1',
              hLineWidth: () => 0.5,
              vLineWidth: () => 0.5
            }
          },
          { text: '\n\n' },
          {
            columns: [
              {
                stack: [
                  { text: 'PREȘEDINTE COMISIE CENTRALĂ,', fontSize: 9, bold: true },
                  { text: '\n\n_________________________________', fontSize: 9 },
                  { text: 'Prof. Inspector General Școlar', fontSize: 8, color: '#64748b' }
                ]
              },
              {
                stack: [
                  { text: 'SECRETAR COMISIE,', fontSize: 9, bold: true, alignment: 'right' },
                  { text: '\n\n_________________________________', fontSize: 9, alignment: 'right' },
                  { text: 'Semnătură autorizată digital', fontSize: 8, color: '#64748b', alignment: 'right' }
                ]
              }
            ],
            margin: [20, 20, 20, 0]
          }
        ],
        styles: {
          footer: { fontSize: 8, color: '#64748b' },
          normal: { fontSize: 9 }
        }
      };

      const fileName = `Catalog_Note_Definitive_SHA256_${Date.now()}.pdf`;
      const pdfDoc = pdfMakeActual.createPdf(docDefinition);
      try {
        const blob = await new Promise<Blob>((resolve) => (pdfDoc as any).getBlob(resolve));
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
      } catch (downloadErr) {
        console.error('Fallback download failed, using standard pdfMake download:', downloadErr);
        pdfDoc.download(fileName);
      }
      onAddNotification('Catalogul oficial securizat a fost exportat în format PDF!', 'info');
      await onLogAudit('EXPORT', 'Admin', `Generat catalog oficial final securizat. Amprentă SHA-256: ${sha256Hash}`);
    } catch (e: any) {
      console.error(e);
      onAddNotification(`Eroare la export PDF: ${e.message}`, 'error');
    }
  };

  // Reusable Component for Grading Matrix
  const renderGradingTable = (
    disc: string, 
    roleKey: 'c1' | 'c2' | 'c3' | 'c4' | 'c1p' | 'c2p' | 'c3p' | 'c4p' | 'c1r' | 'c2r' | 'c3r' | 'c4r',
    selectedCorectorUsername: string
  ) => {
    const items = disciplineItems[disc] || [
      { name: 'Subiectul I', maxPoints: 30 },
      { name: 'Subiectul II', maxPoints: 30 },
      { name: 'Subiectul III', maxPoints: 30 }
    ];

    const eligibleCands = presentCandidati.filter(c => {
      const evalNat = c.evaluariNationale?.[disc];
      if (!evalNat) return false;

      // Filter based on stage status
      if (['c1', 'c2', 'c3', 'c4'].includes(roleKey)) {
        if (!['in_evaluare', 'diferenta_mare'].includes(evalNat.status)) return false;
      } else if (['c1p', 'c2p', 'c3p', 'c4p'].includes(roleKey)) {
        if (!['in_contestatie', 'diferenta_mare_contestatie'].includes(evalNat.status)) return false;
      } else if (['c1r', 'c2r', 'c3r', 'c4r'].includes(roleKey)) {
        if (evalNat.status !== 'resecretizata') return false;
      }

      // Filter based on corrector assigned
      const assigned = evalNat[roleKey]?.corectorUsername === selectedCorectorUsername;
      return assigned;
    });

    if (!selectedCorectorUsername) {
      return (
        <div className="p-12 text-center text-slate-500 italic bg-slate-950/20 border border-slate-900 rounded-2xl">
          Alegeți un corector din lista de deasupra pentru a-i afișa lucrările alocate spre notare.
        </div>
      );
    }

    return (
      <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 border-b border-slate-800 text-[10px] uppercase font-black text-slate-400 tracking-wider">
                <th className="p-4">Identificator</th>
                {items.map((it, i) => (
                  <th key={i} className="p-4 text-center">
                    {it.name} <br />
                    <span className="text-lime-400 font-mono">max {it.maxPoints}p</span>
                  </th>
                ))}
                <th className="p-4 text-center text-amber-400">Total Pct</th>
                <th className="p-4 text-center">Stare</th>
                <th className="p-4 text-right">Acțiune</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-850">
              {eligibleCands.length > 0 ? (
                eligibleCands.map(c => {
                  const evalNat = c.evaluariNationale![disc];
                  const myNotare = evalNat[roleKey] as NotareCorector;
                  if (!myNotare) return null;

                  const isFinalized = myNotare.finalizata;

                  // Sum live
                  let allFilled = true;
                  let sum = 0;
                  items.forEach((_, idx) => {
                    const sc = myNotare.noteItemi[idx];
                    if (sc === undefined || sc === null) allFilled = false;
                    else sum += sc;
                  });

                  return (
                    <tr key={c.id} className="hover:bg-slate-900/20 transition duration-150">
                      <td className="p-4 font-mono font-bold text-sky-400">
                        {dezvaluireActiva ? c.nume : c.codAnonim}
                      </td>
                      {items.map((it, idx) => {
                        const score = myNotare.noteItemi[idx] ?? '';
                        return (
                          <td key={idx} className="p-4 text-center">
                            <input
                              type="number"
                              min="0"
                              max={it.maxPoints}
                              value={score}
                              disabled={isFinalized || readOnly}
                              onChange={(e) => handleSaveItemGrade(c, disc, roleKey, idx, e.target.value)}
                              className="w-14 bg-slate-900 border border-slate-700 focus:border-lime-500 rounded text-center text-white py-1 outline-none font-mono disabled:opacity-50"
                            />
                          </td>
                        );
                      })}
                      <td className="p-4 text-center font-mono font-bold text-amber-400">
                        {allFilled ? `${sum}p` : `${sum}p (inc)`}
                      </td>
                      <td className="p-4 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                          isFinalized ? 'bg-emerald-950 text-emerald-400 border border-emerald-900' : 'bg-amber-950 text-amber-400 border border-amber-900'
                        }`}>
                          {isFinalized ? 'Finalizat & Sigilat' : 'În completare'}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        {!isFinalized ? (
                          <button
                            disabled={!allFilled || readOnly}
                            onClick={() => handleFinalizeGrading(c, disc, roleKey)}
                            className="bg-lime-600 hover:bg-lime-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-[10px] font-black uppercase tracking-wider px-3 py-1.5 rounded-lg transition"
                          >
                            Sigilează
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-500 italic flex items-center justify-end gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Borderou Sigilat
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={items.length + 4} className="p-8 text-center text-slate-500 italic">
                    Nicio lucrare alocată spre notare pentru corectorul selectat în această etapă.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const stages = [
    { name: '1. Scanare', icon: QrCode },
    { name: '2. Evaluare Inițială', icon: UserCheck },
    { name: '3. Rezultate Inițiale', icon: Eye },
    { name: '4. Contestații', icon: Scale },
    { name: '5. Resecretizare', icon: Shield },
    { name: '6. Note Definitive', icon: GraduationCap }
  ];

  return (
    <div className="space-y-6">
      {/* Upper Banner */}
      <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-lime-400" /> Flux Evaluare Națională Securizată
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Sistemul respectă întocmai normele de examinare naționale din România. Procesul conține scanarea în săli, dubla evaluare oarbă cu repartizare județ-județ, arbitrajul C3/C4, modulul de contestații securizat, resecretizarea la diferențe de peste 1.50 puncte și sigilarea catalogului oficial cu amprentă criptografică SHA-256.
          </p>
        </div>
        <div className="flex gap-2 text-xs">
          <span className="bg-lime-950/40 border border-lime-900 text-lime-400 px-3 py-1 rounded-full font-black uppercase flex items-center gap-1.5 animate-pulse">
            <span className="w-1.5 h-1.5 bg-lime-500 rounded-full" /> Sesiune: {activeSesiune?.nume || 'Examene 2026'}
          </span>
        </div>
      </div>

      {/* Stepper Navigation */}
      <div className="flex bg-slate-950/30 border border-slate-800/60 p-1.5 rounded-2xl space-x-1 overflow-x-auto scrollbar-none">
        {stages.map((stage, idx) => {
          const Icon = stage.icon;
          const isActive = activeStage === idx;
          return (
            <button
              key={idx}
              onClick={() => setActiveStage(idx)}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition duration-200 uppercase whitespace-nowrap cursor-pointer ${
                isActive 
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/15' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-lime-400' : 'text-slate-400'}`} /> {stage.name}
            </button>
          );
        })}
      </div>

      {/* Main Container */}
      <div className="min-h-[400px]">
        {/* ========================================================================= */}
        {/* ETAPA 1: SCANARE */}
        {/* ========================================================================= */}
        {activeStage === 0 && (
          <div className="space-y-4">
            <div className="flex justify-between items-center bg-slate-900/40 p-4 rounded-xl border border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">Înregistrare & Scanare Lucrări Săli</h3>
                <p className="text-[11px] text-slate-400">Atribuiți coduri de bare/scanare individuale candidaților prezenți pentru a-și securiza identitatea pe borderouri.</p>
              </div>
              <button
                onClick={handleScanAll}
                disabled={readOnly}
                className="bg-lime-600 hover:bg-lime-500 text-slate-950 px-4 py-2 rounded-xl text-xs font-black transition uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-4 h-4" /> Scanează Bulk Toate
              </button>
            </div>

            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-850 text-slate-400 font-bold">
                      <th className="p-4">Candidat</th>
                      <th className="p-4">Cod Anonim</th>
                      <th className="p-4 text-center">Cod Scanare (Apasă pentru Copiere)</th>
                      {discipline.map((d, i) => (
                        <th key={i} className="p-4 text-center">{d}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-850">
                    {presentCandidati.length > 0 ? (
                      presentCandidati.map(c => (
                        <tr key={c.id} className="hover:bg-slate-900/10">
                          <td className="p-4 font-black text-white">{c.nume}</td>
                          <td className="p-4 font-mono font-bold text-slate-400">{c.codAnonim}</td>
                          <td className="p-4 text-center">
                            {c.codScanare ? (
                              <button
                                onClick={() => handleCopyCode(c.codScanare!)}
                                className="inline-flex items-center gap-1.5 bg-slate-900 border border-slate-700 hover:border-blue-500 text-blue-400 font-mono font-black text-xs px-3 py-1 rounded-full transition cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" /> {c.codScanare}
                                {copiedCode === c.codScanare && <span className="text-[9px] text-emerald-400">(Copiat!)</span>}
                              </button>
                            ) : (
                              <span className="text-slate-500 italic">Nu este generat</span>
                            )}
                          </td>
                          {discipline.map((disc, idx) => {
                            const evalNat = c.evaluariNationale?.[disc];
                            const isScanned = evalNat && evalNat.status !== 'nescanata';
                            return (
                              <td key={idx} className="p-4 text-center">
                                {isScanned ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-950 border border-emerald-900 text-emerald-400 font-black uppercase px-2.5 py-1 rounded-full">
                                    <Check className="w-3.5 h-3.5" /> Scanat ({statusRO[evalNat.status] || evalNat.status})
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => handleScanSingle(c, disc)}
                                    disabled={readOnly}
                                    className="bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold uppercase px-3 py-1 rounded-lg transition"
                                  >
                                    Scanează Lucrare
                                  </button>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={discipline.length + 3} className="p-8 text-center text-slate-500 italic">
                          Nu există candidați prezenți înregistrați în comisie.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ETAPA 2: EVALUARE INIȚIALĂ */}
        {/* ========================================================================= */}
        {activeStage === 1 && (
          <div className="space-y-4">
            <div className="flex border-b border-slate-800 gap-1 pb-1">
              <button
                onClick={() => setSubTab2('repartizare')}
                className={`px-4 py-2 text-xs font-bold uppercase rounded-lg transition duration-150 ${
                  subTab2 === 'repartizare' ? 'bg-slate-800 text-white border border-slate-700' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                1. Repartizare Oarbă (C1/C2)
              </button>
              <button
                onClick={() => setSubTab2('notare')}
                className={`px-4 py-2 text-xs font-bold uppercase rounded-lg transition duration-150 ${
                  subTab2 === 'notare' ? 'bg-slate-800 text-white border border-slate-700' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                2. Notare & Sumare Borderouri
              </button>
            </div>

            {subTab2 === 'repartizare' && (
              <div className="space-y-4">
                <div className="bg-slate-900/40 p-4 rounded-xl border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">Repartizare Automatizată Inteligentă</h4>
                    <p className="text-[11px] text-slate-400">Repartizează automat câte 2 corectori independenți din județe diferite, eliminând orice conflict de interese.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {discipline.map((disc, i) => (
                      <button
                        key={i}
                        disabled={readOnly}
                        onClick={() => handleAutoRepartizare(disc, 'initial')}
                        className="bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black uppercase px-3 py-2 rounded-xl transition cursor-pointer"
                      >
                        Repartizează C1/C2 [{disc}]
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-900 border-b border-slate-850 text-slate-400">
                          <th className="p-4">Lucrare Scanată</th>
                          <th className="p-4">Disciplina</th>
                          <th className="p-4">Evaluator C1 Assigned</th>
                          <th className="p-4">Evaluator C2 Assigned</th>
                          <th className="p-4 text-center">Status Lucrare</th>
                          <th className="p-4 text-right">Arbitraj (C3/C4)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-850">
                        {presentCandidati.some(c => c.evaluariNationale && Object.keys(c.evaluariNationale).length > 0) ? (
                          presentCandidati.map(c => {
                            if (!c.evaluariNationale) return null;
                            return (Object.values(c.evaluariNationale) as EvaluareNationalaType[]).map((evalNat, idx) => {
                              const isInitialActive = ['scanata', 'in_evaluare', 'diferenta_mare', 'evaluata'].includes(evalNat.status);
                              if (!isInitialActive) return null;

                              return (
                                <tr key={`${c.id}-${idx}`} className="hover:bg-slate-900/10">
                                  <td className="p-4 font-mono font-bold text-sky-400">{c.codAnonim}</td>
                                  <td className="p-4 font-bold text-white">{evalNat.disciplina}</td>
                                  <td className="p-4 font-medium text-slate-300">
                                    {evalNat.c1 ? `${evalNat.c1.corectorNume} (${evalNat.c1.judet})` : <span className="text-slate-500 italic">Nepartizat</span>}
                                  </td>
                                  <td className="p-4 font-medium text-slate-300">
                                    {evalNat.c2 ? `${evalNat.c2.corectorNume} (${evalNat.c2.judet})` : <span className="text-slate-500 italic">Nepartizat</span>}
                                  </td>
                                  <td className="p-4 text-center">
                                    <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                      evalNat.status === 'evaluata' ? 'bg-emerald-950 text-emerald-400 border border-emerald-900' :
                                      evalNat.status === 'diferenta_mare' ? 'bg-rose-950 text-rose-400 border border-rose-900 animate-pulse' :
                                      'bg-slate-900 text-slate-400 border border-slate-800'
                                    }`}>
                                      {statusRO[evalNat.status] || evalNat.status}
                                    </span>
                                  </td>
                                  <td className="p-4 text-right">
                                    {evalNat.status === 'diferenta_mare' && (!evalNat.c3 || !evalNat.c4) && (
                                      <button
                                        onClick={() => handleNominateC3C4(c, evalNat.disciplina)}
                                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black uppercase px-3 py-1.5 rounded-lg transition"
                                      >
                                        Nominalizează C3 și C4
                                      </button>
                                    )}
                                    {evalNat.c3 && evalNat.c4 && (
                                      <div className="text-right space-y-0.5">
                                        <span className="text-[10px] text-emerald-400 font-bold flex items-center justify-end gap-1">
                                          <Check className="w-3.5 h-3.5 text-emerald-500" /> Arbitri Nominalizați
                                        </span>
                                        <div className="text-[9px] text-slate-400 font-medium">
                                          C3: {evalNat.c3.corectorNume} | C4: {evalNat.c4.corectorNume}
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            });
                          })
                        ) : (
                          <tr>
                            <td colSpan={6} className="p-8 text-center text-slate-500 italic">
                              Nu s-au găsit lucrări în stadiul de repartizare inițială.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {subTab2 === 'notare' && (
              <div className="space-y-4">
                <div className="bg-slate-900/40 p-4 rounded-xl border border-slate-800 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">Secțiune Notare Corectori</h4>
                    <p className="text-[11px] text-slate-400">Selectați profesorul pentru a simula sesiunea lui de completare. Fiecare corector lucrează strict pe propriul borderou secret.</p>
                  </div>
                  <div className="w-full md:w-64">
                    <select
                      value={selectedC1C2Corector}
                      onChange={(e) => setSelectedC1C2Corector(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 focus:border-blue-500 text-slate-200 p-2 rounded-xl text-xs outline-none"
                    >
                      <option value="">— Alegeți Profesor Corector —</option>
                      {evaluatori.map((p, i) => (
                        <option key={i} value={p.username}>
                          {p.nume} ({p.username}) - {p.disciplina} [{p.judet || 'IS'}]
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* We find what discipline this teacher notes */}
                {selectedC1C2Corector && (
                  <div className="space-y-4">
                    {discipline.map((disc, idx) => {
                      const teacher = evaluatori.find(p => p.username === selectedC1C2Corector);
                      if (teacher && teacher.disciplina !== disc) return null;

                      return (
                        <div key={idx} className="space-y-3">
                          <h5 className="text-xs font-black text-lime-400 uppercase tracking-widest border-l-2 border-lime-500 pl-2">
                            Borderou Evaluare [{disc}]
                          </h5>
                          {/* We try C1 first */}
                          <div className="space-y-2">
                            <h6 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pl-2">Corector C1 / C3 Roles</h6>
                            {renderGradingTable(disc, 'c1', selectedC1C2Corector)}
                            {renderGradingTable(disc, 'c3', selectedC1C2Corector)}
                          </div>
                          {/* We try C2 second */}
                          <div className="space-y-2">
                            <h6 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pl-2">Corector C2 / C4 Roles</h6>
                            {renderGradingTable(disc, 'c2', selectedC1C2Corector)}
                            {renderGradingTable(disc, 'c4', selectedC1C2Corector)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* ETAPA 3: REZULTATE INIȚIALE */}
        {/* ========================================================================= */}
        {activeStage === 2 && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Publishing side */}
              <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-4">
                <h3 className="text-xs font-black text-white uppercase tracking-wider border-b border-slate-800 pb-2 flex items-center gap-1.5">
                  <CheckCircle2 className="w-5 h-5 text-lime-400" /> Publicare Catalog Inițial per Disciplină
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Rezultatele inițiale pot fi publicate pe discipline doar în momentul în care 100% din lucrările de la acea materie au fost evaluate, arbitrate și confirmate.
                </p>

                <div className="space-y-3">
                  {discipline.map((disc, i) => {
                    // Progress stats
                    const totalDisc = presentCandidati.length;
                    const evaluatedDisc = presentCandidati.filter(c => c.evaluariNationale?.[disc]?.status === 'evaluata' || (c.evaluariNationale?.[disc] && ['afisata', 'contestata', 'in_contestatie', 'resecretizata', 'definitiva'].includes(c.evaluariNationale?.[disc]?.status))).length;
                    const isPublished = presentCandidati.some(c => c.evaluariNationale?.[disc]?.status === 'afisata' || (c.evaluariNationale?.[disc] && ['contestata', 'in_contestatie', 'resecretizata', 'definitiva'].includes(c.evaluariNationale?.[disc]?.status)));

                    const pct = totalDisc > 0 ? Math.round((evaluatedDisc / totalDisc) * 100) : 0;
                    const canPublish = evaluatedDisc === totalDisc && totalDisc > 0 && !isPublished;

                    return (
                      <div key={i} className="bg-slate-900 border border-slate-800/80 p-4 rounded-xl space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-white">{disc}</span>
                          <span className="text-[10px] font-mono text-slate-400">{evaluatedDisc} / {totalDisc} lucrări evaluate ({pct}%)</span>
                        </div>
                        <div className="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden">
                          <div className="bg-blue-500 h-1.5 rounded-full transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex justify-between items-center pt-1">
                          {isPublished ? (
                            <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Rezultate Publicate
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-500 italic">În așteptare notări complete</span>
                          )}

                          {!isPublished && (
                            <button
                              disabled={!canPublish || readOnly}
                              onClick={() => handlePublishResults(disc)}
                              className="bg-blue-600 hover:bg-blue-500 disabled:bg-slate-850 disabled:text-slate-500 text-white text-[10px] font-bold uppercase px-3 py-1.5 rounded-lg transition"
                            >
                              Publică Rezultate
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Public Portal Verification section */}
              <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-4">
                <h3 className="text-xs font-black text-white uppercase tracking-wider border-b border-slate-800 pb-2 flex items-center gap-1.5">
                  <Shield className="w-5 h-5 text-blue-400" /> Portal Public Anonim (Elevi & Părinți)
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Această secțiune emulează portalul public al examenului. Introducând codul unic de bare scanat de pe lucrare, elevul își poate vedea exclusiv propriile note, fără date cu caracter personal vizibile.
                </p>

                <form onSubmit={handlePublicSearchSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={publicSearchCode}
                    onChange={(e) => setPublicSearchCode(e.target.value)}
                    placeholder="Cod Individual (ex: IS123456)"
                    className="flex-1 bg-slate-900 border border-slate-700 focus:border-blue-500 rounded-xl p-2.5 text-xs text-white outline-none font-mono"
                  />
                  <button
                    type="submit"
                    className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 text-xs font-black uppercase rounded-xl transition cursor-pointer"
                  >
                    Verifică Note
                  </button>
                </form>

                {publicSearchError && (
                  <div className="p-3 bg-rose-950/20 border border-rose-900/60 text-rose-400 text-xs rounded-xl flex items-center gap-1.5 leading-snug">
                    <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" /> {publicSearchError}
                  </div>
                )}

                {publicResult && (
                  <div className="bg-slate-900 border border-slate-800/80 rounded-xl p-4 space-y-3">
                    <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                      <span className="text-[10px] font-black uppercase text-slate-400">Cod Bare Validat</span>
                      <span className="text-xs font-mono font-bold text-blue-400">{publicResult.codScanare}</span>
                    </div>
                    <div className="space-y-2.5">
                      {discipline.map((d, idx) => {
                        const evalNat = publicResult.evaluariNationale?.[d];
                        const noteVal = evalNat?.notaResecretizare ?? evalNat?.notaContestatie ?? evalNat?.notaInitiala;

                        return (
                          <div key={idx} className="flex justify-between items-center text-xs">
                            <span className="font-bold text-slate-300">{d}</span>
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded text-[8px] font-bold ${
                                evalNat && ['afisata', 'contestata', 'in_contestatie', 'resecretizata', 'definitiva'].includes(evalNat.status)
                                  ? 'bg-emerald-950 text-emerald-400' 
                                  : 'bg-amber-950 text-amber-400'
                              }`}>
                                {evalNat ? (statusRO[evalNat.status]?.toUpperCase() || evalNat.status.toUpperCase()) : 'NECORECTAT'}
                              </span>
                              <span className="font-mono font-black text-sm text-lime-400">
                                {evalNat && ['afisata', 'contestata', 'in_contestatie', 'resecretizata', 'definitiva'].includes(evalNat.status) && noteVal !== undefined
                                  ? noteVal.toFixed(2) 
                                  : '—'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-[10px] text-slate-500 italic text-center pt-2">
                      Informație cu rol strict informativ. Date protejate sub algoritmul GDPR.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ETAPA 4: CONTESTAȚII */}
        {/* ========================================================================= */}
        {activeStage === 3 && (
          <div className="space-y-4">
            <div className="flex border-b border-slate-800 gap-1 pb-1">
              <button
                onClick={() => setSubTab4('depunere')}
                className={`px-4 py-2 text-xs font-bold uppercase rounded-lg transition duration-150 ${
                  subTab4 === 'depunere' ? 'bg-slate-800 text-white border border-slate-700' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                1. Depunere Contestații
              </button>
              <button
                onClick={() => setSubTab4('repartizare')}
                className={`px-4 py-2 text-xs font-bold uppercase rounded-lg transition duration-150 ${
                  subTab4 === 'repartizare' ? 'bg-slate-800 text-white border border-slate-700' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                2. Repartizare Corectori C1'/C2'
              </button>
              <button
                onClick={() => setSubTab4('notare')}
                className={`px-4 py-2 text-xs font-bold uppercase rounded-lg transition duration-150 ${
                  subTab4 === 'notare' ? 'bg-slate-800 text-white border border-slate-700' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                3. Notare Contestații
              </button>
            </div>

            {subTab4 === 'depunere' && (
              <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden p-5 space-y-4">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider border-b border-slate-800 pb-2">Lucrări publicate eligible pentru contestație</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Depunerea unei contestații necesită bifarea declarației de asunare a riscului de mărire sau scădere a notei inițiale, conform metodologiei de examen naționale.
                </p>

                <div className="space-y-3">
                  {presentCandidati.map((c, i) => {
                    const evaluari = c.evaluariNationale;
                    if (!evaluari) return null;

                    return (Object.values(evaluari) as EvaluareNationalaType[]).map((evalNat, idx) => {
                      if (evalNat.status !== 'afisata') return null;

                      return (
                        <ContestatieRow
                          key={`${c.id}-${idx}`}
                          candidat={c}
                          disciplina={evalNat.disciplina}
                          nota={evalNat.notaInitiala}
                          readOnly={readOnly}
                          onSubmit={(motiv) => handleDepuneContestatie(c, evalNat.disciplina, motiv)}
                        />
                      );
                    });
                  })}
                </div>
              </div>
            )}

            {subTab4 === 'repartizare' && (
              <div className="space-y-4">
                <div className="bg-slate-900/40 p-4 rounded-xl border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">Repartizare Automatizată Contestații</h4>
                    <p className="text-[11px] text-slate-400">Repartizează automat câte 2 corectori independenți de contestații, excluzându-i obligatoriu pe cei doi evaluatori inițiali.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {discipline.map((disc, i) => (
                      <button
                        key={i}
                        disabled={readOnly}
                        onClick={() => handleAutoRepartizare(disc, 'contestatie')}
                        className="bg-violet-600 hover:bg-violet-500 text-white text-[10px] font-black uppercase px-3 py-2 rounded-xl transition cursor-pointer"
                      >
                        Repartizează C1'/C2' [{disc}]
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-900 border-b border-slate-850 text-slate-400">
                          <th className="p-4">Lucrare Contestate</th>
                          <th className="p-4">Disciplina</th>
                          <th className="p-4">Corector C1'</th>
                          <th className="p-4">Corector C2'</th>
                          <th className="p-4 text-center">Status</th>
                          <th className="p-4 text-right">Arbitraj (C3'/C4')</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-850">
                        {presentCandidati.some(c => c.evaluariNationale && Object.keys(c.evaluariNationale).length > 0) ? (
                          presentCandidati.map(c => {
                            if (!c.evaluariNationale) return null;
                            return (Object.values(c.evaluariNationale) as EvaluareNationalaType[]).map((evalNat, idx) => {
                              const isContestActive = ['contestata', 'in_contestatie', 'diferenta_mare_contestatie', 'resecretizata', 'definitiva'].includes(evalNat.status) && evalNat.declaratieRiscAcceptata;
                              if (!isContestActive) return null;

                              return (
                                <tr key={`${c.id}-${idx}`} className="hover:bg-slate-900/10">
                                  <td className="p-4 font-mono font-bold text-sky-400">{c.codAnonim}</td>
                                  <td className="p-4 font-bold text-white">{evalNat.disciplina}</td>
                                  <td className="p-4 font-medium text-slate-300">
                                    {evalNat.c1p ? `${evalNat.c1p.corectorNume} (${evalNat.c1p.judet})` : <span className="text-slate-500 italic">Nepartizat</span>}
                                  </td>
                                  <td className="p-4 font-medium text-slate-300">
                                    {evalNat.c2p ? `${evalNat.c2p.corectorNume} (${evalNat.c2p.judet})` : <span className="text-slate-500 italic">Nepartizat</span>}
                                  </td>
                                  <td className="p-4 text-center">
                                    <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                      evalNat.status === 'definitiva' ? 'bg-emerald-950 text-emerald-400 border border-emerald-900' :
                                      evalNat.status === 'resecretizata' ? 'bg-rose-950 text-rose-400 border border-rose-900 animate-pulse' :
                                      'bg-slate-900 text-slate-400 border border-slate-800'
                                    }`}>
                                      {statusRO[evalNat.status] || evalNat.status}
                                    </span>
                                  </td>
                                  <td className="p-4 text-right">
                                    {evalNat.status === 'diferenta_mare_contestatie' && (!evalNat.c3p || !evalNat.c4p) && (
                                      <button
                                        onClick={() => handleNominateC3pC4p(c, evalNat.disciplina)}
                                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black uppercase px-3 py-1.5 rounded-lg transition"
                                      >
                                        Nominalizează C3' și C4'
                                      </button>
                                    )}
                                    {evalNat.c3p && evalNat.c4p && (
                                      <div className="text-right space-y-0.5">
                                        <span className="text-[10px] text-emerald-400 font-bold flex items-center justify-end gap-1">
                                          <Check className="w-3.5 h-3.5 text-emerald-500" /> Arbitri Nominalizați
                                        </span>
                                        <div className="text-[9px] text-slate-400 font-medium">
                                          C3': {evalNat.c3p.corectorNume} | C4': {evalNat.c4p.corectorNume}
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            });
                          })
                        ) : (
                          <tr>
                            <td colSpan={6} className="p-8 text-center text-slate-500 italic">
                              Nu s-au înregistrat contestații active.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {subTab4 === 'notare' && (
              <div className="space-y-4">
                <div className="bg-slate-900/40 p-4 rounded-xl border border-slate-800 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">Secțiune Notare Contestații</h4>
                    <p className="text-[11px] text-slate-400">Selectați corectorul de contestație pentru notare securizată pe borderou electronic.</p>
                  </div>
                  <div className="w-full md:w-64">
                    <select
                      value={selectedContCorector}
                      onChange={(e) => setSelectedContCorector(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 focus:border-blue-500 text-slate-200 p-2 rounded-xl text-xs outline-none"
                    >
                      <option value="">— Alegeți Profesor Corector —</option>
                      {evaluatori.map((p, i) => (
                        <option key={i} value={p.username}>
                          {p.nume} ({p.username}) - {p.disciplina} [{p.judet || 'IS'}]
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedContCorector && (
                  <div className="space-y-4">
                    {discipline.map((disc, idx) => {
                      const teacher = evaluatori.find(p => p.username === selectedContCorector);
                      if (teacher && teacher.disciplina !== disc) return null;

                      return (
                        <div key={idx} className="space-y-3">
                          <h5 className="text-xs font-black text-violet-400 uppercase tracking-widest border-l-2 border-violet-500 pl-2">
                            Borderou Contestații [{disc}]
                          </h5>
                          <div className="space-y-2">
                            <h6 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pl-2">Corector C1' / C3' Roles</h6>
                            {renderGradingTable(disc, 'c1p', selectedContCorector)}
                            {renderGradingTable(disc, 'c3p', selectedContCorector)}
                          </div>
                          <div className="space-y-2">
                            <h6 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pl-2">Corector C2' / C4' Roles</h6>
                            {renderGradingTable(disc, 'c2p', selectedContCorector)}
                            {renderGradingTable(disc, 'c4p', selectedContCorector)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* ETAPA 5: RESECRETIZARE */}
        {/* ========================================================================= */}
        {activeStage === 4 && (
          <div className="space-y-4">
            <div className="flex border-b border-slate-800 gap-1 pb-1">
              <button
                onClick={() => setSubTab5('repartizare')}
                className={`px-4 py-2 text-xs font-bold uppercase rounded-lg transition duration-150 ${
                  subTab5 === 'repartizare' ? 'bg-slate-800 text-white border border-slate-700' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                1. Repartizare Oarbă C1r/C2r
              </button>
              <button
                onClick={() => setSubTab5('notare')}
                className={`px-4 py-2 text-xs font-bold uppercase rounded-lg transition duration-150 ${
                  subTab5 === 'notare' ? 'bg-slate-800 text-white border border-slate-700' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                2. Notare Resecretizare
              </button>
            </div>

            {subTab5 === 'repartizare' && (
              <div className="space-y-4">
                <div className="bg-slate-900/40 p-4 rounded-xl border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">Repartizare Automatizată Resecretizare</h4>
                    <p className="text-[11px] text-slate-400">Nominalizează noi evaluatori C1r/C2r independenți pentru lucrările ce prezintă deviații contestație-inițială de peste 1.50p.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {discipline.map((disc, i) => (
                      <button
                        key={i}
                        disabled={readOnly}
                        onClick={() => handleAutoRepartizare(disc, 'resecretizare')}
                        className="bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black uppercase px-3 py-2 rounded-xl transition cursor-pointer"
                      >
                        Repartizează C1r/C2r [{disc}]
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-900 border-b border-slate-850 text-slate-400">
                          <th className="p-4">Lucrare Resecretizată</th>
                          <th className="p-4">Disciplina</th>
                          <th className="p-4">Corector C1r</th>
                          <th className="p-4">Corector C2r</th>
                          <th className="p-4 text-center">Status</th>
                          <th className="p-4 text-right">Arbitraj (C3r/C4r)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-850">
                        {presentCandidati.some(c => c.evaluariNationale && (Object.values(c.evaluariNationale) as EvaluareNationalaType[]).some(ev => ev.status === 'resecretizata')) ? (
                          presentCandidati.map(c => {
                            if (!c.evaluariNationale) return null;
                            return (Object.values(c.evaluariNationale) as EvaluareNationalaType[]).map((evalNat, idx) => {
                              if (evalNat.status !== 'resecretizata') return null;

                              return (
                                <tr key={`${c.id}-${idx}`} className="hover:bg-slate-900/10">
                                  <td className="p-4 font-mono font-bold text-sky-400">{c.codAnonim}</td>
                                  <td className="p-4 font-bold text-white">{evalNat.disciplina}</td>
                                  <td className="p-4 font-medium text-slate-300">
                                    {evalNat.c1r ? `${evalNat.c1r.corectorNume} (${evalNat.c1r.judet})` : <span className="text-slate-500 italic">Nepartizat</span>}
                                  </td>
                                  <td className="p-4 font-medium text-slate-300">
                                    {evalNat.c2r ? `${evalNat.c2r.corectorNume} (${evalNat.c2r.judet})` : <span className="text-slate-500 italic">Nepartizat</span>}
                                  </td>
                                  <td className="p-4 text-center">
                                    <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-950 text-rose-400 border border-rose-900 animate-pulse">
                                      {statusRO[evalNat.status] || 'Resecretizată / Reevaluare'}
                                    </span>
                                  </td>
                                  <td className="p-4 text-right">
                                    {!evalNat.c3r || !evalNat.c4r ? (
                                      <button
                                        onClick={() => handleNominateC3rC4r(c, evalNat.disciplina)}
                                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black uppercase px-3 py-1.5 rounded-lg transition"
                                      >
                                        Nominalizează C3r/C4r
                                      </button>
                                    ) : (
                                      <div className="text-right space-y-0.5">
                                        <span className="text-[10px] text-emerald-400 font-bold flex items-center justify-end gap-1">
                                          <Check className="w-3.5 h-3.5 text-emerald-500" /> Arbitri Nominalizați
                                        </span>
                                        <div className="text-[9px] text-slate-400 font-medium">
                                          C3r: {evalNat.c3r.corectorNume} | C4r: {evalNat.c4r.corectorNume}
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            });
                          })
                        ) : (
                          <tr>
                            <td colSpan={6} className="p-8 text-center text-slate-500 italic">
                              Nicio lucrare nu necesită resecretizare în acest moment.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {subTab5 === 'notare' && (
              <div className="space-y-4">
                <div className="bg-slate-900/40 p-4 rounded-xl border border-slate-800 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">Secțiune Notare Resecretizare</h4>
                    <p className="text-[11px] text-slate-400">Introducerea notelor securizate de resecretizare pe borderoul electronic secundar.</p>
                  </div>
                  <div className="w-full md:w-64">
                    <select
                      value={selectedResecCorector}
                      onChange={(e) => setSelectedResecCorector(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 focus:border-blue-500 text-slate-200 p-2 rounded-xl text-xs outline-none"
                    >
                      <option value="">— Alegeți Profesor Corector —</option>
                      {evaluatori.map((p, i) => (
                        <option key={i} value={p.username}>
                          {p.nume} ({p.username}) - {p.disciplina} [{p.judet || 'IS'}]
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedResecCorector && (
                  <div className="space-y-4">
                    {discipline.map((disc, idx) => {
                      const teacher = evaluatori.find(p => p.username === selectedResecCorector);
                      if (teacher && teacher.disciplina !== disc) return null;

                      return (
                        <div key={idx} className="space-y-3">
                          <h5 className="text-xs font-black text-rose-400 uppercase tracking-widest border-l-2 border-rose-500 pl-2">
                            Borderou Resecretizare [{disc}]
                          </h5>
                          <div className="space-y-2">
                            <h6 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pl-2">Corector C1r / C3r Roles</h6>
                            {renderGradingTable(disc, 'c1r', selectedResecCorector)}
                            {renderGradingTable(disc, 'c3r', selectedResecCorector)}
                          </div>
                          <div className="space-y-2">
                            <h6 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pl-2">Corector C2r / C4r Roles</h6>
                            {renderGradingTable(disc, 'c2r', selectedResecCorector)}
                            {renderGradingTable(disc, 'c4r', selectedResecCorector)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* ETAPA 6: NOTE DEFINITIVE */}
        {/* ========================================================================= */}
        {activeStage === 5 && (
          <div className="space-y-4">
            <div className="flex justify-between items-center bg-slate-900/40 p-4 rounded-xl border border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">Catalog Final Securizat Criptografic</h3>
                <p className="text-[11px] text-slate-400">Vizualizați notele finale, închideți dosarul candidaților și exportați catalogul oficial semnat digital în format PDF.</p>
              </div>
              <button
                onClick={handleExportCatalogPDF}
                className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 px-4 py-2 rounded-xl text-xs font-black transition uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Exportă Catalog Final
              </button>
            </div>

            <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-850 text-slate-400">
                      <th className="p-4">Candidat</th>
                      <th className="p-4 text-center">Cod Scanare</th>
                      {discipline.map((d, i) => (
                        <th key={i} className="p-4 text-center font-bold">{d}</th>
                      ))}
                      <th className="p-4 text-center">Istoric Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-850">
                    {presentCandidati.length > 0 ? (
                      presentCandidati.map(c => (
                        <tr key={c.id} className="hover:bg-slate-900/10">
                          <td className="p-4">
                            <span className="font-bold text-white">{c.nume}</span> <br />
                            <span className="text-[9px] text-slate-400 font-mono">CNP: {c.cnp || 'Nespecificat'}</span>
                          </td>
                          <td className="p-4 text-center font-mono font-bold text-slate-300">
                            {c.codScanare || '—'}
                          </td>
                          {discipline.map((disc, idx) => {
                            const evalNat = c.evaluariNationale?.[disc];
                            if (!evalNat) {
                              return <td key={idx} className="p-4 text-center text-slate-500 italic">Nu a scanat</td>;
                            }

                            const ini = evalNat.notaInitiala;
                            const cont = evalNat.notaContestatie;
                            const resec = evalNat.notaResecretizare;
                            const finalGrade = resec ?? cont ?? ini;

                            const isApplied = c.note?.[disc] !== undefined;

                            return (
                              <td key={idx} className="p-4 text-center border-r border-slate-850/50">
                                <div className="space-y-1.5">
                                  <div className="text-[9px] text-slate-400 space-y-0.5 text-left inline-block">
                                    <div>Inițială: <span className="font-mono text-white font-bold">{ini !== undefined ? ini.toFixed(2) : '—'}</span></div>
                                    <div>Contestație: <span className="font-mono text-white font-bold">{cont !== undefined ? cont.toFixed(2) : '—'}</span></div>
                                    {resec !== undefined && <div>Resecretizată: <span className="font-mono text-white font-bold">{resec.toFixed(2)}</span></div>}
                                  </div>
                                  <div className="border-t border-slate-800/60 pt-1 flex justify-between items-center gap-1.5">
                                    <span className="text-[10px] font-mono font-black text-lime-400">
                                      Def: {finalGrade !== undefined ? finalGrade.toFixed(2) : '—'}
                                    </span>
                                    {finalGrade !== undefined && !isApplied && (
                                      <button
                                        disabled={readOnly}
                                        onClick={() => handleApplyFinalToCatalog(c, disc, finalGrade)}
                                        className="bg-blue-600 hover:bg-blue-500 text-white text-[9px] font-black uppercase px-2 py-1 rounded transition"
                                      >
                                        Aplică
                                      </button>
                                    )}
                                    {isApplied && (
                                      <span className="text-[8px] bg-emerald-950 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-900 font-bold uppercase">
                                        Catalogat
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                            );
                          })}
                          <td className="p-4 text-center">
                            <button
                              onClick={() => {
                                setTimelineCandidat(c);
                                setTimelineDisc(discipline[0] || '');
                              }}
                              className="bg-slate-900 border border-slate-700 hover:border-blue-500 text-blue-400 hover:text-white px-2.5 py-1 rounded-xl transition cursor-pointer text-[10px] font-bold"
                            >
                              Timeline Audit
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={discipline.length + 3} className="p-8 text-center text-slate-500 italic">
                          Nu s-au găsit candidați în catalog.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* TIMELINE AUDIT MODAL */}
      {/* ========================================================================= */}
      {timelineCandidat && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
          >
            <div className="p-5 border-b border-slate-800 flex justify-between items-center">
              <div>
                <h4 className="font-black text-white text-sm uppercase">Urmărire Traseu & Audit Lucrare</h4>
                <p className="text-[11px] text-slate-400">Tranzitorul de stări, sigilii și istoricul evaluării oarbe pentru {timelineCandidat.nume}</p>
              </div>
              <button 
                onClick={() => setTimelineCandidat(null)}
                className="text-slate-400 hover:text-white bg-slate-950/30 p-1.5 rounded-lg border border-slate-800 transition"
              >
                ✕
              </button>
            </div>

            <div className="p-5 bg-slate-950/20 border-b border-slate-800 flex items-center gap-3">
              <span className="text-xs text-slate-400 font-bold uppercase">Alege Disciplina:</span>
              <div className="flex gap-1.5">
                {discipline.map((d, i) => {
                  const hasEval = timelineCandidat.evaluariNationale?.[d];
                  return (
                    <button
                      key={i}
                      onClick={() => setTimelineDisc(d)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                        timelineDisc === d 
                          ? 'bg-blue-600 text-white' 
                          : hasEval 
                            ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' 
                            : 'bg-slate-950 text-slate-600 cursor-not-allowed'
                      }`}
                      disabled={!hasEval}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-5 overflow-y-auto custom-scrollbar flex-1 space-y-4">
              {timelineCandidat.evaluariNationale?.[timelineDisc]?.istoricStatus ? (
                <div className="relative border-l-2 border-slate-800 ml-4 pl-6 space-y-5 py-2">
                  {timelineCandidat.evaluariNationale[timelineDisc].istoricStatus.map((h, i) => (
                    <div key={i} className="relative">
                      {/* Bullet */}
                      <span className="absolute -left-[31px] top-1.5 w-4 h-4 bg-slate-900 border-2 border-blue-500 rounded-full flex items-center justify-center">
                        <span className="w-1.5 h-1.5 bg-blue-400 rounded-full" />
                      </span>
                      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 space-y-1.5">
                        <div className="flex justify-between items-center text-[10px]">
                          <span className="font-black uppercase tracking-wider text-lime-400 bg-lime-950/20 border border-lime-900/30 px-2 py-0.5 rounded-full">
                            {statusRO[h.status] || h.status}
                          </span>
                          <span className="text-slate-500 font-mono">
                            {new Date(h.timestamp).toLocaleString('ro-RO')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed font-medium">
                          {h.motiv}
                        </p>
                        <p className="text-[10px] text-slate-500 font-bold flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-slate-500" /> Semnat de: {h.actor}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-slate-500 italic py-12">
                  Selectați o disciplină validată pentru a afișa istoricul de stări criptografice.
                </p>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}

// Sub-component for contestation registering
interface ContestatieRowProps {
  key?: string;
  candidat: Candidat;
  disciplina: string;
  nota: number | undefined;
  onSubmit: (motiv: string) => void | Promise<void>;
  readOnly?: boolean;
}

function ContestatieRow({ candidat, disciplina, nota, onSubmit, readOnly = false }: ContestatieRowProps) {
  const [agreed, setAgreed] = useState(false);
  const [motiv, setMotiv] = useState('');

  return (
    <div className="bg-slate-900/80 border border-slate-800/60 rounded-xl p-4 space-y-3 hover:border-slate-700 transition">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <div>
          <span className="text-xs font-black text-white">{candidat.codAnonim} ({disciplina})</span> <br />
          <span className="text-[10px] text-slate-400">Nota publicată inițial: <span className="font-mono font-bold text-lime-400">{nota !== undefined ? nota.toFixed(2) : '—'}</span></span>
        </div>
        <div className="text-xs text-slate-400 font-mono">Județ: {candidat.codScanare?.substring(0,2) || 'IS'}</div>
      </div>

      <div className="space-y-2 pt-1 border-t border-slate-850">
        <label className="flex items-start gap-2 text-[10px] font-bold text-slate-300 select-none cursor-pointer">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            disabled={readOnly}
            className="mt-0.5 w-3.5 h-3.5 rounded border-slate-700 bg-slate-900 text-blue-500 focus:ring-0 focus:ring-offset-0 outline-none"
          />
          Am luat la cunoștință că nota poate crește sau scădea după contestație.
        </label>
        
        <input
          type="text"
          value={motiv}
          onChange={(e) => setMotiv(e.target.value)}
          disabled={!agreed || readOnly}
          placeholder="Introduceți motivul succint al contestației..."
          className="w-full bg-slate-950 border border-slate-700 focus:border-violet-500 disabled:opacity-50 text-xs text-slate-200 p-2 rounded-xl outline-none transition"
        />

        <div className="flex justify-end pt-1">
          <button
            disabled={!agreed || readOnly}
            onClick={() => onSubmit(motiv)}
            className="bg-violet-600 hover:bg-violet-500 disabled:bg-slate-850 disabled:text-slate-500 text-white text-[10px] font-black uppercase px-4 py-2 rounded-xl transition cursor-pointer"
          >
            Depune Contestație
          </button>
        </div>
      </div>
    </div>
  );
}
