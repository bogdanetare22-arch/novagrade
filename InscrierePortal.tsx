import React, { useState, useEffect } from 'react';
import { dbService, syncService } from '../db';
import { Candidat, Sesiune } from '../types';
import { UserPlus, Database, Bolt, Clipboard, Check, Send, ShieldCheck, HelpCircle, Phone, Mail, MapPin, Globe, Accessibility, AlertCircle, FileText } from 'lucide-react';
import { parseAndValidateCNP, generateMockCNP } from '../utils';

const unitatiScolare = [
  "Liceul Teoretic 'Dimitrie Cantemir' Iași",
  "Colegiul Național 'Emil Racoviță' Iași",
  "Colegiul Național Iași",
  "Liceul Teoretic 'Miron Costin' Iași",
  "Colegiul Național 'Costache Negruzzi' Iași"
];

const prenumeM = ["Andrei", "Alexandru", "Gabriel", "Ștefan", "Ionuț", "Mihai", "Cristian", "David", "Darius", "Vlad"];
const prenumeF = ["Maria", "Elena", "Ioana", "Andreea", "Alexandra", "Mihaela", "Georgiana", "Bianca", "Gabriela", "Denisa"];
const numeFamilie = ["Popescu", "Ionescu", "Popa", "Radu", "Dumitru", "Stoica", "Stan", "Gheorghe", "Rusu", "Munteanu", "Nistor", "Ailenei", "Chiriac", "Vasile", "Marin"];

export default function InscrierePortal() {
  const [totalCount, setTotalCount] = useState(0);
  const [activeSesiune, setActiveSesiune] = useState<Sesiune | null>(null);
  const [nume, setNume] = useState('');
  const [scoala, setScoala] = useState('');
  const [agree, setAgree] = useState(false);

  // New detailed registration fields
  const [cnp, setCnp] = useState('');
  const [cnpError, setCnpError] = useState('');
  const [cnpInfo, setCnpInfo] = useState<{ dataNasterii?: string; gen?: 'M' | 'F'; varsta?: number } | null>(null);
  
  const [telefon, setTelefon] = useState('');
  const [email, setEmail] = useState('');
  const [adresa, setAdresa] = useState('');
  const [limbaExamen, setLimbaExamen] = useState<'Română' | 'Maghiară' | 'Germană'>('Română');
  const [ces, setCes] = useState(false);
  const [cesDetalii, setCesDetalii] = useState('');

  const [registeredCand, setRegisteredCand] = useState<Candidat | null>(null);
  const [copied, setCopied] = useState(false);

  // Custom modal dialog states
  const [modalType, setModalType] = useState<'alert' | 'prompt' | null>(null);
  const [modalMessage, setModalMessage] = useState('');
  const [modalInput, setModalInput] = useState('');
  const [modalOnConfirm, setModalOnConfirm] = useState<{ callback: (input: string) => void } | null>(null);

  const showCustomAlert = (msg: string) => {
    setModalMessage(msg);
    setModalType('alert');
    setModalInput('');
    setModalOnConfirm(null);
  };

  const showCustomPrompt = (msg: string, onConfirm: (input: string) => void) => {
    setModalMessage(msg);
    setModalType('prompt');
    setModalInput('');
    setModalOnConfirm({ callback: onConfirm });
  };

  const loadCount = async () => {
    try {
      const all = await dbService.getAll<Candidat>('candidati');
      const activeSes = await dbService.getSetting<Sesiune | null>('active_sesiune', null);
      const filtered = all.filter(item => !item.sesiuneId || !activeSes || item.sesiuneId === activeSes.id);
      setTotalCount(filtered.length);
      setActiveSesiune(activeSes);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadCount();
    // Sync updates
    const unsubscribe = syncService.on('data_change', loadCount);
    window.addEventListener('storage', loadCount);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', loadCount);
    };
  }, []);

  // Validate CNP on change
  useEffect(() => {
    if (!cnp) {
      setCnpError('');
      setCnpInfo(null);
      return;
    }

    const res = parseAndValidateCNP(cnp);
    if (!res.valid) {
      setCnpError(res.error || 'CNP invalid');
      setCnpInfo(null);
    } else {
      setCnpError('');
      setCnpInfo({
        dataNasterii: res.dataNasterii,
        gen: res.gen,
        varsta: res.varsta
      });
    }
  }, [cnp]);

  // Safe timezone calculation for checking status relative to today
  const getLocalDateString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const todayStr = getLocalDateString();

  let registrationStatus: 'open' | 'not_started' | 'closed' | 'no_period' = 'no_period';
  if (activeSesiune) {
    const hasStart = !!activeSesiune.dataInceputInscrieri;
    const hasEnd = !!activeSesiune.dataSfarsitInscrieri;
    if (hasStart && hasEnd) {
      if (todayStr < activeSesiune.dataInceputInscrieri!) {
        registrationStatus = 'not_started';
      } else if (todayStr > activeSesiune.dataSfarsitInscrieri!) {
        registrationStatus = 'closed';
      } else {
        registrationStatus = 'open';
      }
    } else if (hasStart) {
      if (todayStr < activeSesiune.dataInceputInscrieri!) {
        registrationStatus = 'not_started';
      } else {
        registrationStatus = 'open';
      }
    } else if (hasEnd) {
      if (todayStr > activeSesiune.dataSfarsitInscrieri!) {
        registrationStatus = 'closed';
      } else {
        registrationStatus = 'open';
      }
    }
  }

  const generateUniqueCod = async () => {
    const all = await dbService.getAll<Candidat>('candidati');
    const existing = new Set(all.map(c => c.codAnonim));
    let cod = '';
    let attempts = 0;
    do {
      const digits = Math.floor(100000 + Math.random() * 900000);
      cod = `EVL-${digits}`;
      attempts++;
    } while (existing.has(cod) && attempts < 1000);
    return cod;
  };

  const handleInregistrare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (registrationStatus === 'not_started') {
      showCustomAlert(`Înscrierile nu au început încă! Perioada planificată: începând cu ${new Date(activeSesiune?.dataInceputInscrieri!).toLocaleDateString('ro-RO')}`);
      return;
    }
    if (registrationStatus === 'closed') {
      showCustomAlert('Perioada de înscrieri s-a încheiat pentru această sesiune!');
      return;
    }

    if (!agree) {
      showCustomAlert('Trebuie să fiți de acord cu termenii de procesare a datelor!');
      return;
    }

    if (!cnp) {
      showCustomAlert('CNP-ul este obligatoriu!');
      return;
    }

    const cnpRes = parseAndValidateCNP(cnp);
    if (!cnpRes.valid) {
      showCustomAlert(`CNP Invalid: ${cnpRes.error}`);
      return;
    }

    try {
      const all = await dbService.getAll<Candidat>('candidati');
      const normalizedInput = nume.trim().toLowerCase().replace(/\s+/g, ' ');

      const duplicate = all.find(c => c.nume.trim().toLowerCase().replace(/\s+/g, ' ') === normalizedInput);
      if (duplicate) {
        showCustomAlert(`Candidatul "${duplicate.nume}" este deja înregistrat cu codul anonim ${duplicate.codAnonim}.`);
        return;
      }

      const duplicateCnp = all.find(c => c.cnp === cnp.trim());
      if (duplicateCnp) {
        showCustomAlert(`Există deja un candidat înregistrat cu acest CNP (Cod Anonim: ${duplicateCnp.codAnonim}).`);
        return;
      }

      const cod = await generateUniqueCod();
      const currentTS = new Date().toISOString();
      const newCand: Candidat = {
        id: "UID-" + Math.random().toString(36).substring(2, 11),
        codAnonim: cod,
        nume: nume.trim(),
        scoala: scoala.trim(),
        sala: "Nerepartizat",
        prezenta: "Prezent",
        note: {},
        noteBlind: {},
        noteItemi: {},
        lucrari: {},
        
        // Complex realism fields
        cnp: cnp.trim(),
        dataNasterii: cnpRes.dataNasterii,
        gen: cnpRes.gen,
        varsta: cnpRes.varsta,
        telefon: telefon.trim() || undefined,
        email: email.trim() || undefined,
        adresa: adresa.trim() || undefined,
        limbaExamen: limbaExamen,
        ces: ces,
        cesDetalii: ces ? cesDetalii.trim() : undefined,
        stareDosar: 'În așteptare',
        stareIstoric: [
          {
            stare: 'În așteptare',
            data: currentTS,
            actor: 'Candidat (Online Portal)',
            observatii: 'Formular înscrieri completat online. Dosarul este în așteptare pentru verificarea documentelor oficiale.'
          }
        ],
        sesiuneId: activeSesiune?.id || 'sesiune_default'
      };

      await dbService.put('candidati', newCand);
      await dbService.logAudit('CANDIDAT', 'Portal Înscrieri', `Candidat nou înscris în sistem: ${newCand.nume} (${newCand.codAnonim}) | Stare: În așteptare`);
      syncService.broadcast('data_change', 'candidati');
      
      setRegisteredCand(newCand);
      setNume('');
      setScoala('');
      setCnp('');
      setTelefon('');
      setEmail('');
      setAdresa('');
      setLimbaExamen('Română');
      setCes(false);
      setCesDetalii('');
      setAgree(false);
      await loadCount();
    } catch (err) {
      console.error(err);
      showCustomAlert('Eroare la salvarea datelor.');
    }
  };

  const handleForce50 = () => {
    showCustomPrompt('Introduceți parola de administrator pentru a genera candidați demo:', async (pass) => {
      if (!pass) return;

      const isValid = await dbService.verifyAdminPassword(pass);
      if (!isValid) {
        showCustomAlert('Parolă incorectă! Acces refuzat.');
        return;
      }

      try {
        const all = await dbService.getAll<Candidat>('candidati');
        let adaugati = 0;
        const currentTS = new Date().toISOString();

        const strazi = [
          "Str. Sărărie Nr. 45", "Bld. Carol I Nr. 12", "Str. Lăpușneanu Nr. 8", "Str. Palat Nr. 3", 
          "Bld. Alexandru cel Bun Nr. 92", "Str. Pacurari Nr. 110", "Aleea Grigore Ghica Nr. 14",
          "Str. Vasile Lupu Nr. 32", "Bld. Independenței Nr. 5", "Str. Anastasie Panu Nr. 20"
        ];

        const cesOptiuni = [
          "Prelungire timp de lucru cu 1 oră",
          "Traducerea subiectelor de examen",
          "Săli separate de examen cu densitate redusă",
          "Prezență interpret mimico-gestual",
          "Asistență cu instrument de scris adaptat"
        ];

        for (let i = 0; i < 50; i++) {
          const esteBaiat = Math.random() > 0.5;
          const pren = esteBaiat 
            ? prenumeM[Math.floor(Math.random() * prenumeM.length)] 
            : prenumeF[Math.floor(Math.random() * prenumeF.length)];
          const generatedNume = numeFamilie[Math.floor(Math.random() * numeFamilie.length)] + " " + String.fromCharCode(65 + Math.floor(Math.random() * 26)) + ". " + pren;
          const sc = unitatiScolare[i % unitatiScolare.length];

          // Check duplicates
          const normalizedGen = generatedNume.toLowerCase().replace(/\s+/g, ' ');
          if (!all.some(c => c.nume.toLowerCase().replace(/\s+/g, ' ') === normalizedGen)) {
            const cod = `EVL-${Math.floor(100000 + Math.random() * 900000)}`;
            
            // Realistic birth parameters (14-16 years old in 2026, so born ~2010-2012)
            const birthYear = 2010 + Math.floor(Math.random() * 3);
            const birthMonth = 1 + Math.floor(Math.random() * 12);
            const birthDay = 1 + Math.floor(Math.random() * 28);
            const generatedCnpVal = generateMockCNP(esteBaiat ? 'M' : 'F', birthYear, birthMonth, birthDay);

            const hasCES = Math.random() < 0.06; // 6% rate
            const langRand = Math.random();
            const lang: 'Română' | 'Maghiară' | 'Germană' = langRand < 0.88 ? 'Română' : (langRand < 0.95 ? 'Maghiară' : 'Germană');
            
            const rawPhone = "07" + String(Math.floor(10000000 + Math.random() * 90000000));
            const rawEmail = `${pren.toLowerCase().replace(/ș/g, 's').replace(/ț/g, 't').replace(/ă/g, 'a').replace(/â/g, 'a').replace(/î/g, 'i')}.${numeFamilie[Math.floor(Math.random() * numeFamilie.length)].toLowerCase()}@scoala.ro`;

            // State distribution: some Waiting, some Validated, some Assigned
            const stateRand = Math.random();
            const finalState: 'În așteptare' | 'Validat' | 'Repartizat' = stateRand < 0.2 ? 'În așteptare' : (stateRand < 0.6 ? 'Validat' : 'Repartizat');
            
            const history = [
              {
                stare: 'În așteptare',
                data: new Date(new Date().getTime() - 2 * 24 * 3600 * 1000).toISOString(),
                actor: 'Candidat (Online Portal)',
                observatii: 'Formular înscrieri completat online.'
              }
            ];

            if (finalState === 'Validat' || finalState === 'Repartizat') {
              history.push({
                stare: 'Validat',
                data: new Date(new Date().getTime() - 1 * 24 * 3600 * 1000).toISOString(),
                actor: 'Comisie Secretar',
                observatii: 'Dosarul a fost verificat fizic și este validat pentru examen.'
              });
            }

            if (finalState === 'Repartizat') {
              history.push({
                stare: 'Repartizat',
                data: currentTS,
                actor: 'Sistem Repartizare Automat',
                observatii: 'Generare automată repartizare bănci realizată.'
              });
            }

            const c: Candidat = {
              id: "UID-" + Math.random().toString(36).substring(2, 11),
              codAnonim: cod,
              nume: generatedNume,
              scoala: sc,
              sala: finalState === 'Repartizat' ? 'SALA_GENERATA' : "Nerepartizat", // will be processed by algorithm
              prezenta: "Prezent",
              note: {},
              noteBlind: {},
              noteItemi: {},
              lucrari: {},

              // Realism properties
              cnp: generatedCnpVal,
              dataNasterii: `${birthYear}-${String(birthMonth).padStart(2, '0')}-${String(birthDay).padStart(2, '0')}`,
              gen: esteBaiat ? 'M' : 'F',
              varsta: 2026 - birthYear,
              telefon: rawPhone,
              email: rawEmail,
              adresa: strazi[Math.floor(Math.random() * strazi.length)] + ", Iași",
              limbaExamen: lang,
              ces: hasCES,
              cesDetalii: hasCES ? cesOptiuni[Math.floor(Math.random() * cesOptiuni.length)] : undefined,
              stareDosar: finalState,
              stareIstoric: history,
              sesiuneId: activeSesiune?.id || 'sesiune_default'
            };

            await dbService.put('candidati', c);
            adaugati++;
          }
        }

        await dbService.logAudit('SISTEM', 'Portal Înscrieri', `S-au generat în masă ${adaugati} candidați demo cu CNP, contact, CES și flux istoric.`);
        syncService.broadcast('data_change', 'candidati');
        await loadCount();
        showCustomAlert(`Sarcina finalizată! S-au generat și adăugat ${adaugati} candidați cu CNP real, date de contact, CES și istoric complet al stării dosarului.`);
      } catch (err) {
        console.error(err);
        showCustomAlert('Eroare la injectarea datelor.');
      }
    });
  };

  const copyToClipboard = () => {
    if (!registeredCand) return;
    navigator.clipboard.writeText(registeredCand.codAnonim).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="min-h-screen bg-[#05070a] text-slate-100 flex flex-col font-sans">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,#1a2a44_0%,#05070a_70%)] pointer-events-none" />

      {/* Header */}
      <header className="bg-[#05070a]/60 border-b border-white/10 backdrop-blur-md sticky top-0 z-50 px-8 h-20 flex items-center justify-between shrink-0 relative">
        <div className="flex items-center gap-3">
          <div className="bg-gradient-to-tr from-blue-600 to-indigo-600 text-white p-2.5 rounded-xl shadow-lg shadow-blue-500/10">
            <UserPlus className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-white font-extrabold text-sm tracking-wider uppercase">Portal Înscriere</h1>
            <p className="text-[10px] text-slate-400 font-medium">Sesiunea {activeSesiune?.nume || 'Implicită'}</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={handleForce50}
            className="bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-400 text-xs font-bold px-3 py-2 rounded-xl border border-indigo-500/30 transition flex items-center gap-2 cursor-pointer"
          >
            <Bolt className="w-4 h-4" /> <span>Forțează +50 Candidați</span>
          </button>
          <span className="hidden sm:inline-block text-xs font-semibold text-emerald-400 bg-emerald-950/50 px-2.5 py-1 rounded border border-emerald-800/40">
            <ShieldCheck className="w-3.5 h-3.5 inline mr-1" /> Server Local Activ
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-6 sm:p-8 flex flex-col justify-center items-center relative z-10">
        <div className="w-full mb-6 bg-[#101623]/80 border border-white/10 p-4 rounded-2xl flex justify-between items-center text-xs backdrop-blur-md">
          <div className="flex items-center gap-2.5 text-slate-400">
            <Database className="w-4 h-4 text-blue-500" />
            <span>
              Status registru curent: <strong className="text-white font-bold">{totalCount}</strong> candidați în sistem.
            </span>
          </div>
          <span className="text-[10px] text-slate-500 font-mono">novagrade_v42_db</span>
        </div>

        {!registeredCand ? (
          <div className="w-full bg-[#101623]/60 border border-white/10 rounded-3xl p-6 sm:p-10 shadow-2xl space-y-6 backdrop-blur-md">
            <div className="text-center space-y-2 max-w-md mx-auto">
              <h2 className="text-2xl font-extrabold text-white tracking-tight uppercase">Formular de Înregistrare Candidat</h2>
            </div>

            {registrationStatus === 'not_started' && activeSesiune && activeSesiune.dataInceputInscrieri && (
              <div className="bg-amber-950/40 border border-amber-900/30 p-4 rounded-2xl text-center space-y-1.5 max-w-lg mx-auto">
                <span className="text-xs font-extrabold text-amber-400 block uppercase tracking-wider">Înscrierile nu au început încă</span>
                <p className="text-xs text-slate-300">
                  Perioada oficială de înscriere pentru sesiunea <strong>{activeSesiune.nume}</strong> este programată începând cu data de <strong>{new Date(activeSesiune.dataInceputInscrieri).toLocaleDateString('ro-RO')}</strong>{activeSesiune.dataSfarsitInscrieri ? ` până la ${new Date(activeSesiune.dataSfarsitInscrieri).toLocaleDateString('ro-RO')}` : ''}.
                </p>
              </div>
            )}

            {registrationStatus === 'closed' && activeSesiune && activeSesiune.dataSfarsitInscrieri && (
              <div className="bg-rose-950/40 border border-rose-900/30 p-4 rounded-2xl text-center space-y-1.5 max-w-lg mx-auto">
                <span className="text-xs font-extrabold text-rose-400 block uppercase tracking-wider">Perioadă de înscrieri încheiată</span>
                <p className="text-xs text-slate-300">
                  Perioada de înscrieri online pentru sesiunea <strong>{activeSesiune.nume}</strong> s-a încheiat pe data de <strong>{new Date(activeSesiune.dataSfarsitInscrieri).toLocaleDateString('ro-RO')}</strong>.
                </p>
              </div>
            )}

            {registrationStatus !== 'not_started' && registrationStatus !== 'closed' && activeSesiune && activeSesiune.dataSfarsitInscrieri && (
              <div className="bg-emerald-950/30 border border-emerald-900/30 p-3 rounded-2xl text-center max-w-lg mx-auto">
                <p className="text-xs text-slate-300">
                  Înscrierile pentru sesiunea activă sunt deschise până la data de <strong>{new Date(activeSesiune.dataSfarsitInscrieri).toLocaleDateString('ro-RO')}</strong>.
                </p>
              </div>
            )}

            {registrationStatus !== 'not_started' && registrationStatus !== 'closed' ? (
              <form onSubmit={handleInregistrare} className="space-y-6 pt-4">
              {/* Section 1: Date Identificare */}
              <div className="border-l-2 border-blue-500 pl-3">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">1. Date Personale și de Identificare</h3>
                <p className="text-[11px] text-slate-400">Informații din actul de identitate (Certificat de Naștere / CI)</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Nume și Prenume Complet (ca în acte)
                  </label>
                  <input
                    type="text"
                    required
                    value={nume}
                    onChange={(e) => setNume(e.target.value)}
                    placeholder="Ex: POPESCU G. ALEXANDRU"
                    className="w-full bg-[#05070a] border border-white/15 p-3.5 rounded-xl text-sm text-white placeholder-slate-600 focus:border-blue-500 outline-none transition uppercase"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                    <span>Cod Numeric Personal (CNP)</span>
                    {cnpInfo && (
                      <span className="text-[10px] text-emerald-400 font-semibold uppercase flex items-center gap-1">
                        ✓ Format Valid
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={13}
                    value={cnp}
                    onChange={(e) => setCnp(e.target.value.replace(/\D/g, ''))}
                    placeholder="Ex: 5081123224411"
                    className={`w-full bg-[#05070a] border p-3.5 rounded-xl text-sm font-mono text-white placeholder-slate-600 focus:outline-none transition ${
                      cnpError ? 'border-red-500 focus:border-red-500' : cnpInfo ? 'border-emerald-500/50 focus:border-emerald-500' : 'border-white/15 focus:border-blue-500'
                    }`}
                  />
                  {cnpError && (
                    <p className="text-[10px] text-red-400 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> {cnpError}
                    </p>
                  )}
                </div>
              </div>

              {/* CNP live extraction card */}
              {cnpInfo && (
                <div className="bg-emerald-950/20 border border-emerald-500/20 rounded-xl p-4 flex flex-wrap gap-4 items-center justify-between text-xs animate-in fade-in slide-in-from-top-1">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 font-bold">
                      {cnpInfo.gen}
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-500 uppercase">Informații extrase automat</p>
                      <p className="text-slate-300">
                        Sex: <strong className="text-white">{cnpInfo.gen === 'M' ? 'Masculin' : 'Feminin'}</strong> | 
                        Data Nașterii: <strong className="text-white">{new Date(cnpInfo.dataNasterii || '').toLocaleDateString('ro-RO')}</strong> | 
                        Vârstă: <strong className="text-white">{cnpInfo.varsta} ani</strong>
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded font-mono">
                    Conform cu HG 2026
                  </span>
                </div>
              )}

              {/* Section 2: Detalii Școlare & Limba */}
              <div className="border-l-2 border-indigo-500 pl-3 pt-2">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">2. Opțiuni Școlare și de Examen</h3>
                <p className="text-[11px] text-slate-400">Unitatea de proveniență și limba oficială de susținere a probelor</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Unitatea de Învățământ (Școala)
                  </label>
                  <input
                    type="text"
                    required
                    value={scoala}
                    onChange={(e) => setScoala(e.target.value)}
                    placeholder="Ex: Liceul Teoretic 'Dimitrie Cantemir' Iași"
                    className="w-full bg-[#05070a] border border-white/15 p-3.5 rounded-xl text-sm text-white placeholder-slate-600 focus:border-blue-500 outline-none transition"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Limba de predare / Limba de examen
                  </label>
                  <div className="relative">
                    <select
                      value={limbaExamen}
                      onChange={(e) => setLimbaExamen(e.target.value as any)}
                      className="w-full bg-[#05070a] border border-white/15 p-3.5 rounded-xl text-sm text-white focus:border-blue-500 outline-none transition appearance-none cursor-pointer"
                    >
                      <option value="Română">Română (Implicit)</option>
                      <option value="Maghiară">Maghiară (Minorități)</option>
                      <option value="Germană">Germană (Minorități)</option>
                    </select>
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                      <Globe className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Date Contact */}
              <div className="border-l-2 border-purple-500 pl-3 pt-2">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">3. Date de Contact Extinse</h3>
                <p className="text-[11px] text-slate-400">Pentru trimiterea notificărilor de repartizare și publicare a rezultatelor</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Număr Telefon (Candidat / Părinte)
                  </label>
                  <div className="relative">
                    <input
                      type="tel"
                      value={telefon}
                      onChange={(e) => setTelefon(e.target.value)}
                      placeholder="Ex: 0740123456"
                      className="w-full bg-[#05070a] border border-white/15 pl-11 pr-4 py-3.5 rounded-xl text-sm text-white placeholder-slate-600 focus:border-blue-500 outline-none transition font-mono"
                    />
                    <Phone className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Adresă E-mail
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Ex: candidat@exemplu.ro"
                      className="w-full bg-[#05070a] border border-white/15 pl-11 pr-4 py-3.5 rounded-xl text-sm text-white placeholder-slate-600 focus:border-blue-500 outline-none transition"
                    />
                    <Mail className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Adresă Domiciliu Completă
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={adresa}
                    onChange={(e) => setAdresa(e.target.value)}
                    placeholder="Ex: Str. Sărărie nr. 45, bl. A3, sc. B, ap. 12, Iași, Jud. Iași"
                    className="w-full bg-[#05070a] border border-white/15 pl-11 pr-4 py-3.5 rounded-xl text-sm text-white placeholder-slate-600 focus:border-blue-500 outline-none transition"
                  />
                  <MapPin className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {/* Section 4: Cerinte Speciale (CES) */}
              <div className="border-l-2 border-amber-500 pl-3 pt-2">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">4. Cerințe Speciale și Accesibilitate (CES)</h3>
                <p className="text-[11px] text-slate-400">Pentru candidații care necesită adaptarea condițiilor de examen conform legii</p>
              </div>

              <div className="bg-[#181109]/60 border border-amber-500/10 p-5 rounded-2xl space-y-4">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="ces-checkbox"
                    checked={ces}
                    onChange={(e) => setCes(e.target.checked)}
                    className="mt-1 accent-amber-500 rounded cursor-pointer h-4.5 w-4.5 shrink-0"
                  />
                  <div className="space-y-1 cursor-pointer select-none">
                    <label htmlFor="ces-checkbox" className="text-xs font-bold text-amber-400 block">
                      Solicit adaptarea condițiilor de examen (Candidat cu CES / Dizabilități)
                    </label>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Bifați dacă dețineți un certificat de orientare școlară pentru cerințe educaționale speciale sau alte dizabilități aprobate ce necesită prelungirea timpului de lucru (+1 oră) sau sală adaptată.
                    </p>
                  </div>
                </div>

                {ces && (
                  <div className="space-y-2 pt-1 animate-in fade-in duration-200">
                    <label className="block text-[10px] font-bold text-amber-300 uppercase tracking-wider">
                      Detalii specifice adaptare procedurală solicitată:
                    </label>
                    <textarea
                      value={cesDetalii}
                      onChange={(e) => setCesDetalii(e.target.value)}
                      placeholder="Ex: Solicit prelungirea timpului de lucru cu 1 oră conform metodologiei și susținerea probelor într-o sală dedicată cu traducere..."
                      rows={2}
                      className="w-full bg-[#05070a] border border-amber-500/25 p-3 rounded-xl text-xs text-white placeholder-amber-900/45 focus:border-amber-500 outline-none transition"
                    />
                  </div>
                )}
              </div>

              <div className="bg-slate-900/40 border border-white/5 p-4 rounded-xl flex items-start gap-3">
                <input
                  type="checkbox"
                  id="agree-terms"
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                  className="mt-1 accent-blue-500 rounded cursor-pointer h-4 w-4 shrink-0"
                  required
                />
                <label htmlFor="agree-terms" className="text-xs text-slate-400 leading-relaxed cursor-pointer select-none">
                  Sunt de acord ca datele mele personale, inclusiv date administrative și de contact, să fie stocate securizat în rețeaua criptată <span className="text-blue-400 font-semibold">NovaGrade</span>, prelucrate în mod automatizat și anonimizate pentru procesul de corectare.
                </label>
              </div>

              <button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 rounded-xl text-xs uppercase tracking-widest transition shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" /> Transmite Fișa Completă de Înscriere
              </button>
            </form>
            ) : null}
          </div>
        ) : (
          <div className="w-full max-w-xl bg-[#101623]/80 border border-emerald-900/40 rounded-3xl p-8 text-center space-y-6 shadow-2xl backdrop-blur-md animate-in fade-in zoom-in duration-300">
            <div className="w-16 h-16 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full flex items-center justify-center text-3xl mx-auto shadow-[0_0_20px_rgba(16,185,129,0.2)]">
              <ShieldCheck className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-black text-white uppercase tracking-wider">Înregistrare Finalizată!</h2>
              <p className="text-xs text-emerald-400 font-semibold">Datele au fost salvate și securizate în registrul central.</p>
            </div>

            <div className="bg-[#05070a] border border-white/10 rounded-2xl p-5 text-left space-y-3.5 max-w-md mx-auto relative">
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block tracking-wider">Candidat Înregistrat</span>
                <p className="text-sm font-bold text-white">{registeredCand.nume}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block tracking-wider">Centru de Proveniență</span>
                <p className="text-xs text-slate-300">{registeredCand.scoala}</p>
              </div>
              <div className="pt-2 border-t border-white/5 flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider block">Cod Anonim Unic</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-lg font-black font-mono text-blue-400 bg-blue-950/40 px-3 py-1 rounded-xl border border-blue-900/40 shadow-inner">
                    {registeredCand.codAnonim}
                  </div>
                  <button
                    onClick={copyToClipboard}
                    className="bg-blue-950/40 hover:bg-blue-700 border border-blue-900/40 text-blue-300 hover:text-white p-2 rounded-xl transition cursor-pointer"
                    title="Copiază codul anonim"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Clipboard className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              onClick={() => setRegisteredCand(null)}
              className="text-xs font-bold text-slate-400 hover:text-white transition underline cursor-pointer"
            >
              Înapoi la formular
            </button>
          </div>
        )}
      </main>

      <footer className="bg-[#05070a]/60 border-t border-white/10 py-4 text-center text-[11px] text-slate-500">
        &copy; 2026 NovaGrade Central Database. Sistem Automatizat de Distribuit Date Demo.
      </footer>

      {/* Elegant Custom Dialog Modal */}
      {modalType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl shadow-blue-500/5 overflow-hidden relative">
            {/* Top decorative glow */}
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-blue-500 to-indigo-600"></div>
            
            <h3 className="text-base font-bold text-slate-100 mb-3 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>
              {modalType === 'prompt' ? 'Solicitare Parolă' : 'Notificare'}
            </h3>
            
            <p className="text-sm text-slate-300 mb-5 leading-relaxed whitespace-pre-line">
              {modalMessage}
            </p>

            {modalType === 'prompt' && (
              <input
                type="password"
                value={modalInput}
                onChange={(e) => setModalInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    modalOnConfirm?.callback(modalInput);
                    setModalType(null);
                  }
                }}
                placeholder="Parolă administrator..."
                className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-sm px-4 py-3 rounded-xl focus:outline-none focus:border-blue-500 transition mb-6 font-mono"
                autoFocus
              />
            )}

            <div className="flex items-center justify-end gap-3">
              {modalType === 'prompt' && (
                <button
                  onClick={() => setModalType(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  Anulează
                </button>
              )}
              <button
                onClick={() => {
                  if (modalType === 'prompt') {
                    modalOnConfirm?.callback(modalInput);
                  }
                  setModalType(null);
                }}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl transition shadow-lg shadow-blue-600/20 cursor-pointer"
              >
                {modalType === 'prompt' ? 'Confirmă' : 'Înțeleg'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
