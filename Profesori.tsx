import React, { useState, useMemo } from 'react';
import { Profesor, Sala } from '../types';
import { hashPassword } from '../db';
import { User, Shield, Trash2, Key, UserCheck, Plus, Building } from 'lucide-react';

interface ProfesoriProps {
  profesori: Profesor[];
  sali: Sala[];
  discipline: string[];
  onAddProfesor: (prof: Omit<Profesor, 'id'>) => void | Promise<void>;
  onDeleteProfesor: (username: string, tip: 'evaluator' | 'supraveghetor' | 'inspector') => void;
  onResetPassword: (username: string, tip: 'evaluator' | 'supraveghetor' | 'inspector', newPass: string) => void;
  readOnly?: boolean;
}

export default function Profesori({
  profesori,
  sali,
  discipline,
  onAddProfesor,
  onDeleteProfesor,
  onResetPassword,
  readOnly = false
}: ProfesoriProps) {
  // Evaluator Form
  const [peNume, setPeNume] = useState('');
  const [peDisciplina, setPeDisciplina] = useState('');
  const [peUser, setPeUser] = useState('');
  const [pePass, setPePass] = useState('');

  // Supervisor Form
  const [psNume, setPsNume] = useState('');
  const [psSala, setPsSala] = useState('');
  const [psUser, setPsUser] = useState('');
  const [psPass, setPsPass] = useState('');

  // Inspector Form
  const [piNume, setPiNume] = useState('');
  const [piJudet, setPiJudet] = useState('IS');
  const [piUser, setPiUser] = useState('');
  const [piPass, setPiPass] = useState('');

  // Touched states for real-time validation
  const [peTouched, setPeTouched] = useState<Record<string, boolean>>({});
  const [psTouched, setPsTouched] = useState<Record<string, boolean>>({});
  const [piTouched, setPiTouched] = useState<Record<string, boolean>>({});

  const piErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    if (!piNume.trim()) {
      errs.nume = 'Numele complet este obligatoriu.';
    } else if (piNume.trim().length < 5) {
      errs.nume = 'Numele complet trebuie să aibă cel puțin 5 caractere.';
    }
    if (!piUser.trim()) {
      errs.username = 'Username-ul este obligatoriu.';
    } else if (piUser.trim().length < 4) {
      errs.username = 'Username-ul trebuie să aibă cel puțin 4 caractere.';
    } else if (profesori.some(p => p.username === piUser.trim().toLowerCase())) {
      errs.username = 'Acest username este deja înregistrat.';
    }
    if (!piPass) {
      errs.parola = 'Parola este obligatorie.';
    } else if (piPass.length < 6) {
      errs.parola = 'Parola trebuie să aibă cel puțin 6 caractere.';
    }
    return errs;
  }, [piNume, piUser, piPass, profesori]);

  const peErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    
    if (!peNume.trim()) {
      errs.nume = 'Numele complet este obligatoriu.';
    } else if (peNume.trim().length < 5) {
      errs.nume = 'Numele complet trebuie să aibă cel puțin 5 caractere.';
    } else {
      const words = peNume.trim().split(/\s+/);
      if (words.length < 2) {
        errs.nume = 'Introduceți atât numele de familie, cât și prenumele (minim două cuvinte).';
      } else if (!/^[A-Za-zĂÂÎȘȚăâîșț\s.-]+$/.test(peNume.trim())) {
        errs.nume = 'Numele complet poate conține doar litere, spații, cratime și puncte.';
      }
    }
    
    if (!peUser.trim()) {
      errs.username = 'Username-ul este obligatoriu.';
    } else if (peUser.trim().length < 4) {
      errs.username = 'Username-ul trebuie să aibă cel puțin 4 caractere.';
    } else if (!/^[a-z0-9._]+$/.test(peUser.trim())) {
      errs.username = 'Username-ul poate conține doar litere mici, cifre, puncte și caractere de subliniere (_).';
    } else if (profesori.some(p => p.username === peUser.trim().toLowerCase())) {
      errs.username = 'Acest username este deja înregistrat.';
    }
    
    if (!pePass) {
      errs.parola = 'Parola este obligatorie.';
    } else if (pePass.length < 6) {
      errs.parola = 'Parola trebuie să aibă cel puțin 6 caractere.';
    }
    
    return errs;
  }, [peNume, peUser, pePass, profesori]);

  const psErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    
    if (!psNume.trim()) {
      errs.nume = 'Numele complet este obligatoriu.';
    } else if (psNume.trim().length < 5) {
      errs.nume = 'Numele complet trebuie să aibă cel puțin 5 caractere.';
    } else {
      const words = psNume.trim().split(/\s+/);
      if (words.length < 2) {
        errs.nume = 'Introduceți atât numele de familie, cât și prenumele (minim două cuvinte).';
      } else if (!/^[A-Za-zĂÂÎȘȚăâîșț\s.-]+$/.test(psNume.trim())) {
        errs.nume = 'Numele complet poate conține doar litere, spații, cratime și puncte.';
      }
    }
    
    if (!psUser.trim()) {
      errs.username = 'Username-ul este obligatoriu.';
    } else if (psUser.trim().length < 4) {
      errs.username = 'Username-ul trebuie să aibă cel puțin 4 caractere.';
    } else if (!/^[a-z0-9._]+$/.test(psUser.trim())) {
      errs.username = 'Username-ul poate conține doar litere mici, cifre, puncte și caractere de subliniere (_).';
    } else if (profesori.some(p => p.username === psUser.trim().toLowerCase())) {
      errs.username = 'Acest username este deja înregistrat.';
    }
    
    if (!psPass) {
      errs.parola = 'Parola este obligatorie.';
    } else if (psPass.length < 6) {
      errs.parola = 'Parola trebuie să aibă cel puțin 6 caractere.';
    }
    
    return errs;
  }, [psNume, psUser, psPass, profesori]);

  const handleAddEvaluator = async (e: React.FormEvent) => {
    e.preventDefault();
    setPeTouched({
      nume: true,
      username: true,
      parola: true
    });

    if (Object.keys(peErrors).length > 0) return;

    const finalDisc = peDisciplina || discipline[0];
    if (!finalDisc) {
      alert("Definiți mai întâi o disciplină în Structură!");
      return;
    }
    const parolaHash = await hashPassword(pePass);
    onAddProfesor({
      nume: peNume.trim(),
      tip: 'evaluator',
      username: peUser.trim().toLowerCase(),
      parolaHash,
      disciplina: finalDisc
    });
    setPeNume('');
    setPeUser('');
    setPePass('');
    setPeTouched({});
  };

  const handleAddSupervisor = async (e: React.FormEvent) => {
    e.preventDefault();
    setPsTouched({
      nume: true,
      username: true,
      parola: true
    });

    if (Object.keys(psErrors).length > 0) return;

    const finalSala = psSala || (sali[0] && sali[0].nume);
    if (!finalSala) {
      alert("Definiți mai întâi o sală în Structură!");
      return;
    }
    const parolaHash = await hashPassword(psPass);
    onAddProfesor({
      nume: psNume.trim(),
      tip: 'supraveghetor',
      username: psUser.trim().toLowerCase(),
      parolaHash,
      sala: finalSala
    });
    setPsNume('');
    setPsUser('');
    setPsPass('');
    setPsTouched({});
  };

  const handleAddInspector = async (e: React.FormEvent) => {
    e.preventDefault();
    setPiTouched({ nume: true, username: true, parola: true });
    if (Object.keys(piErrors).length > 0) return;

    const parolaHash = await hashPassword(piPass);
    await onAddProfesor({
      nume: piNume.trim(),
      tip: 'inspector',
      username: piUser.trim().toLowerCase(),
      parolaHash,
      judet: piJudet
    });
    setPiNume('');
    setPiUser('');
    setPiPass('');
    setPiTouched({});
  };

  const triggerResetPassword = (username: string, tip: 'evaluator' | 'supraveghetor' | 'inspector') => {
    const pw = prompt('Introduceți noua parolă pentru acest cont:');
    if (!pw || pw.length < 6) {
      alert('Parola trebuie să conțină minim 6 caractere!');
      return;
    }
    onResetPassword(username, tip, pw);
    alert('✅ Parola a fost actualizată!');
  };

  const evaluatori = profesori.filter(p => p.tip === 'evaluator');
  const supraveghetori = profesori.filter(p => p.tip === 'supraveghetor');
  const inspectori = profesori.filter(p => p.tip === 'inspector');

  return (
    <div className="space-y-12">
      {/* Evaluators Section */}
      <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800/60 pb-3 gap-2">
          <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
            <User className="w-5 h-5 text-blue-500" /> Registru Profesori Evaluatori
          </h3>
          <span className="text-[10px] font-bold text-slate-400 bg-slate-900/60 px-3 py-1 rounded-lg border border-slate-800/80 flex items-center gap-1.5 self-start">
            <Key className="w-3.5 h-3.5 text-blue-400" /> Conturi de notare
          </span>
        </div>

        {!readOnly && (
          <form onSubmit={handleAddEvaluator} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-start">
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Nume Complet Profesor</label>
              <input
                type="text"
                placeholder="Prof. Ionescu Maria"
                required
                value={peNume}
                onChange={(e) => setPeNume(e.target.value)}
                onBlur={() => setPeTouched(prev => ({ ...prev, nume: true }))}
                className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white outline-none focus:border-blue-500 ${
                  peTouched.nume && peErrors.nume ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                }`}
              />
              {peTouched.nume && peErrors.nume && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {peErrors.nume}</p>
              )}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Disciplina Alocată</label>
              <select
                value={peDisciplina}
                onChange={(e) => setPeDisciplina(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-blue-500"
              >
                {discipline.map((d, i) => (
                  <option key={i} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Username</label>
              <input
                type="text"
                placeholder="ionescu.m"
                required
                value={peUser}
                onChange={(e) => setPeUser(e.target.value)}
                onBlur={() => setPeTouched(prev => ({ ...prev, username: true }))}
                className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white outline-none focus:border-blue-500 ${
                  peTouched.username && peErrors.username ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                }`}
              />
              {peTouched.username && peErrors.username && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {peErrors.username}</p>
              )}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Parolă</label>
              <input
                type="password"
                placeholder="***"
                required
                value={pePass}
                onChange={(e) => setPePass(e.target.value)}
                onBlur={() => setPeTouched(prev => ({ ...prev, parola: true }))}
                className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white outline-none focus:border-blue-500 ${
                  peTouched.parola && peErrors.parola ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                }`}
              />
              {peTouched.parola && peErrors.parola && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {peErrors.parola}</p>
              )}
            </div>
            <div className="md:col-span-5 flex justify-end">
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-6 py-2.5 rounded-lg text-sm transition flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Generează Cont Evaluator
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-800/50 mt-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="p-3">Nume Profesor Evaluator</th>
                <th className="p-3">Disciplină Alocată</th>
                <th className="p-3">Username Logare</th>
                {!readOnly && <th className="p-3 text-center">Acțiuni</th>}
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-800/50">
              {evaluatori.length > 0 ? (
                evaluatori.map((pe, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/40 border-b border-slate-800/40">
                    <td className="p-3 font-bold text-white">{pe.nume}</td>
                    <td className="p-3 text-xs font-semibold text-blue-400">{pe.disciplina}</td>
                    <td className="p-3 font-mono text-xs text-slate-400">{pe.username}</td>
                    {!readOnly && (
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => triggerResetPassword(pe.username, 'evaluator')}
                            className="text-slate-500 hover:text-amber-400 p-1.5 transition"
                            title="Resetează parola"
                          >
                            <Key className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onDeleteProfesor(pe.username, 'evaluator')}
                            className="text-slate-500 hover:text-rose-500 p-1.5 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={readOnly ? 3 : 4} className="p-4 text-center text-slate-500 italic text-xs">
                    Niciun profesor evaluator înregistrat.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Supervisors Section */}
      <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800/60 pb-3 gap-2">
          <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
            <Shield className="w-5 h-5 text-purple-500" /> Corp Profesori Supraveghetori
          </h3>
          <span className="text-[10px] font-bold text-slate-400 bg-slate-900/60 px-3 py-1 rounded-lg border border-slate-800/80 flex items-center gap-1.5 self-start">
            <Key className="w-3.5 h-3.5 text-purple-400" /> Conturi scanări
          </span>
        </div>

        {!readOnly && (
          <form onSubmit={handleAddSupervisor} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-start">
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Nume Complet Profesor</label>
              <input
                type="text"
                placeholder="Prof. Popa George"
                required
                value={psNume}
                onChange={(e) => setPsNume(e.target.value)}
                onBlur={() => setPsTouched(prev => ({ ...prev, nume: true }))}
                className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white outline-none focus:border-purple-500 ${
                  psTouched.nume && psErrors.nume ? 'border-rose-500/50 focus:border-purple-500' : 'border-slate-700'
                }`}
              />
              {psTouched.nume && psErrors.nume && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {psErrors.nume}</p>
              )}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Sală Alocată</label>
              <select
                value={psSala}
                onChange={(e) => setPsSala(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-purple-500"
              >
                {sali.map((s, i) => (
                  <option key={i} value={s.nume}>{s.nume}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Username</label>
              <input
                type="text"
                placeholder="popa.g"
                required
                value={psUser}
                onChange={(e) => setPsUser(e.target.value)}
                onBlur={() => setPsTouched(prev => ({ ...prev, username: true }))}
                className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white outline-none focus:border-purple-500 ${
                  psTouched.username && psErrors.username ? 'border-rose-500/50 focus:border-purple-500' : 'border-slate-700'
                }`}
              />
              {psTouched.username && psErrors.username && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {psErrors.username}</p>
              )}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Parolă</label>
              <input
                type="password"
                placeholder="***"
                required
                value={psPass}
                onChange={(e) => setPsPass(e.target.value)}
                onBlur={() => setPsTouched(prev => ({ ...prev, parola: true }))}
                className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white outline-none focus:border-purple-500 ${
                  psTouched.parola && psErrors.parola ? 'border-rose-500/50 focus:border-purple-500' : 'border-slate-700'
                }`}
              />
              {psTouched.parola && psErrors.parola && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {psErrors.parola}</p>
              )}
            </div>
            <div className="md:col-span-5 flex justify-end">
              <button
                type="submit"
                className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-6 py-2.5 rounded-lg text-sm transition flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Generează Cont Supraveghetor
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-800/50 mt-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="p-3">Nume Profesor Supraveghetor</th>
                <th className="p-3">Locație Supravegheată</th>
                <th className="p-3">Username Logare</th>
                {!readOnly && <th className="p-3 text-center">Acțiuni</th>}
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-800/50">
              {supraveghetori.length > 0 ? (
                supraveghetori.map((ps, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/40 border-b border-slate-800/40">
                    <td className="p-3 font-bold text-white">{ps.nume}</td>
                    <td className="p-3 text-xs font-semibold text-purple-400">{ps.sala}</td>
                    <td className="p-3 font-mono text-xs text-slate-400">{ps.username}</td>
                    {!readOnly && (
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => triggerResetPassword(ps.username, 'supraveghetor')}
                            className="text-slate-500 hover:text-amber-400 p-1.5 transition"
                            title="Resetează parola"
                          >
                            <Key className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onDeleteProfesor(ps.username, 'supraveghetor')}
                            className="text-slate-500 hover:text-rose-500 p-1.5 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={readOnly ? 3 : 4} className="p-4 text-center text-slate-500 italic text-xs">
                    Niciun profesor supraveghetor înregistrat.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspectori Section */}
      <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800/60 pb-3 gap-2">
          <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
            <Building className="w-5 h-5 text-emerald-500" /> Corp Inspectori Județeni (ISJ)
          </h3>
          <span className="text-[10px] font-bold text-slate-400 bg-slate-900/60 px-3 py-1 rounded-lg border border-slate-800/80 flex items-center gap-1.5 self-start">
            <Key className="w-3.5 h-3.5 text-emerald-400" /> Conturi Monitorizare & Semnătură ISJ
          </span>
        </div>

        {!readOnly && (
          <form onSubmit={handleAddInspector} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-start">
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Nume Complet Inspector</label>
              <input
                type="text"
                placeholder="Prof. Dr. Popescu Andrei"
                required
                value={piNume}
                onChange={(e) => setPiNume(e.target.value)}
                onBlur={() => setPiTouched(prev => ({ ...prev, nume: true }))}
                className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white outline-none focus:border-emerald-500 ${
                  piTouched.nume && piErrors.nume ? 'border-rose-500/50 focus:border-emerald-500' : 'border-slate-700'
                }`}
              />
              {piTouched.nume && piErrors.nume && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {piErrors.nume}</p>
              )}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Județ Alocat</label>
              <select
                value={piJudet}
                onChange={(e) => setPiJudet(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-emerald-500"
              >
                <option value="IS">Iași (IS)</option>
                <option value="BU">București (B)</option>
                <option value="BV">Brașov (BV)</option>
                <option value="CJ">Cluj (CJ)</option>
                <option value="TM">Timiș (TM)</option>
                <option value="CT">Constanța (CT)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Username</label>
              <input
                type="text"
                placeholder="popescu.a"
                required
                value={piUser}
                onChange={(e) => setPiUser(e.target.value)}
                onBlur={() => setPiTouched(prev => ({ ...prev, username: true }))}
                className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white outline-none focus:border-emerald-500 ${
                  piTouched.username && piErrors.username ? 'border-rose-500/50 focus:border-emerald-500' : 'border-slate-700'
                }`}
              />
              {piTouched.username && piErrors.username && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {piErrors.username}</p>
              )}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Parolă</label>
              <input
                type="password"
                placeholder="***"
                required
                value={piPass}
                onChange={(e) => setPiPass(e.target.value)}
                onBlur={() => setPiTouched(prev => ({ ...prev, parola: true }))}
                className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white outline-none focus:border-emerald-500 ${
                  piTouched.parola && piErrors.parola ? 'border-rose-500/50 focus:border-emerald-500' : 'border-slate-700'
                }`}
              />
              {piTouched.parola && piErrors.parola && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {piErrors.parola}</p>
              )}
            </div>
            <div className="md:col-span-5 flex justify-end">
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 py-2.5 rounded-lg text-sm transition flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Generează Cont Inspector
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-800/50 mt-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="p-3">Nume Inspector ISJ</th>
                <th className="p-3">Județ Alocat</th>
                <th className="p-3">Username Logare</th>
                {!readOnly && <th className="p-3 text-center">Acțiuni</th>}
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-800/50">
              {inspectori.length > 0 ? (
                inspectori.map((pi, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/40 border-b border-slate-800/40">
                    <td className="p-3 font-bold text-white">{pi.nume}</td>
                    <td className="p-3 text-xs font-semibold text-emerald-400">{pi.judet || 'IS'}</td>
                    <td className="p-3 font-mono text-xs text-slate-400">{pi.username}</td>
                    {!readOnly && (
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => triggerResetPassword(pi.username, 'inspector')}
                            className="text-slate-500 hover:text-amber-400 p-1.5 transition"
                            title="Resetează parola"
                          >
                            <Key className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onDeleteProfesor(pi.username, 'inspector')}
                            className="text-slate-500 hover:text-rose-500 p-1.5 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={readOnly ? 3 : 4} className="p-4 text-center text-slate-500 italic text-xs">
                    Niciun inspector ISJ înregistrat. (Vă puteți conecta oricând folosind contul implicit: <code className="bg-slate-900 px-1 py-0.5 rounded text-emerald-400">inspector_isj</code> cu parola <code className="bg-slate-900 px-1 py-0.5 rounded text-emerald-400">isj2026</code>)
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
