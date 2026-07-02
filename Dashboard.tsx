import React, { useMemo } from 'react';
import { Candidat, Sala, Contestatie, Sesiune } from '../types';
import { LayoutDashboard, School, BookOpen, UserCheck, AlertTriangle, TrendingUp, Scale, Download } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

interface DashboardProps {
  candidati: Candidat[];
  sali: Sala[];
  discipline: string[];
  contestatii?: Contestatie[];
  activeSesiune?: Sesiune | null;
}

export default function Dashboard({ candidati, sali, discipline, contestatii = [], activeSesiune = null }: DashboardProps) {
  const totalCandidati = candidati.length;
  const totalSali = sali.length;

  const prezenți = candidati.filter(c => c.prezenta === 'Prezent');
  const absenti = candidati.filter(c => c.prezenta === 'Absent');
  const eliminati = candidati.filter(c => c.prezenta === 'Eliminat');

  const totalPotentialLucrari = prezenți.length * discipline.length;

  let totalIncarcate = 0;
  let totalCorectate = 0;

  prezenți.forEach(c => {
    discipline.forEach(disc => {
      if (c.lucrari && c.lucrari[disc]) totalIncarcate++;
      if (c.note && c.note[disc] !== undefined) totalCorectate++;
    });
  });

  const procIncarcate = totalPotentialLucrari > 0 ? Math.round((totalIncarcate / totalPotentialLucrari) * 100) : 0;
  const procCorectate = totalPotentialLucrari > 0 ? Math.round((totalCorectate / totalPotentialLucrari) * 100) : 0;

  // Calculate Average Pass Rate per Discipline
  const { statsPerDiscipline, rataMediePromovare } = useMemo(() => {
    const stats = discipline.map(disc => {
      const graded = prezenți.filter(c => c.note && c.note[disc] !== undefined);
      const passed = graded.filter(c => c.note[disc] >= 5.0);
      const rate = graded.length > 0 ? (passed.length / graded.length) * 100 : 0;
      return {
        disc,
        gradedCount: graded.length,
        passedCount: passed.length,
        rate
      };
    });

    const gradedDiscs = stats.filter(d => d.gradedCount > 0);
    const avgRate = gradedDiscs.length > 0
      ? gradedDiscs.reduce((sum, d) => sum + d.rate, 0) / gradedDiscs.length
      : 0;

    return { statsPerDiscipline: stats, rataMediePromovare: avgRate };
  }, [discipline, prezenți]);

  // Calculate Contests
  const activeContestatii = useMemo(() => {
    return contestatii.filter(c => c.status === 'pending' || c.status === 'in_review');
  }, [contestatii]);

  const pendingContestatii = useMemo(() => {
    return contestatii.filter(c => c.status === 'pending');
  }, [contestatii]);

  // Calcul distribuție note (ex: sub 5, 5-7, 7-9, 9-10)
  const gradeDistribution = useMemo(() => {
    let sub5 = 0;
    let intre5si7 = 0;
    let intre7si9 = 0;
    let intre9si10 = 0;
    let totalNote = 0;

    candidati.forEach(c => {
      if (c.note) {
        Object.values(c.note).forEach(val => {
          if (typeof val === 'number' && !isNaN(val)) {
            totalNote++;
            if (val < 5) {
              sub5++;
            } else if (val < 7) {
              intre5si7++;
            } else if (val < 9) {
              intre7si9++;
            } else {
              intre9si10++;
            }
          }
        });
      }
    });

    const hasData = totalNote > 0;

    const data = [
      { name: 'Sub 5', value: sub5, color: '#ef4444' }, // Roșu
      { name: '5.00 - 6.99', value: intre5si7, color: '#f59e0b' }, // Chihlimbar
      { name: '7.00 - 8.99', value: intre7si9, color: '#3b82f6' }, // Albastru
      { name: '9.00 - 10.00', value: intre9si10, color: '#10b981' }, // Smarald
    ];

    return { data, totalNote, hasData };
  }, [candidati]);

  // Calcul rată ocupare săli de examen
  const saliOccupancy = useMemo(() => {
    return sali.map(s => {
      const allocated = candidati.filter(c => c.sala === s.nume).length;
      const pct = s.capacitate > 0 ? Math.round((allocated / s.capacitate) * 100) : 0;
      
      // Determină culoarea și textul de stare pe baza gradului de umplere
      let statusColor = 'text-emerald-400';
      let barColor = 'bg-emerald-500';
      let statusText = 'Normal';
      
      if (pct > 100) {
        statusColor = 'text-rose-500';
        barColor = 'bg-rose-500 animate-pulse';
        statusText = 'Depășit';
      } else if (pct === 100) {
        statusColor = 'text-indigo-400';
        barColor = 'bg-indigo-500';
        statusText = 'Complet';
      } else if (pct >= 85) {
        statusColor = 'text-amber-400';
        barColor = 'bg-amber-500';
        statusText = 'Aproape plin';
      } else if (pct === 0) {
        statusColor = 'text-slate-500';
        barColor = 'bg-slate-700';
        statusText = 'Gol';
      }

      return {
        ...s,
        allocated,
        pct,
        statusColor,
        barColor,
        statusText
      };
    });
  }, [sali, candidati]);

  const handleDownloadPDF = () => {
    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
      });

      // Prepare headers
      const headers = [['Nr.', 'Cod Anonim', 'Nume Candidat', 'Școală de Proveniență', 'Status', ...discipline.map(d => d.toUpperCase()), 'Media Finală']];

      // Helper function for media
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

      const rows = candidati.map((c, i) => {
        const row = [
          String(i + 1),
          c.codAnonim || '-',
          c.nume || '-',
          c.scoala || '-',
          c.prezenta || 'Prezent',
        ];
        // Add grades for each discipline
        discipline.forEach(d => {
          if (c.prezenta !== 'Prezent') {
            row.push('-');
          } else {
            row.push(c.note[d] !== undefined ? c.note[d].toFixed(2) : 'N/A');
          }
        });
        // Add Media
        row.push(getMedia(c));
        return row;
      });

      // Document Title & Headers
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42); // slate-900 color
      doc.text('CATALOG NOTE ȘI REZULTATE FINALE', 14, 20);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139); // slate-500
      const now = new Date().toLocaleString('ro-RO');
      doc.text(`Generat la: ${now}`, 14, 26);
      if (activeSesiune) {
        doc.text(`Sesiunea de examen: ${activeSesiune.nume}`, 14, 31);
      } else {
        doc.text('Sesiunea de examen: Sesiune Activă', 14, 31);
      }
      doc.text(`Total candidați: ${candidati.length}`, 14, 36);

      // Draw a subtle line separator
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.setLineWidth(0.5);
      doc.line(14, 40, 283, 40);

      // Generate the autoTable
      autoTable(doc, {
        head: headers,
        body: rows,
        startY: 45,
        theme: 'striped',
        styles: {
          font: 'Helvetica',
          fontSize: 8,
          cellPadding: 3,
          textColor: [51, 65, 85] // slate-700
        },
        headStyles: {
          fillColor: [15, 23, 42], // Slate-900 background for table header
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'left'
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252] // slate-50 (light background)
        },
        margin: { left: 14, right: 14 },
        didDrawPage: (data) => {
          // Footer
          const pageCount = doc.getNumberOfPages();
          doc.setFont('Helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184); // slate-400
          doc.text(
            `Pagina ${data.pageNumber} din ${pageCount}`,
            14,
            doc.internal.pageSize.height - 10
          );
        }
      });

      // Save PDF
      const pdfFilename = `Catalog_Note_${activeSesiune?.nume.replace(/[^a-z0-9]/gi, '_') || 'Sesiune'}_${new Date().toISOString().split('T')[0]}.pdf`;
      try {
        const blob = doc.output('blob');
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = pdfFilename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
      } catch (downloadErr) {
        console.error('Fallback download failed, using standard jsPDF save:', downloadErr);
        doc.save(pdfFilename);
      }
    } catch (error) {
      console.error('Eroare la generarea PDF-ului:', error);
      alert('A apărut o eroare la generarea fișierului PDF. Vă rugăm să încercați din nou.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header section with Title and Download PDF Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-950/20 p-5 rounded-2xl border border-slate-800/50">
        <div>
          <h2 className="text-xl font-black text-white tracking-tight uppercase flex items-center gap-2">
            <LayoutDashboard className="w-5 h-5 text-blue-500" /> Centru de Comandă
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Panou central de monitorizare, statistici de prezență, distribuție note și rezultate{activeSesiune ? ` pentru sesiunea: ${activeSesiune.nume}` : ''}.
          </p>
        </div>
        <button
          onClick={handleDownloadPDF}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition duration-200 shadow-lg shadow-blue-500/25 cursor-pointer self-start sm:self-center"
        >
          <Download className="w-4 h-4" /> Descarcă Note PDF
        </button>
      </div>

      {/* Key Indicators Row */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold text-slate-400 tracking-wider uppercase flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
          Indicatori Cheie de Performanță (KPI)
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: Candidați Prezenți */}
          <div className="bg-gradient-to-br from-slate-950/50 to-slate-900/30 border border-slate-800/80 p-5 rounded-2xl flex items-center justify-between shadow-lg relative overflow-hidden group hover:border-blue-500/30 transition duration-300">
            <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-blue-500/5 rounded-full blur-2xl group-hover:bg-blue-500/10 transition duration-300" />
            <div>
              <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Candidați Prezenți</p>
              <h3 className="text-3xl font-black mt-2 text-white font-mono flex items-baseline gap-2">
                {prezenți.length}
                <span className="text-xs font-medium text-slate-500 font-sans">din {totalCandidati} total</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-2">
                Rată prezență: <span className="text-slate-300 font-mono font-bold">{totalCandidati > 0 ? ((prezenți.length / totalCandidati) * 100).toFixed(1) : 0}%</span>
              </p>
            </div>
            <div className="text-blue-400 bg-blue-500/10 p-3.5 rounded-xl border border-blue-500/20 shadow-md">
              <UserCheck className="w-6 h-6" />
            </div>
          </div>

          {/* Card 2: Rata Medie de Promovare */}
          <div className="bg-gradient-to-br from-slate-950/50 to-slate-900/30 border border-slate-800/80 p-5 rounded-2xl flex items-center justify-between shadow-lg relative overflow-hidden group hover:border-emerald-500/30 transition duration-300">
            <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl group-hover:bg-emerald-500/10 transition duration-300" />
            <div className="flex-1 mr-3">
              <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Rată Medie Promovare</p>
              <h3 className="text-3xl font-black mt-2 text-emerald-400 font-mono">
                {rataMediePromovare.toFixed(1)}%
              </h3>
              <div className="mt-2 space-y-1">
                {statsPerDiscipline.length > 0 ? (
                  statsPerDiscipline.slice(0, 3).map((d, i) => (
                    <div key={i} className="flex justify-between items-center text-[10px] text-slate-400">
                      <span className="truncate max-w-[120px] uppercase font-semibold">{d.disc}:</span>
                      <span className="font-mono font-bold text-slate-300">
                        {d.gradedCount > 0 ? `${d.rate.toFixed(1)}% (${d.passedCount}/${d.gradedCount})` : '— (Nenotat)'}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-[10px] text-slate-500 italic">Fără discipline configurate</p>
                )}
              </div>
            </div>
            <div className="text-emerald-400 bg-emerald-500/10 p-3.5 rounded-xl border border-emerald-500/20 shadow-md self-start">
              <TrendingUp className="w-6 h-6" />
            </div>
          </div>

          {/* Card 3: Contestații Active */}
          <div className="bg-gradient-to-br from-slate-950/50 to-slate-900/30 border border-slate-800/80 p-5 rounded-2xl flex items-center justify-between shadow-lg relative overflow-hidden group hover:border-amber-500/30 transition duration-300">
            <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl group-hover:bg-amber-500/10 transition duration-300" />
            <div>
              <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Contestații Active</p>
              <h3 className="text-3xl font-black mt-2 text-amber-500 font-mono flex items-baseline gap-2">
                {activeContestatii.length}
                <span className="text-xs font-medium text-slate-500 font-sans font-normal">active</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-2">
                În așteptare: <span className="text-slate-300 font-mono font-bold">{pendingContestatii.length}</span> | În analiză: <span className="text-slate-300 font-mono font-bold">{activeContestatii.length - pendingContestatii.length}</span>
              </p>
            </div>
            <div className="text-amber-400 bg-amber-500/10 p-3.5 rounded-xl border border-amber-500/20 shadow-md">
              <Scale className="w-6 h-6" />
            </div>
          </div>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-slate-950/40 border border-slate-800/80 p-5 rounded-2xl flex items-center justify-between shadow-sm">
          <div>
            <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Înscrieri Active</p>
            <h3 className="text-3xl font-black mt-2 text-white font-mono">{totalCandidati}</h3>
          </div>
          <div className="text-blue-400 bg-blue-500/10 p-3.5 rounded-xl border border-blue-500/20">
            <LayoutDashboard className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-950/40 border border-slate-800/80 p-5 rounded-2xl flex items-center justify-between shadow-sm">
          <div>
            <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Săli în Rețea</p>
            <h3 className="text-3xl font-black mt-2 text-white font-mono">{totalSali}</h3>
          </div>
          <div className="text-purple-400 bg-purple-500/10 p-3.5 rounded-xl border border-purple-500/20">
            <School className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-950/40 border border-slate-800/80 p-5 rounded-2xl flex items-center justify-between shadow-sm">
          <div>
            <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Lucrări Încărcate</p>
            <h3 className="text-3xl font-black mt-2 text-indigo-400 font-mono">{procIncarcate}%</h3>
          </div>
          <div className="text-indigo-400 bg-indigo-500/10 p-3.5 rounded-xl border border-indigo-500/20">
            <BookOpen className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-950/40 border border-slate-800/80 p-5 rounded-2xl flex items-center justify-between shadow-sm">
          <div>
            <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Lucrări Corectate</p>
            <h3 className="text-3xl font-black mt-2 text-emerald-400 font-mono">{procCorectate}%</h3>
          </div>
          <div className="text-emerald-400 bg-emerald-500/10 p-3.5 rounded-xl border border-emerald-500/20">
            <UserCheck className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Visual Analytics Block (Pie Chart & Room Occupancy) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Note Distribution (Pie Chart) */}
        <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl space-y-4 flex flex-col justify-between">
          <div>
            <h4 className="text-sm font-bold text-slate-300 tracking-wide uppercase border-b border-slate-800 pb-3 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-500" /> Distribuția Notelor
            </h4>
            
            {gradeDistribution.hasData ? (
              <div className="h-[180px] w-full relative flex items-center justify-center mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={gradeDistribution.data}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={70}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {gradeDistribution.data.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(5, 7, 10, 0.95)',
                        borderColor: 'rgba(255, 255, 255, 0.1)',
                        borderRadius: '12px',
                        color: '#fff',
                        fontFamily: 'sans-serif',
                        fontSize: '11px'
                      }}
                      itemStyle={{ color: '#fff' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                {/* Center text inside Donut */}
                <div className="absolute text-center flex flex-col items-center justify-center">
                  <span className="text-xl font-black text-white font-mono">{gradeDistribution.totalNote}</span>
                  <span className="text-[9px] text-slate-500 uppercase tracking-wider font-bold">Note total</span>
                </div>
              </div>
            ) : (
              <div className="h-[180px] flex flex-col items-center justify-center border border-dashed border-slate-800 rounded-xl bg-slate-900/20 mt-4">
                <p className="text-xs text-slate-500 italic">Nu există note înregistrate momentan.</p>
              </div>
            )}
          </div>

          {gradeDistribution.hasData && (
            <div className="grid grid-cols-2 gap-2 pt-2">
              {gradeDistribution.data.map((item, idx) => {
                const percentage = gradeDistribution.totalNote > 0 
                  ? Math.round((item.value / gradeDistribution.totalNote) * 100) 
                  : 0;
                return (
                  <div key={idx} className="flex items-center gap-1.5 p-1.5 bg-slate-900/40 rounded-lg border border-slate-800/40">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between items-center text-[10px]">
                        <span className="font-semibold text-slate-400 truncate">{item.name}</span>
                        <span className="font-bold font-mono text-slate-200 ml-1">{item.value}</span>
                      </div>
                      <div className="w-full bg-slate-950 rounded-full h-1 mt-1 overflow-hidden">
                        <div style={{ width: `${percentage}%`, backgroundColor: item.color }} className="h-1 rounded-full" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Rooms Occupancy Card Grid */}
        <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl space-y-4 col-span-1 lg:col-span-2 flex flex-col">
          <h4 className="text-sm font-bold text-slate-300 tracking-wide uppercase border-b border-slate-800 pb-3 flex items-center gap-2">
            <School className="w-4 h-4 text-emerald-500" /> Grad de Ocupare Săli de Examen
          </h4>
          
          {saliOccupancy.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 flex-1 overflow-y-auto max-h-[260px] pr-1">
              {saliOccupancy.map((s, idx) => (
                <div key={idx} className="bg-slate-900/60 border border-slate-800/70 p-3.5 rounded-xl flex flex-col justify-between hover:border-slate-700 transition duration-200">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h5 className="text-xs font-bold text-white uppercase tracking-wider">{s.nume}</h5>
                      <p className="text-[10px] text-slate-500 mt-0.5">Capacitate: {s.capacitate} locuri</p>
                    </div>
                    <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded bg-slate-950/50 border border-slate-800/40 ${s.statusColor}`}>
                      {s.statusText}
                    </span>
                  </div>
                  
                  <div className="space-y-1 mt-2">
                    <div className="flex justify-between items-baseline text-[10px]">
                      <span className="text-slate-400">Grad de umplere:</span>
                      <span className="font-mono font-bold text-slate-200">
                        {s.pct}% <span className="text-[9px] text-slate-500 font-normal">({s.allocated}/{s.capacitate})</span>
                      </span>
                    </div>
                    <div className="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden border border-slate-900">
                      <div 
                        className={`h-1.5 rounded-full transition-all duration-500 ${s.barColor}`} 
                        style={{ width: `${Math.min(100, s.pct)}%` }} 
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-slate-800 rounded-xl bg-slate-900/20 py-8">
              <School className="w-8 h-8 text-slate-600 mb-2" />
              <p className="text-xs text-slate-500 italic text-center">Nicio sală configurată în sistem.</p>
            </div>
          )}
        </div>
      </div>

      {/* Main Stats Block */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Exam Subjects */}
        <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl space-y-4">
          <h4 className="text-sm font-bold text-slate-300 tracking-wide uppercase border-b border-slate-800 pb-3 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-500" /> Discipline / Materii de Examen configurate
          </h4>
          <div className="space-y-3 pt-2">
            {discipline.length > 0 ? (
              discipline.map((ex, idx) => (
                <div key={idx} className="flex items-center gap-2 p-2.5 bg-slate-900/60 rounded-lg border border-slate-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span className="text-xs font-bold text-slate-300 uppercase">{ex}</span>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500 italic text-center py-4">Nicio materie definită în structură.</p>
            )}
          </div>
        </div>

        {/* Attendance Analytics */}
        <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl space-y-4">
          <h4 className="text-sm font-bold text-slate-300 tracking-wide uppercase border-b border-slate-800 pb-3 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-purple-500" /> Status Prezență Sesiune
          </h4>
          <div className="space-y-4 pt-2">
            <div className="space-y-3">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-emerald-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> Prezenți:
                </span>
                <span className="font-bold font-mono">{prezenți.length}</span>
              </div>
              <div className="flex justify-between text-xs font-medium">
                <span className="text-amber-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" /> Absenți:
                </span>
                <span className="font-bold font-mono">{absenti.length}</span>
              </div>
              <div className="flex justify-between text-xs font-medium">
                <span className="text-rose-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> Eliminați:
                </span>
                <span className="font-bold font-mono">{eliminati.length}</span>
              </div>
            </div>

            <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden flex mt-4">
              {totalCandidati > 0 ? (
                <>
                  <div className="bg-emerald-500 h-2" style={{ width: `${(prezenți.length / totalCandidati) * 100}%` }} title="Prezenți" />
                  <div className="bg-amber-500 h-2" style={{ width: `${(absenti.length / totalCandidati) * 100}%` }} title="Absenți" />
                  <div className="bg-rose-500 h-2" style={{ width: `${(eliminati.length / totalCandidati) * 100}%` }} title="Eliminați" />
                </>
              ) : (
                <div className="bg-slate-800 w-full h-2" />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
