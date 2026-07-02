import { ItemiDisciplina, NotareCorector } from './types';

export interface UnifiedGradeResult {
  items: ItemiDisciplina[];
  hasOficiu: boolean;
  totalMax: number;
  totalPts: number;
  grade: string;
}

export function computeUnifiedGrade(
  disc: string,
  disciplineItems: Record<string, ItemiDisciplina[]>,
  noteItemi: Record<number, number | null> | undefined
): UnifiedGradeResult {
  const customItems = disciplineItems[disc];
  const items = customItems && customItems.length > 0 
    ? customItems 
    : [
        { name: 'Subiectul I', maxPoints: 30 },
        { name: 'Subiectul II', maxPoints: 30 },
        { name: 'Subiectul III', maxPoints: 30 }
      ];
  
  const hasOficiu = !(customItems && customItems.length > 0);
  const itemsSum = items.reduce((s, it) => s + (it.maxPoints || 0), 0);
  const totalMax = hasOficiu ? itemsSum + 10 : itemsSum;

  const studentGrades = noteItemi || {};
  
  // Calculate earned points from items
  let earnedPts = 0;
  items.forEach((_, i) => {
    earnedPts += studentGrades[i] || 0;
  });

  // If has oficiu, add 10 points
  const totalPts = hasOficiu ? earnedPts + 10 : earnedPts;

  // Check if all items are graded
  const allFilled = items.every((_, i) => studentGrades[i] !== undefined && studentGrades[i] !== null);

  let grade = '—';
  if (allFilled && totalMax > 0) {
    const calculatedGrade = Math.min(10, Math.max(1, Math.round((totalPts / totalMax) * 10 * 100) / 100));
    grade = calculatedGrade.toFixed(2);
  }

  return {
    items,
    hasOficiu,
    totalMax,
    totalPts,
    grade
  };
}

export interface PredictiveArbitrationResult {
  active: boolean;
  guaranteedDiff: number;
  projectedDiff: number;
  commonItemsCount: number;
  totalItems: number;
  details: string;
}

export function calculatePredictiveArbitration(
  disc: string,
  disciplineItems: Record<string, ItemiDisciplina[]>,
  cand: any
): PredictiveArbitrationResult {
  const customItems = disciplineItems[disc];
  const items = customItems && customItems.length > 0 
    ? customItems 
    : [
        { name: 'Subiectul I', maxPoints: 30 },
        { name: 'Subiectul II', maxPoints: 30 },
        { name: 'Subiectul III', maxPoints: 30 }
      ];
  
  const hasOficiu = !(customItems && customItems.length > 0);
  const itemsSum = items.reduce((s, it) => s + (it.maxPoints || 0), 0);
  const totalMax = hasOficiu ? itemsSum + 10 : itemsSum;

  const c1Grades = cand.noteItemiC1?.[disc] || {};
  const c2Grades = cand.noteItemiC2?.[disc] || {};

  let commonDiffSum = 0;
  let commonCount = 0;
  let c1EarnedCommon = 0;
  let c2EarnedCommon = 0;
  let c1TotalCount = 0;
  let c2TotalCount = 0;

  items.forEach((_, i) => {
    const s1 = c1Grades[i];
    const s2 = c2Grades[i];
    if (s1 !== null && s1 !== undefined) {
      c1TotalCount++;
    }
    if (s2 !== null && s2 !== undefined) {
      c2TotalCount++;
    }
    if (s1 !== null && s1 !== undefined && s2 !== null && s2 !== undefined) {
      commonDiffSum += Math.abs(s1 - s2);
      commonCount++;
      c1EarnedCommon += s1;
      c2EarnedCommon += s2;
    }
  });

  const guaranteedDiff = totalMax > 0 ? (commonDiffSum / totalMax) * 10 : 0;

  let projectedDiff = 0;
  if (commonCount > 0) {
    const commonMax = items.reduce((sum, it, idx) => {
      const s1 = c1Grades[idx];
      const s2 = c2Grades[idx];
      if (s1 !== null && s1 !== undefined && s2 !== null && s2 !== undefined) {
        return sum + (it.maxPoints || 0);
      }
      return sum;
    }, 0);

    if (commonMax > 0) {
      const extrapolatedC1 = (c1EarnedCommon / commonMax) * itemsSum;
      const extrapolatedC2 = (c2EarnedCommon / commonMax) * itemsSum;
      projectedDiff = Math.abs(extrapolatedC1 - extrapolatedC2) / totalMax * 10;
    }
  }

  const isGuaranteedArbitration = guaranteedDiff > 1.0;
  const isHighlyProbable = commonCount >= 2 && projectedDiff > 1.0;
  const active = isGuaranteedArbitration || isHighlyProbable;

  let details = '';
  if (isGuaranteedArbitration) {
    details = `Arbitraj Garantat: Diferența minimă matematică pe itemii evaluați în comun este deja de ${guaranteedDiff.toFixed(2)}p (> 1.0p).`;
  } else if (isHighlyProbable) {
    details = `Probabilitate Ridicată: Tendința de notare indică o diferență proiectată de ${projectedDiff.toFixed(2)}p pe baza a ${commonCount} itemi comuni.`;
  } else if (commonCount > 0) {
    details = `Diferență curentă pe itemi comuni: ${guaranteedDiff.toFixed(2)}p (Diferență proiectată: ${projectedDiff.toFixed(2)}p).`;
  } else {
    details = `Așteptare notare simultană (C1 a evaluat ${c1TotalCount}/${items.length} itemi, C2 a evaluat ${c2TotalCount}/${items.length} itemi).`;
  }

  return {
    active,
    guaranteedDiff,
    projectedDiff,
    commonItemsCount: commonCount,
    totalItems: items.length,
    details
  };
}

export const removeDiacritics = (text: string): string => {
  if (!text) return '';
  return text
    .replace(/[ăâ]/g, 'a')
    .replace(/[ĂÂ]/g, 'A')
    .replace(/[ș]/g, 's')
    .replace(/[Ș]/g, 'S')
    .replace(/[ț]/g, 't')
    .replace(/[Ț]/g, 'T')
    .replace(/[î]/g, 'i')
    .replace(/[Î]/g, 'I');
};

export interface CNPInfo {
  valid: boolean;
  dataNasterii?: string; // YYYY-MM-DD
  gen?: 'M' | 'F';
  varsta?: number;
  error?: string;
}

export function parseAndValidateCNP(cnp: string): CNPInfo {
  const clean = cnp.trim();
  if (!/^\d{13}$/.test(clean)) {
    return { valid: false, error: 'CNP-ul trebuie să conțină exact 13 cifre.' };
  }

  // Cifră de control calculation (Constant keys: 279146358279)
  const keys = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9];
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += parseInt(clean[i]) * keys[i];
  }
  let rest = sum % 11;
  let controlDigit = rest < 10 ? rest : 1;
  if (parseInt(clean[12]) !== controlDigit) {
    return { valid: false, error: 'CNP invalid (cifra de control nu corespunde).' };
  }

  const s = parseInt(clean[0]);
  let yearPrefix = 1900;
  let gen: 'M' | 'F' | undefined;

  if (s === 1 || s === 2) {
    yearPrefix = 1900;
    gen = s === 1 ? 'M' : 'F';
  } else if (s === 3 || s === 4) {
    yearPrefix = 1800;
    gen = s === 3 ? 'M' : 'F';
  } else if (s === 5 || s === 6) {
    yearPrefix = 2000;
    gen = s === 5 ? 'M' : 'F';
  } else if (s === 7 || s === 8 || s === 9) {
    yearPrefix = 1900;
    gen = (s % 2 === 1) ? 'M' : 'F';
  } else {
    return { valid: false, error: 'CNP invalid (prima cifră incorectă).' };
  }

  const yy = parseInt(clean.substring(1, 3));
  const mm = parseInt(clean.substring(3, 5));
  const dd = parseInt(clean.substring(5, 7));

  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) {
    return { valid: false, error: 'CNP-ul nu conține o dată calendaristică validă.' };
  }

  const birthYear = yearPrefix + yy;
  const birthMonth = String(mm).padStart(2, '0');
  const birthDay = String(dd).padStart(2, '0');
  const dataNasterii = `${birthYear}-${birthMonth}-${birthDay}`;

  // Calculate age based on exam year 2026
  const today = new Date(2026, 5, 25);
  const birthDate = new Date(birthYear, mm - 1, dd);
  let varsta = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    varsta--;
  }

  return {
    valid: true,
    dataNasterii,
    gen,
    varsta
  };
}

export function generateMockCNP(gender: 'M' | 'F', birthYear: number, birthMonth: number, birthDay: number): string {
  const s = gender === 'M' ? '5' : '6';
  const yy = String(birthYear % 100).padStart(2, '0');
  const mm = String(birthMonth).padStart(2, '0');
  const dd = String(birthDay).padStart(2, '0');
  const jj = '22'; // Iași
  const nnn = String(Math.floor(100 + Math.random() * 800)).padStart(3, '0');
  const clean = s + yy + mm + dd + jj + nnn;
  
  const keys = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9];
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += parseInt(clean[i]) * keys[i];
  }
  let rest = sum % 11;
  let controlDigit = rest < 10 ? rest : 1;
  return clean + controlDigit;
}

/**
 * Calculează nota dintr-o rundă de evaluare conform regulamentului național.
 * Scenariul A: doar c1+c2, diferență ≤ 1 → media cu 2 zecimale fără rotunjire
 * Scenariul B: toate 4, elimină extremele → media celor 2 centrale
 * Returnează null dacă datele sunt insuficiente.
 */
export function calculeazaNotaRunda(
  c1: NotareCorector | undefined,
  c2: NotareCorector | undefined,
  c3?: NotareCorector,
  c4?: NotareCorector
): { nota: number; scenariu: 'A' | 'B' } | null {
  if (!c1?.finalizata || !c2?.finalizata) return null;
  const n1 = c1.total ?? 0;
  const n2 = c2.total ?? 0;
  if (Math.abs(n1 - n2) <= 1) {
    // Scenariul A: medie aritmetică, 2 zecimale, fără rotunjire (Math.trunc)
    const nota = Math.trunc(((n1 + n2) / 2) * 100) / 100;
    return { nota, scenariu: 'A' };
  }
  if (!c3?.finalizata || !c4?.finalizata) return null;
  // Scenariul B: elimină min și max, media celor 2 centrale
  const sorted = [n1, n2, c3.total ?? 0, c4.total ?? 0].sort((a, b) => a - b);
  const nota = Math.trunc(((sorted[1] + sorted[2]) / 2) * 100) / 100;
  return { nota, scenariu: 'B' };
}

/**
 * Generează cod de scanare unic: prefix județ (2 litere) + 6 cifre random.
 * Ex: IS423871
 */
export function genereazaCodScanare(judetPrefix: string): string {
  const prefix = judetPrefix.substring(0, 2).toUpperCase().replace(/[^A-Z]/g, 'X');
  const suffix = Math.floor(100000 + Math.random() * 900000).toString();
  return `${prefix}${suffix}`;
}

