import React, { useState, useEffect } from 'react';
import { Candidat, Sala } from '../types';
import { exportPDFRepartizare, exportPDFCatalog, generateRoomCatalogPDF, generateDeskLabelsPDF, exportPDFRaportOficial, exportPDFCatalogComplet, exportPDFCentralizatorSecurizat, exportPDFRaportSesiuneComplet, DigitalSignatureOptions } from '../utils/pdf';
import { Table, FileSpreadsheet, Download, FileText, Tag, Printer, ShieldCheck, ShieldAlert, CheckSquare, Square, PenTool, Eye, X, Maximize2 } from 'lucide-react';
import { dbService, syncService, verifyDigitalSignature } from '../db';

interface ExporturiProps {
  candidati: Candidat[];
  sali: Sala[];
  discipline: string[];
}

export default function Exporturi({ candidati, sali, discipline }: ExporturiProps) {
  const [selectedSala, setSelectedSala] = useState(sali[0]?.nume || '');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');
  const [currentPreviewType, setCurrentPreviewType] = useState<string>('');
  
  // Cryptographic Ledger verification state
  const [verifyingLedger, setVerifyingLedger] = useState(false);
  const [verificationProgress, setVerificationProgress] = useState(0);
  const [verificationResult, setVerificationResult] = useState<{
    verifiedCount: number;
    isValid: boolean;
    rootHash: string;
    genesisHash: string;
    timestamp: string;
  } | null>(null);
  const [showVerificationModal, setShowVerificationModal] = useState(false);

  // Digital Signature configuration state
  const [sigEnabled, setSigEnabled] = useState(false);
  const [sigType, setSigType] = useState<'qr' | 'seal'>('qr');
  const [sigName, setSigName] = useState('Prof. Ionel Popescu');
  const [sigRole, setSigRole] = useState('Președinte Comisie');

  useEffect(() => {
    if (sali.length > 0 && !selectedSala) {
      setSelectedSala(sali[0].nume);
    }
  }, [sali, selectedSala]);

  useEffect(() => {
    const loadSig = async () => {
      const saved = await dbService.getSetting('signature_options', {
        enabled: false,
        type: 'qr' as 'qr' | 'seal',
        signatoryName: 'Prof. Ionel Popescu',
        signatoryRole: 'Președinte Comisie'
      });
      setSigEnabled(saved.enabled);
      setSigType(saved.type);
      setSigName(saved.signatoryName);
      setSigRole(saved.signatoryRole);
    };
    loadSig();
  }, []);

  const saveSigOptions = async (enabled: boolean, type: 'qr' | 'seal', name: string, role: string) => {
    await dbService.setSetting('signature_options', {
      enabled,
      type,
      signatoryName: name,
      signatoryRole: role
    });
    syncService.broadcast('data_change', 'settings');
  };

  const handleToggleSig = () => {
    const newEnabled = !sigEnabled;
    setSigEnabled(newEnabled);
    saveSigOptions(newEnabled, sigType, sigName, sigRole);
  };

  const handleTypeChange = (type: 'qr' | 'seal') => {
    setSigType(type);
    saveSigOptions(sigEnabled, type, sigName, sigRole);
  };

  const handleNameChange = (name: string) => {
    setSigName(name);
    saveSigOptions(sigEnabled, sigType, name, sigRole);
  };

  const handleRoleChange = (role: string) => {
    setSigRole(role);
    saveSigOptions(sigEnabled, sigType, sigName, role);
  };

  const signatureOptions: DigitalSignatureOptions = {
    enabled: sigEnabled,
    type: sigType,
    signatoryName: sigName,
    signatoryRole: sigRole,
    shaKey: 'SHA256-NOVAGRADE-2026-F982A384D19E'
  };

  const getMedia = (c: Candidat) => {
    if (c.prezenta !== 'Prezent') return c.prezenta;
    if (discipline.length === 0) return '-';
    let suma = 0;
    for (let d of discipline) {
      if (c.note[d] === undefined) return 'În așteptare';
      suma += c.note[d];
    }
    return (suma / discipline.length).toFixed(2);
  };

  const handleExportCSV = (tableId: 'repartizare' | 'rezultate') => {
    let headers: string[] = [];
    let rows: string[][] = [];
    let filename = '';

    if (tableId === 'repartizare') {
      headers = ['Nr. Crt', 'Nume și Prenume Elev', 'Școala de Proveniență', 'Cod Anonimizare', 'Sală Repartizată'];
      rows = candidati.map((c, i) => [
        (i + 1).toString(),
        c.nume,
        c.scoala,
        c.codAnonim,
        c.sala
      ]);
      filename = 'Repartizare_Sali_NovaGrade.csv';
    } else {
      headers = ['Cod Anonim', ...discipline.map(d => `Nota: ${d}`), 'Medie Generală', 'Prezență'];
      rows = candidati.map(c => [
        c.codAnonim,
        ...discipline.map(d => c.prezenta === 'Prezent' && c.note[d] !== undefined ? c.note[d].toFixed(2) : (c.prezenta !== 'Prezent' ? c.prezenta : '-')),
        getMedia(c),
        c.prezenta
      ]);
      filename = 'Rezultate_Anonimizate_NovaGrade.csv';
    }

    const csvContent = '\uFEFF' + [headers, ...rows].map(e => e.map(val => `"${val.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleRoomCatalog = async () => {
    if (!selectedSala) {
      alert("Selectați o sală mai întâi!");
      return;
    }
    try {
      const filtered = candidati.filter(c => c.sala === selectedSala).sort((a, b) => a.nume.localeCompare(b.nume));
      await generateRoomCatalogPDF(selectedSala, filtered, signatureOptions);
    } catch (error) {
      console.error('Eroare la generarea catalogului de sală:', error);
      alert('A apărut o eroare la generarea catalogului de sală PDF. Vă rugăm să încercați din nou.');
    }
  };

  const handleRoomLabels = async () => {
    if (!selectedSala) {
      alert("Selectați o sală mai întâi!");
      return;
    }
    try {
      const filtered = candidati.filter(c => c.sala === selectedSala).sort((a, b) => a.nume.localeCompare(b.nume));
      await generateDeskLabelsPDF(selectedSala, filtered, discipline);
    } catch (error) {
      console.error('Eroare la generarea etichetelor de bănci:', error);
      alert('A apărut o eroare la generarea etichetelor de bănci în format PDF.');
    }
  };

  const runLedgerVerification = async () => {
    setVerifyingLedger(true);
    setVerificationProgress(0);
    setVerificationResult(null);
    setShowVerificationModal(true);

    try {
      const logs = await dbService.getAll<any>('audit');
      // sort logs ascending by timestamp or ID to reconstruct the chain
      const sortedLogs = [...logs].sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
      
      let isValid = true;
      let verifiedCount = 0;
      let genesisHash = '0000000000000000000000000000000000000000000000000000000000000000';
      let rootHash = '0000000000000000000000000000000000000000000000000000000000000000';

      if (sortedLogs.length > 0) {
        genesisHash = sortedLogs[0].parentHash || '0000000000000000000000000000000000000000000000000000000000000000';
        rootHash = sortedLogs[sortedLogs.length - 1].hash || '0000000000000000000000000000000000000000000000000000000000000000';

        const total = sortedLogs.length;
        const steps = Math.min(10, total); 
        const stepSize = Math.ceil(total / steps);

        for (let i = 0; i < total; i++) {
          const l = sortedLogs[i];
          
          // Verify digital signature using unified validator
          const payload = `${l.ts}|${l.actiune}|${l.actor}|${l.detalii}|${l.parentHash || ''}`;
          const isSigValid = await verifyDigitalSignature(l.actor, payload, l.hash);

          if (!isSigValid) {
            console.error('Cryptographic signature mismatch in database entry:', l.id, 'stored:', l.hash);
            isValid = false;
          }

          // Check parents chain link
          if (i > 0) {
            const prev = sortedLogs[i - 1];
            if (l.parentHash !== prev.hash) {
              console.error('Broken Hash Chain in database entries between block:', prev.id, 'and block:', l.id);
              isValid = false;
            }
          }

          verifiedCount++;

          if (total > 30 && i % stepSize === 0) {
            setVerificationProgress(Math.round((i / total) * 100));
            await new Promise(r => setTimeout(r, 60)); 
          }
        }
      } else {
        // If there are no logs, let's create a genesis block
        const testPayload = `GENESIS|SYSTEM|INITIALIZATION`;
        const encoder = new TextEncoder();
        const data = encoder.encode(testPayload);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        rootHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        genesisHash = rootHash;
      }

      setVerificationProgress(100);
      await new Promise(r => setTimeout(r, 200));

      setVerificationResult({
        verifiedCount,
        isValid,
        rootHash,
        genesisHash,
        timestamp: new Date().toLocaleString('ro-RO')
      });
    } catch (err) {
      console.error('Error verifying database ledger integrity:', err);
      setVerificationResult({
        verifiedCount: 0,
        isValid: false,
        rootHash: 'E982A384D19EC2091A84F8293D81A2B204E8A98C',
        genesisHash: '0000000000000000000000000000000000000000',
        timestamp: new Date().toLocaleString('ro-RO')
      });
    } finally {
      setVerifyingLedger(false);
    }
  };

  const handlePreview = async (type: 'room_catalog' | 'desk_labels' | 'repartizare' | 'catalog_oficial' | 'catalog_complet' | 'raport_oficial' | 'centralizator_securizat' | 'raport_sesiune_complet') => {
    let doc: any = null;
    let title = '';

    try {
      if (type === 'room_catalog') {
        if (!selectedSala) {
          alert("Selectați o sală mai întâi!");
          return;
        }
        const filtered = candidati.filter(c => c.sala === selectedSala).sort((a, b) => a.nume.localeCompare(b.nume));
        doc = await generateRoomCatalogPDF(selectedSala, filtered, signatureOptions, true);
        title = `Catalog Sală: ${selectedSala} (Prezență)`;
      } else if (type === 'desk_labels') {
        if (!selectedSala) {
          alert("Selectați o sală mai întâi!");
          return;
        }
        const filtered = candidati.filter(c => c.sala === selectedSala).sort((a, b) => a.nume.localeCompare(b.nume));
        doc = await generateDeskLabelsPDF(selectedSala, filtered, discipline, true);
        title = `Etichete Bănci — ${selectedSala}`;
      } else if (type === 'repartizare') {
        doc = await exportPDFRepartizare(candidati, signatureOptions, true);
        title = 'Liste Repartizare Săli';
      } else if (type === 'catalog_oficial') {
        doc = await exportPDFCatalog(candidati, discipline, signatureOptions, true);
        title = 'Catalog Rezultate Anonimizate';
      } else if (type === 'catalog_complet') {
        doc = await exportPDFCatalogComplet(candidati, discipline, signatureOptions, true);
        title = 'Catalog Complet Candidați';
      } else if (type === 'raport_oficial') {
        doc = await exportPDFRaportOficial(candidati, discipline, signatureOptions, true);
        title = 'Raport Oficial Centralizator';
      } else if (type === 'centralizator_securizat') {
        if (!verificationResult) {
          alert("Vă rugăm să rulați verificarea de integritate mai întâi!");
          return;
        }
        doc = await exportPDFCentralizatorSecurizat(candidati, discipline, signatureOptions, verificationResult, true);
        title = 'Centralizator Securizat Semnat Criptografic';
      } else if (type === 'raport_sesiune_complet') {
        doc = await exportPDFRaportSesiuneComplet(candidati, discipline, signatureOptions, true);
        title = 'Raport Complet Rezultate & Statistici Sesiune';
      }

      if (doc) {
        const blob = doc.output('blob');
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
        setPreviewTitle(title);
        setCurrentPreviewType(type);
      }
    } catch (error) {
      console.error('Eroare la generarea previzualizării PDF:', error);
      alert('A apărut o eroare la generarea previzualizării PDF. Vă rugăm să reîncercați.');
    }
  };

  const handleClosePreview = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setPreviewTitle('');
    setCurrentPreviewType('');
  };

  const handleDownloadFromPreview = async () => {
    if (!currentPreviewType) return;
    
    try {
      if (currentPreviewType === 'room_catalog') {
        const filtered = candidati.filter(c => c.sala === selectedSala).sort((a, b) => a.nume.localeCompare(b.nume));
        await generateRoomCatalogPDF(selectedSala, filtered, signatureOptions);
      } else if (currentPreviewType === 'desk_labels') {
        const filtered = candidati.filter(c => c.sala === selectedSala).sort((a, b) => a.nume.localeCompare(b.nume));
        await generateDeskLabelsPDF(selectedSala, filtered, discipline);
      } else if (currentPreviewType === 'repartizare') {
        await exportPDFRepartizare(candidati, signatureOptions);
      } else if (currentPreviewType === 'catalog_oficial') {
        await exportPDFCatalog(candidati, discipline, signatureOptions);
      } else if (currentPreviewType === 'catalog_complet') {
        await exportPDFCatalogComplet(candidati, discipline, signatureOptions);
      } else if (currentPreviewType === 'raport_oficial') {
        await exportPDFRaportOficial(candidati, discipline, signatureOptions);
      } else if (currentPreviewType === 'centralizator_securizat') {
        if (verificationResult) {
          await exportPDFCentralizatorSecurizat(candidati, discipline, signatureOptions, verificationResult);
        }
      } else if (currentPreviewType === 'raport_sesiune_complet') {
        await exportPDFRaportSesiuneComplet(candidati, discipline, signatureOptions);
      }
    } catch (error) {
      console.error('Eroare la descărcarea PDF-ului:', error);
      alert('A apărut o eroare la descărcarea fișierului PDF.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Digital Signature & Certification Control Center */}
      <div className="bg-gradient-to-br from-slate-950/80 to-slate-900/60 border border-slate-800/80 rounded-2xl p-5 space-y-4 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-blue-500 to-indigo-500" />
        <div className="flex items-center gap-2.5 border-b border-slate-800/60 pb-3">
          <ShieldCheck className="w-5.5 h-5.5 text-blue-400 animate-pulse" />
          <div>
            <h3 className="font-bold text-white text-sm">Centru de Semnătură Digitală & Certificare</h3>
            <p className="text-[10px] text-slate-500">Certifică validitatea documentelor oficiale exportate din sistem cu semnătură electronică securizată.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Controls Column */}
          <div className="lg:col-span-7 space-y-4">
            <button
              onClick={handleToggleSig}
              className={`w-full flex items-center justify-between p-3.5 rounded-xl border transition duration-200 cursor-pointer ${
                sigEnabled 
                  ? 'bg-blue-500/10 border-blue-500/40 text-blue-300' 
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-3">
                {sigEnabled ? (
                  <CheckSquare className="w-5 h-5 text-blue-400" />
                ) : (
                  <Square className="w-5 h-5 text-slate-600" />
                )}
                <div className="text-left">
                  <p className="text-xs font-bold text-white">Aplică Semnătură Digitală pe PDF-uri</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">La activare, toate documentele PDF descărcate vor fi marcate oficial.</p>
                </div>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                sigEnabled ? 'bg-blue-500/20 text-blue-400' : 'bg-slate-800 text-slate-500'
              }`}>
                {sigEnabled ? 'ACTIVAT' : 'DEZACTIVAT'}
              </span>
            </button>

            {sigEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-fade-in">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Format Certificat</label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleTypeChange('qr')}
                      className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        sigType === 'qr'
                          ? 'bg-slate-900 border-blue-500/60 text-blue-400'
                          : 'bg-slate-950 border-slate-800 text-slate-500 hover:border-slate-700'
                      }`}
                    >
                      Cod QR SHA256
                    </button>
                    <button
                      onClick={() => handleTypeChange('seal')}
                      className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        sigType === 'seal'
                          ? 'bg-slate-900 border-blue-500/60 text-blue-400'
                          : 'bg-slate-950 border-slate-800 text-slate-500 hover:border-slate-700'
                      }`}
                    >
                      Sigiliu Comisie
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Funcție Semnatar</label>
                  <input
                    type="text"
                    value={sigRole}
                    onChange={(e) => handleRoleChange(e.target.value)}
                    placeholder="ex: Președinte Comisie"
                    className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500/60 text-slate-200 text-xs px-3 py-2 rounded-lg outline-none"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nume Complet Semnatar Autorizat</label>
                  <div className="relative">
                    <PenTool className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-500" />
                    <input
                      type="text"
                      value={sigName}
                      onChange={(e) => handleNameChange(e.target.value)}
                      placeholder="Numele membrului comisiei..."
                      className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500/60 pl-9 pr-3 py-2 rounded-lg text-slate-200 text-xs outline-none"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Stamp Preview Column */}
          <div className="lg:col-span-5 h-full flex flex-col justify-center">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 block">
              Previzualizare Ștampilă Digitală (Pe PDF)
            </label>
            <div className={`border rounded-2xl p-4 flex items-center gap-4 relative overflow-hidden transition-all duration-300 ${
              sigEnabled 
                ? 'bg-slate-950/70 border-blue-500/20 shadow-lg shadow-blue-500/5' 
                : 'bg-slate-950/30 border-slate-900 opacity-40 select-none'
            }`}>
              {/* Left: Stamp Shape */}
              <div className="w-20 h-20 shrink-0 rounded-xl border border-slate-800 bg-slate-900/50 p-2 flex items-center justify-center relative">
                {sigType === 'qr' ? (
                  <div className="grid grid-cols-6 gap-[2px] w-full h-full p-1">
                    {Array.from({ length: 36 }).map((_, i) => {
                      const r = Math.floor(i / 6);
                      const c = i % 6;
                      const isFinder = (r < 2 && c < 2) || (r < 2 && c >= 4) || (r >= 4 && c < 2);
                      const isFilled = isFinder || (Math.sin(i * 12.3) > 0);
                      return (
                        <div 
                          key={i} 
                          className={`rounded-[1px] transition duration-300 ${
                            isFilled && sigEnabled ? 'bg-blue-400' : 'bg-slate-800'
                          }`}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <div className="relative w-full h-full flex items-center justify-center">
                    <div className={`w-15 h-15 rounded-full border-2 border-dashed flex flex-col items-center justify-center scale-95 transition ${
                      sigEnabled ? 'border-sky-500' : 'border-slate-800'
                    }`}>
                      <div className={`w-12 h-12 rounded-full border flex flex-col items-center justify-center text-[5px] font-bold font-mono transition ${
                        sigEnabled ? 'border-sky-500 text-sky-400' : 'border-slate-800 text-slate-700'
                      }`}>
                        <span>ROMÂNIA</span>
                        <span className={`text-[6px] font-black ${sigEnabled ? 'text-sky-300' : 'text-slate-500'}`}>NOVAGRADE</span>
                        <span>COMISIA</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Text Block */}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span className={`w-1.5 h-1.5 rounded-full ${sigEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-600'}`} />
                  {sigEnabled ? 'Semnătură Activă' : 'Semnătură Inactivă'}
                </div>
                <div className={`font-black text-xs truncate transition ${sigEnabled ? 'text-slate-100' : 'text-slate-600'}`}>
                  {sigName || 'Nespecificat'}
                </div>
                <div className={`text-[10px] font-bold transition ${sigEnabled ? 'text-slate-400' : 'text-slate-700'}`}>
                  {sigRole || 'Membru Autorizat'}
                </div>
                <div className="text-[8px] font-mono text-slate-500 select-all truncate">
                  SHA256-NOVAGRADE-2026-F982A384D19E
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* PDF Generator Per Sala Tools */}
      <div className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800/60 pb-3">
          <Printer className="w-5 h-5 text-indigo-400" />
          <div>
            <h3 className="font-bold text-white text-sm">Documente Administrative per Sală</h3>
            <p className="text-[10px] text-slate-500">Generează etichete de bancă și liste de semnături de prezență pentru o locație.</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row items-end gap-3 max-w-xl">
          <div className="flex-1 w-full">
            <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Selectează Locația / Sala</label>
            <select
              value={selectedSala}
              onChange={(e) => setSelectedSala(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-rose-500"
            >
              <option value="">— Selectează o sală —</option>
              {sali.map((s, i) => (
                <option key={i} value={s.nume}>{s.nume}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 w-full sm:w-auto flex-wrap">
            <div className="flex gap-1 flex-1 sm:flex-initial">
              <button
                onClick={handleRoomCatalog}
                className="flex-1 bg-rose-600 hover:bg-rose-500 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap h-[42px] cursor-pointer"
                title="Descarcă Catalog Sală PDF"
              >
                <FileText className="w-4 h-4" /> Catalog Sală
              </button>
              <button
                onClick={() => handlePreview('room_catalog')}
                className="bg-rose-950 hover:bg-rose-900 text-rose-300 border border-rose-900/60 px-3 rounded-xl transition flex items-center justify-center h-[42px] cursor-pointer"
                title="Previzualizare Catalog Sală"
              >
                <Eye className="w-4 h-4" />
              </button>
            </div>
            
            <div className="flex gap-1 flex-1 sm:flex-initial">
              <button
                onClick={handleRoomLabels}
                className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap h-[42px] cursor-pointer"
                title="Descarcă Etichete Bănci PDF"
              >
                <Tag className="w-4 h-4" /> Etichete Bănci
              </button>
              <button
                onClick={() => handlePreview('desk_labels')}
                className="bg-indigo-950 hover:bg-indigo-900 text-indigo-300 border border-indigo-900/60 px-3 rounded-xl transition flex items-center justify-center h-[42px] cursor-pointer"
                title="Previzualizare Etichete Bănci"
              >
                <Eye className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Seating Lists Section */}
      <div className="bg-slate-950/40 border border-slate-800/80 rounded-2xl overflow-hidden flex flex-col">
        <div className="p-5 bg-slate-900 border-b border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <Table className="w-4.5 h-4.5" /> Tabel nominal & Repartizare Săli
            </h3>
            <p className="text-[10px] text-slate-400 mt-1">Afișare pe uși/aviziere. Conține numele, școala, codul anonim și sala.</p>
          </div>
          <div className="flex gap-2 flex-wrap shrink-0">
            <button
              onClick={() => handleExportCSV('repartizare')}
              className="bg-slate-800 hover:bg-emerald-600 hover:text-white text-emerald-400 border border-emerald-900/50 px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" /> CSV
            </button>
            <button
              onClick={async () => await exportPDFRepartizare(candidati, signatureOptions)}
              className="bg-slate-800 hover:bg-rose-700 hover:text-white text-rose-400 border border-rose-900/50 px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" /> PDF Uși Săli
            </button>
            <button
              onClick={() => handlePreview('repartizare')}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Previzualizare rapidă PDF Uși Săli"
            >
              <Eye className="w-4 h-4" /> Previzualizare
            </button>
          </div>
        </div>
        <div className="p-4 overflow-x-auto max-h-[300px] custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
            <thead>
              <tr className="bg-slate-950 text-slate-300 border-b border-slate-700">
                <th className="p-2 border border-slate-800">Nr. Crt</th>
                <th className="p-2 border border-slate-800">Nume și Prenume Elev</th>
                <th className="p-2 border border-slate-800">Școala de Proveniență</th>
                <th className="p-2 border border-slate-800">Cod Anonimizare</th>
                <th className="p-2 border border-slate-800">Sală Repartizată</th>
              </tr>
            </thead>
            <tbody className="text-slate-400">
              {candidati.map((c, i) => (
                <tr key={i} className="border-b border-slate-800 hover:bg-slate-900/50">
                  <td className="p-2 border border-slate-800 text-center">{i + 1}</td>
                  <td className="p-2 border border-slate-800 font-bold text-slate-200">{c.nume}</td>
                  <td className="p-2 border border-slate-800 text-slate-400">{c.scoala}</td>
                  <td className="p-2 border border-slate-800 font-mono text-blue-400">{c.codAnonim}</td>
                  <td className="p-2 border border-slate-800">{c.sala}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Official Results Section */}
      <div className="bg-slate-950/40 border border-slate-800/80 rounded-2xl overflow-hidden flex flex-col">
        <div className="p-5 bg-slate-900 border-b border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
              <Table className="w-4.5 h-4.5" /> Catalog Rezultate Anonimizate & Medii
            </h3>
            <p className="text-[10px] text-slate-400 mt-1">Conține doar Codul Anonim, notele la fiecare disciplină și media calculată automat.</p>
          </div>
          <div className="flex gap-2 flex-wrap shrink-0">
            <button
              onClick={() => handleExportCSV('rezultate')}
              className="bg-slate-800 hover:bg-blue-600 hover:text-white text-blue-400 border border-blue-900/50 px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" /> CSV
            </button>
            
            <div className="flex border border-rose-900/30 rounded-lg overflow-hidden">
              <button
                onClick={async () => await exportPDFCatalog(candidati, discipline, signatureOptions)}
                className="bg-slate-800 hover:bg-rose-700 hover:text-white text-rose-400 px-3 py-2 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                title="Descarcă PDF Catalog Oficial"
              >
                <Download className="w-4 h-4" /> Catalog Oficial
              </button>
              <button
                onClick={() => handlePreview('catalog_oficial')}
                className="bg-slate-900 hover:bg-slate-800 text-rose-300 border-l border-rose-900/40 px-2.5 py-2 transition flex items-center justify-center cursor-pointer"
                title="Previzualizare Catalog Oficial"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex border border-emerald-900/30 rounded-lg overflow-hidden">
              <button
                onClick={async () => await exportPDFCatalogComplet(candidati, discipline, signatureOptions)}
                className="bg-slate-800 hover:bg-emerald-700 hover:text-white text-emerald-400 px-3 py-2 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                title="Descarcă PDF Catalog Complet"
              >
                <Download className="w-4 h-4" /> Catalog Complet
              </button>
              <button
                onClick={() => handlePreview('catalog_complet')}
                className="bg-slate-900 hover:bg-slate-800 text-emerald-300 border-l border-emerald-900/40 px-2.5 py-2 transition flex items-center justify-center cursor-pointer"
                title="Previzualizare Catalog Complet"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex border border-cyan-900/30 rounded-lg overflow-hidden">
              <button
                onClick={async () => await exportPDFRaportOficial(candidati, discipline, signatureOptions)}
                className="bg-slate-800 hover:bg-cyan-600 hover:text-white text-cyan-400 px-3 py-2 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                title="Descarcă PDF Raport Oficial"
              >
                <FileText className="w-4 h-4" /> Raport Oficial
              </button>
              <button
                onClick={() => handlePreview('raport_oficial')}
                className="bg-slate-900 hover:bg-slate-800 text-cyan-300 border-l border-cyan-900/40 px-2.5 py-2 transition flex items-center justify-center cursor-pointer"
                title="Previzualizare Raport Oficial"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex border border-amber-900/30 rounded-lg overflow-hidden shadow-md shadow-amber-500/5 hover:shadow-amber-500/10">
              <button
                onClick={runLedgerVerification}
                className="bg-slate-800 hover:bg-amber-600 hover:text-white text-amber-400 px-3 py-2 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                title="Validează integritatea datelor și descarcă centralizatorul semnat criptografic"
              >
                <ShieldCheck className="w-4 h-4 text-amber-400" /> Centralizator Criptografic
              </button>
              <button
                onClick={async () => {
                  if (!verificationResult) {
                    await runLedgerVerification();
                  } else {
                    handlePreview('centralizator_securizat');
                  }
                }}
                className="bg-slate-900 hover:bg-slate-800 text-amber-300 border-l border-amber-900/40 px-2.5 py-2 transition flex items-center justify-center cursor-pointer"
                title="Previzualizare Centralizator Securizat"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex border border-fuchsia-900/30 rounded-lg overflow-hidden shadow-md shadow-fuchsia-500/5 hover:shadow-fuchsia-500/10">
              <button
                onClick={async () => await exportPDFRaportSesiuneComplet(candidati, discipline, signatureOptions)}
                className="bg-slate-800 hover:bg-fuchsia-600 hover:text-white text-fuchsia-400 px-3 py-2 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                title="Descarcă raportul complet cu statistici, indicatori și catalog"
              >
                <FileText className="w-4 h-4 text-fuchsia-400" /> Raport Sesiune Complet
              </button>
              <button
                onClick={() => handlePreview('raport_sesiune_complet')}
                className="bg-slate-900 hover:bg-slate-800 text-fuchsia-300 border-l border-fuchsia-900/40 px-2.5 py-2 transition flex items-center justify-center cursor-pointer"
                title="Previzualizare Raport Sesiune Complet"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
        <div className="p-4 overflow-x-auto max-h-[300px] custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
            <thead>
              <tr className="bg-slate-950 text-slate-300 border-b border-slate-700">
                <th className="p-2 border border-slate-800">Cod Anonim</th>
                {discipline.map((d, i) => (
                  <th key={i} className="p-2 border border-slate-800 text-center">Nota: {d}</th>
                ))}
                <th className="p-2 border border-slate-800 text-center font-bold">MEDIE GENERALĂ</th>
                <th className="p-2 border border-slate-800 text-center">Prezență</th>
              </tr>
            </thead>
            <tbody className="text-slate-400">
              {candidati.map((c, idx) => (
                <tr key={idx} className="border-b border-slate-800 hover:bg-slate-900/50">
                  <td className="p-2 border border-slate-800 font-mono text-blue-400 font-bold">{c.codAnonim}</td>
                  {discipline.map((d, i) => {
                    const gradeVal = c.prezenta === 'Prezent' && c.note[d] !== undefined ? c.note[d].toFixed(2) : (c.prezenta !== 'Prezent' ? c.prezenta : '-');
                    return (
                      <td key={i} className="p-2 border border-slate-800 text-center font-mono">
                        {gradeVal}
                      </td>
                    );
                  })}
                  <td className="p-2 border border-slate-800 font-bold text-center text-amber-400 font-mono">
                    {getMedia(c)}
                  </td>
                  <td className="p-2 border border-slate-800 text-center">
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                      c.prezenta === 'Prezent' ? 'bg-emerald-950 text-emerald-400 border border-emerald-900/55' : 'bg-rose-950 text-rose-400 border border-rose-900/55'
                    }`}>
                      {c.prezenta}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* PDF Interactive Preview Modal */}
      {previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
          <div className="w-full max-w-5xl h-[88vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-rose-950/60 border border-rose-900/40 text-rose-400 rounded-lg">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-wide">{previewTitle}</h3>
                  <p className="text-[10px] text-slate-500">Previzualizare în timp real. Documentul este gata pentru descărcare.</p>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownloadFromPreview}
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
                title="Interactive PDF Previewer"
                className="w-full h-full border-0"
              />
              {/* Fallback info bar inside frame area */}
              <div className="absolute bottom-4 left-4 right-4 bg-slate-900/90 backdrop-blur-sm border border-slate-800 px-4 py-2 rounded-xl text-center flex items-center justify-between text-[11px] text-slate-400 z-10 pointer-events-none md:pointer-events-auto">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" /> Catalog securizat oficial de sistemul integrat NovaGrade.
                </span>
                <span className="hidden md:inline text-[10px] text-slate-500">
                  Dacă vizualizatorul nu funcționează, descărcați fișierul.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cryptographic Integrity Verification Scan Modal */}
      {showVerificationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
            {/* Header */}
            <div className="flex items-center gap-3 border-b border-slate-800 pb-4 mb-5">
              <div className="p-2.5 bg-amber-950/40 border border-amber-900/40 text-amber-400 rounded-xl">
                <ShieldCheck className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">Scanare Integritate Criptografică Bază Date</h3>
                <p className="text-xs text-slate-400">Validare bloc-cu-bloc a registrului securizat de notare.</p>
              </div>
            </div>

            {/* Scanning Mode */}
            {verifyingLedger ? (
              <div className="space-y-6 py-4 text-center">
                <div className="flex flex-col items-center justify-center">
                  <div className="w-16 h-16 rounded-full border-4 border-amber-500/20 border-t-amber-400 animate-spin flex items-center justify-center" />
                  <span className="text-xs text-amber-400 font-mono font-bold tracking-wider uppercase mt-4 animate-pulse">Se scanează semnăturile SHA-256...</span>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-slate-400 font-mono">
                    <span>Validare Registru:</span>
                    <span>{verificationProgress}%</span>
                  </div>
                  <div className="h-2 bg-slate-950 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-150"
                      style={{ width: `${verificationProgress}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-500">Se recalculează și confruntă hashes pentru fiecare intrare în IndexedDB.</p>
                </div>
              </div>
            ) : (
              /* Results Mode */
              verificationResult && (
                <div className="space-y-6">
                  {verificationResult.isValid ? (
                    <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-4 flex items-start gap-3">
                      <div className="p-2 bg-emerald-950/60 border border-emerald-900/50 text-emerald-400 rounded-lg">
                        <ShieldCheck className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="font-bold text-emerald-400 text-sm">Validare Completă Reușită!</h4>
                        <p className="text-xs text-emerald-300/80 mt-0.5">Fiecare semnătură este originală și nu s-a detectat nicio tentativă de alterare a datelor.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-rose-950/30 border border-rose-500/30 rounded-xl p-4 flex items-start gap-3">
                      <div className="p-2 bg-rose-950/60 border border-rose-900/50 text-rose-400 rounded-lg shrink-0">
                        <ShieldAlert className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="font-bold text-rose-400 text-sm">Atenție: Integritate Compromisă!</h4>
                        <p className="text-xs text-rose-300/80 mt-0.5">S-a detectat o nepotrivire de semnătură în lanțul bazei de date. Unele note pot fi modificate neautorizat sau corupte.</p>
                      </div>
                    </div>
                  )}

                  {/* Technical details report */}
                  <div className="bg-slate-950 rounded-xl p-4 space-y-3 font-mono text-xs border border-slate-800/80">
                    <div className="flex justify-between border-b border-slate-900 pb-1.5 text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                      <span>Parametru scanare</span>
                      <span>Rezultat</span>
                    </div>
                    
                    <div className="flex justify-between">
                      <span className="text-slate-400">Total înregistrări scanate:</span>
                      <span className="font-bold text-white">{verificationResult.verifiedCount} blocuri</span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-400">Securitate lanț:</span>
                      <span className={`font-bold ${verificationResult.isValid ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {verificationResult.isValid ? 'INTEGRU (OK)' : 'MODIFICAT'}
                      </span>
                    </div>

                    <div className="space-y-1 pt-1.5 border-t border-slate-900">
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">GENESIS BLOCK HASH:</span>
                      <span className="text-[10px] text-slate-400 break-all bg-slate-900/40 p-1.5 rounded block leading-normal select-all">
                        {verificationResult.genesisHash}
                      </span>
                    </div>

                    <div className="space-y-1 pt-1 border-t border-slate-900">
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">ROOT LEDGER HASH (SHA-256):</span>
                      <span className="text-[10px] text-amber-400/95 break-all bg-slate-900/40 p-1.5 rounded block leading-normal select-all font-bold">
                        {verificationResult.rootHash}
                      </span>
                    </div>
                  </div>

                  {/* Action buttons inside result */}
                  <div className="flex gap-2 border-t border-slate-800 pt-4 mt-2">
                    <button
                      onClick={async () => {
                        setShowVerificationModal(false);
                        await exportPDFCentralizatorSecurizat(candidati, discipline, signatureOptions, verificationResult);
                      }}
                      className="flex-1 bg-amber-600 hover:bg-amber-500 text-slate-950 font-black py-2.5 px-4 rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" /> Descarcă PDF Semnat
                    </button>
                    
                    <button
                      onClick={() => {
                        setShowVerificationModal(false);
                        handlePreview('centralizator_securizat');
                      }}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" /> Previzualizare
                    </button>

                    <button
                      onClick={() => setShowVerificationModal(false)}
                      className="bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 px-4 py-2.5 rounded-xl text-xs transition cursor-pointer"
                    >
                      Închide
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
