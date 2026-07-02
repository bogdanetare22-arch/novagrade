import React, { useState } from 'react';
import { Candidat, Sala } from '../types';
import { Settings, ShieldAlert, Cpu, CheckCircle } from 'lucide-react';

interface DistributieProps {
  candidati: Candidat[];
  sali: Sala[];
  onAllocateSali: (antiFraud: boolean) => void;
  readOnly?: boolean;
}

export default function Distributie({ candidati, sali, onAllocateSali, readOnly = false }: DistributieProps) {
  const [antiFraud, setAntiFraud] = useState(false);

  const handleAllocate = () => {
    if (readOnly) return;
    if (sali.length === 0) {
      alert("Eroare: Nu există săli configurate în Structură.");
      return;
    }
    onAllocateSali(antiFraud);
  };

  return (
    <div className="space-y-6">
      {/* Configuration Header Card */}
      <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6 bg-gradient-to-br from-slate-950 to-slate-900 border-l-4 border-l-emerald-500">
        <div className="space-y-1.5 flex-1">
          <h3 className="text-base font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
            <Cpu className="w-5 h-5 text-emerald-400" /> Algoritm Distribuție Săli
          </h3>
          <p className="text-xs text-slate-400 max-w-xl">
            Sistemul repartizează automat și echitabil candidații în sălile disponibile, ordonându-i alfabetic pentru a preveni proximitatea cunoscuților.
          </p>
          {!readOnly && (
            <label className="flex items-center gap-2.5 cursor-pointer mt-3 select-none">
              <div className="relative">
                <input
                  type="checkbox"
                  checked={antiFraud}
                  onChange={() => setAntiFraud(!antiFraud)}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-slate-700 peer-checked:bg-amber-500 rounded-full transition-colors duration-200" />
                <div className="absolute left-1 top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 peer-checked:translate-x-5" />
              </div>
              <span className="text-xs font-bold text-amber-300 flex items-center gap-1">
                <ShieldAlert className="w-4 h-4" /> Anti-fraudă: separă elevii din aceeași școală
              </span>
            </label>
          )}
        </div>
        {!readOnly ? (
          <button
            onClick={handleAllocate}
            className="w-full md:w-auto bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-6 py-3 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 whitespace-nowrap self-stretch md:self-auto h-[48px]"
          >
            <Settings className="w-5 h-5" /> Execută Repartizarea
          </button>
        ) : (
          <div className="bg-slate-900 border border-slate-800 text-slate-400 text-xs font-bold px-4 py-3 rounded-xl">
            Sesiune Arhivată (Mod Lectură)
          </div>
        )}
      </div>

      {/* Sali Allocation Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {sali.map((s, i) => {
          const countIn = candidati.filter(c => c.sala === s.nume).length;
          const proc = Math.min(100, Math.round((countIn / s.capacitate) * 100));
          const isFull = countIn >= s.capacitate;
          const color = isFull ? 'bg-rose-500' : proc >= 80 ? 'bg-amber-500' : 'bg-blue-500';

          return (
            <div key={i} className="bg-slate-950/40 border border-slate-800/80 p-5 rounded-2xl space-y-3">
              <div className="flex justify-between items-start gap-2">
                <h4 className="font-bold text-white text-sm truncate">{s.nume}</h4>
                <span className="text-xs font-mono font-bold text-slate-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800 shrink-0">
                  {countIn} / {s.capacitate}
                </span>
              </div>
              <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden">
                <div className={`${color} h-2 rounded-full transition-all duration-500`} style={{ width: `${proc}%` }} />
              </div>
              <div className="flex justify-between items-center text-[10px] text-slate-500">
                <span>Rată ocupare</span>
                <span className="font-mono font-bold">{proc}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
