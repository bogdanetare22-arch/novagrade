import React, { useMemo, useState, useEffect } from 'react';
import { Candidat } from '../types';
import { exportRaportScoliPDF } from '../utils/pdf';
import { School, FileText, BarChart3, AlertCircle, Eye, X, Download, ShieldCheck } from 'lucide-react';
import { dbService } from '../db';

interface RaportScoliProps {
  candidati: Candidat[];
  discipline: string[];
}

export default function RaportScoli({ candidati, discipline }: RaportScoliProps) {
  const [signatureOptions, setSignatureOptions] = useState<any>(undefined);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');

  useEffect(() => {
    const loadSig = async () => {
      const saved = await dbService.getSetting('signature_options', {
        enabled: false,
        name: '',
        role: 'Președinte Comisie',
        stampType: 'comisie'
      });
      setSignatureOptions(saved);
    };
    loadSig();
  }, []);
  
  const schoolStats = useMemo(() => {
    const map: Record<string, { name: string; total: number; prezenti: number; absenti: number; eliminati: number; promovati: number; medii: number[] }> = {};
    
    candidati.forEach(c => {
      if (!map[c.scoala]) {
        map[c.scoala] = { name: c.scoala, total: 0, prezenti: 0, absenti: 0, eliminati: 0, promovati: 0, medii: [] };
      }
      const s = map[c.scoala];
      s.total++;
      
      if (c.prezenta === 'Prezent') {
        s.prezenti++;
        
        let sum = 0;
        let hasAllNotes = true;
        discipline.forEach(ex => {
          if (c.note[ex] === undefined) {
            hasAllNotes = false;
          } else {
            sum += c.note[ex];
          }
        });

        if (hasAllNotes && discipline.length > 0) {
          const avg = sum / discipline.length;
          s.medii.push(avg);
          if (avg >= 5) s.promovati++;
        }
      } else if (c.prezenta === 'Absent') {
        s.absenti++;
      } else {
        s.eliminati++;
      }
    });

    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [candidati, discipline]);

  const handleExportPDF = async () => {
    await exportRaportScoliPDF(candidati, discipline, signatureOptions);
  };

  const handlePreview = async () => {
    const doc = await exportRaportScoliPDF(candidati, discipline, signatureOptions, true);
    if (doc) {
      const blob = doc.output('blob');
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      setPreviewTitle('Raport Detaliat Performanță per Școală');
    }
  };

  const handleClosePreview = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setPreviewTitle('');
  };

  return (
    <div className="space-y-6">
      {/* Header Panel */}
      <div className="bg-orange-950/20 border border-orange-800/40 p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-orange-300 uppercase tracking-wider flex items-center gap-2">
            <School className="w-5 h-5 text-orange-400" /> Raport per Școală de Proveniență
          </h3>
          <p className="text-xs text-orange-200/60 mt-0.5">
            Analiză de performanță agregată: rată promovabilitate, distribuție note pe discipline și medii generale pe instituții școlare.
          </p>
        </div>
        <div className="flex gap-2 shrink-0 w-full sm:w-auto">
          <button
            onClick={handleExportPDF}
            className="flex-1 sm:flex-initial bg-orange-600 hover:bg-orange-500 text-white font-bold px-4 py-2 rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-lg h-[38px] cursor-pointer"
          >
            <Download className="w-4 h-4" /> Descarcă PDF
          </button>
          <button
            onClick={handlePreview}
            className="flex-1 sm:flex-initial bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-4 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 h-[38px] cursor-pointer"
            title="Previzualizare rapidă PDF Raport"
          >
            <Eye className="w-4 h-4" /> Previzualizare
          </button>
        </div>
      </div>

      {/* Cards list */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {schoolStats.length > 0 ? (
          schoolStats.map((s, idx) => {
            const avg = s.medii.length ? (s.medii.reduce((a, b) => a + b, 0) / s.medii.length).toFixed(2) : '—';
            const promPct = s.prezenti > 0 ? Math.round((s.promovati / s.prezenti) * 100) : 0;
            const barColor = promPct >= 80 ? 'bg-emerald-500' : promPct >= 50 ? 'bg-amber-500' : 'bg-rose-500';

            return (
              <div key={idx} className="bg-slate-950/40 border border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between">
                <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <School className="w-4 h-4 text-orange-400 shrink-0" />
                    <h4 className="font-bold text-sm text-white truncate max-w-[180px] sm:max-w-none">{s.name}</h4>
                  </div>
                  <span className="font-mono text-xs text-slate-400 bg-slate-800 px-2 py-0.5 rounded shrink-0">
                    {s.total} elevi
                  </span>
                </div>
                
                <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 items-center">
                  <div className="text-center">
                    <p className="text-[9px] text-slate-500 uppercase font-bold">Prezenți</p>
                    <p className="text-xl font-black text-emerald-400 font-mono mt-1">{s.prezenti}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[9px] text-slate-500 uppercase font-bold">Absenți</p>
                    <p className="text-xl font-black text-amber-400 font-mono mt-1">{s.absenti}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[9px] text-slate-500 uppercase font-bold">Promovați</p>
                    <p className="text-xl font-black text-blue-400 font-mono mt-1">
                      {s.promovati} <span className="text-xs text-slate-500 font-normal">({promPct}%)</span>
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-[9px] text-slate-500 uppercase font-bold">Medie Gen.</p>
                    <p className="text-xl font-black text-violet-400 font-mono mt-1">{avg}</p>
                  </div>
                </div>

                <div className="px-4 pb-4 space-y-2">
                  <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
                    <div className={`${barColor} h-1.5 rounded-full`} style={{ width: `${promPct}%` }} />
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-slate-500">
                    <span>Rată promovabilitate</span>
                    <span className="font-bold">{promPct}%</span>
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <p className="text-xs text-slate-500 italic text-center py-12 col-span-full">
            Niciun candidat înregistrat pentru a compila statistici.
          </p>
        )}
      </div>

      {/* PDF Interactive Preview Modal */}
      {previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
          <div className="w-full max-w-5xl h-[88vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-950/60 border border-orange-900/40 text-orange-400 rounded-lg">
                  <School className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-wide">{previewTitle}</h3>
                  <p className="text-[10px] text-slate-500">Previzualizare în timp real cu analize de medii și distribuții de note.</p>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportPDF}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-1.5 px-3.5 rounded-lg text-xs transition flex items-center gap-1.5 cursor-pointer"
                  title="Descarcă documentul local"
                >
                  <Download className="w-3.5 h-3.5" /> Descarcă PDF
                </button>
                <button
                  onClick={handleClosePreview}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
                  title="Închide previzualizarea"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body / PDF Viewer Frame */}
            <div className="flex-1 bg-slate-950 relative flex flex-col justify-between">
              <iframe
                src={previewUrl}
                title="School Report PDF Preview"
                className="w-full h-full border-0"
              />
              {/* Fallback info bar inside frame area */}
              <div className="absolute bottom-4 left-4 right-4 bg-slate-900/90 backdrop-blur-sm border border-slate-800 px-4 py-2 rounded-xl text-center flex items-center justify-between text-[11px] text-slate-400 z-10 pointer-events-none md:pointer-events-auto">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" /> Raport de performanță validat oficial de sistemul integrated NovaGrade.
                </span>
                <span className="hidden md:inline text-[10px] text-slate-500">
                  Dacă vizualizatorul nu funcționează, descărcați fișierul.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
