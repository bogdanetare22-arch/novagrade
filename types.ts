export interface Candidat {
  id: string;
  codAnonim: string;
  nume: string;
  scoala: string;
  sala: string;
  prezenta: 'Prezent' | 'Absent' | 'Eliminat';
  note: Record<string, number>; // examName -> grade
  noteBlind: Record<string, {
    c1?: number | null;
    c1Corector?: string | null;
    c2?: number | null;
    c2Corector?: string | null;
    c3?: number | null;
    c3Corector?: string | null;
    c4?: number | null;
    c4Corector?: string | null;
    final?: number | null;
  }>;
  noteItemi: Record<string, Record<number, number | null>>; // examName -> { itemIndex -> score }
  noteItemiC1?: Record<string, Record<number, number | null>>; // examName -> { itemIndex -> score } for C1
  noteItemiC2?: Record<string, Record<number, number | null>>; // examName -> { itemIndex -> score } for C2
  noteItemiC3?: Record<string, Record<number, number | null>>; // examName -> { itemIndex -> score } for C3
  predictiveArbitration?: Record<string, {
    active: boolean;
    discrepancy: number;
    itemsCompleted: number;
    totalItems: number;
    details: string;
  }>; // examName -> predictive details
  lucrari: Record<string, string>; // examName -> base64 (compressed image)
  
  // Realism & Romanian National Enrollment Fields
  cnp?: string;
  dataNasterii?: string;
  gen?: 'M' | 'F';
  varsta?: number;
  telefon?: string;
  email?: string;
  adresa?: string;
  limbaExamen?: 'Română' | 'Maghiară' | 'Germană';
  ces?: boolean;
  cesDetalii?: string;
  stareDosar?: 'În așteptare' | 'Validat' | 'Repartizat' | 'Prezent' | 'Absent' | 'Eliminat' | 'Evaluat' | 'Contestație' | 'Stabilizat';
  stareIstoric?: Array<{ stare: string; data: string; actor: string; observatii?: string }>;
  sesiuneId?: string;

  // Evaluare Nationala extensions
  codScanare?: string; // codul individual primit la scanare, ex: IS123456
  evaluariNationale?: Record<string, EvaluareNationala>; // disciplina -> starea completă
}

export interface Sesiune {
  id: string;
  nume: string;
  status: 'activa' | 'arhivata';
  dataCreare: string;
  dataInceput?: string; // Dată de început, format YYYY-MM-DD
  dataSfarsit?: string;  // Dată de sfârșit, format YYYY-MM-DD
  dataInceputInscrieri?: string; // Dată de început înscrieri, format YYYY-MM-DD
  dataSfarsitInscrieri?: string;  // Dată de sfârșit înscrieri, format YYYY-MM-DD
}

export interface Sala {
  id?: number;
  nume: string;
  capacitate: number;
  sesiuneId?: string;
}

export interface Profesor {
  id?: number;
  nume: string;
  tip: 'evaluator' | 'supraveghetor' | 'inspector';
  username: string;
  parolaHash: string;
  disciplina?: string; // for evaluators
  sala?: string;       // for supervisors
  sesiuneId?: string;
  judet?: string; // județul din care provine profesorul, ex: 'IS', 'BV', 'CJ'
}

export type StatusEvaluare =
  | 'nescanata'
  | 'scanata'
  | 'in_evaluare'      // C1 și C2 în curs
  | 'diferenta_mare'   // |C1-C2| > 1 → necesită C3 și C4
  | 'evaluata'         // notă inițială calculată
  | 'afisata'          // publică prin codScanare
  | 'contestata'       // contestație depusă, declarație semnată
  | 'in_contestatie'   // C1' și C2' în curs
  | 'diferenta_mare_contestatie' // |C1'-C2'| > 1 → necesită C3' și C4'
  | 'resecretizata'    // |notaInitiala - notaContestatie| > 1.5
  | 'definitiva';

export interface NotareCorector {
  corectorUsername: string;  // username din Profesor existent
  corectorNume: string;      // nume din Profesor existent
  judet: string;
  noteItemi: Record<number, number | null>; // itemIndex -> scor, același format ca noteItemiC1 din Candidat
  total: number | null;      // suma calculată automat
  timestamp: string;
  finalizata: boolean;
}

export interface EvaluareNationala {
  disciplina: string;
  status: StatusEvaluare;
  // Evaluare inițială
  c1?: NotareCorector;
  c2?: NotareCorector;
  c3?: NotareCorector;  // doar dacă |C1-C2| > 1
  c4?: NotareCorector;  // doar dacă |C1-C2| > 1
  notaInitiala?: number;
  // Contestație
  declaratieRiscAcceptata?: boolean;
  motivatieContestatie?: string;
  c1p?: NotareCorector;
  c2p?: NotareCorector;
  c3p?: NotareCorector;
  c4p?: NotareCorector;
  notaContestatie?: number;
  // Resecretizare (dacă |notaInitiala - notaContestatie| > 1.5)
  c1r?: NotareCorector;
  c2r?: NotareCorector;
  c3r?: NotareCorector;
  c4r?: NotareCorector;
  notaResecretizare?: number;
  // Nota finală
  notaFinala?: number;
  istoricStatus: Array<{
    status: StatusEvaluare;
    timestamp: string;
    actor: string;
    motiv?: string;
  }>;
}

export interface Contestatie {
  id: string;
  candidatId: string;
  codAnonim: string;
  numeCandidat: string;
  disciplina: string;
  notaInitiala: number | null;
  notaNoua: number | null;
  motivatie: string;
  status: 'pending' | 'in_review' | 'accepted' | 'rejected';
  data: string;
  sesiuneId?: string;
}

export interface AuditLogEntry {
  ts: string;
  actiune: 'LOGIN' | 'NOTARE' | 'CANDIDAT' | 'REPARTIZARE' | 'CONTESTATIE' | 'IMPORT' | 'SISTEM' | 'EXPORT' | 'SESIUNE';
  actor: string;
  detalii: string;
  hash?: string;
  parentHash?: string;
  signature?: string;
  sesiuneId?: string;
}

export interface Notification {
  id: number;
  type: 'warning' | 'error' | 'info';
  message: string;
  ts: string;
  read: boolean;
}

export interface DoubleBlindRole {
  c1: string;
  c2: string;
  arbitru: string;
}

export interface ItemiDisciplina {
  name: string;
  maxPoints: number;
}
