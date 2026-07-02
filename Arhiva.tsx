import React, { useState, useMemo } from 'react';
import { Candidat } from '../types';
import { CloudUpload, Search, FileImage, Folder, FileCheck } from 'lucide-react';

interface ArhivaProps {
  candidati: Candidat[];
  discipline: string[];
  onOpenDocumentModal: (id: string, examName: string, name: string) => void;
}

export default function Arhiva({ candidati, discipline, onOpenDocumentModal }: ArhivaProps) {
  const [search, setSearch] = useState('');

  const filteredCandidati = useMemo(() => {
    return candidati.filter(c =>
      c.nume.toLowerCase().includes(search.toLowerCase()) ||
      c.codAnonim.toLowerCase().includes(search.toLowerCase())
    );
  }, [candidati, search]);

  return (
    <div className="space-y-6">
      {/* Search and Header Header */}
      <div className="bg-indigo-950/20 border border-indigo-900/50 p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-extrabold text-indigo-300 uppercase tracking-wider flex items-center gap-2">
            <Folder className="w-5 h-5" /> Arhivă Digitală Documente
          </h3>
          <p className="text-xs text-indigo-200/60 mt-1">
            Stochează și previzualizează lucrările scanate ale elevilor la fiecare disciplină.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 text-indigo-400/50 w-3.5 h-3.5" />
          <input
            type="text"
            placeholder="Caută elev..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-indigo-950/50 border border-indigo-800/50 pl-8 pr-3 py-1.5 rounded-lg text-xs text-indigo-100 outline-none focus:border-indigo-400"
          />
        </div>
      </div>

      {/* Grid structure */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredCandidati.length > 0 ? (
          filteredCandidati.map((c) => (
            <div key={c.id} className="bg-slate-950/40 border border-slate-800 p-4 rounded-xl flex flex-col justify-between">
              <div className="flex items-center gap-3 mb-3 pb-3 border-b border-slate-800/50">
                <div className="w-8 h-8 rounded-full bg-indigo-950 text-indigo-400 flex items-center justify-center font-bold text-sm">
                  {c.nume.charAt(0)}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-200">{c.nume}</h4>
                  <p className="text-[10px] font-mono text-slate-500">{c.codAnonim}</p>
                </div>
              </div>

              <div className="space-y-1.5 flex-1">
                {discipline.length > 0 ? (
                  discipline.map((ex, idx) => {
                    const areLucrare = c.lucrari && c.lucrari[ex];
                    const iconColor = areLucrare
                      ? 'text-emerald-400 bg-emerald-400/10 border-emerald-500/30'
                      : 'text-slate-400 bg-slate-900 border-slate-800';

                    return (
                      <button
                        key={idx}
                        onClick={() => onOpenDocumentModal(c.id, ex, c.nume)}
                        className={`flex items-center justify-between w-full p-2 rounded-lg border ${iconColor} transition hover:bg-indigo-900/40 cursor-pointer text-left`}
                      >
                        <span className="text-[10px] font-bold uppercase truncate">{ex}</span>
                        {areLucrare ? (
                          <FileCheck className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <CloudUpload className="w-4 h-4 text-slate-500" />
                        )}
                      </button>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-600 text-center py-2 italic">Nicio disciplină definită.</p>
                )}
              </div>
            </div>
          ))
        ) : (
          <p className="text-xs text-slate-500 italic text-center col-span-full py-8">
            Niciun candidat înscris corespunde filtrelor.
          </p>
        )}
      </div>
    </div>
  );
}
