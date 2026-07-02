import React, { useState } from 'react';
import { Sala } from '../types';
import { Warehouse, Book, Trash2, Plus } from 'lucide-react';

interface StructuraProps {
  sali: Sala[];
  discipline: string[];
  onAddSala: (nume: string, capacitate: number) => void;
  onDeleteSala: (nume: string) => void;
  onAddDisciplina: (nume: string) => void;
  onDeleteDisciplina: (nume: string) => void;
  readOnly?: boolean;
}

export default function Structura({
  sali,
  discipline,
  onAddSala,
  onDeleteSala,
  onAddDisciplina,
  onDeleteDisciplina,
  readOnly = false
}: StructuraProps) {
  const [salaNume, setSalaNume] = useState('');
  const [salaCapacitate, setSalaCapacitate] = useState('');
  const [disciplinaNume, setDisciplinaNume] = useState('');

  const handleAddSalaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!salaNume.trim() || !salaCapacitate) return;
    onAddSala(salaNume.trim(), parseInt(salaCapacitate));
    setSalaNume('');
    setSalaCapacitate('');
  };

  const handleAddDisciplinaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disciplinaNume.trim()) return;
    onAddDisciplina(disciplinaNume.trim());
    setDisciplinaNume('');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
      {/* Sali Section */}
      <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl space-y-5">
        <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
          <Warehouse className="w-4 h-4 text-purple-500" /> Infrastructură Săli de Curs
        </h3>

        {!readOnly && (
          <form onSubmit={handleAddSalaSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Nume Sală (ex: Amf. 2)"
              required
              value={salaNume}
              onChange={(e) => setSalaNume(e.target.value)}
              className="bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white focus:border-purple-500 outline-none w-full"
            />
            <input
              type="number"
              placeholder="Capacitate bănci"
              required
              min="1"
              value={salaCapacitate}
              onChange={(e) => setSalaCapacitate(e.target.value)}
              className="bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white focus:border-purple-500 outline-none w-full"
            />
            <button
              type="submit"
              className="bg-purple-600 hover:bg-purple-500 text-white rounded-lg font-bold text-sm transition flex items-center justify-center gap-1.5 py-2.5"
            >
              <Plus className="w-4 h-4" /> Adaugă Sală
            </button>
          </form>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-800/50">
          <table className="w-full text-left border-collapse min-w-[300px]">
            <thead>
              <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="p-3">Denumire Locație</th>
                <th className="p-3">Capacitate</th>
                {!readOnly && <th className="p-3 text-center">Acțiuni</th>}
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-800/50">
              {sali.length > 0 ? (
                sali.map((s, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/40 border-b border-slate-800/40">
                    <td className="p-3 font-bold text-white">{s.nume}</td>
                    <td className="p-3 font-mono text-xs text-purple-400 font-bold">{s.capacitate} Locuri</td>
                    {!readOnly && (
                      <td className="p-3 text-center">
                        <button
                          onClick={() => onDeleteSala(s.nume)}
                          className="text-slate-500 hover:text-rose-500 p-1.5 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={readOnly ? 2 : 3} className="p-4 text-center text-slate-500 italic text-xs">
                    Nicio sală adăugată încă.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Discipline Section */}
      <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl space-y-5">
        <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
          <Book className="w-4 h-4 text-amber-500" /> Discipline Examinate (Materii)
        </h3>
        <p className="text-xs text-slate-400">
          Notă: Toți elevii înscriși vor putea fi notați la disciplinele definite mai jos.
        </p>

        {!readOnly && (
          <form onSubmit={handleAddDisciplinaSubmit} className="flex gap-3">
            <input
              type="text"
              placeholder="Denumire Materie (ex: Matematică)"
              required
              value={disciplinaNume}
              onChange={(e) => setDisciplinaNume(e.target.value)}
              className="flex-1 bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white focus:border-amber-500 outline-none"
            />
            <button
              type="submit"
              className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-5 rounded-lg text-sm transition flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Adaugă Materie
            </button>
          </form>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-800/50">
          <table className="w-full text-left border-collapse min-w-[300px]">
            <thead>
              <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="p-3">Denumire Disciplină</th>
                {!readOnly && <th className="p-3 text-center">Acțiuni</th>}
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-800/50">
              {discipline.length > 0 ? (
                discipline.map((ex, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/40 border-b border-slate-800/40">
                    <td className="p-3 font-bold text-white">{ex}</td>
                    {!readOnly && (
                      <td className="p-3 text-center">
                        <button
                          onClick={() => onDeleteDisciplina(ex)}
                          className="text-slate-500 hover:text-rose-500 p-1.5 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={readOnly ? 1 : 2} className="p-4 text-center text-slate-500 italic text-xs">
                    Nicio materie adăugată încă.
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
