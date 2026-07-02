import React, { useState, useMemo } from 'react';
import { Contestatie, Candidat } from '../types';
import { Scale, Plus, Check, X, ShieldAlert, CircleDot } from 'lucide-react';

interface ContestatiiProps {
  candidati: Candidat[];
  discipline: string[];
  contestatii: Contestatie[];
  onAddContestatie: (candidatId: string, disciplina: string, motivatie: string, notaNoua: number | null) => void;
  onUpdateContestatieStatus: (id: string, status: Contestatie['status']) => void;
  readOnly?: boolean;
}

export default function Contestatii({
  candidati,
  discipline,
  contestatii,
  onAddContestatie,
  onUpdateContestatieStatus,
  readOnly = false
}: ContestatiiProps) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedCandidat, setSelectedCandidat] = useState('');
  const [selectedDisc, setSelectedDisc] = useState('');
  const [notaNoua, setNotaNoua] = useState('');
  const [motivatie, setMotivatie] = useState('');

  const [filterStatus, setFilterStatus] = useState('all');

  // Find candidate initial grade for selected exam
  const initialGrade = useMemo(() => {
    if (!selectedCandidat || !selectedDisc) return '';
    const cand = candidati.find(c => c.id === selectedCandidat);
    return cand && cand.note && cand.note[selectedDisc] !== undefined ? cand.note[selectedDisc].toFixed(2) : '';
  }, [selectedCandidat, selectedDisc, candidati]);

  const filteredContestatii = useMemo(() => {
    return contestatii.filter(c => filterStatus === 'all' || c.status === filterStatus);
  }, [contestatii, filterStatus]);

  const handleOpenAdd = () => {
    const defaultCand = candidati[0]?.id || '';
    const defaultDisc = discipline[0] || '';
    setSelectedCandidat(defaultCand);
    setSelectedDisc(defaultDisc);
    setNotaNoua('');
    setMotivatie('');
    setShowAddModal(true);
  };

  const handleSubmit = () => {
    if (!selectedCandidat || !selectedDisc) {
      alert('Selecție invalidă!');
      return;
    }
    const valNota = notaNoua.trim() === '' ? null : parseFloat(notaNoua);
    if (valNota !== null && (valNota < 1 || valNota > 10)) {
      alert('Nota nouă trebuie să fie între 1 și 10!');
      return;
    }
    onAddContestatie(selectedCandidat, selectedDisc, motivatie, valNota);
    setShowAddModal(false);
  };

  // Status stats
  const stats = useMemo(() => {
    const counts = { total: contestatii.length, pending: 0, in_review: 0, accepted: 0, rejected: 0 };
    contestatii.forEach(c => {
      if (counts[c.status] !== undefined) counts[c.status]++;
    });
    return counts;
  }, [contestatii]);

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="bg-violet-950/20 border border-violet-800/40 p-6 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-extrabold text-violet-300 uppercase tracking-wider flex items-center gap-2">
            <Scale className="w-5 h-5 text-violet-400" /> Modul Contestații
          </h3>
          <p className="text-xs text-violet-200/60 mt-1">
            Candidații pot depune contestații după afișarea rezultatelor. Un al doilea evaluator renotează anonim.
          </p>
        </div>
        {!readOnly && (
          <button
            onClick={handleOpenAdd}
            className="shrink-0 bg-violet-600 hover:bg-violet-500 text-white font-bold px-5 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 h-[42px]"
          >
            <Plus className="w-4 h-4" /> Adaugă Contestație
          </button>
        )}
      </div>

      {/* Stats Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4 text-center">
          <p className="text-[10px] font-bold text-slate-400 uppercase">Total</p>
          <p className="text-2xl font-black text-white font-mono mt-1">{stats.total}</p>
        </div>
        <div className="bg-amber-950/20 border border-amber-900/30 rounded-xl p-4 text-center">
          <p className="text-[10px] font-bold text-slate-400 uppercase">În așteptare</p>
          <p className="text-2xl font-black text-amber-400 font-mono mt-1">{stats.pending}</p>
        </div>
        <div className="bg-blue-950/20 border border-blue-900/30 rounded-xl p-4 text-center">
          <p className="text-[10px] font-bold text-slate-400 uppercase">În analiză</p>
          <p className="text-2xl font-black text-blue-400 font-mono mt-1">{stats.in_review}</p>
        </div>
        <div className="bg-emerald-950/20 border border-emerald-900/30 rounded-xl p-4 text-center">
          <p className="text-[10px] font-bold text-slate-400 uppercase">Admise</p>
          <p className="text-2xl font-black text-emerald-400 font-mono mt-1">{stats.accepted}</p>
        </div>
      </div>

      {/* Main List Table */}
      <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Registru Contestații</h4>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-slate-950 border border-slate-700 text-xs text-white rounded-lg px-3 py-1.5 outline-none focus:border-violet-500"
          >
            <option value="all">Toate</option>
            <option value="pending">În așteptare</option>
            <option value="in_review">În analiză</option>
            <option value="accepted">Admisă</option>
            <option value="rejected">Respinsă</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-950/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <th className="p-4">Candidat (Cod Anonim)</th>
                <th className="p-4">Disciplina</th>
                <th className="p-4 text-center">Nota Inițială</th>
                <th className="p-4 text-center">Nota Contestată</th>
                <th className="p-4">Status</th>
                <th className="p-4">Data</th>
                {!readOnly && <th className="p-4 text-center">Acțiuni</th>}
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-800/50">
              {filteredContestatii.length > 0 ? (
                filteredContestatii.map((ct) => {
                  const d = new Date(ct.data);
                  const statusColors = {
                    pending: 'text-amber-400 bg-amber-950/40 border-amber-900/30',
                    in_review: 'text-blue-400 bg-blue-950/40 border-blue-900/30',
                    accepted: 'text-emerald-400 bg-emerald-950/40 border-emerald-900/30',
                    rejected: 'text-rose-400 bg-rose-950/40 border-rose-900/30'
                  };
                  const statusLabels = {
                    pending: 'În așteptare',
                    in_review: 'În analiză',
                    accepted: 'Admisă',
                    rejected: 'Respinsă'
                  };

                  return (
                    <tr key={ct.id} className="hover:bg-slate-900/50 border-b border-slate-800/40 text-slate-300">
                      <td className="p-4 font-mono text-xs text-violet-400">
                        <span className="font-bold">{ct.codAnonim}</span>
                        <br />
                        <span className="text-slate-500 font-sans">{ct.numeCandidat}</span>
                      </td>
                      <td className="p-4 text-xs font-semibold text-slate-300">{ct.disciplina}</td>
                      <td className="p-4 text-center font-mono font-bold text-amber-500">
                        {ct.notaInitiala !== null ? ct.notaInitiala.toFixed(2) : '—'}
                      </td>
                      <td className="p-4 text-center font-mono font-bold text-emerald-400">
                        {ct.notaNoua !== null ? ct.notaNoua.toFixed(2) : '—'}
                      </td>
                      <td className="p-4">
                        <span className={`text-[10px] font-bold px-2 py-1 rounded-lg border ${statusColors[ct.status]} whitespace-nowrap`}>
                          {statusLabels[ct.status]}
                        </span>
                      </td>
                      <td className="p-4 text-[10px] text-slate-500">
                        {d.toLocaleString('ro-RO')}
                      </td>
                      {!readOnly && (
                        <td className="p-4">
                          <div className="flex gap-1.5 justify-center flex-wrap">
                            {ct.status !== 'accepted' && (
                              <button
                                onClick={() => onUpdateContestatieStatus(ct.id, 'accepted')}
                                className="bg-emerald-950/60 hover:bg-emerald-700 text-emerald-400 hover:text-white border border-emerald-900/40 px-2 py-1 rounded text-[10px] font-bold transition flex items-center gap-0.5"
                              >
                                <Check className="w-3 h-3" /> Admite
                              </button>
                            )}
                            {ct.status !== 'rejected' && (
                              <button
                                onClick={() => onUpdateContestatieStatus(ct.id, 'rejected')}
                                className="bg-rose-950/60 hover:bg-rose-700 text-rose-400 hover:text-white border border-rose-900/40 px-2 py-1 rounded text-[10px] font-bold transition flex items-center gap-0.5"
                              >
                                <X className="w-3 h-3" /> Respinge
                              </button>
                            )}
                            {ct.status === 'pending' && (
                              <button
                                onClick={() => onUpdateContestatieStatus(ct.id, 'in_review')}
                                className="bg-blue-950/60 hover:bg-blue-700 text-blue-400 hover:text-white border border-blue-900/40 px-2 py-1 rounded text-[10px] font-bold transition flex items-center gap-0.5"
                              >
                                <CircleDot className="w-3 h-3" /> Analizează
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={readOnly ? 6 : 7} className="p-8 text-center text-slate-500 text-xs italic">
                    Nicio contestație înregistrată.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Appeal Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-violet-800/50 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-slate-950 rounded-t-2xl">
              <div className="flex items-center gap-3">
                <div className="bg-violet-500/10 text-violet-400 p-2 rounded-xl border border-violet-500/20">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-sm">Înregistrare Contestație</h3>
                  <p className="text-[10px] text-slate-500">Candidatul contestă nota primită la comisia inițială</p>
                </div>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-rose-400 bg-slate-800 hover:bg-slate-700 px-3 py-1 rounded-lg text-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Candidat</label>
                <select
                  value={selectedCandidat}
                  onChange={(e) => setSelectedCandidat(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-violet-500"
                >
                  <option value="">— Selectează candidat —</option>
                  {candidati
                    .filter(c => c.prezenta === 'Prezent')
                    .map(c => (
                      <option key={c.id} value={c.id}>{c.codAnonim} — {c.nume}</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Disciplina Contestată</label>
                <select
                  value={selectedDisc}
                  onChange={(e) => setSelectedDisc(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-violet-500"
                >
                  <option value="">— Selectează disciplina —</option>
                  {discipline.map((d, i) => (
                    <option key={i} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Nota Inițială</label>
                  <input
                    type="text"
                    value={initialGrade}
                    readOnly
                    className="w-full bg-slate-800 border border-slate-700 p-2.5 rounded-lg text-sm text-slate-400 outline-none cursor-not-allowed font-mono text-center font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Nota Contestată (renotată)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    max="10"
                    placeholder="ex: 8.50"
                    value={notaNoua}
                    onChange={(e) => setNotaNoua(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-violet-500 font-mono text-center font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Motivație / Note</label>
                <textarea
                  rows={2}
                  placeholder="Motivul contestației..."
                  value={motivatie}
                  onChange={(e) => setMotivatie(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-violet-500 resize-none"
                />
              </div>
              <button
                onClick={handleSubmit}
                className="w-full bg-violet-600 hover:bg-violet-500 text-white font-black py-2.5 rounded-xl text-sm transition"
              >
                Înregistrează Contestația
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
