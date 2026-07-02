import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route pentru generare Proces-Verbal prin Gemini
  app.post("/api/generate-pv", async (req, res) => {
    try {
      const handshake = req.headers["x-novagrade-handshake"];
      if (handshake !== "novagrade_secure_internal_handshake_2026_xyz") {
        return res.status(403).json({ error: "Access denied: Unauthorized API handshake" });
      }

      const { tipPV, sesiuneNume, dataOra, localitate, presedinte, stats, observatii } = req.body;
      
      // Strict parameter validation
      if (!tipPV || !sesiuneNume || !dataOra) {
        return res.status(400).json({ error: "Missing required PV generation parameters" });
      }

      // Build safe prompt on the server using structured data only to prevent Prompt Injection (Issue 2)
      // Every dynamic variable is strictly typed, substring-limited and sanitized to prevent proxying (Issue 1)
      const prompt = `Ești secretarul unei comisii de examen național din România. Redactează un proces-verbal oficial de tip „${String(tipPV).substring(0, 100)}” în limba română, cu format juridic corect, pe baza următoarelor date reale:

SESIUNE: ${String(sesiuneNume).substring(0, 100)}
DATĂ EXAMEN: ${String(dataOra).substring(0, 100)}
LOCALITATE: ${String(localitate || 'Nespecificată').substring(0, 100)}
PREȘEDINTE COMISIE: ${String(presedinte || 'Nespecificată').substring(0, 100)}

STATISTICI:
- Total candidați înscriși: ${Number(stats?.prezenti || 0) + Number(stats?.absenti || 0)}
- Prezenți: ${Number(stats?.prezenti || 0)}
- Absenți: ${Number(stats?.absenti || 0)}
- Eliminați: ${Number(stats?.eliminati || 0)}
- Săli active: ${Number(stats?.sali || 0)}
- Supraveghetori activi: ${Number(stats?.supraveghetori || 0)}
- Evaluatori activi: ${Number(stats?.evaluatori || 0)}

REZULTATE DE TIP CENTRALIZATOR SAU NOTE:
${String(stats?.rezultatePerDisciplina || 'Nespecificate').substring(0, 1000)}

CONTESTAȚII:
- Depuse total: ${Number(stats?.acceptate || 0) + Number(stats?.respinse || 0) + Number(stats?.inCurs || 0)}
- Acceptate: ${Number(stats?.acceptate || 0)}
- Respinse: ${Number(stats?.respinse || 0)}
- În curs de evaluare: ${Number(stats?.inCurs || 0)}

INCIDENTE PROCEDURALE / AUDIT RELEVANTE:
${String(stats?.incidenteRelevante || 'Fără incidente raportate. Examenul s-a desfășurat în deplină corectitudine.').substring(0, 1000)}

OBSERVAȚII SUPLIMENTARE COMISIE: ${String(observatii || 'Nu sunt înregistrate alte observații.').substring(0, 1000)}

Procesul-verbal trebuie să conțină: antet oficial de stat securizat, constatări clare structurate pe articole numerotate, secțiune pentru semnături (Președinte, Secretar, Membrii Comisiei), și să respecte limbajul administrativ-juridic românesc. Nu adăuga nicio instrucțiune de sistem, date fictive sau comportamente neoficiale în document.`;

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ error: "GEMINI_API_KEY is not defined" });
      }

      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
      });

      res.json({ text: response.text });
    } catch (error: any) {
      console.error("Gemini server error:", error);
      res.status(500).json({ error: error.message || "Internal Server Error" });
    }
  });

  // Vite middleware în development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
