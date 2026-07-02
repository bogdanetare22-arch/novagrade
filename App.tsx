import React, { useState, useEffect, useRef, useMemo } from 'react';
import { dbService, syncService, hashPassword, safeLocalStorage, safeSessionStorage } from './db';
import { Candidat, Sala, Profesor, Contestatie, AuditLogEntry, Notification, ItemiDisciplina, DoubleBlindRole, Sesiune } from './types';
import { computeUnifiedGrade, generateMockCNP } from './utils';

// Component Imports
import Dashboard from './components/Dashboard';
import Structura from './components/Structura';
import Profesori from './components/Profesori';
import Candidati from './components/Candidati';
import ImportCsv from './components/ImportCsv';
import Distributie from './components/Distributie';
import Evaluare from './components/Evaluare';
import Arhiva from './components/Arhiva';
import Exporturi from './components/Exporturi';
import Contestatii from './components/Contestatii';
import DoubleBlind from './components/DoubleBlind';
import BorderouItemi from './components/BorderouItemi';
import Dezvaluire from './components/Dezvaluire';
import Timer from './components/Timer';
import Grafice from './components/Grafice';
import RaportScoli from './components/RaportScoli';
import AuditLog from './components/AuditLog';
import Sesiuni from './components/Sesiuni';
import ProcesVerbal from './components/ProcesVerbal';
import EvaluareNationala from './components/EvaluareNationala';

// Portal Imports
import SupraveghetorPortal from './components/SupraveghetorPortal';
import EvaluatorPortal from './components/EvaluatorPortal';
import InscrierePortal from './components/InscrierePortal';
import CandidatPortal from './components/CandidatPortal';
import InspectoratPortal from './components/InspectoratPortal';

// Icon Imports
import {
  ShieldAlert, LayoutDashboard, Building, Network, User, Shield, IdCard, Cpu,
  ListCheck, FolderClosed, FileSpreadsheet, Scale, Eye, EyeOff, Clock, Layers,
  Upload, BarChart3, School, Scroll, Key, Bell, Moon, Sun, Power, Database, X, AlertTriangle, FileImage, Trash2, Download, Users, UserPlus, Award, RefreshCw, FileText, GraduationCap, Landmark
} from 'lucide-react';

export default function App() {
  // Path routing
  const [currentPath, setCurrentPath] = useState(window.location.pathname);

  useEffect(() => {
    const handleLocationChange = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handleLocationChange);
    // Listen for custom navigation changes
    const handleNav = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('nav_change', handleNav);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('nav_change', handleNav);
    };
  }, []);

  // Authentication & Session
  const [isAuthenticated, setIsRunningAuth] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [authError, setAuthError] = useState(false);
  
  // Theme
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  // Navigation
  const [activeTab, setActiveTab] = useState('dashboard');

  // Global Core State
  const [candidati, setCandidati] = useState<Candidat[]>([]);
  const [sali, setSali] = useState<Sala[]>([]);
  const [discipline, setDiscipline] = useState<string[]>([]);
  const [profesori, setProfesori] = useState<Profesor[]>([]);
  const [contestatii, setContestatii] = useState<Contestatie[]>([]);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [dezvaluireActiva, setDezvaluireActiva] = useState(false);
  const [doubleBlindRoles, setDoubleBlindRoles] = useState<Record<string, DoubleBlindRole>>({});
  const [disciplineItems, setDisciplineItems] = useState<Record<string, ItemiDisciplina[]>>({});
  
  // Sessions States
  const [sesiuni, setSesiuni] = useState<Sesiune[]>([]);
  const [activeSesiune, setActiveSesiune] = useState<Sesiune | null>(null);

  // UI States & Indicators
  const [dbReady, setDbReady] = useState(false);
  const [storageUsage, setStorageUsage] = useState({ usage: 0, quota: 0, percentage: 0 });
  const [showNotifications, setShowNotifications] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [sessionTimeLeft, setSessionTimeLeft] = useState(1200); // 20 minutes countdown
  const [showSessionWarning, setShowSessionWarning] = useState(false);
  const [lastTabSyncTime, setLastTabSyncTime] = useState<string | null>(() => {
    return safeLocalStorage.getItem('novagrade_last_tab_sync_time') || null;
  });
  const [isSyncing, setIsSyncing] = useState(false);

  // Document Modal state
  const [docModal, setDocModal] = useState<{ isOpen: boolean; id: string; examName: string; name: string } | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
  } | null>(null);

  // Admin Change Password Form
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Refs for tracking activity
  const lastActivityRef = useRef<number>(Date.now());
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. Initialize DB and Load state
  const loadStateFromDB = async () => {
    await syncAllData();
  };

  const syncAllData = async () => {
    try {
      // First, get sessions
      let dbSesiuni = await dbService.getAll<Sesiune>('sesiuni');
      if (dbSesiuni.length === 0) {
        const defaultSession: Sesiune = {
          id: 'sesiune_default',
          nume: 'Sesiune Principală',
          status: 'activa',
          dataCreare: new Date().toISOString()
        };
        await dbService.put('sesiuni', defaultSession);
        await dbService.setSetting('active_sesiune', defaultSession);
        dbSesiuni = [defaultSession];
      }

      // Validare automată a statusului sesiunilor pe baza perioadei de valabilitate
      const getLocalDateString = () => {
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      const today = getLocalDateString();
      let sessionsUpdated = false;

      const validatedSesiuni = await Promise.all(dbSesiuni.map(async (ses) => {
        let statusChanged = false;
        let newStatus = ses.status;

        // Dacă data de sfârșit este definită și am depășit-o, arhivăm automat
        if (ses.dataSfarsit && today > ses.dataSfarsit && ses.status !== 'arhivata') {
          newStatus = 'arhivata';
          statusChanged = true;
          await dbService.logAudit('SESIUNE', 'Sistem', `Sesiunea '${ses.nume}' a fost arhivată automat (valabilitate depășită: ${ses.dataSfarsit}).`);
          
          const newNotification = {
            id: Date.now() + Math.floor(Math.random() * 1000),
            type: 'warning' as const,
            message: `Sesiunea '${ses.nume}' a fost arhivată automat (valabilitate depășită: ${ses.dataSfarsit}).`,
            ts: new Date().toISOString(),
            read: false
          };
          await dbService.put('notifications', newNotification);
        }

        // Dacă data de început este definită și suntem înainte de ea, arhivăm automat sau o ținem inactivă (arhivată)
        if (ses.dataInceput && today < ses.dataInceput && ses.status !== 'arhivata') {
          newStatus = 'arhivata';
          statusChanged = true;
          await dbService.logAudit('SESIUNE', 'Sistem', `Sesiunea '${ses.nume}' a fost arhivată automat deoarece nu a început încă perioada de valabilitate (începe pe: ${ses.dataInceput}).`);
          
          const newNotification = {
            id: Date.now() + Math.floor(Math.random() * 1000),
            type: 'info' as const,
            message: `Sesiunea '${ses.nume}' nu a început încă (începe pe: ${ses.dataInceput}) și a fost arhivată automat.`,
            ts: new Date().toISOString(),
            read: false
          };
          await dbService.put('notifications', newNotification);
        }

        if (statusChanged) {
          sessionsUpdated = true;
          const updatedSes = { ...ses, status: newStatus };
          await dbService.put('sesiuni', updatedSes);
          return updatedSes;
        }

        return ses;
      }));

      if (sessionsUpdated) {
        dbSesiuni = validatedSesiuni;
      }

      let activeSes = await dbService.getSetting<Sesiune | null>('active_sesiune', null);
      if (!activeSes || !dbSesiuni.some(s => s.id === activeSes?.id)) {
        activeSes = dbSesiuni.find(s => s.status === 'activa') || dbSesiuni[0];
        await dbService.setSetting('active_sesiune', activeSes);
      } else {
        // Asigură actualizarea statusului pentru sesiunea activă
        const matchingUpdated = dbSesiuni.find(s => s.id === activeSes?.id);
        if (matchingUpdated && (matchingUpdated.status !== activeSes.status || matchingUpdated.dataInceput !== activeSes.dataInceput || matchingUpdated.dataSfarsit !== activeSes.dataSfarsit)) {
          activeSes = matchingUpdated;
          await dbService.setSetting('active_sesiune', activeSes);
        }
      }

      const c = await dbService.getAll<Candidat>('candidati');
      const s = await dbService.getAll<Sala>('sali');
      const d = await dbService.getAll<{ nume: string }>('discipline');
      const p = await dbService.getAll<Profesor>('profesori');
      const ct = await dbService.getAll<Contestatie>('contestatii');
      const au = await dbService.getAll<AuditLogEntry>('audit');
      const nt = await dbService.getAll<Notification>('notifications');

      const activeDezvaluire = await dbService.getSetting<boolean>('dezvaluire_activa', false);
      const roles = await dbService.getSetting<Record<string, DoubleBlindRole>>('double_blind_roles', {});
      const items = await dbService.getSetting<Record<string, ItemiDisciplina[]>>('discipline_items', {});

      // Apply Filter by Session ID - treat untagged items as default session for backward compatibility
      const filteredCandidati = c.filter(item => !item.sesiuneId || item.sesiuneId === activeSes?.id);
      const filteredSali = s.filter(item => !item.sesiuneId || item.sesiuneId === activeSes?.id);
      const filteredProfesori = p.filter(item => !item.sesiuneId || item.sesiuneId === activeSes?.id);
      const filteredContestatii = ct.filter(item => !item.sesiuneId || item.sesiuneId === activeSes?.id);
      const filteredAuditLog = au.filter(item => !item.sesiuneId || item.sesiuneId === activeSes?.id);

      setSesiuni(dbSesiuni);
      setActiveSesiune(activeSes);

      setCandidati(filteredCandidati);
      setSali(filteredSali);
      setDiscipline(d.map(item => item.nume));
      setProfesori(filteredProfesori);
      setContestatii(filteredContestatii);
      setAuditLog(filteredAuditLog.sort((x, y) => new Date(y.ts).getTime() - new Date(x.ts).getTime()));
      setNotifications(nt.sort((x, y) => new Date(y.ts).getTime() - new Date(x.ts).getTime()));
      setDezvaluireActiva(activeDezvaluire);
      setDoubleBlindRoles(roles);
      setDisciplineItems(items);

      const usage = await dbService.getStorageUsage();
      setStorageUsage(usage);
    } catch (err) {
      console.error('Sync failed:', err);
    }
  };

  useEffect(() => {
    const initApp = async () => {
      try {
        await dbService.init();
        setDbReady(true);
        await syncAllData();

        // Check for late night access alert
        const hour = new Date().getHours();
        if (hour < 7 || hour >= 21) {
          await addNotification('Acces detectat în afara orelor normale de lucru comisie (07:00 – 21:00).', 'warning');
        }

        // Restore auth state if already logged in this tab session
        if (safeSessionStorage.getItem('novagrade_admin_auth') === 'active') {
          setIsRunningAuth(true);
        }
      } catch (e) {
        console.error('IndexedDB initialization failed:', e);
      }
    };
    initApp();

    // Theme initialization
    const savedTheme = safeLocalStorage.getItem('novagrade_theme') || 'dark';
    setTheme(savedTheme as 'dark' | 'light');
    if (savedTheme === 'light') {
      document.body.classList.add('light-mode');
    } else {
      document.body.classList.remove('light-mode');
    }

    // Sync listener across tabs
    const unsubChange = syncService.on('data_change', () => {
      syncAllData();
    });

    const unsubLogin = syncService.on('admin_login', () => {
      safeSessionStorage.setItem('novagrade_admin_auth', 'active');
      setIsRunningAuth(true);
    });

    const unsubLogout = syncService.on('admin_logout', () => {
      safeSessionStorage.removeItem('novagrade_admin_auth');
      setIsRunningAuth(false);
    });

    let syncTimer: any = null;

    const triggerSyncState = () => {
      setIsSyncing(true);
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        setIsSyncing(false);
      }, 1800);
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'novagrade_last_tab_sync_time') {
        if (e.newValue) {
          setLastTabSyncTime(e.newValue);
          triggerSyncState();
        }
      }
    };

    const handleSyncReceived = (e: Event) => {
      const customEvent = e as CustomEvent;
      const time = customEvent.detail?.time || new Date().toLocaleTimeString('ro-RO');
      setLastTabSyncTime(time);
      triggerSyncState();
    };

    const handleSyncSent = (e: Event) => {
      const customEvent = e as CustomEvent;
      const time = customEvent.detail?.time || new Date().toLocaleTimeString('ro-RO');
      setLastTabSyncTime(time);
      triggerSyncState();
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('novagrade_sync_received', handleSyncReceived);
    window.addEventListener('novagrade_sync_sent', handleSyncSent);

    // Inactivity listener setup
    const handleActivity = () => {
      lastActivityRef.current = Date.now();
      setShowSessionWarning(false);
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach(ev => document.addEventListener(ev, handleActivity, { passive: true }));

    // Session activity timer
    const interval = setInterval(() => {
      if (safeSessionStorage.getItem('novagrade_admin_auth') === 'active') {
        const inactiveTime = Date.now() - lastActivityRef.current;
        const totalTimeout = 20 * 60 * 1000; // 20 min
        const warningTime = 15 * 60 * 1000; // warning at 15 min

        if (inactiveTime >= totalTimeout) {
          performLogout();
        } else if (inactiveTime >= warningTime) {
          setShowSessionWarning(true);
          const remainingSecs = Math.max(0, Math.floor((totalTimeout - inactiveTime) / 1000));
          setSessionTimeLeft(remainingSecs);
        } else {
          setShowSessionWarning(false);
        }
      }
    }, 1000);

    return () => {
      unsubChange();
      unsubLogin();
      unsubLogout();
      events.forEach(ev => document.removeEventListener(ev, handleActivity));
      clearInterval(interval);
      if (syncTimer) clearTimeout(syncTimer);
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('novagrade_sync_received', handleSyncReceived);
      window.removeEventListener('novagrade_sync_sent', handleSyncSent);
    };
  }, []);

  const addNotification = async (message: string, type: Notification['type'] = 'info') => {
    const entry: Notification = {
      id: Date.now(),
      type,
      message,
      ts: new Date().toISOString(),
      read: false
    };
    await dbService.put('notifications', entry);
    syncService.broadcast('data_change', 'notifications');
    await syncAllData();
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const isValid = await dbService.verifyAdminPassword(adminPasswordInput);
    if (isValid) {
      safeSessionStorage.setItem('novagrade_admin_auth', 'active');
      setIsRunningAuth(true);
      setAuthError(false);
      setAdminPasswordInput('');
      await dbService.logAudit('LOGIN', 'Admin', 'Autentificare administrator reușită');
      syncService.broadcast('admin_login', {});
    } else {
      setAuthError(true);
      await dbService.logAudit('LOGIN', 'Admin', 'Tentativă de autentificare eșuată');
    }
  };

  const performLogout = async () => {
    await dbService.logAudit('LOGIN', 'Admin', 'Ieșire administrator din sesiune');
    safeSessionStorage.removeItem('novagrade_admin_auth');
    setIsRunningAuth(false);
    syncService.broadcast('admin_logout', {});
  };

  const handleLogout = async () => {
    setConfirmDialog({
      isOpen: true,
      title: 'Deconectare Sesiune Administrare',
      message: 'Sigur doriți să părăsiți sesiunea de administrare?\n\nDeconectarea va opri monitorizarea în timp real a examenului în acest browser. Asigurați-vă că procesul de evaluare nu necesită supraveghere activă în acest moment.',
      confirmText: 'Da, Deconectează-mă',
      cancelText: 'Rămâi Conectat',
      onConfirm: async () => {
        await performLogout();
      }
    });
  };

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    safeLocalStorage.setItem('novagrade_theme', next);
    if (next === 'light') {
      document.body.classList.add('light-mode');
    } else {
      document.body.classList.remove('light-mode');
    }
  };

  // State modification actions with automatic db write-back, logging, and tab-syncing
  const createSesiune = async (
    nume: string,
    dataInceput?: string,
    dataSfarsit?: string,
    dataInceputInscrieri?: string,
    dataSfarsitInscrieri?: string
  ) => {
    const id = 'ses_' + Date.now();
    const nouaSesiune: Sesiune = {
      id,
      nume: nume.trim(),
      status: 'activa',
      dataCreare: new Date().toISOString(),
      dataInceput: dataInceput || undefined,
      dataSfarsit: dataSfarsit || undefined,
      dataInceputInscrieri: dataInceputInscrieri || undefined,
      dataSfarsitInscrieri: dataSfarsitInscrieri || undefined
    };
    await dbService.put('sesiuni', nouaSesiune);
    await dbService.setSetting('active_sesiune', nouaSesiune);
    await dbService.logAudit('SESIUNE', 'Admin', `S-a creat o nouă sesiune de examen: ${nume.trim()}` + 
      (dataInceput ? `, valabilitate din ${dataInceput}` : '') + (dataSfarsit ? ` până la ${dataSfarsit}` : '') +
      (dataInceputInscrieri ? `, înscrieri din ${dataInceputInscrieri}` : '') + (dataSfarsitInscrieri ? ` până la ${dataSfarsitInscrieri}` : ''));
    syncService.broadcast('data_change', 'sesiuni');
    await syncAllData();
  };

  const updateSesiuneDates = async (
    id: string,
    dataInceput?: string,
    dataSfarsit?: string,
    dataInceputInscrieri?: string,
    dataSfarsitInscrieri?: string
  ) => {
    const dbSes = await dbService.getAll<Sesiune>('sesiuni');
    const matched = dbSes.find(s => s.id === id);
    if (matched) {
      matched.dataInceput = dataInceput || undefined;
      matched.dataSfarsit = dataSfarsit || undefined;
      matched.dataInceputInscrieri = dataInceputInscrieri || undefined;
      matched.dataSfarsitInscrieri = dataSfarsitInscrieri || undefined;
      await dbService.put('sesiuni', matched);

      // Actualizează setările sesiunii active dacă aceasta este sesiunea modificată
      const activeSes = await dbService.getSetting<Sesiune | null>('active_sesiune', null);
      if (activeSes && activeSes.id === id) {
        await dbService.setSetting('active_sesiune', matched);
      }

      await dbService.logAudit('SESIUNE', 'Admin', `S-au actualizat datele pentru sesiunea '${matched.nume}'` + 
        (dataInceput ? `, valabilitate din ${dataInceput}` : '') + (dataSfarsit ? ` până la ${dataSfarsit}` : '') +
        (dataInceputInscrieri ? `, înscrieri din ${dataInceputInscrieri}` : '') + (dataSfarsitInscrieri ? ` până la ${dataSfarsitInscrieri}` : ''));
      syncService.broadcast('data_change', 'sesiuni');
      await syncAllData();
    }
  };

  const changeSesiune = async (id: string) => {
    const dbSes = await dbService.getAll<Sesiune>('sesiuni');
    const matched = dbSes.find(s => s.id === id);
    if (matched) {
      await dbService.setSetting('active_sesiune', matched);
      await dbService.logAudit('SESIUNE', 'Admin', `S-a comutat pe sesiunea de examen: ${matched.nume}`);
      syncService.broadcast('data_change', 'sesiuni');
      await syncAllData();
    }
  };

  const archiveSesiune = async (id: string) => {
    const dbSes = await dbService.getAll<Sesiune>('sesiuni');
    const matched = dbSes.find(s => s.id === id);
    if (matched) {
      matched.status = 'arhivata';
      await dbService.put('sesiuni', matched);
      
      // Update the active session setting too if it is the one being archived
      const activeSes = await dbService.getSetting<Sesiune | null>('active_sesiune', null);
      if (activeSes && activeSes.id === id) {
        await dbService.setSetting('active_sesiune', matched);
      }
      
      await dbService.logAudit('SESIUNE', 'Admin', `S-a arhivat sesiunea de examen: ${matched.nume}`);
      syncService.broadcast('data_change', 'sesiuni');
      await syncAllData();
    }
  };

  const deleteSesiune = async (id: string) => {
    const dbSes = await dbService.getAll<Sesiune>('sesiuni');
    const matched = dbSes.find(s => s.id === id);
    if (matched) {
      await dbService.delete('sesiuni', id);
      
      const activeSes = await dbService.getSetting<Sesiune | null>('active_sesiune', null);
      if (activeSes && activeSes.id === id) {
        const remainingSes = dbSes.filter(s => s.id !== id);
        if (remainingSes.length > 0) {
          await dbService.setSetting('active_sesiune', remainingSes[0]);
        } else {
          await dbService.setSetting('active_sesiune', null);
        }
      }
      
      await dbService.logAudit('SESIUNE', 'Admin', `S-a șters sesiunea de examen: ${matched.nume}`);
      syncService.broadcast('data_change', 'sesiuni');
      await syncAllData();
    }
  };

  const addSala = async (nume: string, capacitate: number) => {
    if (sali.some(s => s.nume.toLowerCase() === nume.toLowerCase())) {
      alert('Sala există deja în comisie!');
      return;
    }
    const id = Date.now() + Math.floor(Math.random() * 100);
    const newSala: Sala = { id, nume, capacitate, sesiuneId: activeSesiune?.id };
    await dbService.put('sali', newSala);
    await dbService.logAudit('SISTEM', 'Admin', `Sală de examen adăugată: ${nume} (${capacitate} locuri)`);
    syncService.broadcast('data_change', 'sali');
    await syncAllData();
  };

  const deleteSala = async (nume: string) => {
    const matched = sali.find(s => s.nume === nume);
    if (matched) {
      // Find candidate in this room
      const affected = candidati.filter(c => c.sala === nume);
      for (let c of affected) {
        c.sala = 'Nerepartizat';
        await dbService.put('candidati', c);
      }
      // Wait, delete requires index or key. In our store, we have keyPath: 'id'. We need to delete by that.
      const id = matched.id; // wait, let's delete room by name if ID doesn't exist, or we used ID?
      // Since 'sali' store is auto-incremented, we can delete by the room item matching name
      const allSali = await dbService.getAll<Sala & { id: number }>('sali');
      const itemToDelete = allSali.find(s => s.nume === nume);
      if (itemToDelete) {
        await dbService.delete('sali', itemToDelete.id);
      }
      await dbService.logAudit('SISTEM', 'Admin', `Sală de examen eliminată: ${nume}`);
      syncService.broadcast('data_change', 'sali');
      await syncAllData();
    }
  };

  const addDisciplina = async (nume: string) => {
    if (discipline.includes(nume)) {
      alert('Disciplina există deja în comisie!');
      return;
    }
    await dbService.put('discipline', { nume });
    await dbService.logAudit('SISTEM', 'Admin', `Disciplină de examen adăugată: ${nume}`);
    syncService.broadcast('data_change', 'discipline');
    await syncAllData();
  };

  const deleteDisciplina = async (nume: string) => {
    await dbService.delete('discipline', nume);
    // Remove grades and works for this discipline
    for (let c of candidati) {
      if (c.note[nume] !== undefined || (c.lucrari && c.lucrari[nume])) {
        delete c.note[nume];
        if (c.lucrari) delete c.lucrari[nume];
        await dbService.put('candidati', c);
      }
    }
    await dbService.logAudit('SISTEM', 'Admin', `Disciplină de examen eliminată: ${nume}`);
    syncService.broadcast('data_change', 'discipline');
    await syncAllData();
  };

  const addProfesor = async (prof: Omit<Profesor, 'id'>) => {
    if (profesori.some(p => p.username === prof.username)) {
      alert('Username-ul există deja!');
      return;
    }
    const id = Date.now() + Math.floor(Math.random() * 100);
    const newProf = { ...prof, id, sesiuneId: activeSesiune?.id };
    await dbService.put('profesori', newProf);
    await dbService.logAudit('SISTEM', 'Admin', `Cont profesor creat: ${prof.nume} (${prof.tip} — ${prof.username})`);
    syncService.broadcast('data_change', 'profesori');
    await syncAllData();
  };

  const deleteProfesor = async (username: string, tip: 'evaluator' | 'supraveghetor' | 'inspector') => {
    const match = profesori.find(p => p.username === username && p.tip === tip);
    if (match) {
      await dbService.delete('profesori', match.id);
      await dbService.logAudit('SISTEM', 'Admin', `Cont ${tip} șters: ${match.nume} (${username})`);
      syncService.broadcast('data_change', 'profesori');
      await syncAllData();
    }
  };

  const resetProfesorPassword = async (username: string, tip: 'evaluator' | 'supraveghetor' | 'inspector', newPass: string) => {
    const match = profesori.find(p => p.username === username && p.tip === tip);
    if (match) {
      match.parolaHash = await hashPassword(newPass.trim());
      await dbService.put('profesori', match);
      await dbService.logAudit('SISTEM', 'Admin', `Parolă resetată pentru contul ${tip}: ${username}`);
      syncService.broadcast('data_change', 'profesori');
      await syncAllData();
    }
  };

  const generateUniqueCodAnonim = (currentList: Candidat[]): string => {
    const existing = new Set(currentList.map(c => c.codAnonim));
    let cod = '';
    let attempts = 0;
    const array = new Uint32Array(1);
    do {
      (window.crypto || (window as any).msCrypto).getRandomValues(array);
      const digits = 100000 + (array[0] % 900000);
      cod = `EVL-${digits}`;
      attempts++;
    } while (existing.has(cod) && attempts < 1000);
    return cod;
  };

  const addCandidat = async (nume: string, scoala: string) => {
    const codAnonim = generateUniqueCodAnonim(candidati);
    
    // Generate realistic birth parameters (14-16 years old in 2026, so born ~2010-2012)
    const birthYear = 2010 + Math.floor(Math.random() * 3);
    const birthMonth = 1 + Math.floor(Math.random() * 12);
    const birthDay = 1 + Math.floor(Math.random() * 28);
    const isMale = Math.random() > 0.5;
    const generatedCnp = generateMockCNP(isMale ? 'M' : 'F', birthYear, birthMonth, birthDay);
    
    const cleanNume = nume.trim();
    const parts = cleanNume.split(/\s+/);
    const lastName = parts[0] || 'Popescu';
    const firstName = parts[parts.length - 1] || 'Andrei';
    const cleanFirst = firstName.toLowerCase().replace(/ș/g, 's').replace(/ț/g, 't').replace(/ă/g, 'a').replace(/â/g, 'a').replace(/î/g, 'i');
    const cleanLast = lastName.toLowerCase().replace(/ș/g, 's').replace(/ț/g, 't').replace(/ă/g, 'a').replace(/â/g, 'a').replace(/î/g, 'i');

    const newCandidat: Candidat = {
      id: 'UID-' + Math.random().toString(36).substring(2, 11),
      codAnonim,
      nume: cleanNume,
      scoala: scoala.trim(),
      sala: 'Nerepartizat',
      prezenta: 'Prezent',
      note: {},
      noteBlind: {},
      noteItemi: {},
      lucrari: {},

      // High-realism fields
      cnp: generatedCnp,
      dataNasterii: `${birthYear}-${String(birthMonth).padStart(2, '0')}-${String(birthDay).padStart(2, '0')}`,
      gen: isMale ? 'M' : 'F',
      varsta: 2026 - birthYear,
      telefon: "07" + String(Math.floor(10000000 + Math.random() * 90000000)),
      email: `${cleanFirst}.${cleanLast}@scoala.ro`,
      adresa: "Str. Principală Nr. " + Math.floor(1 + Math.random() * 150) + ", Iași",
      limbaExamen: 'Română',
      ces: false,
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
      ],
      sesiuneId: activeSesiune?.id
    };
    await dbService.put('candidati', newCandidat);
    await dbService.logAudit('CANDIDAT', 'Admin', `Candidat înscris în registru: ${nume} (${codAnonim}) | Stare: Validat`);
    syncService.broadcast('data_change', 'candidati');
    await syncAllData();
  };

  const updateCandidat = async (updatedCand: Candidat) => {
    await dbService.put('candidati', updatedCand);
    await dbService.logAudit('CANDIDAT', 'Admin', `Candidat actualizat: ${updatedCand.codAnonim}`);
    syncService.broadcast('data_change', 'candidati');
    await syncAllData();
  };

  const deleteCandidat = async (id: string) => {
    const matched = candidati.find(c => c.id === id);
    if (matched) {
      setConfirmDialog({
        isOpen: true,
        title: 'Ștergere Candidat',
        message: `Sunteți sigur că doriți să ștergeți candidatul ${matched.nume}? Această acțiune este ireversibilă.`,
        confirmText: 'Șterge',
        cancelText: 'Anulează',
        onConfirm: async () => {
          await dbService.delete('candidati', id);
          await dbService.logAudit('CANDIDAT', 'Admin', `Candidat eliminat din comisie: ${matched.nume} (${matched.codAnonim})`);
          syncService.broadcast('data_change', 'candidati');
          await syncAllData();
        }
      });
    }
  };

  const deleteCandidatiMass = async (ids: string[]) => {
    if (ids.length === 0) return;
    await dbService.deleteBulk('candidati', ids);
    await dbService.logAudit('CANDIDAT', 'Admin', `Ștergere în masă: ${ids.length} candidați eliminați din registru`);
    syncService.broadcast('data_change', 'candidati');
    await syncAllData();
  };

  const importCandidatiCsv = async (importedList: { nume: string; scoala: string }[]) => {
    const currentList = [...candidati];
    const existingKeys = new Set(currentList.map(c => `${c.nume.toLowerCase().trim()}|${c.scoala.toLowerCase().trim()}`));
    const toInsert: Candidat[] = [];
    let added = 0;

    for (let item of importedList) {
      const trimmedName = item.nume.trim();
      const trimmedScoala = item.scoala.trim();
      const key = `${trimmedName.toLowerCase()}|${trimmedScoala.toLowerCase()}`;
      if (!existingKeys.has(key)) {
        const codAnonim = generateUniqueCodAnonim([...currentList, ...toInsert]);
        const newCand: Candidat = {
          id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : 'UID-' + Math.random().toString(36).substring(2, 11),
          codAnonim,
          nume: trimmedName,
          scoala: trimmedScoala,
          sala: 'Nerepartizat',
          prezenta: 'Prezent',
          note: {},
          noteBlind: {},
          noteItemi: {},
          lucrari: {},
          sesiuneId: activeSesiune?.id
        };
        toInsert.push(newCand);
        existingKeys.add(key);
        added++;
      }
    }

    if (toInsert.length > 0) {
      await dbService.putBulk('candidati', toInsert);
    }

    await dbService.logAudit('IMPORT', 'Admin', `Import candidați din CSV finalizat: ${added} elevi adăugați`);
    syncService.broadcast('data_change', 'candidati');
    await syncAllData();
  };

  // Seating Allocation
  const allocateSali = async (antiFraud: boolean) => {
    if (sali.length === 0) return;

    // Reset room seating
    const list = candidati.map(c => ({ 
      ...c, 
      sala: 'Nerepartizat',
      stareDosar: c.stareDosar === 'Repartizat' ? 'Validat' : (c.stareDosar || 'Validat')
    }));

    // Split candidates into CES and Regular
    const cesCands = list.filter(c => c.ces === true);
    const regularCands = list.filter(c => c.ces !== true);

    // Identify dedicated CES rooms
    let cesRooms = sali.filter(s => 
      /ces|special|cabinet|medical|accesibil/i.test(s.nume)
    );

    let regularRooms = sali.filter(s => 
      !/ces|special|cabinet|medical|accesibil/i.test(s.nume)
    );

    // If we have CES candidates but no explicit CES room, designate the last room as CES-only
    if (cesCands.length > 0 && cesRooms.length === 0) {
      if (sali.length > 1) {
        cesRooms = [sali[sali.length - 1]];
        regularRooms = sali.slice(0, -1);
      } else {
        // Only 1 room exists, so it must handle both.
        cesRooms = sali;
        regularRooms = sali;
      }
    }

    const currentTS = new Date().toISOString();

    // 1. Allocate CES candidates to CES rooms with REDUCED DENSITY (30% of normal capacity, min 2)
    let cesSalaIdx = 0;
    let cesSeatCount = 0;

    for (let c of cesCands) {
      if (cesRooms.length === 0) break;
      if (cesSalaIdx >= cesRooms.length) break;

      const currentSala = cesRooms[cesSalaIdx];
      // Densitate redusă (reduced density): 30% capacity
      const reducedCapacity = Math.max(2, Math.floor(currentSala.capacitate * 0.3));

      c.sala = currentSala.nume;
      c.stareDosar = 'Repartizat';
      if (!c.stareIstoric) c.stareIstoric = [];
      c.stareIstoric.push({
        stare: 'Repartizat',
        data: currentTS,
        actor: 'Sistem Repartizare Automat (Modul CES)',
        observatii: `Repartizat automat în sală specială: ${currentSala.nume}. Densitate redusă aplicată: max ${reducedCapacity} candidați în sală pentru măsuri adaptative active.`
      });

      cesSeatCount++;
      if (cesSeatCount >= reducedCapacity) {
        cesSalaIdx++;
        cesSeatCount = 0;
      }
    }

    // Sort regular candidates
    let sortedRegular = [...regularCands].sort((a, b) => a.nume.localeCompare(b.nume));

    if (antiFraud) {
      // Group by school and interleave to separate classmates
      const bySchool: Record<string, Candidat[]> = {};
      sortedRegular.forEach(c => {
        if (!bySchool[c.scoala]) bySchool[c.scoala] = [];
        bySchool[c.scoala].push(c);
      });
      const schools = Object.keys(bySchool).sort();
      const interleaved: Candidat[] = [];
      let added = true;

      while (added) {
        added = false;
        for (let sch of schools) {
          if (bySchool[sch].length > 0) {
            interleaved.push(bySchool[sch].shift()!);
            added = true;
          }
        }
      }
      sortedRegular = interleaved;
    }

    // 2. Allocate regular candidates to regular rooms
    let regSalaIdx = 0;
    let regSeatCount = 0;

    for (let c of sortedRegular) {
      if (regularRooms.length === 0) break;
      if (regSalaIdx >= regularRooms.length) break;

      const currentSala = regularRooms[regSalaIdx];
      c.sala = currentSala.nume;
      c.stareDosar = 'Repartizat';
      if (!c.stareIstoric) c.stareIstoric = [];
      c.stareIstoric.push({
        stare: 'Repartizat',
        data: currentTS,
        actor: 'Sistem Repartizare Automat',
        observatii: `Repartizat automat în sala ${currentSala.nume}. Alocare conform algoritmului anti-fraudă de ordonare alfabetică.`
      });

      regSeatCount++;
      if (regSeatCount >= currentSala.capacitate) {
        regSalaIdx++;
        regSeatCount = 0;
      }
    }

    // Save all to database
    const allProcessed = [...list.filter(c => c.sala === 'Nerepartizat'), ...cesCands, ...sortedRegular];
    
    // De-duplicate just in case
    const uniqueMap = new Map<string, Candidat>();
    for (let c of allProcessed) {
      uniqueMap.set(c.id, c);
    }

    await dbService.putBulk('candidati', Array.from(uniqueMap.values()));

    await dbService.logAudit('REPARTIZARE', 'Admin', `Repartizare automată executată. Candidați CES: ${cesCands.length} alocați în regim de securitate și densitate redusă. Anti-fraudă: ${antiFraud ? 'ACTIVĂ' : 'OPRITĂ'}.`);
    syncService.broadcast('data_change', 'candidati');
    await syncAllData();
  };

  // Centralized Marks & Attendance
  const updateCandidateNote = async (id: string, examName: string, value: string) => {
    const cand = candidati.find(c => c.id === id);
    if (cand) {
      const updatedNote = { ...cand.note };
      if (value.trim() === '') {
        delete updatedNote[examName];
      } else {
        const parsed = parseFloat(value);
        if (parsed >= 1 && parsed <= 10) {
          updatedNote[examName] = parsed;
        } else {
          return; // invalid grade
        }
      }
      const updatedCand = {
        ...cand,
        note: updatedNote
      };
      setCandidati(prev => prev.map(c => c.id === id ? updatedCand : c));
      await dbService.put('candidati', updatedCand);
      syncService.broadcast('data_change', 'candidati');
      await syncAllData();
    }
  };

  const updateCandidatePrezenta = async (id: string, prezenta: Candidat['prezenta']) => {
    const cand = candidati.find(c => c.id === id);
    if (cand) {
      const prev = cand.prezenta;
      const updatedCand = {
        ...cand,
        prezenta: prezenta,
        note: prezenta !== 'Prezent' ? {} : cand.note,
        noteBlind: prezenta !== 'Prezent' ? {} : cand.noteBlind,
        noteItemi: prezenta !== 'Prezent' ? {} : cand.noteItemi,
        lucrari: prezenta !== 'Prezent' ? {} : cand.lucrari
      };
      setCandidati(prev => prev.map(c => c.id === id ? updatedCand : c));
      await dbService.put('candidati', updatedCand);
      await dbService.logAudit('CANDIDAT', 'Admin', `Stare prezență ${cand.codAnonim}: ${prev} → ${prezenta}`);
      syncService.broadcast('data_change', 'candidati');
      await syncAllData();
    }
  };

  // Upload/Delete Lucrare Digitale
  const uploadLucrare = async (id: string, examName: string, base64: string) => {
    const cand = candidati.find(c => c.id === id);
    if (cand) {
      const updatedCand = {
        ...cand,
        lucrari: {
          ...(cand.lucrari || {}),
          [examName]: base64
        }
      };
      setCandidati(prev => prev.map(c => c.id === id ? updatedCand : c));
      await dbService.put('candidati', updatedCand);
      await dbService.logAudit('NOTARE', 'Supraveghetor', `Teză digitală scanată încărcată pentru: ${cand.codAnonim} la ${examName}`);
      syncService.broadcast('data_change', 'candidati');
      await syncAllData();
    }
  };

  const deleteLucrare = async (id: string, examName: string) => {
    const cand = candidati.find(c => c.id === id);
    if (cand && cand.lucrari) {
      const updatedLucrari = { ...cand.lucrari };
      delete updatedLucrari[examName];
      const updatedCand = {
        ...cand,
        lucrari: updatedLucrari
      };
      setCandidati(prev => prev.map(c => c.id === id ? updatedCand : c));
      await dbService.put('candidati', updatedCand);
      await dbService.logAudit('NOTARE', 'Supraveghetor', `Scanare lucrare ștearsă pentru: ${cand.codAnonim} la ${examName}`);
      syncService.broadcast('data_change', 'candidati');
      await syncAllData();
    }
  };

  // Appeals (Contestații)
  const addContestatie = async (candidatId: string, disciplina: string, motivatie: string, notaNoua: number | null) => {
    const cand = candidati.find(c => c.id === candidatId);
    if (!cand) return;
    const notaInitiala = cand.note[disciplina] !== undefined ? cand.note[disciplina] : null;

    const newContest: Contestatie = {
      id: 'CT-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
      candidatId,
      codAnonim: cand.codAnonim,
      numeCandidat: cand.nume,
      disciplina,
      notaInitiala,
      notaNoua,
      motivatie,
      status: notaNoua !== null ? 'in_review' : 'pending',
      data: new Date().toISOString(),
      sesiuneId: activeSesiune?.id
    };

    // Transition candidate state to Appeal filed
    cand.stareDosar = 'Contestație';
    if (!cand.stareIstoric) {
      cand.stareIstoric = [
        {
          stare: 'Validat',
          data: new Date(new Date().getTime() - 24*3600*1000).toISOString(),
          actor: 'Secretar Comisie',
          observatii: 'Dosar validat automat la import.'
        }
      ];
    }
    cand.stareIstoric.push({
      stare: 'Contestație',
      data: new Date().toISOString(),
      actor: 'Sistem Înregistrare Contestații',
      observatii: `Contestație depusă oficial la proba ${disciplina}. Nota contestată inițială: ${notaInitiala !== null ? notaInitiala.toFixed(2) : 'Nespecificată'}.`
    });

    await dbService.put('candidati', cand);
    await dbService.put('contestatii', newContest);
    await dbService.logAudit('CONTESTATIE', 'Admin', `Contestație înregistrată: ${cand.codAnonim} la ${disciplina}`);
    syncService.broadcast('data_change', 'contestatii');
    syncService.broadcast('data_change', 'candidati');
    await syncAllData();
  };

  const updateContestatieStatus = async (id: string, status: Contestatie['status']) => {
    const ct = contestatii.find(c => c.id === id);
    if (!ct) return;

    const prev = ct.status;
    ct.status = status;

    const cand = candidati.find(c => c.id === ct.candidatId);
    if (cand) {
      if (status === 'accepted' && ct.notaNoua !== null) {
        cand.note[ct.disciplina] = ct.notaNoua;
        await dbService.logAudit('NOTARE', 'Admin', `Nota candidatului ${cand.codAnonim} la ${ct.disciplina} a fost revizuită în urma contestației la ${ct.notaNoua}`);
      }

      if (status === 'accepted' || status === 'rejected') {
        cand.stareDosar = 'Stabilizat';
        if (!cand.stareIstoric) cand.stareIstoric = [];
        cand.stareIstoric.push({
          stare: 'Stabilizat',
          data: new Date().toISOString(),
          actor: 'Comisia Județeană de Contestații',
          observatii: status === 'accepted'
            ? `Contestație ADMISĂ. Nota revizuită pentru proba ${ct.disciplina}: ${ct.notaNoua !== null ? ct.notaNoua.toFixed(2) : 'Fără Notă'}. Dosar închis securizat.`
            : `Contestație RESPINSĂ. Se menține nota inițială la proba ${ct.disciplina}: ${ct.notaInitiala !== null ? ct.notaInitiala.toFixed(2) : 'Fără Notă'}. Dosar închis securizat.`
        });
      }

      await dbService.put('candidati', cand);
    }

    await dbService.put('contestatii', ct);
    await dbService.logAudit('CONTESTATIE', 'Admin', `Modificare status contestație ${id}: ${prev} → ${status}`);
    syncService.broadcast('data_change', 'contestatii');
    syncService.broadcast('data_change', 'candidati');
    await syncAllData();
  };

  // Double Blind setup & grading
  const saveDoubleBlindRole = async (disc: string, role: 'c1' | 'c2' | 'arbitru', value: string) => {
    const updated = { ...doubleBlindRoles };
    if (!updated[disc]) {
      updated[disc] = { c1: '', c2: '', arbitru: '' };
    }
    updated[disc][role] = value;
    await dbService.setSetting('double_blind_roles', updated);
    await dbService.logAudit('SISTEM', 'Admin', `Rol corector double-blind setat: ${disc} (${role} = ${value})`);
    syncService.broadcast('data_change', 'settings');
    await syncAllData();
  };

  const saveDoubleBlindGrade = async (id: string, disc: string, role: 'c1' | 'c2', val: string) => {
    const cand = candidati.find(c => c.id === id);
    if (!cand) return;

    if (!cand.noteBlind) cand.noteBlind = {};
    if (!cand.noteBlind[disc]) {
      cand.noteBlind[disc] = { c1: null, c2: null, c3: null, c4: null, final: null };
    }

    const score = val.trim() === '' ? null : parseFloat(val);
    if (score !== null && (score < 1 || score > 10)) return;

    cand.noteBlind[disc][role] = score;

    // Check difference and auto-calculate average if below threshold (1.00 marks)
    const bd = cand.noteBlind[disc];
    if (bd.c1 !== null && bd.c1 !== undefined && bd.c2 !== null && bd.c2 !== undefined) {
      const diff = Math.abs(bd.c1 - bd.c2);
      if (diff <= 1.00) {
        bd.final = Math.round(((bd.c1 + bd.c2) / 2) * 100) / 100;
        await addNotification(`Notare finalizată automat comisie dublă pentru ${cand.codAnonim} la ${disc} (Diferență ${diff.toFixed(2)}p ≤ 1.0p). Medie finală: ${bd.final.toFixed(2)}`, 'info');
      } else {
        bd.final = null;
        if (bd.c3 === null || bd.c3 === undefined) {
          await addNotification(`Conflict de evaluare corectură dublă semnalat pentru ${cand.codAnonim} la ${disc} (Diferență ${diff.toFixed(2)}p > 1.0p). Necesită renotare Arbitri C3 și C4!`, 'warning');
          
          if (!bd.c3Corector) {
            // Find all evaluators for this discipline
            const activeEvs = profesori.filter(p => p.tip === 'evaluator' && p.disciplina === disc);
            // Remaining evaluators who haven't evaluated this paper yet
            const candidateEvs = activeEvs.filter(p => p.username !== bd.c1Corector && p.username !== bd.c2Corector);
            if (candidateEvs.length > 0) {
              const workloads = candidateEvs.map(ev => {
                let count = 0;
                candidati.forEach(c => {
                  const cBd = c.noteBlind?.[disc];
                  if (cBd) {
                    if (cBd.c1Corector === ev.username) count++;
                    if (cBd.c2Corector === ev.username) count++;
                    if (cBd.c3Corector === ev.username) count++;
                    if (cBd.c4Corector === ev.username) count++;
                  }
                });
                return { ev, count };
              });
              
              // Sort ascendingly by workload
              workloads.sort((a, b) => {
                if (a.count !== b.count) return a.count - b.count;
                return Math.random() - 0.5; // randomize ties
              });
              
              bd.c3Corector = workloads[0].ev.username;
              await dbService.logAudit('REPARTIZARE', 'Sistem', `Arbitru C3 alocat dinamic pentru conflict la ${cand.codAnonim} (${disc}): ${bd.c3Corector} (Sarcina curentă: ${workloads[0].count} lucrări).`);
              
              if (workloads.length > 1) {
                bd.c4Corector = workloads[1].ev.username;
                await dbService.logAudit('REPARTIZARE', 'Sistem', `Arbitru C4 alocat dinamic pentru conflict la ${cand.codAnonim} (${disc}): ${bd.c4Corector} (Sarcina curentă: ${workloads[1].count} lucrări).`);
              } else {
                bd.c4Corector = null;
              }
            }
          }
        }
      }
    }

    await dbService.put('candidati', cand);
    syncService.broadcast('data_change', 'candidati');
    await syncAllData();
  };

  const saveArbitruGrade = async (id: string, disc: string, valC3: number, valC4: number) => {
    const cand = candidati.find(c => c.id === id);
    if (!cand) return;

    if (!cand.noteBlind) cand.noteBlind = {};
    if (!cand.noteBlind[disc]) {
      cand.noteBlind[disc] = { c1: null, c2: null, c3: null, c4: null, final: null };
    }

    const bd = cand.noteBlind[disc];
    bd.c3 = valC3;
    bd.c4 = valC4;

    if (bd.c1 !== null && bd.c2 !== null && bd.c3 !== null && bd.c4 !== null) {
      const sorted = [bd.c1, bd.c2, bd.c3, bd.c4].sort((a, b) => a - b);
      bd.final = Math.trunc(((sorted[1] + sorted[2]) / 2) * 100) / 100;
    }

    await dbService.put('candidati', cand);
    await dbService.logAudit('NOTARE', 'Admin', `Re-notare arbitru C3+C4 înregistrată pentru: ${cand.codAnonim} la ${disc} (Note: C3=${valC3}, C4=${valC4})`);
    await addNotification(`Arbitraj comisie soluționat de comisia centrală pentru ${cand.codAnonim} la ${disc} cu notele C3: ${valC3} și C4: ${valC4}`, 'info');
    syncService.broadcast('data_change', 'candidati');
    await syncAllData();
  };

  const applyDoubleBlindFinal = async (id: string, disc: string) => {
    const cand = candidati.find(c => c.id === id);
    if (cand && cand.noteBlind && cand.noteBlind[disc] && cand.noteBlind[disc].final !== null && cand.noteBlind[disc].final !== undefined) {
      const score = cand.noteBlind[disc].final;
      cand.note[disc] = score;
      await dbService.put('candidati', cand);
      await dbService.logAudit('NOTARE', 'Admin', `Notă centralizată din corectură dublă pentru: ${cand.codAnonim} la ${disc} (Nota: ${score})`);
      syncService.broadcast('data_change', 'candidati');
      await syncAllData();
    }
  };

  // Item Booklet Structure & Grading
  const saveDisciplineItems = async (disc: string, items: ItemiDisciplina[]) => {
    const updated = { ...disciplineItems };
    updated[disc] = items;
    await dbService.setSetting('discipline_items', updated);
    await dbService.logAudit('SISTEM', 'Admin', `Structură de punctaj pe itemi salvată pentru: ${disc} (${items.length} sub-subiecte)`);
    syncService.broadcast('data_change', 'settings');
    await syncAllData();
  };

  const saveItemGrade = async (id: string, disc: string, itemIdx: number, val: string, totalMax: number) => {
    const cand = candidati.find(c => c.id === id);
    if (!cand) return;

    if (!cand.noteItemi) cand.noteItemi = {};
    if (!cand.noteItemi[disc]) cand.noteItemi[disc] = {};

    const points = val.trim() === '' ? null : parseFloat(val) || 0;
    cand.noteItemi[disc][itemIdx] = points;

    // Use unified grade computation
    const unified = computeUnifiedGrade(disc, disciplineItems, cand.noteItemi[disc]);
    if (unified.grade !== '—') {
      const calculatedGrade = parseFloat(unified.grade);
      cand.note[disc] = calculatedGrade;
      await dbService.logAudit('NOTARE', 'Evaluator', `Borderou itemi finalizat pentru ${cand.codAnonim} la ${disc} (Scor: ${unified.totalPts}/${unified.totalMax}p -> Nota: ${calculatedGrade})`);
    } else {
      // Clear grade since it's incomplete
      if (cand.note && cand.note[disc] !== undefined) {
        delete cand.note[disc];
      }
    }

    await dbService.put('candidati', cand);
    syncService.broadcast('data_change', 'candidati');
    await syncAllData();
  };

  // Change Admin password modal action
  const handleChangePassword = async () => {
    setPasswordError('');
    if (!oldPassword || !newPassword || !confirmPassword) {
      setPasswordError('Toate câmpurile sunt obligatorii!');
      return;
    }
    const isOldValid = await dbService.verifyAdminPassword(oldPassword);
    if (!isOldValid) {
      setPasswordError('Parola curentă este incorectă!');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('Parola nouă trebuie să aibă minim 8 caractere!');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Confirmarea parolei nu corespunde!');
      return;
    }

    await dbService.setAdminPassword(newPassword);
    await dbService.logAudit('SISTEM', 'Admin', 'Parola contului de administrare comisie a fost schimbată');
    alert('✅ Parola administratorului a fost schimbată cu succes!');
    setShowPasswordModal(false);
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  // Digital document handlers
  const handleOpenDocumentModal = (id: string, examName: string, name: string) => {
    setDocModal({ isOpen: true, id, examName, name });
  };

  const handleDocumentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !docModal) return;

    const reader = new FileReader();
    const isPDF = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

    if (isPDF) {
      reader.onload = (event) => {
        const base64Data = event.target?.result as string;
        uploadLucrare(docModal.id, docModal.examName, base64Data);
        setDocModal(prev => prev ? { ...prev } : null); // refresh
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          // Compress image to Base64 JPEG with low quality to avoid LocalStorage/IDB overflow
          const canvas = document.createElement('canvas');
          const MAX_W = 1000;
          let w = img.width;
          let h = img.height;
          if (w > MAX_W) {
            h *= MAX_W / w;
            w = MAX_W;
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, w, h);
          const base64Data = canvas.toDataURL('image/jpeg', 0.5);
          uploadLucrare(docModal.id, docModal.examName, base64Data);
          setDocModal(prev => prev ? { ...prev } : null); // refresh
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    }

    // Reset input value to allow uploading the same file multiple times
    e.target.value = '';
  };

  const handleDocumentDelete = () => {
    if (!docModal) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Eliminare Lucrare Scanată',
      message: 'Confirmați eliminarea acestei lucrări scanate?',
      confirmText: 'Elimină',
      cancelText: 'Anulează',
      onConfirm: async () => {
        deleteLucrare(docModal.id, docModal.examName);
        setDocModal(prev => prev ? { ...prev } : null); // refresh
      }
    });
  };

  // Backups, Restores and purge
  const exportDataJSON = async () => {
    try {
      const backup: Record<string, any> = {};
      const stores = ['candidati', 'sali', 'discipline', 'profesori', 'contestatii', 'audit', 'notifications', 'settings'];
      for (const store of stores) {
        backup[store] = await dbService.getAll(store);
      }
      
      const jsonStr = JSON.stringify(backup, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `NovaGrade_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      await dbService.logAudit('EXPORT', 'Admin', 'Export copie de siguranță (backup) realizat cu succes');
    } catch (e) {
      console.error(e);
      alert('Eroare la crearea copiei de siguranță.');
    }
  };

  const importDataJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setConfirmDialog({
      isOpen: true,
      title: 'Import Date Backup',
      message: 'ATENȚIE: Importul va suprascrie datele curente ale aplicației! Continuați?',
      confirmText: 'Importă și suprascrie',
      cancelText: 'Anulează',
      onConfirm: async () => {
        try {
          const reader = new FileReader();
          reader.onload = async (event) => {
            try {
              const backup = JSON.parse(event.target?.result as string);
              const stores = ['candidati', 'sali', 'discipline', 'profesori', 'contestatii', 'audit', 'notifications', 'settings'];
              
              for (const store of stores) {
                if (backup[store]) {
                  await dbService.clear(store);
                  for (const item of backup[store]) {
                    await dbService.put(store, item);
                  }
                }
              }
              
              await dbService.logAudit('IMPORT', 'Admin', `Restaurare date din fișier finalizată cu succes`);
              alert('✅ Restaurarea bazei de date a fost finalizată cu succes!');
              syncService.broadcast('data_change', 'all');
              await syncAllData();
            } catch (err) {
              alert('Eroare la procesarea fișierului JSON. Format invalid.');
            }
          };
          reader.readAsText(file);
        } catch (err) {
          alert('Eroare la citirea fișierului backup.');
        }
      }
    });
  };

  const purgeSystem = async () => {
    setConfirmDialog({
      isOpen: true,
      title: '⚠️ ATENȚIE CRITICĂ',
      message: 'Sunteți pe cale să ștergeți complet baza de date locală (toți candidații, notele, profesorii și scanările lucrărilor).\n\nAceastă acțiune este IRIVERSIBILĂ!\n\nConfirmați ștergerea totală?',
      confirmText: 'Șterge Tot',
      cancelText: 'Anulează',
      onConfirm: async () => {
        try {
          const stores = ['candidati', 'sali', 'discipline', 'profesori', 'contestatii', 'audit', 'notifications', 'settings'];
          for (const store of stores) {
            await dbService.clear(store);
          }
          
          await dbService.logAudit('SISTEM', 'Admin', 'Purge total sistem executat de administrator');
          alert('✅ Sistemul a fost resetat complet!');
          syncService.broadcast('data_change', 'all');
          await syncAllData();
        } catch (e) {
          alert('Eroare la resetarea sistemului.');
        }
      }
    });
  };

  const handleBackupExport = () => {
    exportDataJSON();
  };

  const handleRestoreImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    importDataJSON(e);
    e.target.value = '';
  };

  const handlePurge = () => {
    purgeSystem();
  };

  const handleClearNotifications = async () => {
    await dbService.clear('notifications');
    syncService.broadcast('data_change', 'notifications');
    await syncAllData();
  };

  const handleClearAuditLog = async () => {
    await dbService.clear('audit');
    await dbService.logAudit('SISTEM', 'Admin', 'Jurnal de audit administrativ curățat manual');
    syncService.broadcast('data_change', 'audit');
    await syncAllData();
  };

  useEffect(() => {
    (window as any).navigateToPath = (newPath: string) => {
      window.history.pushState(null, '', newPath);
      setCurrentPath(newPath);
      window.dispatchEvent(new Event('nav_change'));
    };
  }, []);

  // Render Portals based on path
  if (currentPath === '/supraveghetor') {
    return <SupraveghetorPortal />;
  }
  if (currentPath === '/evaluator') {
    return <EvaluatorPortal />;
  }
  if (currentPath === '/inscriere') {
    return <InscrierePortal />;
  }
  if (currentPath === '/candidat') {
    return <CandidatPortal />;
  }
  if (currentPath === '/inspectorat') {
    return (
      <InspectoratPortal
        candidati={candidati}
        discipline={discipline}
        auditLog={auditLog}
        activeSesiune={activeSesiune}
        profesori={profesori}
        onLogAudit={async (action, actor, details) => {
          await dbService.logAudit(action, actor, details);
          await syncAllData();
        }}
      />
    );
  }

  // Render Login Screen if not authenticated
  if (!isAuthenticated) {
    return (
      <div id="admin-login-screen" className="fixed inset-0 z-[1000] bg-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-950 border border-slate-800 p-8 rounded-2xl shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex bg-rose-500/10 text-rose-400 p-3 rounded-full border border-rose-500/20 mb-2">
              <ShieldAlert className="w-6 h-6 text-rose-400" />
            </div>
            <h2 className="text-xl font-black text-white tracking-tight">Panou de Administrare</h2>
            <p className="text-xs text-slate-400">Autentificare securizată necesară pentru comisia centrală NovaGrade.</p>
            {!dbReady && (
              <p className="text-[10px] text-amber-400 mt-2 flex items-center justify-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" /> Inițializare bază de date securizată...
              </p>
            )}
          </div>
          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Parolă Administrator</label>
              <input
                type="password"
                required
                value={adminPasswordInput}
                onChange={(e) => setAdminPasswordInput(e.target.value)}
                placeholder="••••"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-white focus:border-rose-500 outline-none transition text-center tracking-[0.2em]"
              />
            </div>
            {authError && (
              <div className="text-xs text-rose-400 bg-rose-950/40 p-2.5 rounded-lg border border-rose-900/50 text-center font-medium">
                Parolă incorectă! Acces respins.
              </div>
            )}
            <button
              type="submit"
              disabled={!dbReady}
              className="w-full bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-bold text-sm py-3 rounded-xl shadow-lg transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Deblochează Sistemul
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Find document status for the opened modal student
  const activeDocBase64 = docModal ? candidati.find(c => c.id === docModal.id)?.lucrari?.[docModal.examName] : null;

  return (
    <div className="flex h-screen overflow-hidden antialiased bg-slate-900 text-slate-100">
      
      {/* Sidebar Navigation */}
      <aside className="no-print w-72 bg-slate-950 flex flex-col justify-between border-r border-slate-800 shadow-2xl z-20 shrink-0">
        <div className="overflow-y-auto custom-scrollbar">
          <div className="p-6 border-b border-slate-800/60 bg-slate-950/40 backdrop-blur flex items-center gap-3 sticky top-0 z-10">
            <div className="bg-cyan-950 border border-cyan-500/30 text-[#00f2ff] p-2.5 rounded-xl shadow-lg shadow-cyan-500/10">
              <Network className="w-5.5 h-5.5 text-[#00f2ff]" />
            </div>
            <div>
              <h1 className="text-white font-extrabold text-sm tracking-wide uppercase">
                NOVAGRADE <span className="text-[#00f2ff]">//</span> CORE
              </h1>
              <span className="text-[9px] font-bold text-cyan-400 bg-cyan-950/50 px-2 py-0.5 rounded border border-cyan-800/40 mt-1 inline-block uppercase tracking-wider">
                ● SYNCHRONIZED
              </span>
            </div>
          </div>

          <nav className="p-4 space-y-1">
            <div className="text-[10px] font-bold text-slate-500 tracking-wider uppercase px-3 mb-2">Monitorizare</div>
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`nav-item w-full flex items-center justify-between p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left ${
                activeTab === 'dashboard' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/10' : 'text-slate-400 hover:bg-slate-900/60 hover:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2.5"><LayoutDashboard className="w-4.5 h-4.5" /> Centru de Comandă</span>
              <span className="bg-slate-800 text-slate-300 text-[10px] px-1.5 py-0.5 rounded-md font-mono">{candidati.length}</span>
            </button>
            <button
              id="sidebar-sesiuni-tab"
              onClick={() => setActiveTab('sesiuni')}
              className={`nav-item w-full flex items-center justify-between p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left ${
                activeTab === 'sesiuni' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/10' : 'text-slate-400 hover:bg-slate-900/60 hover:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2.5"><Layers className="w-4.5 h-4.5 text-blue-400" /> Sesiuni Examen</span>
              <span className="bg-slate-800 text-slate-300 text-[10px] px-1.5 py-0.5 rounded-md font-mono">{sesiuni.length}</span>
            </button>

            <div className="text-[10px] font-bold text-slate-500 tracking-wider uppercase px-3 mt-4 mb-2">Infrastructură</div>
            <button
              onClick={() => setActiveTab('structura')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left ${
                activeTab === 'structura' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <Building className="w-4.5 h-4.5" /> Mapare Săli & Discipline
            </button>
            <button
              onClick={() => setActiveTab('profesori')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left ${
                activeTab === 'profesori' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <User className="w-4.5 h-4.5" /> Corp Profesori
            </button>
            <button
              onClick={() => setActiveTab('candidati')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left ${
                activeTab === 'candidati' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <IdCard className="w-4.5 h-4.5" /> Înscrieri & Registru
            </button>

            <div className="text-[10px] font-bold text-slate-500 tracking-wider uppercase px-3 mt-4 mb-2">Procesare Examen</div>
            <button
              onClick={() => setActiveTab('distributie')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left ${
                activeTab === 'distributie' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <Cpu className="w-4.5 h-4.5" /> Algoritm Repartizare
            </button>
            <button
              onClick={() => setActiveTab('evaluare')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left ${
                activeTab === 'evaluare' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <ListCheck className="w-4.5 h-4.5" /> Evaluare (Notare)
            </button>

            <div className="text-[10px] font-bold text-amber-500 tracking-wider uppercase px-3 mt-4 mb-2">Funcții Inovative</div>
            <button
              onClick={() => setActiveTab('arhiva')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-indigo-300 hover:bg-indigo-950/30 ${
                activeTab === 'arhiva' ? 'bg-indigo-950 text-indigo-200 border border-indigo-900' : ''
              }`}
            >
              <FolderClosed className="w-4.5 h-4.5 text-indigo-400" /> Arhivă Lucrări Digitale
            </button>
            <button
              onClick={() => setActiveTab('exporturi')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-emerald-300 hover:bg-emerald-950/30 ${
                activeTab === 'exporturi' ? 'bg-emerald-950 text-emerald-200 border border-emerald-900' : ''
              }`}
            >
              <FileSpreadsheet className="w-4.5 h-4.5 text-emerald-400" /> Exporturi Rapoarte
            </button>
            <button
              onClick={() => setActiveTab('proces-verbal')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-amber-300 hover:bg-amber-950/30 ${
                activeTab === 'proces-verbal' ? 'bg-amber-950 text-amber-200 border border-amber-900' : ''
              }`}
            >
              <FileText className="w-4.5 h-4.5 text-amber-400" /> Proces-Verbal AI
            </button>

            <div className="text-[10px] font-bold text-violet-500 tracking-wider uppercase px-3 mt-4 mb-2">Examen Avansat</div>
            <button
              onClick={() => setActiveTab('evaluare-nationala')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-blue-300 hover:bg-blue-950/30 ${
                activeTab === 'evaluare-nationala' ? 'bg-blue-950 text-blue-200 border border-blue-900' : ''
              }`}
            >
              <GraduationCap className="w-4.5 h-4.5 text-blue-400" /> Evaluare Națională
            </button>
            <button
              onClick={() => setActiveTab('contestatii')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-violet-300 hover:bg-violet-950/30 ${
                activeTab === 'contestatii' ? 'bg-violet-950 text-violet-200 border border-violet-900' : ''
              }`}
            >
              <Scale className="w-4.5 h-4.5 text-violet-400" /> Modul Contestații
            </button>
            <button
              onClick={() => setActiveTab('double-blind')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-fuchsia-300 hover:bg-fuchsia-950/30 ${
                activeTab === 'double-blind' ? 'bg-fuchsia-950 text-fuchsia-200 border border-fuchsia-900' : ''
              }`}
            >
              <Users className="w-4.5 h-4.5 text-fuchsia-400" /> Corectare Double-Blind
            </button>
            <button
              onClick={() => setActiveTab('borderou-itemi')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-lime-300 hover:bg-lime-950/30 ${
                activeTab === 'borderou-itemi' ? 'bg-lime-950 text-lime-200 border border-lime-900' : ''
              }`}
            >
              <ListCheck className="w-4.5 h-4.5 text-lime-400" /> Borderou pe Itemi
            </button>
            <button
              onClick={() => setActiveTab('dezvaluire')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-amber-300 hover:bg-amber-950/30 ${
                activeTab === 'dezvaluire' ? 'bg-amber-950 text-amber-200 border border-amber-900' : ''
              }`}
            >
              {dezvaluireActiva ? <Eye className="w-4.5 h-4.5 text-amber-400" /> : <EyeOff className="w-4.5 h-4.5 text-amber-400" />}
              Dezvăluire Anonimizare
            </button>
            <button
              onClick={() => setActiveTab('timer')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-cyan-300 hover:bg-cyan-950/30 ${
                activeTab === 'timer' ? 'bg-cyan-950 text-cyan-200 border border-cyan-900' : ''
              }`}
            >
              <Clock className="w-4.5 h-4.5 text-cyan-400" /> Timer Examen
            </button>

            <div className="text-[10px] font-bold text-rose-500 tracking-wider uppercase px-3 mt-4 mb-2">Date & Rapoarte</div>
            {activeSesiune?.status !== 'arhivata' && (
              <button
                onClick={() => setActiveTab('import-csv')}
                className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-teal-300 hover:bg-teal-950/30 ${
                  activeTab === 'import-csv' ? 'bg-teal-950 text-teal-200 border border-teal-900' : ''
                }`}
              >
                <Upload className="w-4.5 h-4.5 text-teal-400" /> Import CSV/Excel
              </button>
            )}
            <button
              onClick={() => setActiveTab('grafice')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-sky-300 hover:bg-sky-950/30 ${
                activeTab === 'grafice' ? 'bg-sky-950 text-sky-200 border border-sky-900' : ''
              }`}
            >
              <BarChart3 className="w-4.5 h-4.5 text-sky-400" /> Grafice Sesiune
            </button>
            <button
              onClick={() => setActiveTab('raport-scoli')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-orange-300 hover:bg-orange-950/30 ${
                activeTab === 'raport-scoli' ? 'bg-orange-950 text-orange-200 border border-orange-900' : ''
              }`}
            >
              <School className="w-4.5 h-4.5 text-orange-400" /> Raport per Școală
            </button>

            <div className="text-[10px] font-bold text-slate-400 tracking-wider uppercase px-3 mt-4 mb-2">Securitate</div>
            <button
              onClick={() => setActiveTab('audit')}
              className={`nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs transition-all duration-200 text-left text-rose-300 hover:bg-rose-950/30 ${
                activeTab === 'audit' ? 'bg-rose-950 text-rose-200 border border-rose-900' : ''
              }`}
            >
              <Scroll className="w-4.5 h-4.5 text-rose-400" /> Jurnal de Activitate
            </button>

            <div className="text-[10px] font-bold text-slate-400 tracking-wider uppercase px-3 mt-4 mb-2">Portaluri Publice</div>
            <button
              onClick={() => (window as any).navigateToPath('/inspectorat')}
              className="nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs text-blue-400 hover:bg-blue-950/30 transition-all duration-200 text-left cursor-pointer font-bold border border-blue-900/10"
            >
              <Landmark className="w-4.5 h-4.5 text-blue-400" /> Portal Inspectorat
            </button>
            <button
              onClick={() => (window as any).navigateToPath('/supraveghetor')}
              className="nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs text-cyan-300 hover:bg-cyan-950/30 transition-all duration-200 text-left cursor-pointer"
            >
              <Users className="w-4.5 h-4.5 text-cyan-400" /> Portal Supraveghetori
            </button>
            <button
              onClick={() => (window as any).navigateToPath('/evaluator')}
              className="nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs text-amber-300 hover:bg-amber-950/30 transition-all duration-200 text-left cursor-pointer"
            >
              <Award className="w-4.5 h-4.5 text-amber-400" /> Portal Evaluatori
            </button>
            <button
              onClick={() => (window as any).navigateToPath('/inscriere')}
              className="nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs text-blue-300 hover:bg-blue-950/30 transition-all duration-200 text-left cursor-pointer"
            >
              <UserPlus className="w-4.5 h-4.5 text-blue-400" /> Portal Înscrieri
            </button>
            <button
              onClick={() => (window as any).navigateToPath('/candidat')}
              className="nav-item w-full flex items-center gap-2.5 p-2.5 rounded-xl font-medium text-xs text-indigo-300 hover:bg-indigo-950/30 transition-all duration-200 text-left cursor-pointer"
            >
              <User className="w-4.5 h-4.5 text-indigo-400" /> Portal Candidat
            </button>
          </nav>
        </div>

        {/* Footer database utils */}
        <div className="p-4 border-t border-slate-800/60 bg-slate-950/20 space-y-3 shrink-0">
          <div className="flex items-center gap-2 text-[10px] font-bold px-2 py-1.5 rounded-lg border border-slate-800 bg-slate-900/40">
            <Database className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex justify-between mb-0.5">
                <span className="text-slate-400 truncate">Cota IndexedDB</span>
                <span className="font-mono text-emerald-400">{storageUsage.percentage}%</span>
              </div>
              <div className="w-full bg-slate-800 rounded-full h-1 overflow-hidden">
                <div className="h-1 rounded-full bg-emerald-500 transition-all" style={{ width: `${storageUsage.percentage}%` }} />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleBackupExport}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 p-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" /> Backup
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 p-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1.5 transition"
            >
              <Upload className="w-3.5 h-3.5" /> Restore
            </button>
            <input
              type="file"
              ref={fileInputRef}
              accept=".json"
              onChange={handleRestoreImport}
              className="hidden"
            />
          </div>
          <button
            onClick={handlePurge}
            className="w-full bg-rose-950/40 hover:bg-rose-900/60 border border-rose-900/50 text-rose-300 p-2 rounded-lg text-[10px] font-bold transition flex items-center justify-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" /> Șterge Tot
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 bg-slate-900 print-full relative overflow-hidden">
        {/* Header toolbar */}
        <header className="no-print bg-slate-950/30 border-b border-slate-800/60 h-16 min-h-[4rem] flex items-center justify-between px-8 backdrop-blur z-10">
          <div className="flex items-center gap-4">
            <h2 className="text-sm font-extrabold text-white tracking-wider uppercase flex items-center gap-2">
              <span className="text-[#00f2ff]">//</span> {activeTab.replace('-', ' ')}
            </h2>
            <div className="h-4 w-px bg-slate-800"></div>
            {/* Global Session Selector Dropdown */}
            <div className="flex items-center gap-2 bg-slate-900/80 border border-slate-800 rounded-lg px-2.5 py-1 text-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Sesiune:</span>
              <select
                id="global-session-selector"
                value={activeSesiune?.id || ''}
                onChange={(e) => changeSesiune(e.target.value)}
                className="bg-transparent text-slate-300 font-semibold border-none outline-none cursor-pointer pr-4 focus:ring-0 text-xs"
              >
                {sesiuni.map((ses) => (
                  <option key={ses.id} value={ses.id} className="bg-slate-950 text-slate-300">
                    {ses.nume} {ses.status === 'arhivata' ? '(Arhivată)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {/* Live Sync Status Indicator */}
            <div className={`flex items-center gap-2.5 rounded-xl px-3 py-1.5 h-[34px] text-xs transition-all duration-500 ${
              isSyncing 
                ? 'bg-cyan-950/30 border border-cyan-500/50 shadow-[0_0_15px_rgba(0,242,255,0.25)] scale-[1.03]' 
                : 'bg-slate-950/40 border border-slate-800 shadow-inner scale-100'
            }`}>
              <div className="flex items-center gap-1.5">
                <span className="relative flex h-2 w-2">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${dbReady ? 'bg-emerald-400' : 'bg-rose-400'} opacity-75`}></span>
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${dbReady ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                </span>
                <span className="text-slate-300 font-medium text-[10px] uppercase tracking-wider">IndexedDB</span>
              </div>
              <div className="w-px h-3 bg-slate-800" />
              <div className="flex items-center gap-1.5 text-slate-400 font-mono text-[10px]">
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Live Sync: <span className="text-cyan-400 font-bold">{lastTabSyncTime || 'Activ'}</span></span>
              </div>
              
              {/* Discrete slide & fade-in/out update status badge */}
              <div className={`overflow-hidden transition-all duration-500 flex items-center gap-1 ${
                isSyncing ? 'max-w-[120px] opacity-100 pl-1.5' : 'max-w-0 opacity-0 pl-0'
              }`}>
                <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse"></div>
                <span className="text-[9px] text-cyan-400 font-black uppercase tracking-widest animate-pulse whitespace-nowrap">Actualizat!</span>
              </div>
            </div>

            {showSessionWarning && (
              <div className="pulse-red flex items-center gap-2 bg-rose-950/60 border border-rose-700/50 px-3 py-1.5 rounded-lg text-xs font-bold text-rose-300">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400" /> Sesiune expiră în {Math.floor(sessionTimeLeft / 60)}:{(sessionTimeLeft % 60).toString().padStart(2, '0')}
              </div>
            )}

            <button
              onClick={() => setShowPasswordModal(true)}
              className="text-xs bg-slate-800 hover:bg-amber-950/60 border border-slate-700 hover:border-amber-800 text-slate-400 hover:text-amber-400 px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 h-[34px]"
            >
              <Key className="w-3.5 h-3.5" /> Parolă
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="text-xs bg-slate-800 hover:bg-blue-950/60 border border-slate-700 hover:border-blue-800 text-slate-400 hover:text-blue-400 px-3 py-1.5 rounded-lg transition font-medium relative h-[34px]"
              >
                <Bell className="w-3.5 h-3.5" />
                {notifications.filter(n => !n.read).length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                    {notifications.filter(n => !n.read).length}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 top-full mt-2 w-80 bg-slate-950 border border-slate-700 rounded-2xl shadow-2xl overflow-y-auto z-50 animate-fadeIn max-h-[380px] custom-scrollbar">
                  <div className="p-3 border-b border-slate-800 flex justify-between items-center bg-slate-950 sticky top-0">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1">
                      <Bell className="w-3.5 h-3.5 text-amber-400" /> Alerte Securitate
                    </h4>
                    <button
                      onClick={handleClearNotifications}
                      className="text-[10px] text-slate-500 hover:text-rose-400 transition font-bold"
                    >
                      Șterge toate
                    </button>
                  </div>
                  <div className="p-2 space-y-1.5 text-xs">
                    {notifications.length > 0 ? (
                      notifications.map((n, i) => {
                        const style = n.type === 'error'
                          ? 'bg-rose-950/40 border-rose-900/50 text-rose-300'
                          : n.type === 'warning'
                            ? 'bg-amber-950/40 border-amber-900/50 text-amber-300'
                            : 'bg-blue-950/40 border-blue-900/50 text-blue-300';
                        return (
                          <div key={i} className={`p-2 rounded-lg border ${style} flex flex-col gap-1`}>
                            <p className="font-semibold leading-relaxed">{n.message}</p>
                            <span className="text-[9px] text-slate-500 font-mono font-bold align-self-end">
                              {new Date(n.ts).toLocaleTimeString('ro-RO')}
                            </span>
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-center text-slate-500 py-4 italic text-[11px]">Nicio alertă activă.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              onClick={handleToggleTheme}
              className="text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-400 px-3 py-1.5 rounded-lg transition font-medium h-[34px] flex items-center justify-center"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* Logout button */}
            <button
              onClick={handleLogout}
              className="text-xs bg-slate-800 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-900 text-slate-300 hover:text-rose-400 px-3 py-1.5 rounded-lg transition font-medium flex items-center gap-1.5 h-[34px]"
            >
              <Power className="w-3.5 h-3.5" /> Ieșire
            </button>
          </div>
        </header>

        {/* View Routing Body */}
        <div className="flex-1 p-4 sm:p-8 overflow-y-auto custom-scrollbar print-full w-full">
          {activeTab === 'dashboard' && <Dashboard candidati={candidati} sali={sali} discipline={discipline} contestatii={contestatii} activeSesiune={activeSesiune} />}
          {activeTab === 'sesiuni' && (
            <Sesiuni
              sesiuni={sesiuni}
              activeSesiune={activeSesiune}
              onCreateSesiune={createSesiune}
              onChangeSesiune={changeSesiune}
              onArchiveSesiune={archiveSesiune}
              onUpdateSesiuneDates={updateSesiuneDates}
              onDeleteSesiune={deleteSesiune}
            />
          )}
          {activeTab === 'structura' && (
            <Structura
              sali={sali}
              discipline={discipline}
              onAddSala={addSala}
              onDeleteSala={deleteSala}
              onAddDisciplina={addDisciplina}
              onDeleteDisciplina={deleteDisciplina}
              readOnly={activeSesiune?.status === 'arhivata'}
            />
          )}
          {activeTab === 'profesori' && (
            <Profesori
              profesori={profesori}
              sali={sali}
              discipline={discipline}
              onAddProfesor={addProfesor}
              onDeleteProfesor={deleteProfesor}
              onResetPassword={resetProfesorPassword}
              readOnly={activeSesiune?.status === 'arhivata'}
            />
          )}
          {activeTab === 'candidati' && (
            <Candidati
              candidati={candidati}
              sali={sali}
              onAddCandidat={addCandidat}
              onDeleteCandidat={deleteCandidat}
              onDeleteMass={deleteCandidatiMass}
              onUpdateCandidat={updateCandidat}
              readOnly={activeSesiune?.status === 'arhivata'}
            />
          )}
          {activeTab === 'import-csv' && <ImportCsv candidati={candidati} onImportCandidati={importCandidatiCsv} />}
          {activeTab === 'distributie' && (
            <Distributie
              candidati={candidati}
              sali={sali}
              onAllocateSali={allocateSali}
              readOnly={activeSesiune?.status === 'arhivata'}
            />
          )}
          {activeTab === 'evaluare' && (
            <Evaluare
              candidati={candidati}
              sali={sali}
              discipline={discipline}
              onUpdateNote={updateCandidateNote}
              onUpdatePrezenta={updateCandidatePrezenta}
              onOpenDocumentModal={handleOpenDocumentModal}
            />
          )}
          {activeTab === 'arhiva' && (
            <Arhiva
              candidati={candidati}
              discipline={discipline}
              onOpenDocumentModal={handleOpenDocumentModal}
            />
          )}
          {activeTab === 'exporturi' && <Exporturi candidati={candidati} sali={sali} discipline={discipline} />}
          {activeTab === 'evaluare-nationala' && (
            <EvaluareNationala
              candidati={candidati}
              discipline={discipline}
              profesori={profesori}
              disciplineItems={disciplineItems}
              dezvaluireActiva={dezvaluireActiva}
              activeSesiune={activeSesiune}
              onUpdateCandidat={async (updated) => {
                await updateCandidat(updated);
                await loadStateFromDB();
              }}
              onLogAudit={async (action, actor, details) => {
                await dbService.logAudit(action, actor, details);
                await loadStateFromDB();
              }}
              onAddNotification={async (msg, type) => {
                await addNotification(msg, type);
              }}
              readOnly={activeSesiune?.status === 'arhivata'}
            />
          )}
          {activeTab === 'contestatii' && (
            <Contestatii
              candidati={candidati}
              discipline={discipline}
              contestatii={contestatii}
              onAddContestatie={addContestatie}
              onUpdateContestatieStatus={updateContestatieStatus}
              readOnly={activeSesiune?.status === 'arhivata'}
            />
          )}
          {activeTab === 'double-blind' && (
            <DoubleBlind
              candidati={candidati}
              discipline={discipline}
              profesori={profesori}
              doubleBlindRoles={doubleBlindRoles}
              onSaveDoubleBlindRole={saveDoubleBlindRole}
              onSaveDoubleBlindGrade={saveDoubleBlindGrade}
              onSaveArbitruGrade={saveArbitruGrade}
              onApplyDoubleBlindFinal={applyDoubleBlindFinal}
              readOnly={activeSesiune?.status === 'arhivata'}
            />
          )}
          {activeTab === 'borderou-itemi' && (
            <BorderouItemi
              candidati={candidati}
              discipline={discipline}
              disciplineItems={disciplineItems}
              onSaveDisciplineItems={saveDisciplineItems}
              onSaveItemGrade={saveItemGrade}
              readOnly={activeSesiune?.status === 'arhivata'}
            />
          )}
          {activeTab === 'dezvaluire' && (
            <Dezvaluire
              candidati={candidati}
              discipline={discipline}
              dezvaluireActiva={dezvaluireActiva}
              onSetDezvaluire={async (active) => {
                await dbService.setSetting('dezvaluire_activa', active);
                await dbService.logAudit('SISTEM', 'Admin', active ? 'Dezvăluire anonimat centralizat activat' : 'Re-anonimizare registru activat');
                syncService.broadcast('data_change', 'settings');
                await syncAllData();
              }}
            />
          )}
          {activeTab === 'timer' && (
            <Timer
              onLogAudit={async (action, actor, details) => {
                await dbService.logAudit(action, actor, details);
                syncService.broadcast('data_change', 'audit');
                await syncAllData();
              }}
            />
          )}
          {activeTab === 'grafice' && <Grafice candidati={candidati} discipline={discipline} />}
          {activeTab === 'raport-scoli' && <RaportScoli candidati={candidati} discipline={discipline} />}
          {activeTab === 'proces-verbal' && (
            <ProcesVerbal
              candidati={candidati}
              sesiune={activeSesiune}
              discipline={discipline}
              profesori={profesori}
              contestatii={contestatii}
              auditLog={auditLog}
              sali={sali}
              onLogAudit={async (action, actor, details) => {
                await dbService.logAudit(action, actor, details);
                syncService.broadcast('data_change', 'audit');
                await syncAllData();
              }}
            />
          )}
          {activeTab === 'audit' && (
            <AuditLog
              auditLog={auditLog}
              onClearLog={handleClearAuditLog}
              onLogAudit={async (action, actor, details) => {
                await dbService.logAudit(action, actor, details);
                syncService.broadcast('data_change', 'audit');
                await syncAllData();
              }}
            />
          )}
        </div>
      </main>

      {/* 1. DOCUMENT PREVIEW / UPLOAD MODAL */}
      {docModal?.isOpen && (
        <div className="fixed inset-0 z-[150] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh] animate-scaleIn">
            <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950 rounded-t-2xl">
              <div>
                <h3 className="font-bold text-white text-sm">Lucrare Elev: {docModal.name}</h3>
                <p className="text-[10px] text-slate-400 font-mono">Disciplină: {docModal.examName}</p>
              </div>
              <button
                onClick={() => setDocModal(null)}
                className="text-slate-400 hover:text-rose-400 transition bg-slate-800 hover:bg-slate-700 px-3 py-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="p-6 flex-1 overflow-y-auto flex flex-col items-center justify-center gap-4">
              <div className="w-full min-h-[220px] bg-slate-950 border border-dashed border-slate-750 rounded-xl flex items-center justify-center overflow-hidden p-2">
                {activeDocBase64 ? (
                  activeDocBase64.startsWith('data:application/pdf') ? (
                    <embed
                      src={activeDocBase64}
                      type="application/pdf"
                      className="w-full h-[50vh] rounded"
                    />
                  ) : (
                    <img src={activeDocBase64} className="max-h-[50vh] object-contain rounded" alt="Lucrare Elev" />
                  )
                ) : (
                  <div className="text-slate-500 flex flex-col items-center gap-2">
                    <FileImage className="w-10 h-10 opacity-40 text-slate-400" />
                    <p className="text-xs uppercase font-bold text-slate-500">Niciun document încărcat în comisie</p>
                  </div>
                )}
              </div>
              <div className="w-full flex items-center gap-3">
                <label className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer py-2.5 rounded-lg text-xs font-bold transition text-center shadow-lg flex items-center justify-center gap-1.5 h-[42px]">
                  <Upload className="w-4.5 h-4.5" /> {activeDocBase64 ? 'Înlocuiește Document' : 'Încarcă Scanare (JPG / PDF)'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,application/pdf"
                    onChange={handleDocumentUpload}
                    className="hidden"
                  />
                </label>
                {activeDocBase64 && (
                  <button
                    onClick={handleDocumentDelete}
                    className="bg-rose-950/50 hover:bg-rose-800 text-rose-400 hover:text-white border border-rose-900 px-4 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 h-[42px]"
                  >
                    <Trash2 className="w-4.5 h-4.5" /> Șterge
                  </button>
                )}
              </div>
              <p className="text-[10px] text-slate-500 text-center w-full">Max 2MB per fișier pentru a nu depăși cota locală a browser-ului.</p>
            </div>
          </div>
        </div>
      )}

      {/* 2. ADMIN PASSWORD CHANGE MODAL */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-[150] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-800/50 rounded-2xl shadow-2xl w-full max-w-md animate-scaleIn">
            <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-slate-950 rounded-t-2xl">
              <div className="flex items-center gap-3">
                <div className="bg-amber-500/10 text-amber-400 p-2 rounded-xl border border-amber-500/20">
                  <Key className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-sm">Schimbare Parolă Administrator</h3>
                  <p className="text-[10px] text-slate-500 font-bold">Setați o parolă robustă pentru comisia de examen</p>
                </div>
              </div>
              <button
                onClick={() => setShowPasswordModal(false)}
                className="text-slate-400 hover:text-rose-400 bg-slate-800 hover:bg-slate-700 px-3 py-1 rounded-lg text-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Parolă Curentă</label>
                <input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Parolă Nouă (min. 8 caractere)</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">Confirmare Parolă Nouă</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 p-2.5 rounded-lg text-sm text-white outline-none focus:border-amber-500"
                />
              </div>
              {passwordError && (
                <div className="text-xs text-rose-400 bg-rose-950/40 p-2.5 rounded-lg border border-rose-900/50 font-medium">
                  {passwordError}
                </div>
              )}
              <button
                onClick={handleChangePassword}
                className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-2.5 rounded-xl text-sm transition"
              >
                Salvează Parola Nouă
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reusable Custom Confirm Dialog Modal */}
      {confirmDialog?.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl relative overflow-hidden animate-in zoom-in duration-200">
            <div className="flex items-center gap-3 text-rose-500 font-extrabold text-sm uppercase tracking-wider">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              {confirmDialog.title}
            </div>
            <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
              {confirmDialog.message}
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-lg transition"
              >
                {confirmDialog.cancelText || 'Anulează'}
              </button>
              <button
                onClick={async () => {
                  const onConfirmAction = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  await onConfirmAction();
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg transition"
              >
                {confirmDialog.confirmText || 'Confirmă'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
