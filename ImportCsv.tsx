import React, { useState } from 'react';
import { Candidat } from '../types';
import { UploadCloud, CheckCircle2, AlertCircle, FileText, Check, X } from 'lucide-react';

interface ImportCsvProps {
  candidati: Candidat[];
  onImportCandidati: (imported: { nume: string; scoala: string }[]) => void;
}

export default function ImportCsv({ candidati, onImportCandidati }: ImportCsvProps) {
  const [csvParsedData, setCsvParsedData] = useState<{ nume: string; scoala: string; isDup: boolean }[]>([]);
  const [successMsg, setSuccessMsg] = useState('');

  const parseCsvLine = (line: string): string[] => {
    const result: string[] = [];
    let cur = '', inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        result.push(cur); cur = '';
      } else {
        cur += ch;
      }
    }
    result.push(cur);
    return result.map(s => s.trim());
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (lines.length === 0) return;

      const header = lines[0].toLowerCase();
      const hasHeader = header.includes('nume') || header.includes('scoala') || header.includes('school');
      const startIdx = hasHeader ? 1 : 0;

      const parsed: { nume: string; scoala: string; isDup: boolean }[] = [];
      const existingKeys = new Set(candidati.map(c => `${c.nume.toLowerCase().trim()}|${c.scoala.toLowerCase().trim()}`));

      for (let i = startIdx; i < lines.length; i++) {
        const parts = parseCsvLine(lines[i]);
        if (parts.length < 1) continue;

        const nume = parts[0]?.trim().replace(/^"|"$/g, '') || '';
        const scoala = parts[1]?.trim().replace(/^"|"$/g, '') || 'Necunoscut';

        if (nume) {
          const key = `${nume.toLowerCase().trim()}|${scoala.toLowerCase().trim()}`;
          const isDup = existingKeys.has(key);
          parsed.push({
            nume,
            scoala,
            isDup
          });
          existingKeys.add(key);
        }
      }

      setCsvParsedData(parsed);
      setSuccessMsg('');
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (csvParsedData.length === 0) return;
    const itemsToImport = csvParsedData.filter(item => !item.isDup).map(item => ({
      nume: item.nume,
      scoala: item.scoala
    }));

    onImportCandidati(itemsToImport);
    setSuccessMsg(`Import reușit: ${itemsToImport.length} candidați adăugați. ${csvParsedData.length - itemsToImport.length} duplicate ignorate.`);
    setCsvParsedData([]);
  };

  const handleClearPreview = () => {
    setCsvParsedData([]);
    setSuccessMsg('');
  };

  return (
    <div className="bg-teal-950/10 border border-teal-900/30 p-6 rounded-2xl space-y-6">
      <div className="space-y-1">
        <h3 className="text-sm font-extrabold text-teal-300 uppercase tracking-wider flex items-center gap-2">
          <UploadCloud className="w-5 h-5" /> Import Candidați din CSV / Excel
        </h3>
        <p className="text-xs text-teal-200/60">
          Fișierul CSV trebuie să conțină antetul <code className="bg-teal-950 px-1.5 py-0.5 rounded text-teal-300 font-mono">Nume,Scoala</code> (sau export din Excel salvat ca CSV).
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Upload Dropzone */}
        <label className="border-2 border-dashed border-teal-800/40 rounded-xl p-6 flex flex-col items-center justify-center gap-2.5 hover:border-teal-500/60 transition cursor-pointer bg-teal-950/5">
          <UploadCloud className="w-10 h-10 text-teal-400/60" />
          <p className="text-xs font-bold text-teal-300">Click pentru a selecta fișierul CSV</p>
          <p className="text-[10px] text-slate-500">Format: .csv sau .txt</p>
          <input
            type="file"
            accept=".csv,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        {/* Example template */}
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
          <p className="text-[10px] font-bold text-slate-400 uppercase mb-2">Format exemplu:</p>
          <pre className="text-xs text-emerald-400 font-mono bg-slate-900/60 p-3 rounded-lg overflow-x-auto">
{`Nume,Scoala
Popescu Alexandru,Liceul "C. Negruzzi"
Ionescu Maria,Liceul "M. Eminescu"
Popa George,Colegiul National`}
          </pre>
        </div>
      </div>

      {successMsg && (
        <div className="bg-emerald-950/40 border border-emerald-800/60 p-4 rounded-xl text-sm text-emerald-300 font-bold flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" /> {successMsg}
        </div>
      )}

      {csvParsedData.length > 0 && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-teal-400" /> Previzualizare Import ({csvParsedData.length} candidați detectați)
              </h4>
              <div className="flex gap-2">
                <button
                  onClick={handleConfirmImport}
                  className="bg-teal-600 hover:bg-teal-500 text-white font-bold px-4 py-1.5 rounded-lg text-xs transition flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" /> Importă Toți
                </button>
                <button
                  onClick={handleClearPreview}
                  className="bg-slate-700 hover:bg-slate-600 text-slate-300 font-bold px-4 py-1.5 rounded-lg text-xs transition"
                >
                  <X className="w-4 h-4" /> Anulează
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[300px] custom-scrollbar border border-slate-800/60 rounded-lg">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-950 text-slate-400 border-b border-slate-800 sticky top-0">
                    <th className="p-2 text-left">#</th>
                    <th className="p-2 text-left">Nume</th>
                    <th className="p-2 text-left">Școala</th>
                    <th className="p-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {csvParsedData.map((row, i) => (
                    <tr key={i} className={`border-b border-slate-800/50 ${row.isDup ? 'bg-amber-950/10' : ''}`}>
                      <td className="p-2 text-slate-500">{i + 1}</td>
                      <td className="p-2 font-semibold text-slate-200">{row.nume}</td>
                      <td className="p-2 text-slate-400">{row.scoala}</td>
                      <td className="p-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border flex items-center gap-1 w-max ${
                          row.isDup
                            ? 'bg-amber-950/60 text-amber-400 border-amber-800'
                            : 'bg-emerald-950/60 text-emerald-400 border-emerald-800'
                        }`}>
                          {row.isDup ? (
                            <><AlertCircle className="w-3 h-3" /> Duplicat (Skip)</>
                          ) : (
                            <><Check className="w-3 h-3" /> Nou</>
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
