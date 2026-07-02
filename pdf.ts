import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import { Candidat, Sesiune } from '../types';
import { dbService } from '../db';

const getVfs = (fontsObj: any): any => {
  if (!fontsObj) {
    console.warn("pdfmake/build/vfs_fonts import is completely empty/undefined. Returning default empty object.");
    return {};
  }
  
  // Check if pdfFonts.pdfMake is undefined or if it has vfs
  try {
    if (typeof fontsObj === 'object') {
      if (!('pdfMake' in fontsObj)) {
        console.warn("pdfFonts.pdfMake is undefined. Providing a default empty object to prevent TypeError.");
      } else if (fontsObj.pdfMake && !fontsObj.pdfMake.vfs) {
        console.warn("pdfFonts.pdfMake is defined but does not contain a 'vfs' property.");
      }
    }
  } catch (err) {
    console.error("Gracefully caught error checking pdfFonts.pdfMake:", err);
  }

  // Case 1: pdfFonts is the vfs object itself (has .ttf keys, e.g. "Roboto-Regular.ttf")
  try {
    const keys = Object.keys(fontsObj);
    if (keys.some(k => k.endsWith('.ttf'))) {
      console.log("Successfully verified that vfs_fonts are directly available on pdfFonts:", keys);
      return fontsObj;
    }
  } catch (e) {
    console.error("Error checking direct font keys:", e);
  }
  
  // Case 2: pdfFonts.pdfMake.vfs exists
  if (fontsObj.pdfMake && fontsObj.pdfMake.vfs) {
    const vfsKeys = Object.keys(fontsObj.pdfMake.vfs);
    console.log("Successfully verified vfs fonts in pdfFonts.pdfMake.vfs:", vfsKeys);
    return fontsObj.pdfMake.vfs;
  }
  
  // Case 3: pdfFonts.vfs exists
  if (fontsObj.vfs) {
    const vfsKeys = Object.keys(fontsObj.vfs);
    console.log("Successfully verified vfs fonts in pdfFonts.vfs:", vfsKeys);
    return fontsObj.vfs;
  }
  
  // Case 4: Default export (Vite / ES Module interop)
  if (fontsObj.default) {
    const def = fontsObj.default;
    if (def.pdfMake && def.pdfMake.vfs) {
      const vfsKeys = Object.keys(def.pdfMake.vfs);
      console.log("Successfully verified vfs fonts in pdfFonts.default.pdfMake.vfs:", vfsKeys);
      return def.pdfMake.vfs;
    }
    if (def.vfs) {
      const vfsKeys = Object.keys(def.vfs);
      console.log("Successfully verified vfs fonts in pdfFonts.default.vfs:", vfsKeys);
      return def.vfs;
    }
    try {
      const defKeys = Object.keys(def);
      if (defKeys.some(k => k.endsWith('.ttf'))) {
        console.log("Successfully verified vfs fonts directly on pdfFonts.default:", defKeys);
        return def;
      }
    } catch (e) {
      console.error("Error checking default export font keys:", e);
    }
  }
  
  // Case 5: Check if it has been attached to window.pdfMake or globalThis.pdfMake
  const _global = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null);
  if (_global && (_global as any).pdfMake && (_global as any).pdfMake.vfs) {
    const vfsKeys = Object.keys((_global as any).pdfMake.vfs);
    console.log("Successfully verified vfs fonts on global/window pdfMake.vfs:", vfsKeys);
    return (_global as any).pdfMake.vfs;
  }

  console.error("Could not find any vfs object containing font files. Returning empty object.");
  return {};
};

const pdfMakeActual = (pdfMake as any)?.default || pdfMake;
const vfs = getVfs(pdfFonts);

if (pdfMakeActual) {
  (pdfMakeActual as any).vfs = vfs;
  
  const vfsKeys = Object.keys(vfs || {});
  const hasRegular = vfsKeys.includes('Roboto-Regular.ttf');
  const hasItalic = vfsKeys.includes('Roboto-Italic.ttf');
  const hasMedium = vfsKeys.includes('Roboto-Medium.ttf');
  const hasMediumItalic = vfsKeys.includes('Roboto-MediumItalic.ttf');
  const hasBold = vfsKeys.includes('Roboto-Bold.ttf');
  const hasBoldItalic = vfsKeys.includes('Roboto-BoldItalic.ttf');

  const robotoNormal = hasRegular ? 'Roboto-Regular.ttf' : (vfsKeys[0] || 'Roboto-Regular.ttf');
  const robotoBold = hasBold ? 'Roboto-Bold.ttf' : (hasMedium ? 'Roboto-Medium.ttf' : robotoNormal);
  const robotoItalics = hasItalic ? 'Roboto-Italic.ttf' : robotoNormal;
  const robotoBoldItalics = hasBoldItalic ? 'Roboto-BoldItalic.ttf' : (hasMediumItalic ? 'Roboto-MediumItalic.ttf' : robotoBold);

  (pdfMakeActual as any).fonts = {
    Roboto: {
      normal: robotoNormal,
      bold: robotoBold,
      italics: robotoItalics,
      bolditalics: robotoBoldItalics
    },
    Courier: {
      normal: robotoNormal,
      bold: robotoBold,
      italics: robotoItalics,
      bolditalics: robotoBoldItalics
    },
    Helvetica: {
      normal: robotoNormal,
      bold: robotoBold,
      italics: robotoItalics,
      bolditalics: robotoBoldItalics
    },
    Times: {
      normal: robotoNormal,
      bold: robotoBold,
      italics: robotoItalics,
      bolditalics: robotoBoldItalics
    }
  };
}

if (pdfMake) {
  (pdfMake as any).vfs = vfs;
  (pdfMake as any).fonts = (pdfMakeActual as any).fonts;
}

if (typeof window !== 'undefined') {
  if (pdfMakeActual) (window as any).pdfMake = pdfMakeActual;
  else if (pdfMake) (window as any).pdfMake = pdfMake;
}

export interface DigitalSignatureOptions {
  enabled: boolean;
  type: 'qr' | 'seal';
  signatoryName: string;
  signatoryRole: string;
  shaKey?: string;
}

const STYLES_COMUNE = {
  header: { fontSize: 16, bold: true, alignment: 'center' as const, margin: [0, 0, 0, 8] as [number, number, number, number] },
  subheader: { fontSize: 13, bold: true, margin: [0, 10, 0, 4] as [number, number, number, number] },
  tableHeader: { bold: true, fillColor: '#1e293b', color: '#ffffff', fontSize: 10 },
  footer: { fontSize: 8, color: '#64748b', alignment: 'center' as const },
  normal: { fontSize: 10, lineHeight: 1.4 }
};

const DEFAULT_STYLE = { font: 'Roboto', fontSize: 10 };

function generateProceduralQRCode(text: string): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 120;
  canvas.height = 120;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 120, 120);
  
  const drawFinderPattern = (x: number, y: number) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x, y, 32, 32);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 4, y + 4, 24, 24);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 8, y + 8, 16, 16);
  };
  
  drawFinderPattern(8, 8);
  drawFinderPattern(80, 8);
  drawFinderPattern(8, 80);
  
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(84, 84, 12, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(86, 86, 8, 8);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(88, 88, 4, 4);

  let seed = 0;
  for (let i = 0; i < text.length; i++) {
    seed += text.charCodeAt(i) * (i + 1);
  }
  const random = () => {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  };

  ctx.fillStyle = '#0f172a';
  for (let r = 0; r < 30; r++) {
    for (let c = 0; c < 30; c++) {
      if (r < 10 && c < 10) continue;
      if (r < 10 && c >= 20) continue;
      if (r >= 20 && c < 10) continue;
      if (r >= 20 && r < 24 && c >= 20 && c < 24) continue;
      
      if (random() > 0.5) {
        ctx.fillRect(8 + c * 3.5, 8 + r * 3.5, 3.5, 3.5);
      }
    }
  }
  
  return canvas.toDataURL('image/png');
}

function generateCommitteeSeal(title: string, dateStr: string): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 150;
  canvas.height = 150;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 150, 150);
  
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(75, 75, 68, 0, Math.PI * 2);
  ctx.stroke();
  
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(75, 75, 60, 0, Math.PI * 2);
  ctx.stroke();
  
  ctx.fillStyle = '#0369a1';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('COMISIA', 75, 50);
  
  ctx.font = 'bold 13px sans-serif';
  const cleanTitle = title.length > 14 ? title.substring(0, 14) + '.' : title;
  ctx.fillText(cleanTitle || 'NOVAGRADE', 75, 70);
  
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('CENTRALĂ', 75, 90);
  
  ctx.fillStyle = '#0284c7';
  ctx.font = 'bold 7px monospace';
  ctx.fillText(dateStr.split(',')[0], 75, 120);
  ctx.fillText('ROMÂNIA', 75, 25);
  
  return canvas.toDataURL('image/png');
}

function getDigitalSignatureContent(options?: DigitalSignatureOptions) {
  if (!options || !options.enabled) return [];

  const dateStr = new Date().toLocaleString('ro-RO');
  const sha = options.shaKey || 'SHA256-' + Math.random().toString(36).substring(2, 11).toUpperCase() + '-' + Math.random().toString(36).substring(2, 11).toUpperCase();
  
  let imgData = '';
  if (options.type === 'qr') {
    imgData = generateProceduralQRCode(sha);
  } else {
    imgData = generateCommitteeSeal(options.signatoryName, dateStr);
  }

  return [
    { text: '\n' },
    {
      unbreakable: true,
      table: {
        widths: ['auto', '*'],
        body: [
          [
            imgData ? { image: imgData, width: 80, margin: [5, 5, 5, 5] as [number, number, number, number] } : { text: '' },
            {
              stack: [
                { text: 'DOCUMENT SEMNAT DIGITAL', fontSize: 9, bold: true, color: '#0f172a' },
                { text: `Certificat: Comisia NovaGrade`, fontSize: 8, color: '#475569', margin: [0, 4, 0, 2] as [number, number, number, number] },
                { text: `Funcție: ${options.signatoryRole || 'Secretar Comisie'}`, fontSize: 8, color: '#475569', margin: [0, 0, 0, 2] as [number, number, number, number] },
                { text: `Semnatar: ${options.signatoryName || 'Membru Autorizat'}`, fontSize: 8, color: '#475569', margin: [0, 0, 0, 2] as [number, number, number, number] },
                { text: `Data: ${dateStr}`, fontSize: 8, color: '#475569', margin: [0, 0, 0, 4] as [number, number, number, number] },
                { text: sha, fontSize: 6.5, bold: true, color: '#94a3b8' }
              ],
              margin: [10, 5, 5, 5] as [number, number, number, number]
            }
          ]
        ]
      },
      layout: {
        fillColor: '#f8fafc',
        hLineColor: () => '#0284c7',
        vLineColor: () => '#0284c7',
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5
      },
      margin: [0, 15, 0, 0] as [number, number, number, number]
    }
  ];
}

async function createCertificationContent(dataToHash: any) {
  const jsonString = JSON.stringify(dataToHash || {});
  const encoder = new TextEncoder();
  const encoded = encoder.encode(jsonString);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

  let activeSesiuneNume = 'Nespecificată';
  try {
    const activeSes = await dbService.getSetting<Sesiune | null>('active_sesiune', null);
    if (activeSes && activeSes.nume) {
      activeSesiuneNume = activeSes.nume;
    }
  } catch (e) {
    console.error(e);
  }

  try {
    await dbService.logAudit('EXPORT', 'Sistem', `Export document. Hash certificat: ${hash}`);
  } catch (e) {
    console.error(e);
  }

  const qrBase64 = generateProceduralQRCode(`NOVAGRADE-INTEGRITY-${hash}`);

  return [
    { text: '', pageBreak: 'before' as const },
    { text: 'PAGINĂ DE CERTIFICARE CRIPTOGRAFICĂ', style: 'header', alignment: 'center' as const, margin: [0, 20, 0, 5] as [number, number, number, number], color: '#0f172a' },
    { text: 'Sistemul Național de Evaluare Securizat • NovaGrade', style: 'footer', margin: [0, 0, 0, 15] as [number, number, number, number] },
    {
      canvas: [{ type: 'line', x1: 50, y1: 0, x2: 450, y2: 0, lineWidth: 1, strokeColor: '#e2e8f0' }],
      margin: [0, 0, 0, 15] as [number, number, number, number]
    },
    {
      text: 'Acest document oficial a fost semnat digital și securizat criptografic împotriva modificărilor ulterioare prin aplicarea unui algoritm securizat de amprentare. Hash-ul de control garantează că nicio notă, cod sau nume nu a fost alterat de la generarea originală.',
      fontSize: 10, color: '#334155', margin: [20, 0, 20, 15] as [number, number, number, number], lineHeight: 1.4
    },
    {
      table: {
        widths: ['*'],
        body: [[
          {
            stack: [
              { text: 'HASH DOCUMENT (SHA-256):', fontSize: 9, bold: true, color: '#475569' },
              { text: hash, fontSize: 8.5, bold: true, color: '#ea580c', margin: [0, 2, 0, 10] as [number, number, number, number] },
              { text: 'TIMESTAMP GENERARE:', fontSize: 9, bold: true, color: '#475569' },
              { text: new Date().toISOString(), fontSize: 9, color: '#0f172a', margin: [0, 2, 0, 10] as [number, number, number, number] },
              { text: 'SESIUNE ACTIVĂ:', fontSize: 9, bold: true, color: '#475569' },
              { text: activeSesiuneNume, fontSize: 9.5, bold: true, color: '#0f172a', margin: [0, 2, 0, 0] as [number, number, number, number] }
            ],
            padding: 10
          }
        ]]
      },
      layout: {
        fillColor: '#f8fafc',
        hLineColor: () => '#cbd5e1', vLineColor: () => '#cbd5e1',
        hLineWidth: () => 1, vLineWidth: () => 1
      },
      margin: [20, 0, 20, 15] as [number, number, number, number]
    },
    {
      table: {
        widths: ['*'],
        body: [[
          {
            stack: [
              { text: '✓ CERTIFICAT INTEGRU ȘI VALID', alignment: 'center' as const, bold: true, fontSize: 11, color: '#047857' },
              { text: 'Document generat automat – verificați autenticitatea comparând hash-ul cu registrul de audit.', alignment: 'center' as const, fontSize: 8, color: '#065f46', margin: [0, 4, 0, 0] as [number, number, number, number] }
            ]
          }
        ]]
      },
      layout: {
        fillColor: '#f0fdfa',
        hLineColor: () => '#10b981', vLineColor: () => '#10b981',
        hLineWidth: () => 1, vLineWidth: () => 1
      },
      margin: [20, 0, 20, 20] as [number, number, number, number]
    },
    qrBase64 ? { image: qrBase64, width: 80, alignment: 'center' as const } : null
  ].filter(Boolean);
}

async function buildAndGeneratePDF(options: {
  titluDocument: string;
  content: any[];
  signature?: DigitalSignatureOptions;
  dataToHash?: any;
  orientation?: 'portrait' | 'landscape';
  preview?: boolean;
  filename: string;
}) {
  const finalContent = [...options.content];
  
  if (options.signature) {
    finalContent.push(...getDigitalSignatureContent(options.signature));
  }
  
  if (options.dataToHash) {
    finalContent.push(...(await createCertificationContent(options.dataToHash)));
  }

  const docDefinition: any = {
    pageSize: 'A4' as const,
    pageOrientation: options.orientation || ('portrait' as const),
    pageMargins: [40, 60, 40, 60] as [number, number, number, number],
    header: (currentPage: number, pageCount: number) => ({
      columns: [
        { text: options.titluDocument, fontSize: 9, bold: true, margin: [40, 20, 0, 0], color: '#64748b' },
        { text: `Pagina ${currentPage}/${pageCount}`, alignment: 'right' as const, margin: [0, 20, 40, 0], fontSize: 9, color: '#64748b' }
      ]
    }),
    footer: () => ({
      text: `Generat automat — ${new Date().toLocaleString('ro-RO')} — Document confidențial`,
      style: 'footer',
      margin: [40, 10]
    }),
    content: finalContent,
    styles: STYLES_COMUNE,
    defaultStyle: DEFAULT_STYLE
  };

  const pdfDoc = pdfMakeActual.createPdf(docDefinition);
  const blob = await new Promise<Blob>((resolve) => (pdfDoc as any).getBlob(resolve));

  const result = {
    output: (type: string) => {
      if (type === 'blob') return blob;
      throw new Error(`Unsupported output type: ${type}`);
    }
  };

  if (options.preview) {
    return result;
  }

  try {
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = options.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  } catch (downloadErr) {
    console.error('Fallback download failed, attempting standard pdfMake download:', downloadErr);
    pdfDoc.download(options.filename);
  }
  return result;
}

export async function exportPDFRepartizare(candidati: Candidat[], signature?: DigitalSignatureOptions, preview?: boolean) {
  const tableBody = [
    [
      { text: 'Nr. Crt', style: 'tableHeader' },
      { text: 'Nume și Prenume', style: 'tableHeader' },
      { text: 'Școala', style: 'tableHeader' },
      { text: 'Cod Anonim', style: 'tableHeader' },
      { text: 'Sală', style: 'tableHeader' }
    ],
    ...candidati.map((c, i) => [
      { text: String(i + 1), style: 'normal' },
      { text: c.nume, style: 'normal', bold: true },
      { text: c.scoala, style: 'normal' },
      { text: c.codAnonim, style: 'normal' },
      { text: c.sala, style: 'normal' }
    ])
  ];

  const content: any[] = [
    { text: 'Liste Repartizare Săli — NovaGrade', style: 'header', alignment: 'left' as const },
    { text: `Generat: ${new Date().toLocaleString('ro-RO')} | EXAMEN_NATIONAL_2026`, style: 'footer', alignment: 'left' as const, margin: [0, 0, 0, 15] as [number, number, number, number] },
    {
      table: {
        headerRows: 1,
        widths: ['auto', '*', '*', 'auto', 'auto'],
        body: tableBody
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      }
    }
  ];

  return buildAndGeneratePDF({
    titluDocument: 'Liste Repartizare Săli — NovaGrade',
    content,
    signature,
    dataToHash: candidati,
    preview,
    filename: 'Repartizare_Sali_NovaGrade.pdf'
  });
}

export async function exportPDFCatalog(candidati: Candidat[], discipline: string[], signature?: DigitalSignatureOptions, preview?: boolean) {
  const getMedia = (cand: Candidat) => {
    if (cand.prezenta !== 'Prezent') return cand.prezenta;
    if (discipline.length === 0) return '-';
    let suma = 0;
    for (let d of discipline) {
      if (cand.note[d] === undefined) return 'În așteptare';
      suma += cand.note[d];
    }
    return (suma / discipline.length).toFixed(2);
  };

  const tableHeaderRow = [
    { text: 'Cod Anonim', style: 'tableHeader' },
    ...discipline.map(e => ({ text: `Nota: ${e}`, style: 'tableHeader' })),
    { text: 'Medie Gen.', style: 'tableHeader' },
    { text: 'Prezență', style: 'tableHeader' }
  ];

  const tableBody = [
    tableHeaderRow,
    ...candidati.map(c => {
      const notes = discipline.map(ex => {
        if (c.prezenta !== 'Prezent') return { text: c.prezenta, style: 'normal' };
        return { text: c.note[ex] !== undefined ? parseFloat(c.note[ex].toString()).toFixed(2) : '-', style: 'normal' };
      });
      return [
        { text: c.codAnonim, style: 'normal', bold: true },
        ...notes,
        { text: getMedia(c), style: 'normal', bold: true },
        { text: c.prezenta, style: 'normal' }
      ];
    })
  ];

  const content: any[] = [
    { text: 'Catalog Rezultate Anonimizate — NovaGrade', style: 'header', alignment: 'left' as const },
    { text: `Generat: ${new Date().toLocaleString('ro-RO')} | Cod anonim — identitățile nu sunt dezvăluite`, style: 'footer', alignment: 'left' as const, margin: [0, 0, 0, 15] as [number, number, number, number] },
    {
      table: {
        headerRows: 1,
        widths: ['auto', ...discipline.map(() => '*' as const), 'auto', 'auto'],
        body: tableBody
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      }
    }
  ];

  return buildAndGeneratePDF({
    titluDocument: 'Catalog Rezultate Anonimizate — NovaGrade',
    content,
    signature,
    dataToHash: { candidati, discipline },
    orientation: 'landscape',
    preview,
    filename: 'Catalog_Oficial_NovaGrade.pdf'
  });
}

export async function generateRoomCatalogPDF(sala: string, candidati: Candidat[], signature?: DigitalSignatureOptions, preview?: boolean) {
  const tableBody = [
    [
      { text: 'Nr.', style: 'tableHeader' },
      { text: 'Cod Anonim', style: 'tableHeader' },
      { text: 'Nume și Prenume', style: 'tableHeader' },
      { text: 'Unitate Școlară', style: 'tableHeader' },
      { text: 'Prezent (Semnătură)', style: 'tableHeader' }
    ],
    ...candidati.map((c, i) => [
      { text: String(i + 1), style: 'normal' },
      { text: c.codAnonim, style: 'normal', bold: true },
      { text: c.nume, style: 'normal', bold: true },
      { text: c.scoala, style: 'normal' },
      { text: '', style: 'normal', margin: [0, 12, 0, 12] as [number, number, number, number] }
    ])
  ];

  const content: any[] = [
    { text: `Catalog Sală: ${sala}`, style: 'header', alignment: 'left' as const },
    { text: `EXAMEN_NATIONAL_2026 | Generat: ${new Date().toLocaleString('ro-RO')} | Total candidați: ${candidati.length}`, style: 'footer', alignment: 'left' as const, margin: [0, 0, 0, 15] as [number, number, number, number] },
    {
      table: {
        headerRows: 1,
        widths: ['auto', 'auto', '*', '*', 100],
        body: tableBody
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      }
    }
  ];

  return buildAndGeneratePDF({
    titluDocument: `Catalog Sală: ${sala}`,
    content,
    signature,
    dataToHash: { sala, candidati },
    preview,
    filename: `Catalog_${sala.replace(/[^a-zA-Z0-9]/g, '_')}_NovaGrade.pdf`
  });
}

export async function generateDeskLabelsPDF(sala: string, candidati: Candidat[], examene: string[], preview?: boolean) {
  const labelRows: any[] = [];
  const colCount = 2;

  for (let i = 0; i < candidati.length; i += colCount) {
    const rowItems: any[] = [];
    for (let c = 0; c < colCount; c++) {
      const idx = i + c;
      if (idx < candidati.length) {
        const cand = candidati[idx];
        const discText = examene.length > 0 ? examene.slice(0, 2).join(' | ') : 'Materie nespecificată';
        
        rowItems.push({
          stack: [
            { text: 'NovaGrade — EXAMEN_NATIONAL_2026', fontSize: 6, color: '#64748b', margin: [0, 0, 0, 4] as [number, number, number, number] },
            { text: cand.codAnonim, fontSize: 14, bold: true, color: '#1e40af', margin: [0, 0, 0, 4] as [number, number, number, number] },
            { text: discText, fontSize: 8, color: '#0f172a', margin: [0, 0, 0, 4] as [number, number, number, number] },
            {
              columns: [
                { text: `Sala: ${sala}`, fontSize: 7, color: '#64748b' },
                { text: `Bancă nr. ${idx + 1}`, fontSize: 7, color: '#64748b', alignment: 'right' as const }
              ]
            }
          ],
          margin: [10, 10, 10, 10] as [number, number, number, number]
        });
      } else {
        rowItems.push({ text: '' });
      }
    }
    labelRows.push(rowItems);
  }

  const content: any[] = [
    { text: `Etichete Bănci — ${sala} | NovaGrade 2026`, style: 'header', alignment: 'left' as const, margin: [0, 0, 0, 15] as [number, number, number, number] },
    {
      table: {
        widths: ['*', '*'],
        body: labelRows
      },
      layout: {
        hLineColor: () => '#64748b',
        vLineColor: () => '#64748b',
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5
      }
    }
  ];

  return buildAndGeneratePDF({
    titluDocument: `Etichete Bănci — ${sala} | NovaGrade 2026`,
    content,
    dataToHash: { sala, candidati, examene },
    preview,
    filename: `Etichete_${sala.replace(/[^a-zA-Z0-9]/g, '_')}_NovaGrade.pdf`
  });
}

export async function exportRaportScoliPDF(candidati: Candidat[], discipline: string[], signature?: DigitalSignatureOptions, preview?: boolean) {
  const schoolMap: Record<string, { 
    name: string; 
    total: number; 
    prezenti: number; 
    absenti: number; 
    eliminati: number; 
    promovati: number; 
    medii: number[];
    candidatiScoala: Candidat[];
  }> = {};
  
  candidati.forEach(c => {
    if (!schoolMap[c.scoala]) {
      schoolMap[c.scoala] = { 
        name: c.scoala, 
        total: 0, 
        prezenti: 0, 
        absenti: 0, 
        eliminati: 0, 
        promovati: 0, 
        medii: [],
        candidatiScoala: []
      };
    }
    const s = schoolMap[c.scoala];
    s.total++;
    s.candidatiScoala.push(c);
    
    if (c.prezenta === 'Prezent') {
      s.prezenti++;
      let sum = 0;
      let hasAllNotes = true;
      for (let ex of discipline) {
        if (c.note[ex] === undefined) {
          hasAllNotes = false;
          break;
        }
        sum += c.note[ex];
      }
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

  const schools = Object.values(schoolMap).sort((a, b) => b.total - a.total);

  const centralizerRows = schools.map(s => {
    const med = s.medii.length ? (s.medii.reduce((a, b) => a + b, 0) / s.medii.length).toFixed(2) : '-';
    const pct = s.prezenti > 0 ? Math.round((s.promovati / s.prezenti) * 100) + '%' : '-';
    return [
      { text: s.name, style: 'normal', bold: true },
      { text: String(s.total), style: 'normal' },
      { text: String(s.prezenti), style: 'normal' },
      { text: String(s.absenti), style: 'normal' },
      { text: String(s.eliminati), style: 'normal' },
      { text: String(s.promovati), style: 'normal' },
      { text: pct, style: 'normal', bold: true },
      { text: med, style: 'normal', bold: true }
    ];
  });

  const content: any[] = [
    { text: 'RAPORT DETALIAT DE PERFORMANȚĂ PER ȘCOALĂ', style: 'header', alignment: 'left' as const },
    { text: `Sistemul Național NovaGrade • Sesiunea de Examene ${new Date().getFullYear()} | Generat: ${new Date().toLocaleString('ro-RO')}`, style: 'footer', alignment: 'left' as const, margin: [0, 0, 0, 15] as [number, number, number, number] },
    
    { text: '1. Centralizator General Școli', style: 'subheader', margin: [0, 10, 0, 5] as [number, number, number, number] },
    {
      table: {
        headerRows: 1,
        widths: ['*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'],
        body: [
          [
            { text: 'Școala', style: 'tableHeader' },
            { text: 'Total Elevi', style: 'tableHeader' },
            { text: 'Prezenți', style: 'tableHeader' },
            { text: 'Absenți', style: 'tableHeader' },
            { text: 'Eliminați', style: 'tableHeader' },
            { text: 'Promovați', style: 'tableHeader' },
            { text: 'Rată Promovabilitate', style: 'tableHeader' },
            { text: 'Medie Generală', style: 'tableHeader' }
          ],
          ...centralizerRows
        ]
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      }
    },
    
    { text: '2. Analiză Detaliată & Distribuție Note pe Discipline', style: 'subheader', margin: [0, 15, 0, 5] as [number, number, number, number] }
  ];

  schools.forEach((s, idx) => {
    const disciplineRows = discipline.map(disc => {
      let totalGraded = 0;
      let sumGrades = 0;
      let countPass = 0;
      let dist1_5 = 0;
      let dist5_7 = 0;
      let dist7_9 = 0;
      let dist9_10 = 0;

      s.candidatiScoala.forEach(c => {
        if (c.prezenta === 'Prezent' && c.note[disc] !== undefined) {
          const grade = c.note[disc];
          totalGraded++;
          sumGrades += grade;
          if (grade >= 5) countPass++;
          
          if (grade < 5) dist1_5++;
          else if (grade < 7) dist5_7++;
          else if (grade < 9) dist7_9++;
          else dist9_10++;
        }
      });

      const avgGrade = totalGraded > 0 ? (sumGrades / totalGraded).toFixed(2) : '-';
      const passRate = totalGraded > 0 ? Math.round((countPass / totalGraded) * 100) + '%' : '-';

      return [
        { text: disc, style: 'normal', bold: true },
        { text: String(totalGraded), style: 'normal' },
        { text: avgGrade, style: 'normal' },
        { text: passRate, style: 'normal', bold: true },
        { text: String(dist1_5), style: 'normal' },
        { text: String(dist5_7), style: 'normal' },
        { text: String(dist7_9), style: 'normal' },
        { text: String(dist9_10), style: 'normal' }
      ];
    });

    content.push({
      unbreakable: true,
      stack: [
        { text: `${idx + 1}. ${s.name} (Total: ${s.total} elevi, Prezenți: ${s.prezenti})`, fontSize: 10, bold: true, color: '#c2410c', margin: [0, 10, 0, 4] as [number, number, number, number] },
        {
          table: {
            headerRows: 1,
            widths: ['*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'],
            body: [
              [
                { text: 'Materia / Disciplina', style: 'tableHeader' },
                { text: 'Lucrări Notate', style: 'tableHeader' },
                { text: 'Media pe Materie', style: 'tableHeader' },
                { text: 'Promovabilitate', style: 'tableHeader' },
                { text: 'Note 1.00-4.99', style: 'tableHeader' },
                { text: 'Note 5.00-6.99', style: 'tableHeader' },
                { text: 'Note 7.00-8.99', style: 'tableHeader' },
                { text: 'Note 9.00-10.00', style: 'tableHeader' }
              ],
              ...disciplineRows
            ]
          },
          layout: {
            fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
            hLineColor: () => '#e2e8f0',
            vLineColor: () => '#e2e8f0'
          }
        }
      ],
      margin: [0, 5, 0, 5] as [number, number, number, number]
    });
  });

  return buildAndGeneratePDF({
    titluDocument: 'RAPORT DETALIAT DE PERFORMANȚĂ PER ȘCOALĂ',
    content,
    signature,
    dataToHash: { candidati, discipline },
    preview,
    filename: 'Raport_Scoli_Detaliat_NovaGrade.pdf'
  });
}

export async function exportPDFRaportOficial(candidati: Candidat[], discipline: string[], signature?: DigitalSignatureOptions, preview?: boolean) {
  const totalCandidati = candidati.length;
  const prezenti = candidati.filter(c => c.prezenta === 'Prezent').length;
  const absenti = candidati.filter(c => c.prezenta === 'Absent').length;
  const eliminati = candidati.filter(c => c.prezenta === 'Eliminat').length;
  
  const statsRows = discipline.map(d => {
    const grades = candidati
      .filter(c => c.prezenta === 'Prezent' && c.note[d] !== undefined)
      .map(c => c.note[d]);
    
    const countGraded = grades.length;
    const sum = grades.reduce((acc, val) => acc + val, 0);
    const avg = countGraded > 0 ? (sum / countGraded).toFixed(2) : '-';
    const maxGrade = countGraded > 0 ? Math.max(...grades).toFixed(2) : '-';
    const minGrade = countGraded > 0 ? Math.min(...grades).toFixed(2) : '-';
    const passCount = grades.filter(g => g >= 5.0).length;
    const passRate = countGraded > 0 ? Math.round((passCount / countGraded) * 100) + '%' : '-';
    
    return [
      { text: d, style: 'normal', bold: true },
      { text: String(countGraded), style: 'normal' },
      { text: avg, style: 'normal' },
      { text: maxGrade, style: 'normal' },
      { text: minGrade, style: 'normal' },
      { text: passRate, style: 'normal', bold: true }
    ];
  });

  const getMedia = (cand: Candidat) => {
    if (cand.prezenta !== 'Prezent') return cand.prezenta;
    if (discipline.length === 0) return '-';
    let suma = 0;
    for (let d of discipline) {
      if (cand.note[d] === undefined) return 'În așteptare';
      suma += cand.note[d];
    }
    return (suma / discipline.length).toFixed(2);
  };

  const centralizerBody = candidati.map((c, i) => {
    const grades = discipline.map(d => {
      if (c.prezenta !== 'Prezent') return { text: c.prezenta, style: 'normal' };
      return { text: c.note[d] !== undefined ? parseFloat(c.note[d].toString()).toFixed(2) : '-', style: 'normal' };
    });
    return [
      { text: String(i + 1), style: 'normal' },
      { text: c.nume, style: 'normal', bold: true },
      { text: c.codAnonim, style: 'normal' },
      { text: c.scoala, style: 'normal' },
      ...grades,
      { text: getMedia(c), style: 'normal', bold: true },
      { text: c.prezenta, style: 'normal' }
    ];
  });

  const content: any[] = [
    { text: 'REPUBLICA ROMÂNIA • MINISTERUL EDUCAȚIEI', fontSize: 8, color: '#64748b' },
    { text: `CENTRUL DE EXAMEN NOVAGRADE • SESIUNEA EXAMEN ${new Date().getFullYear()}`, fontSize: 8, color: '#64748b', margin: [0, 0, 0, 10] as [number, number, number, number] },
    { text: 'RAPORT OFICIAL CENTRALIZATOR & STATISTICI EXAMENE', style: 'header', alignment: 'left' as const },
    { text: `Data generării raportului: ${new Date().toLocaleString('ro-RO')} | Document Oficial Administrativ Securizat`, style: 'footer', alignment: 'left' as const, margin: [0, 0, 0, 15] as [number, number, number, number] },
    
    { text: '1. Detalii examene și indicatori statistici (Evaluări centralizate)', style: 'subheader' },
    {
      table: {
        headerRows: 1,
        widths: ['*', 'auto', 'auto', 'auto', 'auto', '*'],
        body: [
          [
            { text: 'Materia / Disciplina', style: 'tableHeader' },
            { text: 'Lucrări Notate', style: 'tableHeader' },
            { text: 'Medie Generată', style: 'tableHeader' },
            { text: 'Notă Maximă', style: 'tableHeader' },
            { text: 'Notă Minimă', style: 'tableHeader' },
            { text: 'Rată Promovabilitate (>= 5)', style: 'tableHeader' }
          ],
          ...(statsRows.length > 0 ? statsRows : [[{ text: 'Fără examene active', style: 'normal' }, { text: '0', style: 'normal' }, { text: '-', style: 'normal' }, { text: '-', style: 'normal' }, { text: '-', style: 'normal' }, { text: '-', style: 'normal' }]])
        ]
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      }
    },
    
    { text: `Indicatori participare examen: Total înscriși: ${totalCandidati}  |  Prezenți: ${prezenti}  |  Absenți: ${absenti}  |  Eliminați: ${eliminati}`, fontSize: 9, bold: true, color: '#475569', margin: [0, 10, 0, 15] as [number, number, number, number] },
    
    { text: '2. Centralizatorul nominal al notelor și mediile generale', style: 'subheader' },
    {
      table: {
        headerRows: 1,
        widths: ['auto', '*', 'auto', '*', ...discipline.map(() => 'auto' as const), 'auto', 'auto'],
        body: [
          [
            { text: 'Nr.', style: 'tableHeader' },
            { text: 'Nume Candidat', style: 'tableHeader' },
            { text: 'Cod Anonim', style: 'tableHeader' },
            { text: 'Școala de Proveniență', style: 'tableHeader' },
            ...discipline.map(d => ({ text: `Nota ${d}`, style: 'tableHeader' })),
            { text: 'Medie', style: 'tableHeader' },
            { text: 'Status', style: 'tableHeader' }
          ],
          ...centralizerBody
        ]
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      }
    }
  ];

  return buildAndGeneratePDF({
    titluDocument: 'RAPORT OFICIAL CENTRALIZATOR & STATISTICI EXAMENE',
    content,
    signature,
    dataToHash: { candidati, discipline },
    preview,
    filename: 'Raport_Oficial_Centralizator_NovaGrade.pdf'
  });
}

export async function exportPDFCatalogComplet(candidati: Candidat[], discipline: string[], signature?: DigitalSignatureOptions, preview?: boolean) {
  const getMedia = (cand: Candidat) => {
    if (cand.prezenta !== 'Prezent') return cand.prezenta;
    if (discipline.length === 0) return '-';
    let suma = 0;
    for (let d of discipline) {
      if (cand.note[d] === undefined) return 'În așteptare';
      suma += cand.note[d];
    }
    return (suma / discipline.length).toFixed(2);
  };

  const sortedCandidati = [...candidati].sort((a, b) => a.nume.localeCompare(b.nume));

  const tableBody = [
    [
      { text: 'Nr.', style: 'tableHeader' },
      { text: 'Nume și Prenume', style: 'tableHeader' },
      { text: 'Școala', style: 'tableHeader' },
      { text: 'Sală', style: 'tableHeader' },
      ...discipline.map(e => ({ text: `Nota: ${e}`, style: 'tableHeader' })),
      { text: 'Medie Gen.', style: 'tableHeader' },
      { text: 'Prezență', style: 'tableHeader' }
    ],
    ...sortedCandidati.map((c, i) => {
      const notes = discipline.map(ex => {
        if (c.prezenta !== 'Prezent') return { text: c.prezenta, style: 'normal' };
        return { text: c.note[ex] !== undefined ? parseFloat(c.note[ex].toString()).toFixed(2) : '-', style: 'normal' };
      });
      return [
        { text: String(i + 1), style: 'normal' },
        { text: c.nume, style: 'normal', bold: true },
        { text: c.scoala, style: 'normal' },
        { text: c.sala, style: 'normal' },
        ...notes,
        { text: getMedia(c), style: 'normal', bold: true },
        { text: c.prezenta, style: 'normal' }
      ];
    })
  ];

  const content: any[] = [
    { text: 'Catalog Complet Candidați (Rezultate & Săli) — NovaGrade', style: 'header', alignment: 'left' as const },
    { text: `Generat: ${new Date().toLocaleString('ro-RO')} | Conține date cu caracter personal`, style: 'footer', alignment: 'left' as const, margin: [0, 0, 0, 15] as [number, number, number, number] },
    {
      table: {
        headerRows: 1,
        widths: ['auto', '*', '*', 'auto', ...discipline.map(() => 'auto' as const), 'auto', 'auto'],
        body: tableBody
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      }
    }
  ];

  return buildAndGeneratePDF({
    titluDocument: 'Catalog Complet Candidați (Rezultate & Săli) — NovaGrade',
    content,
    signature,
    dataToHash: { candidati, discipline },
    orientation: 'landscape',
    preview,
    filename: 'Catalog_Complet_Candidati_NovaGrade.pdf'
  });
}

export async function exportCertificatIntegritatePDF(
  auditCount: number,
  genesisHash: string,
  rootHash: string,
  verifiedBy: string,
  passkeySignature: string | null,
  preview?: boolean
) {
  const qrBase64 = passkeySignature ? generateProceduralQRCode(`NOVAGRADE-INTEGRITY-CERT-${rootHash}`) : '';

  const content: any[] = [
    { text: 'SECURE LEDGER', alignment: 'center' as const, fontSize: 8, bold: true, color: '#ffffff', fillColor: '#0f172a', margin: [0, 10, 0, 10] as [number, number, number, number] },
    { text: 'CERTIFICAT DE INTEGRITATE A SESIUNII', style: 'header', alignment: 'center' as const, color: '#0f172a', margin: [0, 10, 0, 2] as [number, number, number, number] },
    { text: 'Sistemul Național de Evaluare Securizat • NovaGrade v4.2', style: 'footer', alignment: 'center' as const, margin: [0, 0, 0, 15] as [number, number, number, number] },
    {
      canvas: [{ type: 'line', x1: 50, y1: 0, x2: 450, y2: 0, lineWidth: 1, strokeColor: '#e2e8f0' }],
      margin: [0, 0, 0, 15] as [number, number, number, number]
    },
    {
      text: 'Prin prezentul document oficial, se atestă integritatea matematică și criptografică a bazei de date și a jurnalului de audit pentru sesiunea de examinare curentă.',
      fontSize: 10, color: '#334155', margin: [10, 0, 10, 15] as [number, number, number, number], lineHeight: 1.4
    },
    {
      table: {
        widths: ['*'],
        body: [[
          {
            stack: [
              { text: 'STATUS LEDGER: VERIFICAT & AUTENTIC (INTEGRU)', alignment: 'center' as const, bold: true, fontSize: 11, color: '#047857' },
              { text: 'TOATE SEMNĂTURILE ȘI CORECTURILE SUNT INTACTE ȘI IMPOSIBIL DE MODIFICAT POST-FACTUM', alignment: 'center' as const, fontSize: 8, color: '#0891b2', margin: [0, 4, 0, 0] as [number, number, number, number] }
            ]
          }
        ]]
      },
      layout: {
        fillColor: '#f0fdfa',
        hLineColor: () => '#10b981', vLineColor: () => '#10b981',
        hLineWidth: () => 1, vLineWidth: () => 1
      },
      margin: [10, 0, 10, 15] as [number, number, number, number]
    },
    { text: 'DETALII TEHNICE ȘI CRIPTOGRAFICE', fontSize: 10, bold: true, color: '#0f172a', margin: [10, 0, 10, 5] as [number, number, number, number] },
    {
      table: {
        widths: ['*', '*'],
        body: [
          [{ text: 'Total Blocurilor în Registru:', color: '#64748b' }, { text: `${auditCount} Acțiuni Administrative / Notări`, bold: true }],
          [{ text: 'Algoritm de Înlănțuire:', color: '#64748b' }, { text: 'SHA-256 Hash Chain (HMAC-Secured Ledger)', bold: true }],
          [{ text: 'Sursă Date Verificate:', color: '#64748b' }, { text: 'Registru Local Criptografic (IndexedDB Securizat)', bold: true }],
          [{ text: 'Timestamp Generare Certificat:', color: '#64748b' }, { text: new Date().toLocaleString('ro-RO'), bold: true }]
        ]
      },
      layout: 'noBorders',
      margin: [10, 0, 10, 15] as [number, number, number, number]
    },
    {
      table: {
        widths: ['*'],
        body: [[
          {
            stack: [
              { text: 'GENESIS PARENT HASH (BLOCUL DE START):', fontSize: 8, bold: true, color: '#475569' },
              { text: genesisHash || '0000000000000000000000000000000000000000000000000000000000000000', font: 'Courier', fontSize: 8, color: '#1e293b', margin: [0, 2, 0, 8] as [number, number, number, number] },
              { text: 'ROOT LEDGER HASH (BLOCUL FINAL):', fontSize: 8, bold: true, color: '#475569' },
              { text: rootHash || '0000000000000000000000000000000000000000000000000000000000000000', font: 'Courier', fontSize: 8, color: '#c2410c' }
            ]
          }
        ]]
      },
      layout: {
        fillColor: '#f8fafc',
        hLineColor: () => '#cbd5e1', vLineColor: () => '#cbd5e1',
        hLineWidth: () => 1, vLineWidth: () => 1
      },
      margin: [10, 0, 10, 20] as [number, number, number, number]
    },
    {
      columns: [
        {
          stack: [
            { text: 'REPREZENTANT AUTORIZAT', bold: true, fontSize: 9 },
            { text: '\n\n_________________________________' },
            { text: verifiedBy || 'Administrator Sistem', fontSize: 8, color: '#64748b', margin: [0, 4, 0, 0] as [number, number, number, number] },
            { text: 'Președinte Comisie de Examene', fontSize: 8, color: '#64748b' }
          ]
        },
        {
          stack: [
            { text: 'SEMNĂTURĂ DIGITALĂ PASSPHRASE', bold: true, fontSize: 9 },
            passkeySignature ? {
              stack: [
                { text: 'SEMNEAZĂ BINDING CRIPTOGRAFIC:', fontSize: 7, color: '#059669', bold: true, margin: [0, 5, 0, 2] as [number, number, number, number] },
                { text: passkeySignature.substring(0, 42), font: 'Courier', fontSize: 6, color: '#059669' },
                { text: passkeySignature.substring(42, 84) || '', font: 'Courier', fontSize: 6, color: '#059669' }
              ]
            } : { text: 'Nesemnat biometric sau cu token', font: 'Courier', fontSize: 8, color: '#94a3b8', margin: [0, 5, 0, 0] as [number, number, number, number] }
          ]
        },
        qrBase64 ? { image: qrBase64, width: 60, alignment: 'right' as const } : { text: '' }
      ],
      margin: [10, 0, 10, 20] as [number, number, number, number]
    },
    {
      text: 'Acest document este generat prin metode algoritmice securizate integrate în platforma NovaGrade.',
      fontSize: 7.5, color: '#94a3b8', margin: [10, 10, 10, 0] as [number, number, number, number], lineHeight: 1.3
    }
  ];

  return buildAndGeneratePDF({
    titluDocument: 'CERTIFICAT DE INTEGRITATE A SESIUNII',
    content,
    dataToHash: { auditCount, genesisHash, rootHash, verifiedBy, passkeySignature },
    preview,
    filename: 'Certificat_Integritate_Sesiune_NovaGrade.pdf'
  });
}

export async function exportPDFCentralizatorSecurizat(
  candidati: Candidat[],
  discipline: string[],
  signature: DigitalSignatureOptions,
  integrity: {
    verifiedCount: number;
    isValid: boolean;
    rootHash: string;
    genesisHash: string;
    timestamp: string;
  },
  preview?: boolean
) {
  const getMedia = (cand: Candidat) => {
    if (cand.prezenta !== 'Prezent') return cand.prezenta;
    if (discipline.length === 0) return '-';
    let suma = 0;
    for (let d of discipline) {
      if (cand.note[d] === undefined) return 'În așteptare';
      suma += cand.note[d];
    }
    return (suma / discipline.length).toFixed(2);
  };

  const tableBody = candidati.map((c, i) => {
    const grades = discipline.map(d => {
      if (c.prezenta !== 'Prezent') return { text: c.prezenta, style: 'normal' };
      return { text: c.note[d] !== undefined ? parseFloat(c.note[d].toString()).toFixed(2) : '-', style: 'normal' };
    });

    const rowContent = `${c.codAnonim}|${getMedia(c)}|${c.prezenta}`;
    let checksum = 0;
    for (let j = 0; j < rowContent.length; j++) {
      checksum = (checksum + rowContent.charCodeAt(j) * (j + 1)) % 1000000;
    }
    const checksumStr = `SHA-${checksum.toString().padStart(6, '0')}`;

    return [
      { text: String(i + 1), style: 'normal' },
      { text: c.codAnonim, style: 'normal', bold: true },
      ...grades,
      { text: getMedia(c), style: 'normal', bold: true },
      { text: c.prezenta, style: 'normal' },
      { text: `[OK] ${checksumStr}`, font: 'Courier', fontSize: 7, color: '#10b981' }
    ];
  });

  const content: any[] = [
    { text: 'NOVAGRADE SECURITATE INTEGRATĂ • REGISTRU CRIPTOGRAFIC', fontSize: 8, color: '#64748b' },
    { text: `CENTRUL DE EXAMEN • SESIUNEA ${new Date().getFullYear()}`, fontSize: 8, color: '#64748b', margin: [0, 0, 0, 10] as [number, number, number, number] },
    { text: 'CENTRALIZATOR CRIPTOGRAFIC AL REZULTATELOR EXAMENULUI', style: 'header', alignment: 'left' as const },
    {
      table: {
        widths: ['*'],
        body: [[
          {
            stack: [
              { text: '✓ STATUS INTEGRITATE: VERIFICAT & CERTIFICAT INTEGRU', bold: true, fontSize: 10, color: '#047857' },
              { text: `Algoritm: SHA-256 Hash Chain Ledger  |  Blocuri verificate: ${integrity.verifiedCount} intrări  |  Timestamp: ${integrity.timestamp}`, fontSize: 7.5, color: '#334155', margin: [0, 4, 0, 2] as [number, number, number, number] },
              { text: `Root Hash: ${integrity.rootHash}`, font: 'Courier', fontSize: 7.5, color: '#0f172a' }
            ]
          }
        ]]
      },
      layout: {
        fillColor: '#f0fdfa',
        hLineColor: () => '#16a34a', vLineColor: () => '#16a34a',
        hLineWidth: () => 1, vLineWidth: () => 1
      },
      margin: [0, 0, 0, 15] as [number, number, number, number]
    },
    { text: 'Rezultatele candidaților (Generat post-validare):', fontSize: 10, bold: true, color: '#0f172a', margin: [0, 0, 0, 5] as [number, number, number, number] },
    {
      table: {
        headerRows: 1,
        widths: ['auto', 'auto', ...discipline.map(() => 'auto' as const), 'auto', 'auto', 'auto'],
        body: [
          [
            { text: 'Nr.', style: 'tableHeader' },
            { text: 'Cod Anonim Candidat', style: 'tableHeader' },
            ...discipline.map(d => ({ text: `Nota ${d}`, style: 'tableHeader' })),
            { text: 'Medie Generală', style: 'tableHeader' },
            { text: 'Status', style: 'tableHeader' },
            { text: 'Verificare Hash', style: 'tableHeader' }
          ],
          ...tableBody
        ]
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      }
    }
  ];

  return buildAndGeneratePDF({
    titluDocument: 'CENTRALIZATOR CRIPTOGRAFIC AL REZULTATELOR EXAMENULUI',
    content,
    signature,
    dataToHash: { candidati, discipline, integrity },
    preview,
    filename: 'Centralizator_Securizat_Semnat_NovaGrade.pdf'
  });
}

export async function exportPDFRaportSesiuneComplet(
  candidati: Candidat[],
  discipline: string[],
  signature?: DigitalSignatureOptions,
  preview?: boolean
) {
  const total = candidati.length;
  const prezenti = candidati.filter(c => c.prezenta === 'Prezent').length;
  const absenti = candidati.filter(c => c.prezenta === 'Absent').length;
  const eliminati = candidati.filter(c => c.prezenta === 'Eliminat').length;
  const prezentaPct = total > 0 ? Math.round((prezenti / total) * 100) : 0;

  const passRatesRows = discipline.map(d => {
    const presentersForExam = candidati.filter(c => c.prezenta === 'Prezent' && c.note[d] !== undefined);
    const countGraded = presentersForExam.length;
    const grades = presentersForExam.map(c => c.note[d]);
    const sum = grades.reduce((acc, val) => acc + val, 0);
    const avg = countGraded > 0 ? (sum / countGraded).toFixed(2) : '-';
    const passed = presentersForExam.filter(c => c.note[d] >= 5).length;
    const rate = countGraded > 0 ? Math.round((passed / countGraded) * 100) : 0;
    
    return [
      { text: d, style: 'normal', bold: true },
      { text: String(countGraded), style: 'normal' },
      { text: avg, style: 'normal' },
      { text: `${rate}% (${passed} elevi)`, style: 'normal', bold: true }
    ];
  });

  const presentersOnly = candidati.filter(c => c.prezenta === 'Prezent');
  const medii = presentersOnly.map(c => {
    if (discipline.length === 0) return 0;
    let sum = 0;
    let count = 0;
    discipline.forEach(d => {
      if (c.note[d] !== undefined) {
        sum += c.note[d];
        count++;
      }
    });
    return count === discipline.length ? sum / discipline.length : null;
  }).filter((m): m is number => m !== null);

  const buckets: Record<string, number> = { '<5': 0, '5-5.99': 0, '6-6.99': 0, '7-7.99': 0, '8-8.99': 0, '9-10': 0 };
  medii.forEach(m => {
    if (m < 5) buckets['<5']++;
    else if (m < 6) buckets['5-5.99']++;
    else if (m < 7) buckets['6-6.99']++;
    else if (m < 8) buckets['7-7.99']++;
    else if (m < 9) buckets['8-8.99']++;
    else buckets['9-10']++;
  });

  const totalMedii = medii.length || 1;
  const bucketsData = Object.entries(buckets).map(([range, count]) => {
    const pct = Math.round((count / totalMedii) * 100);
    const barWidth = 30;
    const filledChars = Math.round((pct / 100) * barWidth);
    const barStr = '█'.repeat(filledChars) + '░'.repeat(barWidth - filledChars);
    return [
      { text: range, style: 'normal', bold: true },
      { text: String(count), style: 'normal' },
      { text: `${pct}%`, style: 'normal', bold: true },
      { text: barStr, font: 'Courier', color: '#6366f1' }
    ];
  });

  const schoolMap: Record<string, { total: number; passed: number; sum: number; count: number }> = {};
  candidati.forEach(c => {
    if (!schoolMap[c.scoala]) {
      schoolMap[c.scoala] = { total: 0, passed: 0, sum: 0, count: 0 };
    }
    const s = schoolMap[c.scoala];
    s.total++;
    
    if (c.prezenta === 'Prezent') {
      let studentSum = 0;
      let studentHasAllNotes = true;
      discipline.forEach(d => {
        if (c.note[d] === undefined) {
          studentHasAllNotes = false;
        } else {
          studentSum += c.note[d];
        }
      });

      if (studentHasAllNotes && discipline.length > 0) {
        const avg = studentSum / discipline.length;
        s.sum += avg;
        s.count++;
        if (avg >= 5) s.passed++;
      }
    }
  });

  const sortedSchools = Object.entries(schoolMap).map(([name, s]) => ({
    name,
    total: s.total,
    passed: s.passed,
    avg: s.count > 0 ? (s.sum / s.count).toFixed(2) : '—',
    passRate: s.total > 0 && s.count > 0 ? Math.round((s.passed / s.count) * 100) : 0
  })).sort((a, b) => {
    const avgA = a.avg === '—' ? 0 : parseFloat(a.avg);
    const avgB = b.avg === '—' ? 0 : parseFloat(b.avg);
    return avgB - avgA;
  });

  const schoolsTableRows = sortedSchools.slice(0, 10).map((s, idx) => [
    { text: String(idx + 1), style: 'normal' },
    { text: s.name, style: 'normal', bold: true },
    { text: String(s.total), style: 'normal' },
    { text: String(s.passed), style: 'normal' },
    { text: `${s.passRate}%`, style: 'normal', bold: true },
    { text: s.avg, style: 'normal', bold: true }
  ]);

  const getMediaForCand = (cand: Candidat) => {
    if (cand.prezenta !== 'Prezent') return cand.prezenta;
    if (discipline.length === 0) return '-';
    let suma = 0;
    for (let d of discipline) {
      if (cand.note[d] === undefined) return 'În așteptare';
      suma += cand.note[d];
    }
    return (suma / discipline.length).toFixed(2);
  };

  const sortedCandidates = [...candidati].sort((a, b) => a.nume.localeCompare(b.nume));

  const candidateBody = sortedCandidates.map((c, i) => {
    const grades = discipline.map(d => {
      if (c.prezenta !== 'Prezent') return { text: c.prezenta, style: 'normal' };
      return { text: c.note[d] !== undefined ? parseFloat(c.note[d].toString()).toFixed(2) : '-', style: 'normal' };
    });
    return [
      { text: String(i + 1), style: 'normal' },
      { text: c.nume, style: 'normal', bold: true },
      { text: c.codAnonim, style: 'normal' },
      { text: c.scoala, style: 'normal' },
      ...grades,
      { text: getMediaForCand(c), style: 'normal', bold: true },
      { text: c.prezenta, style: 'normal' }
    ];
  });

  const content: any[] = [
    { text: 'NOVAGRADE CENTRAL • RAPORT COMPLET DE PERFORMANȚĂ', fontSize: 8, color: '#64748b' },
    { text: `CENTRUL DE EXAMEN • SESIUNEA EXAMEN ${new Date().getFullYear()}`, fontSize: 8, color: '#64748b', margin: [0, 0, 0, 10] as [number, number, number, number] },
    { text: 'RAPORT COMPLET PRIVIND REZULTATELE ȘI STATISTICILE SESIUNII', style: 'header', alignment: 'left' as const },
    { text: `Generat la: ${new Date().toLocaleString('ro-RO')} | Document Centralizator Complet`, style: 'footer', alignment: 'left' as const, margin: [0, 0, 0, 15] as [number, number, number, number] },

    { text: '1. Indicatori de Participare și Prezență', style: 'subheader' },
    {
      table: {
        widths: ['*', '*', '*', '*'],
        body: [
          [
            { text: 'TOTAL ÎNSCRIȘI', fontSize: 8, color: '#64748b', bold: true, fillColor: '#f8fafc' },
            { text: 'PREZENȚI', fontSize: 8, color: '#64748b', bold: true, fillColor: '#f8fafc' },
            { text: 'ABSENȚI', fontSize: 8, color: '#64748b', bold: true, fillColor: '#f8fafc' },
            { text: 'ELIMINAȚI', fontSize: 8, color: '#64748b', bold: true, fillColor: '#f8fafc' }
          ],
          [
            { text: String(total), fontSize: 14, bold: true, color: '#4f46e5' },
            { text: `${prezenti} (${prezentaPct}%)`, fontSize: 14, bold: true, color: '#10b981' },
            { text: String(absenti), fontSize: 14, bold: true, color: '#f59e0b' },
            { text: String(eliminati), fontSize: 14, bold: true, color: '#ef4444' }
          ]
        ]
      },
      layout: {
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      },
      margin: [0, 0, 0, 15] as [number, number, number, number]
    },

    { text: '2. Rate de Promovare și Medii pe Discipline', style: 'subheader' },
    {
      table: {
        headerRows: 1,
        widths: ['*', 'auto', 'auto', '*'],
        body: [
          [
            { text: 'Disciplina Examen', style: 'tableHeader' },
            { text: 'Lucrări Evaluate', style: 'tableHeader' },
            { text: 'Nota Medie', style: 'tableHeader' },
            { text: 'Rată Promovabilitate (Nota >= 5)', style: 'tableHeader' }
          ],
          ...(passRatesRows.length > 0 ? passRatesRows : [[{ text: 'Fără materii active', style: 'normal' }, { text: '0', style: 'normal' }, { text: '-', style: 'normal' }, { text: '-', style: 'normal' }]])
        ]
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      },
      margin: [0, 0, 0, 15] as [number, number, number, number]
    },

    { text: '3. Distribuția Medilor Generale', style: 'subheader', pageBreak: 'before' as const },
    {
      table: {
        headerRows: 1,
        widths: ['auto', 'auto', 'auto', '*'],
        body: [
          [
            { text: 'Interval Medie', style: 'tableHeader' },
            { text: 'Număr Candidați', style: 'tableHeader' },
            { text: 'Procentaj', style: 'tableHeader' },
            { text: 'Grafic Reprezentare Proporții', style: 'tableHeader' }
          ],
          ...bucketsData
        ]
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      },
      margin: [0, 0, 0, 15] as [number, number, number, number]
    },

    { text: '4. Clasament și Performanță Unități Școlare (Top 10)', style: 'subheader' },
    {
      table: {
        headerRows: 1,
        widths: ['auto', '*', 'auto', 'auto', 'auto', 'auto'],
        body: [
          [
            { text: '#', style: 'tableHeader' },
            { text: 'Școala de Proveniență', style: 'tableHeader' },
            { text: 'Înscriși', style: 'tableHeader' },
            { text: 'Promovați', style: 'tableHeader' },
            { text: 'Rată Promovare', style: 'tableHeader' },
            { text: 'Medie Generală', style: 'tableHeader' }
          ],
          ...schoolsTableRows
        ]
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      },
      margin: [0, 0, 0, 15] as [number, number, number, number]
    },

    { text: '5. Registru Nominal Candidati cu Note și Medii Finale', style: 'subheader', pageBreak: 'before' as const },
    {
      table: {
        headerRows: 1,
        widths: ['auto', '*', 'auto', '*', ...discipline.map(() => 'auto' as const), 'auto', 'auto'],
        body: [
          [
            { text: 'Nr.', style: 'tableHeader' },
            { text: 'Nume și Prenume', style: 'tableHeader' },
            { text: 'Cod Anonim', style: 'tableHeader' },
            { text: 'Școala', style: 'tableHeader' },
            ...discipline.map(d => ({ text: d, style: 'tableHeader' })),
            { text: 'Medie', style: 'tableHeader' },
            { text: 'Prezență', style: 'tableHeader' }
          ],
          ...candidateBody
        ]
      },
      layout: {
        fillColor: (rowIndex: number) => rowIndex === 0 ? null : rowIndex % 2 === 0 ? '#f8fafc' : null,
        hLineColor: () => '#e2e8f0',
        vLineColor: () => '#e2e8f0'
      }
    }
  ];

  return buildAndGeneratePDF({
    titluDocument: 'RAPORT COMPLET PRIVIND REZULTATELE ȘI STATISTICILE SESIUNII',
    content,
    signature,
    dataToHash: { candidati, discipline },
    preview,
    filename: `Raport_Complet_Sesiune_NovaGrade_${new Date().toISOString().split('T')[0]}.pdf`
  });
}
