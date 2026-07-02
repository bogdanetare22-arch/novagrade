import React, { useState, useEffect, useMemo } from 'react';
import { dbService, syncService } from '../db';
import { Candidat, Contestatie } from '../types';
import { motion } from 'motion/react';
import { 
  User, 
  Lock, 
  ArrowRight, 
  FileText, 
  Calendar, 
  Phone, 
  Mail, 
  MapPin, 
  AlertCircle, 
  LogOut, 
  CheckCircle, 
  HelpCircle, 
  ChevronRight, 
  Award,
  Send,
  History
} from 'lucide-react';

export default function CandidatPortal() {
  const [isAuth, setIsAuth] = useState(false);
  const [codInput, setCodInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [candidat, setCandidat] = useState<Candidat | null>(null);
  const [contestatii, setContestatii] = useState<Contestatie[]>([]);
  const [dezvaluireActiva, setDezvaluireActiva] = useState(false);
  
  // Contest form state
  const [selectedDiscipline, setSelectedDiscipline] = useState('');
  const [motivatie, setMotivatie] = useState('');
  const [submittingContest, setSubmittingContest] = useState(false);
  const [contestSuccess, setContestSuccess] = useState(false);

  // Auto login from sessionStorage
  useEffect(() => {
    const savedCod = sessionStorage.getItem('novagrade_candidat_cod');
    if (savedCod) {
      handleAutoLogin(savedCod);
    }
  }, []);

  const handleAutoLogin = async (cod: string) => {
    try {
      setLoading(true);
      const allCands = await dbService.getAll<Candidat>('candidati');
      const found = allCands.find(c => c.codAnonim.trim().toUpperCase() === cod.trim().toUpperCase());
      
      if (found) {
        setCandidat(found);
        setIsAuth(true);
        await loadDetails(found.id);
      } else {
        sessionStorage.removeItem('novagrade_candidat_cod');
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codInput.trim()) {
      setLoginError('Vă rugăm să introduceți codul anonim.');
      return;
    }

    setLoading(true);
    setLoginError(null);

    try {
      const allCands = await dbService.getAll<Candidat>('candidati');
      const found = allCands.find(c => c.codAnonim.trim().toUpperCase() === codInput.trim().toUpperCase());

      if (found) {
        setCandidat(found);
        setIsAuth(true);
        sessionStorage.setItem('novagrade_candidat_cod', found.codAnonim);
        await loadDetails(found.id);
        
        await dbService.logAudit('LOGIN', 'Candidat', `Candidatul cu codul ${found.codAnonim} s-a autentificat în portalul candidat.`);
      } else {
        setLoginError('Cod anonim incorect sau dosarul nu a fost încă înregistrat în sistem.');
      }
    } catch (err) {
      console.error(err);
      setLoginError('A apărut o eroare la conectare. Vă rugăm să reîncercați.');
    } finally {
      setLoading(false);
    }
  };

  const loadDetails = async (candId: string) => {
    try {
      // Load dezvaluireActiva setting
      const actDezvaluire = await dbService.getSetting<boolean>('dezvaluire_activa', false);
      setDezvaluireActiva(actDezvaluire);

      // Load candidate's contests
      const allContests = await dbService.getAll<Contestatie>('contestatii');
      const candContests = allContests.filter(c => c.candidatId === candId);
      setContestatii(candContests);
    } catch (e) {
      console.error(e);
    }
  };

  const handleLogout = () => {
    if (candidat) {
      dbService.logAudit('LOGIN', 'Candidat', `Candidatul cu codul ${candidat.codAnonim} s-a deconectat.`);
    }
    sessionStorage.removeItem('novagrade_candidat_cod');
    setIsAuth(false);
    setCandidat(null);
    setCodInput('');
    setContestSuccess(false);
    setMotivatie('');
    setSelectedDiscipline('');
  };

  // Sync state changes in real-time
  useEffect(() => {
    if (!isAuth || !candidat) return;

    const handleSync = async (event: any) => {
      if (event.detail && (event.detail.store === 'candidati' || event.detail.store === 'contestatii' || event.detail.store === 'settings')) {
        // Reload candidate data
        const allCands = await dbService.getAll<Candidat>('candidati');
        const found = allCands.find(c => c.id === candidat.id);
        if (found) {
          setCandidat(found);
          await loadDetails(found.id);
        }
      }
    };

    window.addEventListener('sync_message', handleSync);
    return () => window.removeEventListener('sync_message', handleSync);
  }, [isAuth, candidat]);

  const submitContestatie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidat) return;
    if (!selectedDiscipline) {
      alert('Vă rugăm să selectați o probă/disciplină.');
      return;
    }
    if (motivatie.trim().length < 20) {
      alert('Vă rugăm să oferiți o motivație mai detaliată (minimum 20 caractere).');
      return;
    }

    setSubmittingContest(true);
    try {
      const activeSesiune = await dbService.getSetting<{ id: string; nume: string } | null>('active_sesiune', null);
      const notaInitiala = candidat.note[selectedDiscipline] !== undefined ? candidat.note[selectedDiscipline] : null;

      const newContest: Contestatie = {
        id: 'CT-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
        candidatId: candidat.id,
        codAnonim: candidat.codAnonim,
        numeCandidat: candidat.nume,
        disciplina: selectedDiscipline,
        notaInitiala,
        notaNoua: null,
        motivatie: motivatie.trim(),
        status: 'pending',
        data: new Date().toISOString(),
        sesiuneId: activeSesiune?.id
      };

      // Create updated candidate state
      const updatedCand = { ...candidat };
      updatedCand.stareDosar = 'Contestație';
      if (!updatedCand.stareIstoric) {
        updatedCand.stareIstoric = [
          {
            stare: 'Validat',
            data: new Date(new Date().getTime() - 24*3600*1000).toISOString(),
            actor: 'Secretar Comisie',
            observatii: 'Dosar validat automat la import.'
          }
        ];
      }
      updatedCand.stareIstoric.push({
        stare: 'Contestație',
        data: new Date().toISOString(),
        actor: 'Candidat (Portal Autoreglat)',
        observatii: `Contestație depusă oficial la proba ${selectedDiscipline}. Nota contestată inițială: ${notaInitiala !== null ? notaInitiala.toFixed(2) : 'Nespecificată'}.`
      });

      // Write to IndexedDB
      await dbService.put('candidati', updatedCand);
      await dbService.put('contestatii', newContest);
      await dbService.logAudit('CONTESTATIE', 'Candidat', `Contestație depusă oficial la proba ${selectedDiscipline} de către candidatul cu codul ${candidat.codAnonim}`);
      
      // Update local state
      setCandidat(updatedCand);
      setContestatii(prev => [...prev, newContest]);
      setContestSuccess(true);
      setMotivatie('');
      setSelectedDiscipline('');

      // Broadcast changes
      syncService.broadcast('data_change', 'candidati');
      syncService.broadcast('data_change', 'contestatii');
    } catch (err) {
      console.error(err);
      alert('A apărut o eroare la înregistrarea contestației. Vă rugăm să reîncercați.');
    } finally {
      setSubmittingContest(false);
    }
  };

  // Helper colors for dossier states
  const getStareBadgeColor = (stare?: string) => {
    switch (stare) {
      case 'În așteptare': return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
      case 'Validat': return 'bg-teal-500/10 text-teal-500 border-teal-500/20';
      case 'Repartizat': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
      case 'Prezent': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'Absent': return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
      case 'Eliminat': return 'bg-red-500/10 text-red-500 border-red-500/20';
      case 'Evaluat': return 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20';
      case 'Contestație': return 'bg-purple-500/10 text-purple-500 border-purple-500/20';
      case 'Stabilizat': return 'bg-sky-500/10 text-sky-500 border-sky-500/20';
      default: return 'bg-slate-500/10 text-slate-500 border-slate-500/20';
    }
  };

  // Filter out disciplines with active contestations
  const availableDisciplinesForAppeal = useMemo(() => {
    if (!candidat) return [];
    return Object.keys(candidat.note).filter(disc => {
      // Check if there is an active (pending or in_review) contest for this discipline
      const existing = contestatii.find(ct => ct.disciplina === disc && (ct.status === 'pending' || ct.status === 'in_review'));
      return !existing;
    });
  }, [candidat, contestatii]);

  // Overall GPA Calculation
  const generalGPA = useMemo(() => {
    if (!candidat) return null;
    const disciplines = Object.keys(candidat.note);
    if (disciplines.length === 0) return null;
    
    let sum = 0;
    for (let d of disciplines) {
      if (candidat.note[d] === undefined) return null;
      sum += candidat.note[d];
    }
    return (sum / disciplines.length).toFixed(2);
  }, [candidat]);

  if (!isAuth || !candidat) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl"
        >
          <div className="p-8 pb-6 border-b border-slate-800/60 bg-gradient-to-br from-indigo-950/40 via-slate-900 to-slate-900">
            <div className="w-14 h-14 bg-indigo-500/10 border border-indigo-500/20 rounded-2xl flex items-center justify-center mb-5">
              <User className="w-7 h-7 text-indigo-400" />
            </div>
            <h1 className="text-xl font-black text-white uppercase tracking-wider">Portal Candidat</h1>
            <p className="text-xs text-slate-400 mt-1">Conectați-vă folosind codul unic anonim furnizat de comisia de examen.</p>
          </div>

          <form onSubmit={handleLogin} className="p-8 space-y-5">
            {loginError && (
              <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl flex gap-2.5 text-xs text-rose-400">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="codAnonim" className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Cod Anonim</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="codAnonim"
                  type="text"
                  placeholder="Ex: CAND_001_MAT"
                  value={codInput}
                  onChange={(e) => setCodInput(e.target.value)}
                  disabled={loading}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition"
                  autoComplete="off"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white font-bold py-3.5 px-4 rounded-xl text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <span>Se verifică...</span>
              ) : (
                <>
                  <span>Autentificare Securizată</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="p-6 bg-slate-950/40 border-t border-slate-800/40 text-center text-[10px] text-slate-500">
            Sistem Național de Evaluare Securizat • NovaGrade v4.2
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-6xl mx-auto p-2">
      {/* Top Welcome Header */}
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-indigo-500/10 border border-indigo-500/20 rounded-2xl flex items-center justify-center shrink-0">
            <User className="w-6 h-6 text-indigo-400" />
          </div>
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-widest text-indigo-400">Candidat Autentificat</div>
            <h2 className="text-lg font-black text-white mt-0.5 tracking-wide">{candidat.codAnonim}</h2>
          </div>
        </div>
        
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <span className={`px-4 py-2 border rounded-xl text-xs font-bold ${getStareBadgeColor(candidat.stareDosar)}`}>
            Status: {candidat.stareDosar || 'Validat'}
          </span>
          <button
            onClick={handleLogout}
            className="p-2 border border-slate-800 bg-slate-950 hover:bg-rose-950/20 hover:border-rose-900/40 hover:text-rose-400 rounded-xl text-slate-400 transition cursor-pointer shrink-0"
            title="Deconectare"
          >
            <LogOut className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Side: Performance and Contestation Form */}
        <div className="lg:col-span-8 space-y-8">
          {/* Grades Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
            <div className="p-6 border-b border-slate-800 bg-slate-950/40 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                <Award className="w-4.5 h-4.5 text-indigo-400" /> Note Oficiale Sesiune
              </h3>
              {dezvaluireActiva && generalGPA && (
                <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-3 py-1 rounded-lg text-xs font-black">
                  MEDIE GENERALĂ: {generalGPA}
                </div>
              )}
            </div>

            <div className="p-6">
              {dezvaluireActiva ? (
                Object.keys(candidat.note).length > 0 ? (
                  <div className="divide-y divide-slate-800/50">
                    {Object.keys(candidat.note).map((discipline) => {
                      const score = candidat.note[discipline];
                      // check for contestation for this discipline
                      const existingContest = contestatii.find(ct => ct.disciplina === discipline);

                      return (
                        <div key={discipline} className="py-4 flex items-center justify-between first:pt-0 last:pb-0">
                          <div>
                            <span className="text-xs font-bold text-slate-200">{discipline}</span>
                            {existingContest && (
                              <div className="mt-1 flex items-center gap-1.5">
                                <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded border ${
                                  existingContest.status === 'pending' ? 'bg-amber-500/5 text-amber-400 border-amber-500/10' :
                                  existingContest.status === 'in_review' ? 'bg-blue-500/5 text-blue-400 border-blue-500/10' :
                                  existingContest.status === 'accepted' ? 'bg-emerald-500/5 text-emerald-400 border-emerald-500/10' :
                                  'bg-rose-500/5 text-rose-400 border-rose-500/10'
                                }`}>
                                  Contestație {
                                    existingContest.status === 'pending' ? 'Înregistrată' :
                                    existingContest.status === 'in_review' ? 'În revizuire' :
                                    existingContest.status === 'accepted' ? 'Admisă' : 'Respinsă'
                                  }
                                </span>
                              </div>
                            )}
                          </div>
                          
                          <div className="flex items-center gap-4">
                            <div className="text-right">
                              <span className="text-lg font-black text-indigo-400">
                                {score !== undefined ? score.toFixed(2) : '-'}
                              </span>
                              <span className="text-[10px] text-slate-500 block">punctaj final</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-8 text-slate-500 text-xs">
                    Nu s-au găsit note asociate dosarului dumneavoastră în această sesiune.
                  </div>
                )
              ) : (
                <div className="p-4 bg-slate-950/40 border border-slate-800 rounded-2xl flex items-start gap-3.5 text-xs text-slate-400">
                  <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-extrabold text-slate-200 block mb-1">Rezultatele sunt anonimizate sau neselectate</span>
                    Punctajele și mediile generale nu au fost încă dezvăluite oficial de către comisia de examen. Veți putea depune o contestație doar după ce notele vor fi publicate pe această platformă.
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Contestation Form */}
          {dezvaluireActiva && Object.keys(candidat.note).length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
              <div className="p-6 border-b border-slate-800 bg-slate-950/40">
                <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                  <Send className="w-4.5 h-4.5 text-indigo-400" /> Depunere Contestație
                </h3>
              </div>

              <div className="p-6">
                {contestSuccess ? (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="p-6 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-center"
                  >
                    <CheckCircle className="w-12 h-12 text-emerald-400 mx-auto mb-4" />
                    <h4 className="text-sm font-black text-white uppercase tracking-wide">Contestație Înregistrată cu Succes</h4>
                    <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                      Cererea dumneavoastră a fost trimisă către comisia de reevaluare. Starea dosarului a fost actualizată în sistem, iar rezultatul va fi afișat imediat după finalizarea arbitrajului.
                    </p>
                    <button
                      onClick={() => setContestSuccess(false)}
                      className="mt-5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      Depuneți o altă cerere
                    </button>
                  </motion.div>
                ) : availableDisciplinesForAppeal.length > 0 ? (
                  <form onSubmit={submitContestatie} className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="disciplina" className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Probă / Disciplină</label>
                        <select
                          id="disciplina"
                          value={selectedDiscipline}
                          onChange={(e) => setSelectedDiscipline(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 px-3.5 text-xs text-white focus:outline-none focus:border-indigo-500 transition cursor-pointer"
                        >
                          <option value="">Alegeți disciplina...</option>
                          {availableDisciplinesForAppeal.map(disc => (
                            <option key={disc} value={disc}>
                              {disc} (Nota actuală: {candidat.note[disc] !== undefined ? candidat.note[disc].toFixed(2) : '-'})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label htmlFor="motivatie" className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Motivație Contestație</label>
                        <span className="text-[9px] font-bold text-slate-500">
                          {motivatie.length} / min. 20 caractere
                        </span>
                      </div>
                      <textarea
                        id="motivatie"
                        rows={4}
                        placeholder="Descrieți motivele pentru care solicitați reevaluarea lucrării scrise..."
                        value={motivatie}
                        onChange={(e) => setMotivatie(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submittingContest || !selectedDiscipline}
                      className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-900 disabled:text-indigo-400 text-white font-bold py-3 px-4 rounded-xl text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {submittingContest ? (
                        <span>Se înregistrează...</span>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Înregistrează Contestația</span>
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <div className="p-4 bg-indigo-500/5 border border-indigo-500/10 rounded-2xl flex items-start gap-3 text-xs text-indigo-400/90">
                    <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-extrabold text-slate-200 block mb-0.5">Toate contestațiile sunt înregistrate</span>
                      Nu mai există probe disponibile pentru care puteți solicita o contestație activă în acest moment. Cererile înregistrate sunt în proces de revizuire de către comisia de arbitraj.
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Side: Timeline and Personal Data */}
        <div className="lg:col-span-4 space-y-8">
          {/* State History Timeline */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
            <div className="p-6 border-b border-slate-800 bg-slate-950/40 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                <History className="w-4.5 h-4.5 text-indigo-400" /> Istoric Dosar
              </h3>
            </div>

            <div className="p-6">
              {candidat.stareIstoric && candidat.stareIstoric.length > 0 ? (
                <div className="relative border-l-2 border-slate-800 pl-4 space-y-6">
                  {candidat.stareIstoric.slice().reverse().map((hist, idx) => (
                    <div key={idx} className="relative">
                      {/* Timeline Dot Indicator */}
                      <div className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full border-2 bg-slate-900 ${
                        idx === 0 ? 'border-indigo-400 ring-4 ring-indigo-500/20 scale-110' : 'border-slate-700'
                      }`} />
                      
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-black uppercase tracking-wider ${
                            idx === 0 ? 'text-indigo-400' : 'text-slate-400'
                          }`}>
                            {hist.stare}
                          </span>
                          <span className="text-[9px] font-semibold text-slate-600">
                            {new Date(hist.data).toLocaleDateString('ro-RO')} {new Date(hist.data).toLocaleTimeString('ro-RO', {hour: '2-digit', minute:'2-digit'})}
                          </span>
                        </div>
                        {hist.observatii && (
                          <p className="text-[10px] text-slate-500 mt-1 italic">
                            {hist.observatii}
                          </p>
                        )}
                        <span className="text-[8px] font-bold text-slate-600 block mt-0.5">
                          Efectuat de: {hist.actor || 'Sistem'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-slate-600 text-xs italic">
                  Nu s-au înregistrat stări anterioare în istoric.
                </div>
              )}
            </div>
          </div>

          {/* Dossier Card details */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
            <div className="p-6 border-b border-slate-800 bg-slate-950/40">
              <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                <FileText className="w-4.5 h-4.5 text-indigo-400" /> Detalii Înscriere
              </h3>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="flex justify-between items-center border-b border-slate-800/50 pb-2.5">
                <span className="text-slate-500">Unitate Școlară</span>
                <span className="font-bold text-slate-200 text-right max-w-[180px] truncate" title={candidat.scoala}>{candidat.scoala}</span>
              </div>
              <div className="flex justify-between items-center border-b border-slate-800/50 pb-2.5">
                <span className="text-slate-500">Sala de examen</span>
                <span className="font-bold text-indigo-400">{candidat.sala || 'Nerepartizat'}</span>
              </div>
              <div className="flex justify-between items-center border-b border-slate-800/50 pb-2.5">
                <span className="text-slate-500">Limba de examen</span>
                <span className="font-bold text-slate-200">{candidat.limbaExamen || 'Română'}</span>
              </div>
              {candidat.ces && (
                <div className="p-3 bg-amber-500/5 border border-amber-500/10 rounded-xl text-[10px] text-amber-400/90 flex gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-extrabold text-slate-200 block">Candidat cu CES</span>
                    Beneficiază de adaptare proceduri de examinare. {candidat.cesDetalii || 'Săli speciale/Timp suplimentar.'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
