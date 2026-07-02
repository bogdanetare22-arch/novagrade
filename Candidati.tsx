import React, { useState, useMemo } from 'react';
import { Candidat, Sala } from '../types';
import { UserPlus, Wand2, Search, FileSpreadsheet, FileText, BarChart3, Trash2, X, Filter, CircleCheck, CircleX, Ban, HelpCircle, ShieldAlert, Accessibility, Globe, Phone, Mail, User, ShieldCheck, Eye, Edit3, Clock, Settings, AlertTriangle } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { dbService, syncService } from '../db';
import { parseAndValidateCNP, generateMockCNP } from '../utils';

interface CandidatiProps {
  candidati: Candidat[];
  sali: Sala[];
  onAddCandidat: (nume: string, scoala: string) => void;
  onDeleteCandidat: (id: string) => void;
  onDeleteMass: (ids: string[]) => void;
  onUpdateCandidat?: (cand: Candidat) => Promise<void>;
  readOnly?: boolean;
}

export default function Candidati({
  candidati,
  sali,
  onAddCandidat,
  onDeleteCandidat,
  onDeleteMass,
  onUpdateCandidat,
  readOnly = false
}: CandidatiProps) {
  const [nume, setNume] = useState('');
  const [scoala, setScoala] = useState('');
  const [search, setSearch] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedScoala, setSelectedScoala] = useState('');
  const [selectedSala, setSelectedSala] = useState('');

  // Active status & room tags for multi-filtering
  const [filterPrezent, setFilterPrezent] = useState(false);
  const [filterAbsent, setFilterAbsent] = useState(false);
  const [filterEliminat, setFilterEliminat] = useState(false);
  const [filterNerepartizat, setFilterNerepartizat] = useState(false);

  // Romania National Registry Addition States
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [cnp, setCnp] = useState('');
  const [telefon, setTelefon] = useState('');
  const [email, setEmail] = useState('');
  const [adresa, setAdresa] = useState('');
  const [limbaExamen, setLimbaExamen] = useState('Română');
  const [ces, setCes] = useState(false);
  const [cesDetalii, setCesDetalii] = useState('');
  const [cnpError, setCnpError] = useState<string | null>(null);
  const [cnpInfo, setCnpInfo] = useState<any>(null);

  // Edit / Detailed Inspect Candidate Folder State
  const [selectedCandidat, setSelectedCandidat] = useState<Candidat | null>(null);
  const [editNume, setEditNume] = useState('');
  const [editScoala, setEditScoala] = useState('');
  const [editCNP, setEditCNP] = useState('');
  const [editTelefon, setEditTelefon] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAdresa, setEditAdresa] = useState('');
  const [editLimbaExamen, setEditLimbaExamen] = useState<'Română' | 'Maghiară' | 'Germană'>('Română');
  const [editCES, setEditCES] = useState(false);
  const [editCESDetalii, setEditCESDetalii] = useState('');
  const [editStareDosar, setEditStareDosar] = useState<Candidat['stareDosar']>('Validat');
  const [editObservatii, setEditObservatii] = useState('');
  const [editCnpError, setEditCnpError] = useState<string | null>(null);

  // Real-time validations for Candidate
  const [addTouched, setAddTouched] = useState<Record<string, boolean>>({});
  const [editTouched, setEditTouched] = useState<Record<string, boolean>>({});

  const addErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    
    if (!nume.trim()) {
      errs.nume = 'Numele complet este obligatoriu.';
    } else if (nume.trim().length < 3) {
      errs.nume = 'Numele complet trebuie să conțină cel puțin 3 caractere.';
    } else {
      const words = nume.trim().split(/\s+/);
      if (words.length < 2) {
        errs.nume = 'Introduceți atât numele de familie, cât și prenumele (minim două cuvinte).';
      } else if (!/^[A-Za-zĂÂÎȘȚăâîșț\s.-]+$/.test(nume.trim())) {
        errs.nume = 'Numele complet poate conține doar litere, spații, cratime și puncte.';
      }
    }
    
    if (!scoala.trim()) {
      errs.scoala = 'Școala de proveniență este obligatorie.';
    } else if (scoala.trim().length < 5) {
      errs.scoala = 'Numele școlii trebuie să aibă cel puțin 5 caractere.';
    }
    
    if (telefon.trim()) {
      if (!/^(07[0-9]{8}|02[0-9]{8}|03[0-9]{8}|\+407[0-9]{8})$/.test(telefon.trim())) {
        errs.telefon = 'Numărul de telefon trebuie să conțină exact 10 cifre și să înceapă cu 07, 02 sau 03.';
      }
    }
    
    if (email.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        errs.email = 'Adresa de e-mail nu este validă.';
      }
    }
    
    if (adresa.trim()) {
      if (adresa.trim().length < 5) {
        errs.adresa = 'Adresa trebuie să conțină cel puțin 5 caractere.';
      }
    }
    
    if (ces) {
      if (!cesDetalii.trim()) {
        errs.cesDetalii = 'Detaliile privind adaptările CES sunt obligatorii.';
      } else if (cesDetalii.trim().length < 10) {
        errs.cesDetalii = 'Detaliile CES trebuie să conțină cel puțin 10 caractere.';
      }
    }
    
    return errs;
  }, [nume, scoala, telefon, email, adresa, ces, cesDetalii]);

  const editErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    
    if (!editNume.trim()) {
      errs.nume = 'Numele complet este obligatoriu.';
    } else if (editNume.trim().length < 3) {
      errs.nume = 'Numele complet trebuie să conțină cel puțin 3 caractere.';
    } else {
      const words = editNume.trim().split(/\s+/);
      if (words.length < 2) {
        errs.nume = 'Introduceți atât numele de familie, cât și prenumele (minim două cuvinte).';
      } else if (!/^[A-Za-zĂÂÎȘȚăâîșț\s.-]+$/.test(editNume.trim())) {
        errs.nume = 'Numele complet poate conține doar litere, spații, cratime și puncte.';
      }
    }
    
    if (!editScoala.trim()) {
      errs.scoala = 'Școala de proveniență este obligatorie.';
    } else if (editScoala.trim().length < 5) {
      errs.scoala = 'Numele școlii trebuie să aibă cel puțin 5 caractere.';
    }
    
    if (editTelefon.trim()) {
      if (!/^(07[0-9]{8}|02[0-9]{8}|03[0-9]{8}|\+407[0-9]{8})$/.test(editTelefon.trim())) {
        errs.telefon = 'Numărul de telefon trebuie să conțină exact 10 cifre și să înceapă cu 07, 02 sau 03.';
      }
    }
    
    if (editEmail.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editEmail.trim())) {
        errs.email = 'Adresa de e-mail nu este validă.';
      }
    }
    
    if (editAdresa.trim()) {
      if (editAdresa.trim().length < 5) {
        errs.adresa = 'Adresa trebuie să conțină cel puțin 5 caractere.';
      }
    }
    
    if (editCES) {
      if (!editCESDetalii.trim()) {
        errs.cesDetalii = 'Detaliile privind adaptările CES sunt obligatorii.';
      } else if (editCESDetalii.trim().length < 10) {
        errs.cesDetalii = 'Detaliile CES trebuie să conțină cel puțin 10 caractere.';
      }
    }
    
    return errs;
  }, [editNume, editScoala, editTelefon, editEmail, editAdresa, editCES, editCESDetalii]);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const schools = useMemo(() => {
    return [...new Set(candidati.map(c => c.scoala))].sort();
  }, [candidati]);

  const highlightMatch = (text: string, query: string) => {
    if (!query.trim()) return <span>{text}</span>;
    const regex = new RegExp(`(${query.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return (
      <span>
        {parts.map((part, i) =>
          regex.test(part) ? (
            <mark key={i} className="bg-blue-500/30 text-blue-300 rounded px-0.5 border border-blue-500/20 font-semibold">
              {part}
            </mark>
          ) : (
            part
          )
        )}
      </span>
    );
  };

  const filteredCandidati = useMemo(() => {
    return candidati.filter(c => {
      const matchSearch =
        c.nume.toLowerCase().includes(search.toLowerCase()) ||
        c.scoala.toLowerCase().includes(search.toLowerCase()) ||
        c.codAnonim.toLowerCase().includes(search.toLowerCase());

      const matchScoala = !selectedScoala || c.scoala === selectedScoala;
      const matchSala = !selectedSala || c.sala === selectedSala;

      // Status tags
      let matchStatus = true;
      if (filterPrezent || filterAbsent || filterEliminat) {
        matchStatus = false;
        if (filterPrezent && c.prezenta === 'Prezent') matchStatus = true;
        if (filterAbsent && c.prezenta === 'Absent') matchStatus = true;
        if (filterEliminat && c.prezenta === 'Eliminat') matchStatus = true;
      }

      let matchRepartizare = true;
      if (filterNerepartizat) {
        matchRepartizare = c.sala === 'Nerepartizat';
      }

      return matchSearch && matchScoala && matchSala && matchStatus && matchRepartizare;
    });
  }, [candidati, search, selectedScoala, selectedSala, filterPrezent, filterAbsent, filterEliminat, filterNerepartizat]);

  // Live CNP Validation & Extraction during manual creation
  const handleCnpChange = (val: string) => {
    const cleaned = val.replace(/\D/g, '').substring(0, 13);
    setCnp(cleaned);
    if (cleaned.length === 13) {
      const info = parseAndValidateCNP(cleaned);
      if (info.valid) {
        setCnpError(null);
        setCnpInfo(info);
      } else {
        setCnpError(info.error || 'CNP invalid');
        setCnpInfo(null);
      }
    } else {
      setCnpInfo(null);
      if (cleaned.length > 0) {
        setCnpError('CNP-ul trebuie să conțină exact 13 cifre.');
      } else {
        setCnpError(null);
      }
    }
  };

  const handleGenerateRandomCnp = () => {
    const birthYear = 2010 + Math.floor(Math.random() * 3);
    const birthMonth = 1 + Math.floor(Math.random() * 12);
    const birthDay = 1 + Math.floor(Math.random() * 28);
    const isMale = Math.random() > 0.5;
    const generated = generateMockCNP(isMale ? 'M' : 'F', birthYear, birthMonth, birthDay);
    handleCnpChange(generated);
  };

  const handleCreateCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    
    setAddTouched({
      nume: true,
      scoala: true,
      cnp: true,
      telefon: true,
      email: true,
      adresa: true,
      cesDetalii: true
    });

    if (Object.keys(addErrors).length > 0 || cnpError) {
      return;
    }

    // Validate CNP if provided
    let finalCnp = cnp.trim();
    let birthDateStr = '';
    let genderVal: 'M' | 'F' | undefined = undefined;
    let ageVal: number | undefined = undefined;

    if (finalCnp) {
      const info = parseAndValidateCNP(finalCnp);
      if (!info.valid) {
        setCnpError(info.error || 'CNP invalid');
        return;
      }
      birthDateStr = info.dataNasterii || '';
      genderVal = info.gen;
      ageVal = info.varsta;
    } else {
      // Auto generate a realistic mock CNP
      const birthYear = 2010 + Math.floor(Math.random() * 3);
      const birthMonth = 1 + Math.floor(Math.random() * 12);
      const birthDay = 1 + Math.floor(Math.random() * 28);
      const isMale = Math.random() > 0.5;
      finalCnp = generateMockCNP(isMale ? 'M' : 'F', birthYear, birthMonth, birthDay);
      birthDateStr = `${birthYear}-${String(birthMonth).padStart(2, '0')}-${String(birthDay).padStart(2, '0')}`;
      genderVal = isMale ? 'M' : 'F';
      ageVal = 2026 - birthYear;
    }

    const generateUniqueCodAnonim = (list: Candidat[]): string => {
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const randomValues = new Uint32Array(4);
      (window.crypto || (window as any).msCrypto).getRandomValues(randomValues);
      
      const letters = Array.from({ length: 3 }, (_, i) => {
        const idx = randomValues[i] % chars.length;
        return chars[idx];
      }).join('');
      
      const numbers = 100 + (randomValues[3] % 900);
      const cod = `EV-${letters}-${numbers}`;
      if (list.some(c => c.codAnonim === cod)) {
        return generateUniqueCodAnonim(list);
      }
      return cod;
    };

    const codAnonim = generateUniqueCodAnonim(candidati);

    const parts = nume.trim().split(/\s+/);
    const lastName = parts[0] || 'Popescu';
    const firstName = parts[parts.length - 1] || 'Andrei';
    const cleanFirst = firstName.toLowerCase().replace(/ș/g, 's').replace(/ț/g, 't').replace(/ă/g, 'a').replace(/â/g, 'a').replace(/î/g, 'i');
    const cleanLast = lastName.toLowerCase().replace(/ș/g, 's').replace(/ț/g, 't').replace(/ă/g, 'a').replace(/â/g, 'a').replace(/î/g, 'i');

    const generatedEmail = email.trim() || `${cleanFirst}.${cleanLast}@scoala.ro`;
    const generatedPhone = telefon.trim() || "07" + String(Math.floor(10000000 + Math.random() * 90000000));
    const generatedAdresa = adresa.trim() || "Str. Principală Nr. " + Math.floor(1 + Math.random() * 150) + ", Iași";

    const newCand: Candidat = {
      id: 'UID-' + Math.random().toString(36).substring(2, 11),
      codAnonim,
      nume: nume.trim(),
      scoala: scoala.trim(),
      sala: 'Nerepartizat',
      prezenta: 'Prezent',
      note: {},
      noteBlind: {},
      noteItemi: {},
      lucrari: {},

      cnp: finalCnp,
      dataNasterii: birthDateStr,
      gen: genderVal,
      varsta: ageVal,
      telefon: generatedPhone,
      email: generatedEmail,
      adresa: generatedAdresa,
      limbaExamen: (limbaExamen as any) || 'Română',
      ces: ces,
      cesDetalii: ces ? (cesDetalii.trim() || 'Necesită suplimentare de timp (+1h) conform reglementărilor naționale.') : '',
      stareDosar: 'Validat',
      stareIstoric: [
        {
          stare: 'În așteptare',
          data: new Date(new Date().getTime() - 1 * 3600 * 1000).toISOString(),
          actor: 'Comisie (Adăugare Manuală)',
          observatii: 'Dosar înregistrat manual de către administrator.'
        },
        {
          stare: 'Validat',
          data: new Date().toISOString(),
          actor: 'Secretar Comisie',
          observatii: 'Dosar aprobat și validat automat la înregistrare.'
        }
      ]
    };

    await dbService.put('candidati', newCand);
    await dbService.logAudit('CANDIDAT', 'Admin', `Candidat înscris manual: ${nume.trim()} (${codAnonim}) | Stare: Validat`);
    syncService.broadcast('data_change', 'candidati');
    if (onUpdateCandidat) {
      await onUpdateCandidat(newCand);
    }

    // Reset Form Fields
    setNume('');
    setScoala('');
    setCnp('');
    setTelefon('');
    setEmail('');
    setAdresa('');
    setLimbaExamen('Română');
    setCes(false);
    setCesDetalii('');
    setCnpError(null);
    setCnpInfo(null);
    setIsAdvancedOpen(false);
  };

  // Detailed modal actions
  const openEditModal = (c: Candidat) => {
    setSelectedCandidat(c);
    setEditNume(c.nume);
    setEditScoala(c.scoala);
    setEditCNP(c.cnp || '');
    setEditTelefon(c.telefon || '');
    setEditEmail(c.email || '');
    setEditAdresa(c.adresa || '');
    setEditLimbaExamen(c.limbaExamen || 'Română');
    setEditCES(c.ces || false);
    setEditCESDetalii(c.cesDetalii || '');
    setEditStareDosar(c.stareDosar || 'Validat');
    setEditObservatii('');
    setEditCnpError(null);
    setEditTouched({});
  };

  const handleEditCnpChange = (val: string) => {
    const cleaned = val.replace(/\D/g, '').substring(0, 13);
    setEditCNP(cleaned);
    if (cleaned.length === 13) {
      const info = parseAndValidateCNP(cleaned);
      if (!info.valid) {
        setEditCnpError(info.error || 'CNP invalid');
      } else {
        setEditCnpError(null);
      }
    } else {
      if (cleaned.length > 0) {
        setEditCnpError('CNP-ul trebuie să conțină exact 13 cifre.');
      } else {
        setEditCnpError(null);
      }
    }
  };

  const handleSaveEdit = async () => {
    if (!selectedCandidat) return;
    
    setEditTouched({
      nume: true,
      scoala: true,
      cnp: true,
      telefon: true,
      email: true,
      adresa: true,
      cesDetalii: true
    });

    if (Object.keys(editErrors).length > 0 || editCnpError) {
      return;
    }

    let birthDateStr = selectedCandidat.dataNasterii;
    let genderVal = selectedCandidat.gen;
    let ageVal = selectedCandidat.varsta;

    if (editCNP && editCNP !== selectedCandidat.cnp) {
      const info = parseAndValidateCNP(editCNP);
      birthDateStr = info.dataNasterii;
      genderVal = info.gen;
      ageVal = info.varsta;
    }

    const stateChanged = editStareDosar !== selectedCandidat.stareDosar;
    const historyList = selectedCandidat.stareIstoric ? [...selectedCandidat.stareIstoric] : [];

    // If there is no previous history, initialize it
    if (historyList.length === 0) {
      historyList.push({
        stare: selectedCandidat.stareDosar || 'Validat',
        data: new Date(new Date().getTime() - 24 * 3600 * 1000).toISOString(),
        actor: 'Sistem',
        observatii: 'Stare inițială înregistrată în istoric.'
      });
    }

    if (stateChanged || editObservatii.trim()) {
      historyList.push({
        stare: editStareDosar || 'Validat',
        data: new Date().toISOString(),
        actor: 'Comisie Centrală (Admin)',
        observatii: editObservatii.trim() || `Modificare stare dosar candidat realizată manual de administrator.`
      });
    }

    const updatedCand: Candidat = {
      ...selectedCandidat,
      nume: editNume.trim(),
      scoala: editScoala.trim(),
      cnp: editCNP || undefined,
      dataNasterii: birthDateStr,
      gen: genderVal,
      varsta: ageVal,
      telefon: editTelefon.trim() || undefined,
      email: editEmail.trim() || undefined,
      adresa: editAdresa.trim() || undefined,
      limbaExamen: editLimbaExamen,
      ces: editCES,
      cesDetalii: editCES ? editCESDetalii.trim() : '',
      stareDosar: editStareDosar,
      stareIstoric: historyList
    };

    // If state is set to Absent or Eliminat, clear exams grades just like in Supraveghetor
    if (editStareDosar === 'Absent' || editStareDosar === 'Eliminat') {
      updatedCand.prezenta = editStareDosar;
      updatedCand.note = {};
      updatedCand.noteBlind = {};
      updatedCand.noteItemi = {};
      updatedCand.lucrari = {};
    } else if (editStareDosar === 'Prezent') {
      updatedCand.prezenta = 'Prezent';
    }

    await dbService.put('candidati', updatedCand);
    await dbService.logAudit('CANDIDAT', 'Admin', `Dosar actualizat manual: ${editNume} (${selectedCandidat.codAnonim}) | Stare: ${editStareDosar}`);
    syncService.broadcast('data_change', 'candidati');
    if (onUpdateCandidat) {
      await onUpdateCandidat(updatedCand);
    }

    setSelectedCandidat(null);
  };

  const handleExportCSV = () => {
    const headers = ['Cod Anonim', 'Nume Candidat', 'Scoala de Provenienta', 'Sala Alocata', 'Prezenta'];
    const rows = filteredCandidati.map(c => [
      c.codAnonim,
      c.nume,
      c.scoala,
      c.sala,
      c.prezenta
    ]);

    const csvContent = '\uFEFF' + [headers, ...rows].map(e => e.map(val => `"${val.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `Candidati_NovaGrade_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportPDF = () => {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      // Prepare headers
      const headers = [['Nr.', 'Cod Anonim', 'Nume Candidat', 'Școala de Proveniență', 'Sala Alocată', 'Prezență']];

      // Prepare rows data
      const data = filteredCandidati.map((c, i) => [
        String(i + 1),
        c.codAnonim || '-',
        c.nume || '-',
        c.scoala || '-',
        c.sala || '-',
        c.prezenta || '-'
      ]);

      // Document Title & Headers
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42); // slate-900 color
      doc.text('REGISTRU NOMINAL CANDIDAȚI', 14, 20);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139); // slate-500
      const now = new Date().toLocaleString('ro-RO');
      doc.text(`Generat la: ${now}`, 14, 26);
      doc.text(`Total înscrieri filtrate: ${filteredCandidati.length}`, 14, 31);

      // Draw a subtle line separator
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.setLineWidth(0.5);
      doc.line(14, 35, 196, 35);

      // Generate the autoTable
      autoTable(doc, {
        head: headers,
        body: data,
        startY: 40,
        theme: 'striped',
        styles: {
          font: 'Helvetica',
          fontSize: 8,
          cellPadding: 3.5,
          textColor: [51, 65, 85] // slate-700
        },
        headStyles: {
          fillColor: [15, 23, 42], // Slate-900 background for table header
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'left'
        },
        columnStyles: {
          0: { cellWidth: 10 },  // Nr.
          1: { cellWidth: 32 },  // Cod Anonim
          2: { cellWidth: 48 },  // Nume Candidat
          3: { cellWidth: 62 },  // Scoala
          4: { cellWidth: 24 },  // Sala
          5: { cellWidth: 20 }   // Prezenta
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
      const pdfFilename = `Candidati_NovaGrade_${new Date().toISOString().split('T')[0]}.pdf`;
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

  const handleExportStatsPDF = () => {
    if (filteredCandidati.length === 0) {
      alert('Nu există candidați în lista filtrată pentru a genera statistici.');
      return;
    }

    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      // Calculate statistics
      const total = filteredCandidati.length;
      
      const prezenti = filteredCandidati.filter(c => c.prezenta === 'Prezent').length;
      const absenti = filteredCandidati.filter(c => c.prezenta === 'Absent').length;
      const eliminati = filteredCandidati.filter(c => c.prezenta === 'Eliminat').length;
      const nespecificat = total - prezenti - absenti - eliminati;

      // School distribution
      const schoolCounts: Record<string, number> = {};
      filteredCandidati.forEach(c => {
        const key = c.scoala || 'Nespecificată';
        schoolCounts[key] = (schoolCounts[key] || 0) + 1;
      });
      const sortedSchools = Object.entries(schoolCounts).sort((a, b) => b[1] - a[1]);

      // Room distribution
      const roomCounts: Record<string, number> = {};
      filteredCandidati.forEach(c => {
        const key = c.sala || 'Nerepartizat';
        roomCounts[key] = (roomCounts[key] || 0) + 1;
      });
      const sortedRooms = Object.entries(roomCounts).sort((a, b) => b[1] - a[1]);

      // Title & Meta Info
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42); // slate-900 color
      doc.text('RAPORT STATISTIC SIMPLIFICAT', 14, 20);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139); // slate-500
      const now = new Date().toLocaleString('ro-RO');
      doc.text(`Generat la: ${now}`, 14, 26);
      doc.text(`Raport bazat pe setul curent de date filtrate (Total: ${total} candidați)`, 14, 31);

      // Draw a separator line
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.setLineWidth(0.5);
      doc.line(14, 35, 196, 35);

      // Table 1: General Attendance Metrics
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text('1. Situație Generală Prezență', 14, 43);

      const summaryHeaders = [['Indicator', 'Număr Candidați', 'Proporție (%)']];
      const summaryData = [
        ['Prezenți', String(prezenti), `${total > 0 ? ((prezenti / total) * 100).toFixed(1) : 0}%`],
        ['Absenți', String(absenti), `${total > 0 ? ((absenti / total) * 100).toFixed(1) : 0}%`],
        ['Eliminați', String(eliminati), `${total > 0 ? ((eliminati / total) * 100).toFixed(1) : 0}%`],
        ['Fără stare prezență setată', String(nespecificat), `${total > 0 ? ((nespecificat / total) * 100).toFixed(1) : 0}%`],
        ['TOTAL Candidați Filtrați', String(total), '100%']
      ];

      autoTable(doc, {
        head: summaryHeaders,
        body: summaryData,
        startY: 46,
        theme: 'striped',
        styles: { font: 'Helvetica', fontSize: 9, cellPadding: 3 },
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
        margin: { left: 14, right: 14 }
      });

      // Table 2: School Distribution
      const lastY1 = (doc as any).lastAutoTable.finalY || 80;
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text('2. Distribuție pe Școli de Proveniență', 14, lastY1 + 10);

      const schoolHeaders = [['Nr.', 'Școala de Proveniență', 'Număr Candidați', 'Proporție (%)']];
      const schoolData = sortedSchools.map(([school, count], idx) => [
        String(idx + 1),
        school,
        String(count),
        `${total > 0 ? ((count / total) * 100).toFixed(1) : 0}%`
      ]);

      autoTable(doc, {
        head: schoolHeaders,
        body: schoolData,
        startY: lastY1 + 13,
        theme: 'striped',
        styles: { font: 'Helvetica', fontSize: 8.5, cellPadding: 2.5 },
        headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
        columnStyles: {
          0: { cellWidth: 12 },
          1: { cellWidth: 110 },
          2: { cellWidth: 32 },
          3: { cellWidth: 28 }
        },
        margin: { left: 14, right: 14 }
      });

      // Table 3: Room Distribution
      const lastY2 = (doc as any).lastAutoTable.finalY || 140;
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text('3. Distribuție pe Săli de Examen', 14, lastY2 + 10);

      const roomHeaders = [['Nr.', 'Sala de Examen', 'Număr Candidați', 'Proporție (%)']];
      const roomData = sortedRooms.map(([room, count], idx) => [
        String(idx + 1),
        room,
        String(count),
        `${total > 0 ? ((count / total) * 100).toFixed(1) : 0}%`
      ]);

      autoTable(doc, {
        head: roomHeaders,
        body: roomData,
        startY: lastY2 + 13,
        theme: 'striped',
        styles: { font: 'Helvetica', fontSize: 8.5, cellPadding: 2.5 },
        headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontStyle: 'bold' },
        columnStyles: {
          0: { cellWidth: 12 },
          1: { cellWidth: 110 },
          2: { cellWidth: 32 },
          3: { cellWidth: 28 }
        },
        margin: { left: 14, right: 14 },
        didDrawPage: (data) => {
          // Footer for stats page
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
      const pdfStatsFilename = `Statistici_Candidati_NovaGrade_${new Date().toISOString().split('T')[0]}.pdf`;
      try {
        const blob = doc.output('blob');
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = pdfStatsFilename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
      } catch (downloadErr) {
        console.error('Fallback download failed, using standard jsPDF save:', downloadErr);
        doc.save(pdfStatsFilename);
      }
    } catch (error) {
      console.error('Eroare la generarea PDF-ului statistic:', error);
      alert('A apărut o eroare la generarea raportului statistic în format PDF. Vă rugăm să încercați din nou.');
    }
  };

  const handleMassDelete = () => {
    if (filteredCandidati.length === 0) return;
    setConfirmState({
      title: 'Ștergere în masă candidați',
      message: `Urmează să ștergeți ${filteredCandidati.length} candidați din tabel (filtrați curent). Această acțiune este IREVERSIBILĂ! Sigur doriți să continuați?`,
      onConfirm: () => {
        onDeleteMass(filteredCandidati.map(c => c.id));
      }
    });
  };

  const handleClearFilters = () => {
    setSearch('');
    setSelectedScoala('');
    setSelectedSala('');
    setFilterPrezent(false);
    setFilterAbsent(false);
    setFilterEliminat(false);
    setFilterNerepartizat(false);
  };

  return (
    <div className="space-y-6">
      {/* Registration Form */}
      {!readOnly && (
        <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-blue-500" /> Înregistrare Candidat Nou
          </h3>
          <div className="flex items-center gap-2">
            <span className="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2.5 py-1 rounded text-[10px] font-bold uppercase flex items-center gap-1">
              <Wand2 className="w-3 h-3 text-indigo-400" /> Auto-Anonimizare Activă
            </span>
          </div>
        </div>

        <form onSubmit={handleCreateCandidate} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase tracking-wide">Nume și Prenume Complet</label>
              <input
                type="text"
                placeholder="Popescu G. Alexandru"
                required
                value={nume}
                onChange={(e) => setNume(e.target.value)}
                onBlur={() => setAddTouched(prev => ({ ...prev, nume: true }))}
                className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white focus:border-blue-500 outline-none placeholder:text-slate-600 ${
                  addTouched.nume && addErrors.nume ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                }`}
              />
              {addTouched.nume && addErrors.nume && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {addErrors.nume}</p>
              )}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase tracking-wide">Școala de Proveniență</label>
              <input
                type="text"
                placeholder="Liceul Teoretic Dimitrie Cantemir"
                required
                value={scoala}
                onChange={(e) => setScoala(e.target.value)}
                onBlur={() => setAddTouched(prev => ({ ...prev, scoala: true }))}
                className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white focus:border-blue-500 outline-none placeholder:text-slate-600 ${
                  addTouched.scoala && addErrors.scoala ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                }`}
              />
              {addTouched.scoala && addErrors.scoala && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {addErrors.scoala}</p>
              )}
            </div>
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">CNP (13 Cifre)</label>
                <button
                  type="button"
                  onClick={handleGenerateRandomCnp}
                  className="text-[9px] text-indigo-400 hover:text-indigo-300 font-semibold uppercase flex items-center gap-0.5"
                >
                  <Wand2 className="w-2.5 h-2.5" /> Generare Aleatorie
                </button>
              </div>
              <div className="relative">
                <input
                  type="text"
                  placeholder="5100412224411"
                  maxLength={13}
                  value={cnp}
                  onChange={(e) => handleCnpChange(e.target.value)}
                  className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white focus:border-blue-500 outline-none font-mono placeholder:text-slate-600 ${
                    cnpError ? 'border-rose-500/50 focus:border-rose-500' : cnpInfo ? 'border-emerald-500/50 focus:border-emerald-500' : 'border-slate-700'
                  }`}
                />
                {cnpInfo && (
                  <span className="absolute right-3 top-3 text-emerald-400" title="CNP Valid">
                    <CircleCheck className="w-4 h-4" />
                  </span>
                )}
                {cnpError && (
                  <span className="absolute right-3 top-3 text-rose-400" title={cnpError}>
                    <CircleX className="w-4 h-4" />
                  </span>
                )}
              </div>
              {cnpInfo && (
                <p className="text-[10px] text-emerald-400 mt-1 font-semibold">
                  ✓ {cnpInfo.gender === 'M' ? 'Masculin' : 'Feminin'}, {cnpInfo.age} ani (născut {new Date(cnpInfo.birthDate).toLocaleDateString('ro-RO')})
                </p>
              )}
              {cnpError && (
                <p className="text-[10px] text-rose-400 mt-1 font-semibold">
                  ✗ {cnpError}
                </p>
              )}
            </div>
          </div>

          {/* Toggle for optional fields */}
          <div className="flex items-center justify-between border-t border-slate-800/60 pt-3">
            <button
              type="button"
              onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
              className="text-xs font-bold text-slate-400 hover:text-white transition flex items-center gap-1.5"
            >
              <Settings className={`w-4 h-4 text-blue-500 transition-transform ${isAdvancedOpen ? 'rotate-90' : ''}`} />
              {isAdvancedOpen ? 'Ascunde' : 'Arată'} Date Suplimentare, Limbi de Examen & Adaptări CES
            </button>
            
            {!isAdvancedOpen && (
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-2 rounded-lg font-bold text-xs transition-all flex items-center gap-1.5 h-[36px]"
              >
                <UserPlus className="w-4 h-4" /> Înscrie Elev (Rapid)
              </button>
            )}
          </div>

          {/* Advanced collapsible section */}
          {isAdvancedOpen && (
            <div className="p-4 bg-slate-950/60 border border-slate-800/80 rounded-xl space-y-4 animate-in slide-in-from-top-2 duration-200">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase tracking-wide">Număr Telefon (Elev/Părinte)</label>
                  <input
                    type="tel"
                    placeholder="0742 000 000"
                    value={telefon}
                    onChange={(e) => setTelefon(e.target.value)}
                    onBlur={() => setAddTouched(prev => ({ ...prev, telefon: true }))}
                    className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white focus:border-blue-500 outline-none placeholder:text-slate-600 ${
                      addTouched.telefon && addErrors.telefon ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {addTouched.telefon && addErrors.telefon && (
                    <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {addErrors.telefon}</p>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase tracking-wide">Adresă de E-mail</label>
                  <input
                    type="email"
                    placeholder="alexandru.p@scoala.ro"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setAddTouched(prev => ({ ...prev, email: true }))}
                    className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white focus:border-blue-500 outline-none placeholder:text-slate-600 ${
                      addTouched.email && addErrors.email ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {addTouched.email && addErrors.email && (
                    <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {addErrors.email}</p>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase tracking-wide">Limba de Examen</label>
                  <select
                    value={limbaExamen}
                    onChange={(e) => setLimbaExamen(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white focus:border-blue-500 outline-none"
                  >
                    <option value="Română">Română</option>
                    <option value="Maghiară">Maghiară</option>
                    <option value="Germană">Germană</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase tracking-wide">Adresă de Domiciliu Completă</label>
                <input
                  type="text"
                  placeholder="Bld. Carol I Nr. 11, Ap. 4, Iași, Județul Iași"
                  value={adresa}
                  onChange={(e) => setAdresa(e.target.value)}
                  onBlur={() => setAddTouched(prev => ({ ...prev, adresa: true }))}
                  className={`w-full bg-slate-950 border p-2.5 rounded-lg text-sm text-white focus:border-blue-500 outline-none placeholder:text-slate-600 ${
                    addTouched.adresa && addErrors.adresa ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                  }`}
                />
                {addTouched.adresa && addErrors.adresa && (
                  <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {addErrors.adresa}</p>
                )}
              </div>

              <div className="border-t border-slate-800/40 pt-3 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <div className="relative mt-0.5">
                    <input
                      type="checkbox"
                      checked={ces}
                      onChange={() => setCes(!ces)}
                      className="sr-only peer"
                    />
                    <div className="w-8 h-4.5 bg-slate-700 peer-checked:bg-amber-500 rounded-full transition-colors duration-200" />
                    <div className="absolute left-0.5 top-0.5 w-3.5 h-3.5 bg-white rounded-full shadow transition-transform duration-200 peer-checked:translate-x-3.5" />
                  </div>
                  <span className="text-xs font-bold text-amber-300 flex items-center gap-1">
                    <Accessibility className="w-4 h-4" /> Candidat cu Cerințe Educaționale Speciale (CES) / Adaptare Condiții
                  </span>
                </label>

                {ces && (
                  <div className="space-y-1.5 animate-in fade-in duration-150">
                    <label className="block text-[10px] font-bold text-amber-400 uppercase tracking-wide">Detalii Adaptări Solicitate</label>
                    <textarea
                      placeholder="Ex: Suplimentarea timpului cu 1 oră (+1h), traducerea subiectelor în limba maternă, prezența unui interpret mimico-gestual sau necesitatea unui instrument de scris asistat."
                      value={cesDetalii}
                      onChange={(e) => setCesDetalii(e.target.value)}
                      onBlur={() => setAddTouched(prev => ({ ...prev, cesDetalii: true }))}
                      className={`w-full bg-slate-950 border p-2.5 rounded-lg text-xs text-white outline-none min-h-[60px] ${
                        addTouched.cesDetalii && addErrors.cesDetalii ? 'border-rose-500/50 focus:border-rose-500' : 'border-amber-500/20 focus:border-amber-500/60'
                      }`}
                    />
                    {addTouched.cesDetalii && addErrors.cesDetalii && (
                      <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {addErrors.cesDetalii}</p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-800/40">
                <button
                  type="submit"
                  className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-2.5 rounded-lg font-bold text-sm transition-all flex items-center gap-1.5"
                >
                  <UserPlus className="w-4.5 h-4.5" /> Înregistrează Dosar Complet
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
      )}

      {/* Main List & Filters */}
      <div className="bg-slate-950/40 border border-slate-800/80 rounded-2xl shadow-xl overflow-hidden">
        <div className="p-4 bg-slate-900 border-b border-slate-800/80 space-y-3">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <h3 className="font-extrabold text-white uppercase text-xs tracking-wider">Registru Nominal Core</h3>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleExportCSV}
                className="bg-emerald-950/40 hover:bg-emerald-700 text-emerald-400 hover:text-white border border-emerald-900/40 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-4 h-4" /> Export CSV
              </button>
              <button
                onClick={handleExportPDF}
                className="bg-red-950/40 hover:bg-red-700 text-red-400 hover:text-white border border-red-900/40 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5"
              >
                <FileText className="w-4 h-4" /> Export PDF
              </button>
              <button
                onClick={handleExportStatsPDF}
                className="bg-sky-950/40 hover:bg-sky-700 text-sky-400 hover:text-white border border-sky-900/40 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5"
                title="Generează raport statistic simplificat în PDF"
              >
                <BarChart3 className="w-4 h-4" /> Statistici PDF
              </button>
              {!readOnly && (
                <button
                  onClick={handleMassDelete}
                  className="bg-rose-950/40 hover:bg-rose-700 text-rose-400 hover:text-white border border-rose-900/40 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" /> Șterge Filtrați
                </button>
              )}
              <span className="bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono text-[10px] font-bold">
                {filteredCandidati.length}
              </span>
              <span className="text-[10px] text-slate-400 font-bold">afișați</span>
            </div>
          </div>

          {/* Filtering Controls */}
          <div className="flex flex-wrap gap-2 items-center">
            <div className={`relative flex-1 min-w-[280px] rounded-lg border transition-all duration-200 flex items-center ${
              isSearchFocused 
                ? 'border-blue-500 bg-slate-900/80 ring-4 ring-blue-500/10 shadow-lg shadow-blue-500/5' 
                : 'border-slate-700 bg-slate-950'
            }`}>
              <Search className={`absolute left-3 transition-colors duration-200 w-3.5 h-3.5 ${
                isSearchFocused ? 'text-blue-400' : 'text-slate-500'
              }`} />
              <input
                type="text"
                placeholder="Caută după nume, cod anonim sau școală..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setIsSearchFocused(false)}
                className="w-full bg-transparent pl-9 pr-24 py-2 text-xs text-white outline-none placeholder:text-slate-500"
              />
              <div className="absolute right-2 flex items-center gap-1.5">
                {search && (
                  <span className="bg-blue-950 text-blue-400 border border-blue-900/60 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold animate-in fade-in duration-150 shrink-0">
                    {filteredCandidati.length} {filteredCandidati.length === 1 ? 'găsit' : 'găsiți'}
                  </span>
                )}
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="text-slate-500 hover:text-slate-300 transition p-0.5 rounded hover:bg-slate-800 shrink-0"
                    title="Șterge căutarea"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <select
              value={selectedScoala}
              onChange={(e) => setSelectedScoala(e.target.value)}
              className="bg-slate-950 border border-slate-700 px-2 py-2 rounded-lg text-xs text-white outline-none focus:border-blue-500 max-w-[180px]"
            >
              <option value="">Toate școlile</option>
              {schools.map((s, i) => (
                <option key={i} value={s}>{s}</option>
              ))}
            </select>

            <select
              value={selectedSala}
              onChange={(e) => setSelectedSala(e.target.value)}
              className="bg-slate-950 border border-slate-700 px-2 py-2 rounded-lg text-xs text-white outline-none focus:border-blue-500"
            >
              <option value="">Toate sălile</option>
              <option value="Nerepartizat">Nerepartizat</option>
              {sali.map((s, i) => (
                <option key={i} value={s.nume}>{s.nume}</option>
              ))}
            </select>

            {/* Prezent filter tag */}
            <button
              onClick={() => setFilterPrezent(!filterPrezent)}
              className={`filter-tag ${filterPrezent ? 'filter-tag-active' : 'filter-tag-inactive'}`}
            >
              <CircleCheck className="w-3.5 h-3.5 text-emerald-400" /> Prezenți
            </button>

            {/* Absent filter tag */}
            <button
              onClick={() => setFilterAbsent(!filterAbsent)}
              className={`filter-tag ${filterAbsent ? 'filter-tag-active' : 'filter-tag-inactive'}`}
            >
              <CircleX className="w-3.5 h-3.5 text-amber-400" /> Absenți
            </button>

            {/* Eliminat filter tag */}
            <button
              onClick={() => setFilterEliminat(!filterEliminat)}
              className={`filter-tag ${filterEliminat ? 'filter-tag-active' : 'filter-tag-inactive'}`}
            >
              <Ban className="w-3.5 h-3.5 text-rose-400" /> Eliminați
            </button>

            {/* Nerepartizat filter tag */}
            <button
              onClick={() => setFilterNerepartizat(!filterNerepartizat)}
              className={`filter-tag ${filterNerepartizat ? 'filter-tag-active' : 'filter-tag-inactive'}`}
            >
              <HelpCircle className="w-3.5 h-3.5 text-slate-400" /> Nerepartizat
            </button>

            <button
              onClick={handleClearFilters}
              className="text-[10px] text-rose-400 hover:text-rose-300 font-bold ml-1 transition flex items-center gap-1"
            >
              <X className="w-3 h-3" /> Resetează
            </button>
          </div>
        </div>

        {/* Candidate Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="bg-slate-950/40 border-b border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="p-4">Cod & CNP</th>
                <th className="p-4">Nume Candidat & Detalii Examen</th>
                <th className="p-4">Unitate & Contact</th>
                <th className="p-4 text-center">Stare Dosar</th>
                <th className="p-4">Repartizare</th>
                <th className="p-4 text-center">Acțiuni</th>
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-800/50">
              {filteredCandidati.length > 0 ? (
                filteredCandidati.map((c) => {
                  const hasCES = c.ces === true;
                  const customLang = c.limbaExamen && c.limbaExamen !== 'Română';
                  const status = c.stareDosar || 'Validat';

                  return (
                    <tr key={c.id} className="hover:bg-slate-900/50 border-b border-slate-800/40 text-slate-300">
                      {/* Cod & CNP */}
                      <td className="p-4 font-mono text-xs text-slate-300 space-y-1">
                        <div className="text-blue-400 font-bold flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 opacity-60" />
                          {highlightMatch(c.codAnonim, search)}
                        </div>
                        {c.cnp ? (
                          <div className="text-[10px] text-slate-500 pl-3">
                            {c.cnp}
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-600 pl-3 italic">
                            Fără CNP stocat
                          </div>
                        )}
                      </td>

                      {/* Nume & Detalii Examen */}
                      <td className="p-4 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-xs">{highlightMatch(c.nume, search)}</span>
                          {c.gen && (
                            <span className="text-[9px] bg-slate-800 text-slate-400 px-1 py-0.5 rounded font-mono font-semibold">
                              {c.gen}
                            </span>
                          )}
                          {c.varsta !== undefined && (
                            <span className="text-[9px] bg-slate-800 text-slate-400 px-1 py-0.5 rounded font-mono">
                              {c.varsta} ani
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          {hasCES && (
                            <span 
                              className="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded flex items-center gap-1 font-semibold"
                              title={c.cesDetalii || 'Cerințe speciale aprobate'}
                            >
                              <Accessibility className="w-3 h-3" /> CES
                            </span>
                          )}
                          {customLang && (
                            <span className="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-1.5 py-0.5 rounded flex items-center gap-1 font-semibold">
                              <Globe className="w-3 h-3" /> L. Examen: {c.limbaExamen}
                            </span>
                          )}
                          {c.dataNasterii && (
                            <span className="text-slate-500">
                              Născut: {new Date(c.dataNasterii).toLocaleDateString('ro-RO')}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Unitate & Contact */}
                      <td className="p-4 space-y-1">
                        <div className="text-xs text-slate-300 font-medium">{highlightMatch(c.scoala, search)}</div>
                        <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500">
                          {c.telefon && (
                            <span className="flex items-center gap-0.5 font-mono">
                              <Phone className="w-2.5 h-2.5" /> {c.telefon}
                            </span>
                          )}
                          {c.email && (
                            <span className="flex items-center gap-0.5">
                              <Mail className="w-2.5 h-2.5" /> {c.email}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Stare Dosar */}
                      <td className="p-4 text-center">
                        <span className={`inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full border ${
                          status === 'În așteptare'
                            ? 'bg-amber-950/30 text-amber-400 border-amber-800/30'
                            : status === 'Validat'
                            ? 'bg-emerald-950/30 text-emerald-400 border-emerald-800/30'
                            : 'bg-blue-950/30 text-blue-400 border-blue-900/30'
                        }`}>
                          {status}
                        </span>
                      </td>

                      {/* Repartizare Sală */}
                      <td className="p-4">
                        <span className={`text-xs font-semibold px-2 py-1 rounded bg-slate-900 border ${
                          c.sala === 'Nerepartizat'
                            ? 'border-amber-900/50 text-amber-500'
                            : 'border-emerald-900/50 text-emerald-400'
                        }`}>
                          {c.sala}
                        </span>
                      </td>

                      {/* Acțiuni */}
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => openEditModal(c)}
                            className="text-slate-400 hover:text-blue-400 bg-slate-900 p-1.5 rounded-lg border border-slate-800 hover:border-blue-500/30 transition cursor-pointer"
                            title="Inspectează & Editează Dosar / Workflow (Istoric)"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {!readOnly && (
                            <button
                              onClick={() => onDeleteCandidat(c.id)}
                              className="text-slate-400 hover:text-rose-400 bg-slate-900 p-1.5 rounded-lg border border-slate-800 hover:border-rose-500/30 transition cursor-pointer"
                              title="Șterge dosar candidat"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-xs text-slate-500 italic">
                    Niciun candidat înscris corespunde filtrelor.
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
                Șterge
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedCandidat && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full p-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200 my-8">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs bg-blue-950 text-blue-400 border border-blue-900 px-2 py-0.5 rounded font-mono font-bold">
                    {selectedCandidat.codAnonim}
                  </span>
                  <h3 className="text-base font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                    <User className="w-5 h-5 text-blue-400" /> Dosar Candidat: {selectedCandidat.nume}
                  </h3>
                </div>
                <p className="text-xs text-slate-400">
                  ID Unic Sistem: <span className="font-mono text-slate-500">{selectedCandidat.id}</span>
                </p>
              </div>
              <button
                onClick={() => setSelectedCandidat(null)}
                className="text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 p-1.5 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content: Double Column */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Left Column: Edit Fields (Col Span 7) */}
              <div className="lg:col-span-7 space-y-4">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800/60 pb-1.5 flex items-center gap-1.5">
                  <Edit3 className="w-4 h-4 text-blue-400" /> Date Identificare & Contact
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Nume Complet</label>
                    <input
                      type="text"
                      value={editNume}
                      onChange={(e) => setEditNume(e.target.value)}
                      onBlur={() => setEditTouched(prev => ({ ...prev, nume: true }))}
                      className={`w-full bg-slate-950 border p-2 rounded-lg text-xs text-white focus:border-blue-500 outline-none ${
                        editTouched.nume && editErrors.nume ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                      }`}
                    />
                    {editTouched.nume && editErrors.nume && (
                      <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {editErrors.nume}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Școală Proveniență</label>
                    <input
                      type="text"
                      value={editScoala}
                      onChange={(e) => setEditScoala(e.target.value)}
                      onBlur={() => setEditTouched(prev => ({ ...prev, scoala: true }))}
                      className={`w-full bg-slate-950 border p-2 rounded-lg text-xs text-white focus:border-blue-500 outline-none ${
                        editTouched.scoala && editErrors.scoala ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                      }`}
                    />
                    {editTouched.scoala && editErrors.scoala && (
                      <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {editErrors.scoala}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">CNP (13 Cifre)</label>
                    <input
                      type="text"
                      maxLength={13}
                      value={editCNP}
                      onChange={(e) => handleEditCnpChange(e.target.value)}
                      onBlur={() => setEditTouched(prev => ({ ...prev, cnp: true }))}
                      className={`w-full bg-slate-950 border p-2 rounded-lg text-xs text-white focus:border-blue-500 outline-none font-mono ${
                        editCnpError ? 'border-rose-500/60' : 'border-slate-700'
                      }`}
                    />
                    {editCnpError && (
                      <p className="text-[10px] text-rose-400 mt-1">{editCnpError}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Limba de Examen</label>
                    <select
                      value={editLimbaExamen}
                      onChange={(e) => setEditLimbaExamen(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-700 p-2 rounded-lg text-xs text-white focus:border-blue-500 outline-none"
                    >
                      <option value="Română">Română</option>
                      <option value="Maghiară">Maghiară</option>
                      <option value="Germană">Germană</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Număr Telefon</label>
                    <input
                      type="text"
                      value={editTelefon}
                      onChange={(e) => setEditTelefon(e.target.value)}
                      onBlur={() => setEditTouched(prev => ({ ...prev, telefon: true }))}
                      className={`w-full bg-slate-950 border p-2 rounded-lg text-xs text-white focus:border-blue-500 outline-none font-mono ${
                        editTouched.telefon && editErrors.telefon ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                      }`}
                    />
                    {editTouched.telefon && editErrors.telefon && (
                      <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {editErrors.telefon}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">E-mail</label>
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      onBlur={() => setEditTouched(prev => ({ ...prev, email: true }))}
                      className={`w-full bg-slate-950 border p-2 rounded-lg text-xs text-white focus:border-blue-500 outline-none ${
                        editTouched.email && editErrors.email ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                      }`}
                    />
                    {editTouched.email && editErrors.email && (
                      <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {editErrors.email}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Adresă de Domiciliu</label>
                  <input
                    type="text"
                    value={editAdresa}
                    onChange={(e) => setEditAdresa(e.target.value)}
                    onBlur={() => setEditTouched(prev => ({ ...prev, adresa: true }))}
                    className={`w-full bg-slate-950 border p-2 rounded-lg text-xs text-white focus:border-blue-500 outline-none ${
                      editTouched.adresa && editErrors.adresa ? 'border-rose-500/50 focus:border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {editTouched.adresa && editErrors.adresa && (
                    <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {editErrors.adresa}</p>
                  )}
                </div>

                <div className="border-t border-slate-800/60 pt-3 space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editCES}
                      onChange={() => setEditCES(!editCES)}
                      className="rounded border-slate-700 bg-slate-950 text-blue-500 focus:ring-0 focus:ring-offset-0"
                    />
                    <span className="text-xs font-bold text-amber-300 flex items-center gap-1">
                      <Accessibility className="w-3.5 h-3.5" /> Necesită Adaptări / Cerințe Educaționale Speciale (CES)
                    </span>
                  </label>
                  {editCES && (
                    <>
                      <textarea
                        value={editCESDetalii}
                        onChange={(e) => setEditCESDetalii(e.target.value)}
                        onBlur={() => setEditTouched(prev => ({ ...prev, cesDetalii: true }))}
                        className={`w-full bg-slate-950 border p-2 rounded-lg text-xs text-white focus:border-amber-500 outline-none min-h-[50px] ${
                          editTouched.cesDetalii && editErrors.cesDetalii ? 'border-rose-500/50' : 'border-amber-500/25'
                        }`}
                        placeholder="Detalii adaptări..."
                      />
                      {editTouched.cesDetalii && editErrors.cesDetalii && (
                        <p className="text-[10px] text-rose-400 mt-1 font-semibold">✗ {editErrors.cesDetalii}</p>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Right Column: Workflow History & Transition Controls (Col Span 5) */}
              <div className="lg:col-span-5 bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 space-y-4 flex flex-col justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800 pb-1.5 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-indigo-400" /> Flux Stare & Workflow Istoric
                  </h4>

                  {/* Transition State */}
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Stare Curentă</span>
                      <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded border ${
                        selectedCandidat.stareDosar === 'În așteptare' ? 'bg-amber-950/30 text-amber-400 border-amber-800/30' :
                        selectedCandidat.stareDosar === 'Validat' ? 'bg-emerald-950/30 text-emerald-400 border-emerald-800/30' :
                        selectedCandidat.stareDosar === 'Repartizat' ? 'bg-blue-950/30 text-blue-400 border-blue-800/30' :
                        'bg-purple-950/30 text-purple-400 border-purple-800/30'
                      }`}>
                        {selectedCandidat.stareDosar || 'Validat'}
                      </span>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Schimbă în Starea</label>
                      <select
                        value={editStareDosar}
                        onChange={(e) => setEditStareDosar(e.target.value as any)}
                        className="w-full bg-slate-950 border border-slate-700 p-2 rounded-lg text-xs text-white focus:border-blue-500 outline-none"
                      >
                        <option value="În așteptare">⏳ În așteptarea validării (Dosar incomplet)</option>
                        <option value="Validat">✅ Validat / Confirmat (Dosar complet și aprobat)</option>
                        <option value="Repartizat">🏫 Repartizat în sală (Bancă alocată)</option>
                        <option value="Prezent">📝 Prezent (La proba scrisă)</option>
                        <option value="Absent">❌ Absent (Neprezentat)</option>
                        <option value="Eliminat">🚫 Eliminat din examen (Fraudă/Tentativă)</option>
                        <option value="Evaluat">✍️ Evaluat / Notat (Corectat)</option>
                        <option value="Contestație">⚖️ Contestație depusă (În curs de reevaluare)</option>
                        <option value="Stabilizat">🔒 Notă Finală Stabilizată (Securizat)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Observații / Justificare Schimbare</label>
                      <textarea
                        value={editObservatii}
                        onChange={(e) => setEditObservatii(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 p-2 rounded-lg text-xs text-white focus:border-blue-500 outline-none min-h-[45px]"
                        placeholder="Ex: Documente verificate, renotare arbitraj, contestat nota oficială..."
                      />
                    </div>
                  </div>

                  {/* Log List (Timeline) */}
                  <div className="mt-4 border-t border-slate-800 pt-3">
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wide">Istoric Evenimente Audit</span>
                    <div className="mt-2 max-h-[160px] overflow-y-auto pr-1 space-y-3 font-sans">
                      {((selectedCandidat.stareIstoric && selectedCandidat.stareIstoric.length > 0) ? selectedCandidat.stareIstoric : [
                        {
                          stare: selectedCandidat.stareDosar || 'Validat',
                          data: new Date(new Date().getTime() - 24*3600*1000).toISOString(),
                          actor: 'Sistem',
                          observatii: 'Dosar importat în sistem.'
                        }
                      ]).map((item, idx) => (
                        <div key={idx} className="relative pl-4 border-l border-slate-800 pb-0.5 last:pb-0">
                          <span className="absolute -left-[4.5px] top-1 w-2 h-2 rounded-full bg-indigo-500" />
                          <div className="flex items-center justify-between text-[9px] text-slate-400 font-bold">
                            <span className="text-indigo-400">{item.stare}</span>
                            <span className="text-slate-500 font-mono">
                              {new Date(item.data).toLocaleString('ro-RO', { hour12: false })}
                            </span>
                          </div>
                          <div className="text-[9px] font-mono text-slate-500">Actor: {item.actor}</div>
                          {item.observatii && (
                            <p className="text-[10px] text-slate-300 italic mt-0.5 bg-slate-900/40 p-1.5 rounded border border-slate-800/30 leading-snug">
                              {item.observatii}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-800/60">
                  <button
                    onClick={() => setSelectedCandidat(null)}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-lg transition"
                  >
                    Anulează
                  </button>
                  {!readOnly && (
                    <button
                      onClick={handleSaveEdit}
                      className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg transition shadow-lg shadow-blue-600/10 flex items-center gap-1"
                    >
                      <ShieldCheck className="w-4 h-4" /> Salvează Modificările
                    </button>
                  )}
                </div>
              </div>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}
