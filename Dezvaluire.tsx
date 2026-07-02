import React, { useState } from 'react';
import { Candidat } from '../types';
import { Eye, EyeOff, RotateCcw, Unlock, HelpCircle, ShieldAlert } from 'lucide-react';

interface DezvaluireProps {
  candidati: Candidat[];
  discipline: string[];
  dezvaluireActiva: boolean;
  onSetDezvaluire: (active: boolean) => void;
}

export default function Dezvaluire({
  candidati,
  discipline,
  dezvaluireActiva,
  onSetDezvaluire
}: DezvaluireProps) {

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const handleDezvaluire = () => {
    const presenters = candidati.filter(c => c.prezenta === 'Prezent');
    const fullyGraded = presenters.filter(c => {
      return discipline.every(ex => c.note[ex] !== undefined);
    });

    const msg = `⚠️ ATENȚIE — ACȚIUNE EXECUTIVĂ\n\n` +
      `Urmează să deblochezi identitățile reale pentru ${candidati.length} candidați.\n` +
      `Candidați cu notare completă: ${fullyGraded.length}/${presenters.length}\n\n` +
      `Se recomandă ridicarea anonimizării doar după finalizarea corectării și contestațiilor.\n\n` +
      `Confirmați acțiunea de dezvăluire?`;

    setConfirmState({
      title: 'Deblocare Identitate Reală',
      message: msg,
      onConfirm: () => {
        onSetDezvaluire(true);
      }
    });
  };

  const getMedia = (c: Candidat) => {
    if (c.prezenta !== 'Prezent') return c.prezenta;
    if (discipline.length === 0) return '-';
    let suma = 0;
    for (let d of discipline) {
      if (c.note[d] === undefined) return 'N/A';
      suma += c.note[d];
    }
    return (suma / discipline.length).toFixed(2);
  };

  return (
    <div className="space-y-6">
      <div className="bg-amber-950/20 border border-amber-800/40 p-6 rounded-2xl">
        <div className="flex items-start gap-4">
          <div className="bg-amber-500/20 text-amber-400 p-3 rounded-xl border border-amber-500/30 shrink-0">
            <Eye className="w-6 h-6" />
          </div>
          <div className="flex-1 space-y-3">
            <h3 className="text-sm font-extrabold text-amber-300 uppercase tracking-wider mb-1">
              Dezvăluire Cod Anonim → Identitate Reală
            </h3>
            <p className="text-xs text-amber-200/60 leading-relaxed">
              Ridicarea anonimizării asociază codurile de bare generate de sistem cu numele reale din registrul matricol. Acest pas trebuie efectuat doar după finalizarea notărilor și contestațiilor.
            </p>

            {/* Status box */}
            <div className="pt-1">
              {dezvaluireActiva ? (
                <div className="flex items-center gap-2 bg-emerald-950/40 border border-emerald-800/50 p-3 rounded-xl text-xs text-emerald-300 font-bold w-max">
                  <Eye className="w-4 h-4 shrink-0 text-emerald-400 animate-pulse" /> Anonimizarea este RIDICATĂ — identitățile sunt vizibile
                </div>
              ) : (
                <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 p-3 rounded-xl text-xs text-slate-400 font-bold w-max">
                  <EyeOff className="w-4 h-4 shrink-0 text-slate-500" /> Anonimizare ACTIVĂ — identitățile sunt criptate și ascunse
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-3 flex-wrap pt-2">
              <button
                onClick={handleDezvaluire}
                disabled={dezvaluireActiva}
                className={`bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-6 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg ${
                  dezvaluireActiva ? 'opacity-40 cursor-not-allowed' : ''
                }`}
              >
                <Unlock className="w-4 h-4" /> Ridică Anonimizarea
              </button>
              <button
                onClick={() => onSetDezvaluire(false)}
                disabled={!dezvaluireActiva}
                className={`bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-5 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 ${
                  !dezvaluireActiva ? 'opacity-40 cursor-not-allowed' : ''
                }`}
              >
                <RotateCcw className="w-4 h-4" /> Re-anonimizează
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Association register table */}
      <div className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 bg-slate-900 border-b border-slate-800">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Tabel Asociere Coduri ↔ Identități</h4>
        </div>
        <div className="overflow-x-auto max-h-[500px] custom-scrollbar">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider sticky top-0 z-10">
                <th className="p-4">Cod Anonim</th>
                <th className="p-4">Identitate Reală</th>
                <th className="p-4">Școala</th>
                <th className="p-4 text-center">Medie Finală</th>
                <th className="p-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-800/50">
              {candidati.length > 0 ? (
                candidati.map((c) => {
                  const mediaVal = getMedia(c);
                  const isPassed = !isNaN(parseFloat(mediaVal)) && parseFloat(mediaVal) >= 5;

                  return (
                    <tr key={c.id} className="hover:bg-slate-900/40 border-b border-slate-800/40 text-slate-300">
                      <td className="p-4 font-mono text-sm text-blue-400 font-bold">{c.codAnonim}</td>
                      <td className="p-4 font-bold text-sm">
                        {dezvaluireActiva ? (
                          <span className="text-white">{c.nume}</span>
                        ) : (
                          <span className="bg-slate-800 text-slate-800 rounded px-2 select-none select-all font-mono tracking-widest blur-[3px]">
                            ██████████
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-xs text-slate-400">
                        {dezvaluireActiva ? (
                          c.scoala
                        ) : (
                          <span className="bg-slate-800 text-slate-850 rounded px-2 select-none font-mono blur-[2px]">
                            ████████
                          </span>
                        )}
                      </td>
                      <td className={`p-4 font-mono font-bold text-center ${
                        isNaN(parseFloat(mediaVal)) ? 'text-slate-500' : isPassed ? 'text-emerald-400' : 'text-rose-400'
                      }`}>
                        {mediaVal}
                      </td>
                      <td className="p-4 text-center">
                        <span className={`text-[10px] font-bold px-2 py-1 rounded border ${
                          c.prezenta === 'Prezent'
                            ? 'text-emerald-400 border-emerald-900/40 bg-emerald-950/30'
                            : 'text-amber-400 border-amber-900/40 bg-amber-950/30'
                        }`}>
                          {c.prezenta}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-xs text-slate-500 italic">
                    Niciun candidat înregistrat.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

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
