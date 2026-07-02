import React, { useState, useEffect, useMemo } from 'react';
import { dbService, syncService, hashPassword } from '../db';
import { Candidat, Profesor, Sala } from '../types';
import { Network, User, Key, Warehouse, LogOut, Check, ArrowRight, Book, RefreshCw, Upload, AlertTriangle, FileText, CheckCircle, ShieldAlert } from 'lucide-react';

export default function SupraveghetorPortal() {
  const [isAuth, setIsAuth] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState(false);

  const [profName, setProfName] = useState('');
  const [profSala, setProfSala] = useState('');

  const [candidati, setCandidati] = useState<Candidat[]>([]);
  const [discipline, setDiscipline] = useState<string[]>([]);
  const [selectedDisc, setSelectedDisc] = useState('');
  const [sortMode, setSortMode] = useState<'cod' | 'nume' | 'stare'>('cod');
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  // Load state and authenticate from safeSessionStorage if exists
  useEffect(() => {
    const session = sessionStorage.getItem('novagrade_prof_session');
    if (session === 'active') {
      const name = sessionStorage.getItem('novagrade_prof_name') || '';
      const sala = sessionStorage.getItem('novagrade_prof_sala') || '';
      setProfName(name);
      setProfSala(sala);
      setIsAuth(true);
    }
  }, []);

  // Reload data
  const loadData = async () => {
    try {
      const allCands = await dbService.getAll<Candidat>('candidati');
      const allDiscs = await dbService.getAll<{ nume: string }>('discipline');
      setCandidati(allCands);
      const discList = allDiscs.map(d => d.nume);
      setDiscipline(discList);
      if (discList.length > 0 && !selectedDisc) {
        setSelectedDisc(discList[0]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (isAuth) {
      loadData();
    }
  }, [isAuth]);

  // Sync state across tabs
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

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const profesori = await dbService.getAll<Profesor>('profesori');
      const hashedPassword = await hashPassword(password.trim());
      const found = profesori.find(
        p => p.username === username.trim() && p.parolaHash === hashedPassword && p.tip === 'supraveghetor'
      );

      if (found) {
        sessionStorage.setItem('novagrade_prof_session', 'active');
        sessionStorage.setItem('novagrade_prof_name', found.nume);
        sessionStorage.setItem('novagrade_prof_sala', found.sala || '');
        setProfName(found.nume);
        setProfSala(found.sala || '');
        setLoginError(false);
        setIsAuth(true);
        await dbService.logAudit('LOGIN', `Profesor: ${found.nume}`, `S-a conectat la modulul de supraveghere în sala ${found.sala}`);
      } else {
        setLoginError(true);
      }
    } catch (err) {
      console.error(err);
      setLoginError(true);
    }
  };

  const handleLogout = async () => {
    await dbService.logAudit('LOGIN', `Profesor: ${profName}`, 'S-a deconectat de la modulul de supraveghere');
    sessionStorage.removeItem('novagrade_prof_session');
    sessionStorage.removeItem('novagrade_prof_name');
    sessionStorage.removeItem('novagrade_prof_sala');
    setIsAuth(false);
    setUsername('');
    setPassword('');
  };

  const updatePrezenta = async (id: string, stare: Candidat['prezenta']) => {
    const cand = candidati.find(c => c.id === id);
    if (!cand) return;

    const performUpdate = async () => {
      const timestamp = new Date().toLocaleString('ro-RO');
      const updated = {
        ...cand,
        prezenta: stare,
        prezentaTimestamp: {
          ...(cand as any).prezentaTimestamp,
          [stare]: timestamp
        }
      };

      if (stare !== 'Prezent') {
        updated.note = {};
        updated.lucrari = {};
      }

      await dbService.put('candidati', updated);
      await dbService.logAudit('CANDIDAT', `Profesor: ${profName}`, `A modificat prezența elevului ${cand.nume} în: ${stare}`);
      syncService.broadcast('data_change', 'candidati');
      await loadData();
    };

    if (stare === 'Absent' || stare === 'Eliminat') {
      const hasWork = cand.lucrari && Object.keys(cand.lucrari).length > 0;
      const hasNotes = cand.note && Object.keys(cand.note).length > 0;
      if (hasWork || hasNotes) {
        setConfirmState({
          title: 'Modificare Prezență',
          message: `Atenție! Schimbarea prezenței în "${stare}" va șterge lucrările și notele acestui candidat. Continuați?`,
          onConfirm: performUpdate
        });
        return;
      }
    }

    await performUpdate();
  };

  const handleBulkPrezenta = async (stare: Candidat['prezenta']) => {
    if (!selectedDisc) {
      alert('Vă rugăm să selectați o disciplină mai întâi!');
      return;
    }
    const eleviSala = candidati.filter(c => c.sala === profSala);
    if (eleviSala.length === 0) return;

    const hasDestructive = stare !== 'Prezent' && eleviSala.some(c =>
      (c.lucrari && Object.keys(c.lucrari).length > 0) || (c.note && Object.keys(c.note).length > 0)
    );

    const msg = hasDestructive
      ? `Setezi TOȚI cei ${eleviSala.length} candidați ca "${stare}". Aceasta va șterge tezele și notele existente. Confirmi?`
      : `Setezi TOȚI cei ${eleviSala.length} candidați din sală ca "${stare}". Confirmi?`;

    setConfirmState({
      title: 'Modificare În Masă Prezență',
      message: msg,
      onConfirm: async () => {
        const timestamp = new Date().toLocaleString('ro-RO');
        for (const c of eleviSala) {
          const updated = {
            ...c,
            prezenta: stare,
            prezentaTimestamp: {
              ...(c as any).prezentaTimestamp,
              [stare]: timestamp
            }
          };
          if (stare !== 'Prezent') {
            updated.note = {};
            updated.lucrari = {};
          }
          await dbService.put('candidati', updated);
        }
        await dbService.logAudit('CANDIDAT', `Profesor: ${profName}`, `A setat prezența în masă pentru toată sala ca: ${stare}`);
        syncService.broadcast('data_change', 'candidati');
        await loadData();
      }
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, candidatId: string) => {
    const file = e.target.files?.[0];
    if (!file || !selectedDisc) return;

    setUploadingId(candidatId);

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const cand = candidati.find(c => c.id === candidatId);
        if (cand) {
          const updatedLucrari = { ...(cand.lucrari || {}) };
          updatedLucrari[selectedDisc] = evt.target?.result as string;

          const updated = { ...cand, lucrari: updatedLucrari };
          await dbService.put('candidati', updated);
          await dbService.logAudit('CANDIDAT', `Profesor: ${profName}`, `A încărcat lucrarea scanată pentru ${cand.codAnonim} la disciplina ${selectedDisc}`);
          syncService.broadcast('data_change', 'candidati');
          await loadData();
        }
      } catch (err) {
        alert('Eroare: Spațiul de stocare al browserului este plin! Contactați administratorul.');
      } finally {
        setUploadingId(null);
      }
    };
    reader.onerror = () => {
      setUploadingId(null);
      alert('Eroare la citirea fișierului.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const filteredAndSortedCandidati = useMemo(() => {
    const list = candidati.filter(c => c.sala === profSala);
    return [...list].sort((a, b) => {
      if (sortMode === 'cod') return a.codAnonim.localeCompare(b.codAnonim);
      if (sortMode === 'nume') return a.nume.localeCompare(b.nume);
      if (sortMode === 'stare') return a.prezenta.localeCompare(b.prezenta);
      return 0;
    });
  }, [candidati, profSala, sortMode]);

  if (!isAuth) {
    return (
      <div className="fixed inset-0 z-[100] bg-[#05070a] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,#1a2a44_0%,#05070a_70%)] pointer-events-none" />
        <div className="w-full max-w-md bg-[#101623]/80 border border-white/10 backdrop-blur-xl p-8 rounded-2xl shadow-2xl space-y-6 relative z-10">
          <div className="text-center space-y-2">
            <div className="inline-flex bg-[#00f2ff]/10 text-[#00f2ff] p-3 rounded-xl border border-[#00f2ff]/20 mb-2 shadow-[0_0_15px_rgba(0,242,255,0.15)]">
              <Network className="w-7 h-7 text-[#00f2ff]" />
            </div>
            <h2 className="text-xl font-extrabold text-white uppercase tracking-wider">Portal Supraveghetori</h2>
            <p className="text-xs text-slate-400">Autentificare pe baza contului generat de Administrator</p>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Utilizator Profesor</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-[#05070a] border border-white/15 focus:border-[#00f2ff] rounded-xl py-2.5 px-4 text-sm text-white focus:ring-1 focus:ring-[#00f2ff] outline-none transition"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Parolă Secretă</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#05070a] border border-white/15 focus:border-[#00f2ff] rounded-xl py-2.5 px-4 text-sm text-white focus:ring-1 focus:ring-[#00f2ff] outline-none transition"
              />
            </div>
            {loginError && (
              <div className="text-xs text-rose-400 bg-rose-950/40 p-2.5 rounded-lg border border-rose-900/50 text-center font-medium">
                Credențiale incorecte sau contul nu a fost creat de Administrator!
              </div>
            )}
            <button
              type="submit"
              className="w-full bg-[#00f2ff] hover:brightness-110 text-[#05070a] font-bold text-xs py-3.5 rounded-xl shadow-[0_0_15px_rgba(0,242,255,0.3)] transition uppercase tracking-wider flex items-center justify-center gap-1.5"
            >
              Conectare și Preluare Sală <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#05070a] text-slate-100 flex flex-col font-sans">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,#15233c_0%,#05070a_80%)] pointer-events-none" />
      
      {/* Header */}
      <header className="bg-[#05070a]/60 backdrop-blur-md border-b border-white/10 h-16 flex items-center justify-between px-8 sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="bg-cyan-950 border border-cyan-500/30 text-[#00f2ff] p-2.5 rounded-xl shadow-lg shadow-cyan-500/10">
            <Network className="w-5.5 h-5.5" />
          </div>
          <div>
            <h1 className="text-white font-extrabold text-sm tracking-wide uppercase">
              NOVAGRADE <span className="text-[#00f2ff]">//</span> PORTAL
            </h1>
            <span className="text-[10px] font-bold text-[#00f2ff] tracking-wider uppercase">
              Supraveghetor: {profName}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-xs bg-slate-900/50 border border-white/10 px-3 py-1.5 rounded-lg text-slate-400 flex items-center gap-2">
            <Warehouse className="w-4 h-4 text-[#00f2ff]" /> Repartizat la: <span className="text-white font-bold">{profSala}</span>
          </div>
          <button
            onClick={handleLogout}
            className="text-xs bg-rose-950/40 hover:bg-rose-900/40 border border-rose-900/60 text-rose-300 px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" /> Ieșire
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl w-full mx-auto p-6 space-y-6 relative z-10 flex-1">
        <div className="bg-[#101623]/60 border border-white/10 p-6 rounded-2xl shadow-xl backdrop-blur-md flex flex-col md:flex-row gap-4 items-end">
          <div className="flex-1">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Book className="w-4 h-4 text-[#00f2ff]" /> Selectați Disciplina Examenului curent
            </label>
            <select
              value={selectedDisc}
              onChange={(e) => setSelectedDisc(e.target.value)}
              className="w-full bg-[#05070a] border border-white/15 rounded-xl p-3 text-sm font-bold text-white outline-none focus:border-[#00f2ff] transition"
            >
              {discipline.map((d, i) => (
                <option key={i} value={d}>{d}</option>
              ))}
              {discipline.length === 0 && <option value="">Nicio disciplină configurată de Admin</option>}
            </select>
          </div>
          <button
            onClick={loadData}
            className="bg-slate-900/80 border border-white/10 hover:border-[#00f2ff] text-slate-300 p-3 rounded-xl transition"
            title="Reîncarcă datele"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#101623]/60 border border-white/10 rounded-2xl overflow-hidden shadow-2xl backdrop-blur-md">
          <div className="p-4 bg-[#05070a]/40 border-b border-white/10 flex flex-wrap justify-between items-center gap-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#00f2ff]">
              Catalog Repartizare & Monitorizare Prezență
            </h3>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => handleBulkPrezenta('Prezent')}
                className="bg-emerald-950/50 hover:bg-emerald-700 text-emerald-400 hover:text-white border border-emerald-900/40 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" /> Toți Prezenți
              </button>
              <button
                onClick={() => handleBulkPrezenta('Absent')}
                className="bg-amber-950/50 hover:bg-amber-700 text-amber-400 hover:text-white border border-amber-900/40 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" /> Toți Absenți
              </button>
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as any)}
                className="bg-[#05070a] border border-white/15 px-2 py-1.5 rounded-lg text-xs text-white outline-none focus:border-[#00f2ff]"
              >
                <option value="cod">Sortare: Cod</option>
                <option value="nume">Sortare: Nume</option>
                <option value="stare">Sortare: Stare</option>
              </select>
              <span className="bg-slate-800 text-slate-300 text-xs px-2.5 py-1 rounded-md font-mono">
                {filteredAndSortedCandidati.length} elevi găsiți
              </span>
            </div>
          </div>

          {uploadingId && (
            <div className="px-4 py-3 bg-cyan-950/60 border-b border-white/10 flex items-center gap-3 text-xs text-[#00f2ff] font-bold">
              <Upload className="w-4 h-4 animate-bounce" />
              <span>Se încarcă teza digitală în baza de date securizată...</span>
              <div className="flex-1 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div className="bg-[#00f2ff] h-1.5 rounded-full animate-pulse w-2/3" />
              </div>
            </div>
          )}

          {filteredAndSortedCandidati.length === 0 ? (
            <div className="p-12 text-center text-slate-500 space-y-2">
              <AlertTriangle className="w-8 h-8 text-slate-600 mx-auto animate-pulse" />
              <p className="text-sm font-medium">Niciun elev nu a fost repartizat încă în această sală din Admin Panel.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#05070a]/60 border-b border-white/10 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    <th className="p-4">Cod Anonim</th>
                    <th className="p-4">Nume Candidat</th>
                    <th className="p-4">Școala Proveniență</th>
                    <th className="p-4">Stare Prezență</th>
                    <th className="p-4">Teză Digitală</th>
                    <th className="p-4 text-center">Acțiune</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-white/5">
                  {filteredAndSortedCandidati.map((c) => {
                    const areLucrare = c.lucrari && c.lucrari[selectedDisc];
                    const isPDF = areLucrare && areLucrare.startsWith('data:application/pdf');

                    return (
                      <tr key={c.id} className="hover:bg-white/5 transition text-slate-300">
                        <td className="p-4 font-mono text-xs text-[#00f2ff] font-bold">{c.codAnonim}</td>
                        <td className="p-4 font-bold text-white">{c.nume}</td>
                        <td className="p-4 text-slate-400 text-xs">{c.scoala}</td>
                        <td className="p-4">
                          <select
                            value={c.prezenta}
                            onChange={(e) => updatePrezenta(c.id, e.target.value as any)}
                            className="bg-[#05070a] border border-white/15 rounded p-1.5 text-xs font-bold text-white outline-none focus:border-[#00f2ff] transition"
                          >
                            <option value="Prezent">Prezent</option>
                            <option value="Absent">Absent</option>
                            <option value="Eliminat">Eliminat</option>
                          </select>
                          {(c as any).prezentaTimestamp?.[c.prezenta] && (
                            <div className="text-[9px] text-slate-500 mt-1 font-mono">
                              {/* Keep exact timestamp look */}
                              {(c as any).prezentaTimestamp[c.prezenta]}
                            </div>
                          )}
                        </td>
                        <td className="p-4">
                          {c.prezenta === 'Prezent' ? (
                            areLucrare ? (
                              isPDF ? (
                                <span className="bg-rose-950/60 text-rose-400 border border-rose-900/40 px-2 py-1 rounded text-xs font-bold inline-flex items-center gap-1">
                                  <FileText className="w-3.5 h-3.5" /> PDF Stocat
                                </span>
                              ) : (
                                <span className="bg-emerald-950/60 text-emerald-400 border border-emerald-900/40 px-2 py-1 rounded text-xs font-bold inline-flex items-center gap-1">
                                  <CheckCircle className="w-3.5 h-3.5" /> Imagine Stocată
                                </span>
                              )
                            ) : (
                              <span className="bg-slate-900 text-slate-500 border border-white/5 px-2 py-1 rounded text-xs font-mono">
                                Lipsă Document
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-slate-500 italic">N/A</span>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          <label
                            className={`inline-flex items-center gap-1.5 bg-[#00f2ff]/10 hover:bg-[#00f2ff] text-[#00f2ff] hover:text-[#05070a] cursor-pointer px-4 py-1.5 rounded-lg text-xs font-bold transition border border-[#00f2ff]/30 ${
                              c.prezenta !== 'Prezent' ? 'opacity-40 cursor-not-allowed pointer-events-none' : ''
                            }`}
                          >
                            <Upload className="w-3.5 h-3.5" /> {areLucrare ? 'Înlocuiește Teza' : 'Încarcă Teza'}
                            <input
                              type="file"
                              className="hidden"
                              accept="image/*,application/pdf"
                              disabled={c.prezenta !== 'Prezent'}
                              onChange={(e) => handleFileUpload(e, c.id)}
                            />
                          </label>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {confirmState && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl relative overflow-hidden animate-in zoom-in duration-200">
            <div className="flex items-center gap-3 text-rose-500 font-extrabold text-sm uppercase tracking-wider">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              {confirmState.title}
            </div>
            <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
              {confirmState.message}
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-lg transition"
              >
                Anulează
              </button>
              <button
                onClick={() => {
                  confirmState.onConfirm();
                  setConfirmState(null);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg transition"
              >
                Confirmă
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
