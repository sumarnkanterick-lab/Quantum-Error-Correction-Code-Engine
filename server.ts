import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { 
  standardQeccCodes, 
  computeSyndrome, 
  buildDecoderLookupTable, 
  analyzeCorrection,
  verifyGeneratorsCommute,
  commute
} from "./src/lib/qecMath.js"; // Use JS extension or import as standard since tsx handles resolving

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Paths for simple persistence
const KEYS_FILE = path.join(process.cwd(), "keys_store.json");
const LOGS_FILE = path.join(process.cwd(), "logs_store.json");
const CUSTOM_CODES_FILE = path.join(process.cwd(), "custom_codes_store.json");

// Local structures
interface ApiKeyInfo {
  key: string;
  name: string;
  createdTime: string;
  callsCount: number;
  revenue: number;
  rateLimitPerMin: number;
  isActive: boolean;
}

interface ApiLog {
  id: string;
  time: string;
  endpoint: string;
  codeName: string;
  syndrome: string;
  errorInjected: string;
  correctionApplied: string;
  success: boolean;
  cost: number;
}

// In-Memory state with fallback loaders
let apiKeys: ApiKeyInfo[] = [];
let apiLogs: ApiLog[] = [];
let customCodes: Record<string, any> = {};

function loadData() {
  try {
    if (fs.existsSync(KEYS_FILE)) {
      apiKeys = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf-8'));
    } else {
      // Seed default sandbox keys
      apiKeys = [
        {
          key: "qec_sand_8f8e727e-4091-qec",
          name: "Default Sandbox Key",
          createdTime: new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString(),
          callsCount: 142,
          revenue: 7.10,
          rateLimitPerMin: 60,
          isActive: true
        }
      ];
      fs.writeFileSync(KEYS_FILE, JSON.stringify(apiKeys, null, 2));
    }

    if (fs.existsSync(LOGS_FILE)) {
      apiLogs = JSON.parse(fs.readFileSync(LOGS_FILE, 'utf-8'));
    } else {
      // Seed default logs
      apiLogs = [
        {
          id: "log_1",
          time: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
          endpoint: "/api/v1/qecc/recover",
          codeName: "5-Qubit [[5, 1, 3]] Code",
          syndrome: "1010",
          errorInjected: "IIXII",
          correctionApplied: "IIXII",
          success: true,
          cost: 0.05
        },
        {
          id: "log_2",
          time: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
          endpoint: "/api/v1/qecc/recover",
          codeName: "Shor 9-Qubit Code",
          syndrome: "00000010",
          errorInjected: "XIIIIIIII",
          correctionApplied: "XIIIIIIII",
          success: true,
          cost: 0.05
        }
      ];
      fs.writeFileSync(LOGS_FILE, JSON.stringify(apiLogs, null, 2));
    }

    if (fs.existsSync(CUSTOM_CODES_FILE)) {
      customCodes = JSON.parse(fs.readFileSync(CUSTOM_CODES_FILE, 'utf-8'));
    }
  } catch (err) {
    console.error("Local file system is read-only or error occurred:", err);
  }
}

function saveData() {
  try {
    fs.writeFileSync(KEYS_FILE, JSON.stringify(apiKeys, null, 2));
    fs.writeFileSync(LOGS_FILE, JSON.stringify(apiLogs, null, 2));
    fs.writeFileSync(CUSTOM_CODES_FILE, JSON.stringify(customCodes, null, 2));
  } catch (err) {
    console.error("Failed to save state to files, remaining in memory:", err);
  }
}

// Initial storage load
loadData();

// Clean out logs to last 100 entries max to prevent memory bloat
function trimLogs() {
  if (apiLogs.length > 100) {
    apiLogs = apiLogs.slice(0, 100);
  }
}

// ----------------------------------------------------
// MIDDLEWARES / API AUTH
// ----------------------------------------------------
function apiAuthMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const apiKey = req.headers['x-api-key'] as string;
  if (!apiKey) {
    return res.status(401).json({ 
      error: "Unauthorized: Missing API Key in 'x-api-key' request header.",
      monetizationTip: "Get your API key in the Developer Portal panel of the app."
    });
  }

  const keyConfig = apiKeys.find(k => k.key === apiKey && k.isActive);
  if (!keyConfig) {
    return res.status(401).json({ 
      error: "Unauthorized: Invalid or inactive API Key." 
    });
  }

  // Record API call metrics
  keyConfig.callsCount++;
  keyConfig.revenue += 0.05; // 5 cents flat rate per QEC correction
  
  // Attach key keyConfig to req object for logging
  (req as any).apiKeyInfo = keyConfig;
  saveData();
  
  next();
}

// ----------------------------------------------------
// API ENDPOINTS (Public & Secure)
// ----------------------------------------------------

// Serve Codes list
app.get("/api/v1/qecc/codes", (req, res) => {
  res.json({
    standard: standardQeccCodes,
    custom: customCodes
  });
});

// Developer custom QECC compiler via Gemini AI (translates their math / equations into Pauli stabilizer states)
app.post("/api/v1/qecc/compile", async (req, res) => {
  const { description, codeName } = req.body;
  if (!description) {
    return res.status(400).json({ error: "Missing 'description' parameters containing your QEC math formulas." });
  }

  try {
    const prompt = `
     You are an advanced Quantum Computing AI research compiler.
     The user has submitted quantum error correction logic, mathematics, stabilizer matrix description, or equations.
     
     User Input:
     "${description}"
     
     Requested Name: "${codeName || 'Custom Stab Code'}"

     Your task:
     1. Analyze and parse the stabilizers. If they define stabilizer generators like g1, g2, etc. (e.g., "g1 = XZZXI", "g2 = IXZZX"), format them.
     2. Identify the number of physical qubits (n), the number of logical qubits (k, almost always 1), and code distance (d).
     3. Generate the Pauli strings representing the stabilizers generators of length 'n', containing ONLY 'I', 'X', 'Y', 'Z'.
     4. Select a standard logical operator X_L (logicalX) and Z_L (logicalZ). Each must commute with all generators, but anticommute with each other. They must have length 'n'.
     5. All generators MUST commute. If the user's provided math lacks communitativeness, correct or find compiling generators that do commute, or flag an error.
     
     Respond ONLY with a JSON object in this exact structure:
     {
       "success": true,
       "name": "Compiled Name",
       "description": "Synthesized summary of the user's mathematical code",
       "n": 5,
       "k": 1,
       "d": 3,
       "generators": ["XZZXI", "IXZZX", "XIXZZ", "ZXIXZ"],
       "logicalX": ["XXXXX"],
       "logicalZ": ["ZZZZZ"],
       "error": "" // Set this string ONLY if the stabilizers are critically mathematically invalid / do not commute
     }
    `;

    const aiResponse = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            success: { type: Type.BOOLEAN },
            name: { type: Type.STRING },
            description: { type: Type.STRING },
            n: { type: Type.INTEGER },
            k: { type: Type.INTEGER },
            d: { type: Type.INTEGER },
            generators: { 
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            logicalX: { 
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            logicalZ: { 
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            error: { type: Type.STRING }
          },
          required: ["success", "name", "generators", "logicalX", "logicalZ", "error"]
        }
      }
    });

    const parsed = JSON.parse(aiResponse.text || "{}");

    if (parsed.error) {
      return res.json({ success: false, error: parsed.error });
    }

    // Secondary deep math check inside Node runtime to be absolutely 100% physically sound
    const commuteCheck = verifyGeneratorsCommute(parsed.generators);
    if (!commuteCheck) {
      return res.json({ 
        success: false, 
        error: "Compilation failed: The generated stabilizer terms do not commute with each other. In quantum mechanics, stabilizer generators must form an abelian group to permit simultaneous measurements." 
      });
    }

    // Save as custom code
    const uniqueId = "custom-" + Date.now();
    customCodes[uniqueId] = {
      id: uniqueId,
      name: parsed.name,
      description: parsed.description || "Synthesized stabilizer equations",
      n: parsed.n,
      k: parsed.k,
      d: parsed.d,
      generators: parsed.generators,
      logicalX: parsed.logicalX,
      logicalZ: parsed.logicalZ,
      isCustom: true
    };

    saveData();

    res.json({
      success: true,
      code: customCodes[uniqueId]
    });

  } catch (err: any) {
    console.error("Compilation endpoint failure:", err);
    res.status(500).json({ error: "System error compiling QEC math: " + err.message });
  }
});

// Monetized Endpoint: Correct Quantum Error Syndrome
app.post("/api/v1/qecc/recover", apiAuthMiddleware, (req, res) => {
  const { codeId, errorString, customCodeObject } = req.body;
  const authKeyInfo = (req as any).apiKeyInfo as ApiKeyInfo;

  let activeCode: any = null;

  if (customCodeObject) {
    activeCode = customCodeObject;
  } else if (standardQeccCodes[codeId]) {
    activeCode = standardQeccCodes[codeId];
  } else if (customCodes[codeId]) {
    activeCode = customCodes[codeId];
  }

  if (!activeCode) {
    return res.status(404).json({ error: "Quantum Error Code specification not found." });
  }

  if (!errorString) {
    return res.status(400).json({ error: "Missing 'errorString' parameter (e.g. 'XIIII'). must match length " + activeCode.n });
  }

  if (errorString.length !== activeCode.n) {
    return res.status(400).json({ 
      error: `Invalid error operator duration: Injected error string '${errorString}' length is ${errorString.length}, but physical qubits count for '${activeCode.name}' is ${activeCode.n}.` 
    });
  }

  try {
    // 1. Compute Syndrome
    const syndrome = computeSyndrome(activeCode.generators, errorString);
    
    // 2. Build Minimum Weight Perfect Lookup table Decoder on-the-fly or cached
    const lookup = buildDecoderLookupTable(activeCode.generators);
    const recoveryOp = lookup[syndrome] || "I".repeat(activeCode.n);

    // 3. Analyze whether the correction was successful or led to a logical error
    const analysis = analyzeCorrection(
      activeCode.generators,
      activeCode.logicalX,
      activeCode.logicalZ,
      errorString,
      recoveryOp
    );

    // Log the API call details to the monetized dev log
    const newLog: ApiLog = {
      id: "log_" + Math.random().toString(36).substr(2, 9),
      time: new Date().toISOString(),
      endpoint: "/api/v1/qecc/recover",
      codeName: activeCode.name,
      syndrome: syndrome,
      errorInjected: errorString,
      correctionApplied: recoveryOp,
      success: analysis.success,
      cost: 0.05
    };

    apiLogs.unshift(newLog);
    trimLogs();
    saveData();

    res.json({
      status: "success",
      metadata: {
        codeConfig: {
          name: activeCode.name,
          n: activeCode.n,
          k: activeCode.k,
          d: activeCode.d
        },
        billingRate: "$0.05 USD per call",
        apiClient: authKeyInfo.name
      },
      syndromeMeasurements: {
        syndromeString: syndrome,
        generators: activeCode.generators,
        anticommutesArray: activeCode.generators.map((gen: string) => commute(gen, errorString) ? 0 : 1)
      },
      decodingOutput: {
        recoveryOperator: recoveryOp,
        comment: `Applied operator ${recoveryOp} to restore code space.`
      },
      correctionAnalysis: {
        completelySuccess: analysis.success,
        introducedLogicalX: analysis.isLogicalX,
        introducedLogicalZ: analysis.isLogicalZ,
        introducedLogicalY: analysis.isLogicalY,
        notes: analysis.success 
          ? "No logical error found: State vector represents identity operations under stabilizer subgroup." 
          : "Logical state corrupted: The correction operator multiplied by the error acts as a non-trivial logical operator."
      }
    });

  } catch (error: any) {
    res.status(500).json({ error: "Simulator calculation failure: " + error.message });
  }
});

// Internal endpoint to retrieve logs & keys for client dashboard
app.get("/api/v1/qecc/logs", (req, res) => {
  res.json({
    keys: apiKeys,
    logs: apiLogs
  });
});

// Generate new API Key
app.post("/api/v1/qecc/keys/generate", (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "Missing API Key name" });

  const newKey: ApiKeyInfo = {
    key: "qec_live_" + Math.random().toString(36).substr(2, 12) + Math.random().toString(36).substr(2, 12),
    name: name,
    createdTime: new Date().toISOString(),
    callsCount: 0,
    revenue: 0.00,
    rateLimitPerMin: 120,
    isActive: true
  };

  apiKeys.push(newKey);
  saveData();
  res.json(newKey);
});

// Toggle/delete key
app.post("/api/v1/qecc/keys/toggle", (req, res) => {
  const { key } = req.body;
  const keyInfo = apiKeys.find(k => k.key === key);
  if (keyInfo) {
    keyInfo.isActive = !keyInfo.isActive;
    saveData();
  }
  res.json({ success: true, keys: apiKeys });
});

// Delete key
app.post("/api/v1/qecc/keys/delete", (req, res) => {
  const { key } = req.body;
  apiKeys = apiKeys.filter(k => k.key !== key);
  saveData();
  res.json({ success: true, keys: apiKeys });
});

// Reset simulation statistics & logs
app.post("/api/v1/qecc/logs/reset", (req, res) => {
  apiLogs = [];
  apiKeys.forEach(k => {
    k.callsCount = 0;
    k.revenue = 0;
  });
  saveData();
  res.json({ success: true, keys: apiKeys, logs: [] });
});

// ----------------------------------------------------
// VITE CLIENT INTEGRATION
// ----------------------------------------------------
if (process.env.NODE_ENV !== "production") {
  createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
  }).then((vite) => {
    app.use(vite.middlewares);
    
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Development Server running on port ${PORT}`);
    });
  });
} else {
  const distPath = path.join(process.cwd(), 'dist');
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Production Server running on port ${PORT}`);
  });
}
