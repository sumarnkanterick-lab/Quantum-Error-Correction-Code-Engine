import React, { useState, useEffect } from "react";
import { 
  FileCode, 
  Cpu, 
  Terminal, 
  DollarSign, 
  Plus, 
  RefreshCw, 
  Layers, 
  Check, 
  AlertTriangle, 
  X, 
  Copy, 
  Play, 
  Trash2, 
  Key, 
  Info, 
  Sparkles,
  ExternalLink,
  ChevronRight,
  TrendingUp,
  Activity
} from "lucide-react";

export default function App() {
  // Navigation Tabs
  const [activeTab, setActiveTab] = useState<"designer" | "simulator" | "api" | "monetize">("designer");

  // QEC Code State
  const [standardCodes, setStandardCodes] = useState<Record<string, any>>({});
  const [customCodes, setCustomCodes] = useState<Record<string, any>>({});
  const [activeCodeId, setActiveCodeId] = useState<string>("five-qubit");
  const [customCodeInput, setCustomCodeInput] = useState<string>(
    "g1 = XZZXI\ng2 = IXZZX\ng3 = XIXZZ\ng4 = ZXIXZ\n\n# Design notes: This [[5,1,3]] code corrects arbitrary single qubit physical error."
  );
  const [customCodeName, setCustomCodeName] = useState<string>("My Perfect QEC");
  const [compileLoading, setCompileLoading] = useState<boolean>(false);
  const [compileError, setCompileError] = useState<string | null>(null);

  // Simulation State
  const [injectedErrors, setInjectedErrors] = useState<string[]>([]); // index corresponds to qubit, value of 'I'|'X'|'Y'|'Z'
  const [syndrome, setSyndrome] = useState<string>("");
  const [recoveryOp, setRecoveryOp] = useState<string>("");
  const [correctionAnalysis, setCorrectionAnalysis] = useState<any>(null);
  const [simulationLoading, setSimulationLoading] = useState<boolean>(false);
  
  // API Developer Portal
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [apiLogs, setApiLogs] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState<string>("Production Web App");
  const [selectedKeyForTesting, setSelectedKeyForTesting] = useState<string>("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  
  // Live API Sandbox Execution
  const [sandboxErrorString, setSandboxErrorString] = useState<string>("XIIII");
  const [sandboxResponse, setSandboxResponse] = useState<any>(null);
  const [sandboxLoading, setSandboxLoading] = useState<boolean>(false);

  // Cumulative Metrics
  const [cumulativeRevenue, setCumulativeRevenue] = useState<number>(0.0);
  const [totalApiCalls, setTotalApiCalls] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Load available codes, keys, and logs from our Express fullstack server
  const fetchCodesAndMetrics = async () => {
    try {
      const codesRes = await fetch("/api/v1/qecc/codes");
      const codesData = await codesRes.json();
      const standardWithIds: Record<string, any> = {};
      if (codesData.standard) {
        Object.entries(codesData.standard).forEach(([id, code]: [string, any]) => {
          standardWithIds[id] = { ...code, id };
        });
      }
      setStandardCodes(standardWithIds);
      setCustomCodes(codesData.custom || {});

      const logsRes = await fetch("/api/v1/qecc/logs");
      const logsData = await logsRes.json();
      setApiKeys(logsData.keys || []);
      setApiLogs(logsData.logs || []);
      
      // Select first key for testing sandbox
      if (logsData.keys && logsData.keys.length > 0 && !selectedKeyForTesting) {
        setSelectedKeyForTesting(logsData.keys[0].key);
      }

      // Calculate total metrics
      let rev = 0;
      let calls = 0;
      logsData.keys?.forEach((k: any) => {
        rev += k.revenue;
        calls += k.callsCount;
      });
      setCumulativeRevenue(rev);
      setTotalApiCalls(calls);
    } catch (err) {
      console.error("Error communicating with fullstack server:", err);
    }
  };

  useEffect(() => {
    fetchCodesAndMetrics();
    const interval = setInterval(fetchCodesAndMetrics, 5000); // Polling logs/revenue updates every 5 seconds
    return () => clearInterval(interval);
  }, []);

  // Set default initial error array when activeCode changes
  const getActiveCode = () => {
    if (customCodes[activeCodeId]) return customCodes[activeCodeId];
    if (standardCodes[activeCodeId]) return standardCodes[activeCodeId];
    // fallback if not loaded yet
    return {
      id: "five-qubit",
      name: "5-Qubit [[5, 1, 3]] Code",
      n: 5,
      generators: ["XZZXI", "IXZZX", "XIXZZ", "ZXIXZ"],
      logicalX: ["XXXXX"],
      logicalZ: ["ZZZZZ"]
    };
  };

  const activeCode = getActiveCode();

  useEffect(() => {
    if (activeCode) {
      setInjectedErrors(Array(activeCode.n).fill("I"));
      setSyndrome("0".repeat(activeCode.generators ? activeCode.generators.length : 0));
      setRecoveryOp("");
      setCorrectionAnalysis(null);
      // Synchronize sandbox input
      setSandboxErrorString("X" + "I".repeat(activeCode.n - 1));
    }
  }, [activeCodeId, Object.keys(standardCodes).length]);

  // Handle single qubit click error state changes
  const toggleQubitError = (index: number) => {
    const errorCycle: ("I" | "X" | "Y" | "Z")[] = ["I", "X", "Y", "Z"];
    const current = injectedErrors[index] as "I" | "X" | "Y" | "Z";
    const nextIdx = (errorCycle.indexOf(current) + 1) % errorCycle.length;
    const nextVal = errorCycle[nextIdx];
    
    const updated = [...injectedErrors];
    updated[index] = nextVal;
    setInjectedErrors(updated);
    
    // Automatically trigger syndrome evaluation
    evaluateSyndromes(updated);
  };

  // Evaluate injection on physical stage
  const evaluateSyndromes = async (errorsArray: string[]) => {
    const errString = errorsArray.join("");
    // Use the sandbox key or default dashboard request to fetch correction analysis
    const testKey = apiKeys.find(k => k.isActive)?.key || "qec_sand_8f8e727e-4091-qec";
    setSimulationLoading(true);
    try {
      const res = await fetch("/api/v1/qecc/recover", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": testKey
        },
        body: JSON.stringify({
          codeId: activeCode.id,
          errorString: errString,
          customCodeObject: activeCode.isCustom ? activeCode : null
        })
      });
      const data = await res.json();
      if (data.status === "success") {
        setSyndrome(data.syndromeMeasurements.syndromeString);
        setRecoveryOp(data.decodingOutput.recoveryOperator);
        setCorrectionAnalysis(data.correctionAnalysis);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSimulationLoading(false);
    }
  };

  // Clear current error state
  const clearErrors = () => {
    const cleared = Array(activeCode.n).fill("I");
    setInjectedErrors(cleared);
    evaluateSyndromes(cleared);
  };

  // Compile Custom Code using Gemini AI
  const handleCompileCustomCode = async () => {
    if (!customCodeInput.trim()) return;
    setCompileLoading(true);
    setCompileError(null);
    try {
      const response = await fetch("/api/v1/qecc/compile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          description: customCodeInput,
          codeName: customCodeName
        })
      });
      const data = await response.json();
      if (data.success) {
        setCustomCodes(prev => ({
          ...prev,
          [data.code.id]: data.code
        }));
        setActiveCodeId(data.code.id);
        setCustomCodeName("");
        // Notify of compilation success
        alert(`Successfully compiled custom code: ${data.code.name}! Visual elements are updated.`);
      } else {
        setCompileError(data.error || "Failed to compile the custom code. Check generators commutativity.");
      }
    } catch (err: any) {
      setCompileError("Endpoint communication error: " + err.message);
    } finally {
      setCompileLoading(false);
    }
  };

  // Generate a live API key
  const handleCreateApiKey = async () => {
    if (!newKeyName.trim()) return;
    try {
      const response = await fetch("/api/v1/qecc/keys/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newKeyName })
      });
      const keyData = await response.json();
      setApiKeys(prev => [...prev, keyData]);
      setNewKeyName("");
      setSelectedKeyForTesting(keyData.key);
    } catch (e) {
      console.error(e);
    }
  };

  // Delete key from registry
  const handleDeleteKey = async (keyToDelete: string) => {
    try {
      await fetch("/api/v1/qecc/keys/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: keyToDelete })
      });
      setApiKeys(prev => prev.filter(k => k.key !== keyToDelete));
    } catch (err) {
      console.error(err);
    }
  };

  // Run Sandbox simulation testing with custom curl API payload
  const handleRunSandboxQuery = async () => {
    if (!selectedKeyForTesting) {
      alert("Please generate or select an API key first in the Developer Portal.");
      return;
    }
    setSandboxLoading(true);
    setSandboxResponse(null);
    try {
      const response = await fetch("/api/v1/qecc/recover", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": selectedKeyForTesting
        },
        body: JSON.stringify({
          codeId: activeCodeId,
          errorString: sandboxErrorString
        })
      });
      const resultData = await response.json();
      setSandboxResponse(resultData);
      
      // Update overall metrics locally instantly
      fetchCodesAndMetrics();
    } catch (err: any) {
      setSandboxResponse({ error: "HTTP Fetch Failure", message: err.message });
    } finally {
      setSandboxLoading(false);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  // Reset monetized system logs
  const resetStats = async () => {
    if (confirm("Reset current simulation logs and monetization history back to initial state?")) {
      await fetch("/api/v1/qecc/logs/reset", { method: "POST" });
      fetchCodesAndMetrics();
    }
  };

  return (
    <div id="qec-app-layout" className="min-h-screen bg-[#050505] text-white font-sans antialiased selection:bg-[#00D4FF]/30 selection:text-[#00D4FF] p-6 lg:p-8 flex flex-col justify-between">
      
      {/* HEADER BAR */}
      <header id="top-nav" className="flex flex-col md:flex-row justify-between items-start border-b border-white/10 pb-6 mb-8 gap-6">
        <div>
          <h1 className="text-5xl md:text-[80px] lg:text-[100px] leading-[0.85] font-black tracking-tighter uppercase">
            Q-Code<span className="text-[#00D4FF]">.01</span>
          </h1>
          <p className="mt-4 text-zinc-400 font-mono text-xs md:text-sm tracking-widest uppercase">
            100% Quantum Error Correction Engine // Protocol v4.2.0 // Active: {activeCode?.name || "Initializing..."}
          </p>
        </div>
        <div className="text-right flex flex-col items-end w-full md:w-auto">
          <div className="flex flex-wrap items-center gap-3 bg-zinc-900 border border-zinc-700/80 px-4 py-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#39FF14] shadow-[0_0_10px_rgba(57,255,20,0.85)]"></span>
            <span className="font-mono text-xs font-bold text-[#39FF14] tracking-wider">DECODER ACTIVE: {totalApiCalls} CALLS</span>
            <button 
              onClick={resetStats} 
              className="ml-3 flex items-center gap-1 bg-zinc-950 hover:bg-zinc-800 text-white border border-zinc-750 px-2 py-0.5 rounded-none font-mono text-[10px] transition duration-200 uppercase"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              Reset Stats
            </button>
          </div>
          <div className="mt-4 text-3xl md:text-[42px] font-light text-zinc-300 tracking-tighter flex items-center gap-3">
            <span className="text-xs uppercase tracking-widest text-zinc-500 font-mono">ESTIMATED REVENUE:</span>
            <span className="font-mono font-bold text-emerald-400">${cumulativeRevenue.toFixed(2)}</span>
            <span className="text-xs align-top inline-block opacity-50 font-mono text-zinc-400">USD</span>
          </div>
        </div>
      </header>

      {/* DASHBOARD PANEL WRAPPER */}
      <div className="max-w-[1400px] mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        
        {/* LEFT COLUMN: ACTIVE CODE SELECTOR & INFO STATS */}
        <aside className="lg:col-span-3 space-y-6">
          <div id="code-selector-card" className="bg-zinc-900/40 border border-white/10 rounded-none p-6 shadow-2xl relative overflow-hidden">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-black text-zinc-305 tracking-widest uppercase font-mono">Qubit Codes Registry</span>
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#39FF14] shadow-[0_0_8px_rgba(57,255,20,0.8)]"></span>
            </div>

            {/* Standard Codes */}
            <div className="space-y-4">
              <div>
                <h4 className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">Standard Stabilizers</h4>
                <div className="space-y-1.5">
                  {Object.values(standardCodes).map((code: any) => (
                    <button
                      key={code.id}
                      onClick={() => setActiveCodeId(code.id)}
                      className={`w-full text-left px-4 py-3 rounded-none text-xs flex flex-col transition duration-150 ${
                        activeCodeId === code.id
                          ? "bg-zinc-900 border border-[#00D4FF] text-[#00D4FF]"
                          : "bg-zinc-950/80 hover:bg-zinc-900 border border-transparent text-zinc-300"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="font-extrabold tracking-tight uppercase">{code.name}</span>
                        <span className="text-[10px] font-mono opacity-90 border border-zinc-700/60 px-1 bg-zinc-950 font-bold">[[{code.n},{code.k},{code.d}]]</span>
                      </div>
                      <span className="text-[10px] text-zinc-400 mt-1 lines-clamp-1 font-mono tracking-tight">{code.description}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Equations compiled by User */}
              {Object.keys(customCodes).length > 0 && (
                <div className="pt-4 border-t border-white/10">
                  <h4 className="text-[10px] text-orange-400 uppercase tracking-widest font-mono mb-2">Compiled Math Equations</h4>
                  <div className="space-y-1.5">
                    {Object.values(customCodes).map((code: any) => (
                      <button
                        key={code.id}
                        onClick={() => setActiveCodeId(code.id)}
                        className={`w-full text-left px-4 py-3 rounded-none text-xs flex flex-col transition duration-150 ${
                          activeCodeId === code.id
                            ? "bg-zinc-900 border border-orange-500 text-orange-400 font-bold"
                            : "bg-zinc-950/80 hover:bg-zinc-900 border border-transparent text-zinc-300"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-extrabold uppercase flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-orange-400 shrink-0" />
                            {code.name}
                          </span>
                          <span className="text-[10px] font-mono text-orange-400 border border-orange-500/20 px-1 bg-zinc-950 font-bold">[[{code.n},{code.k},{code.d}]]</span>
                        </div>
                        <span className="text-[10px] text-zinc-400 mt-1 lines-clamp-1 font-mono">{code.description}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* CODE SPEC & MATHEMATICAL ALGEBRA */}
          <div id="qec-math-card" className="bg-zinc-900/40 border border-white/10 rounded-none p-6 space-y-6 shadow-2xl relative overflow-hidden">
            <h3 className="text-xs uppercase tracking-widest font-mono font-black text-zinc-300">Code Mathematics</h3>
            
            <div className="grid grid-cols-1 gap-4 pt-1">
              <div className="border-l-2 border-[#00D4FF] pl-4">
                <div className="text-zinc-500 text-[10px] font-mono uppercase tracking-widest">Physical Qubits Size (n)</div>
                <div className="text-3xl font-black text-white">{activeCode?.n}</div>
              </div>
              <div className="border-l-2 border-[#00D4FF] pl-4">
                <div className="text-zinc-500 text-[10px] font-mono uppercase tracking-widest">Logical Qubits (k)</div>
                <div className="text-3xl font-black text-white">{activeCode?.k}</div>
              </div>
              <div className="border-l-2 border-[#00D4FF] pl-4">
                <div className="text-zinc-500 text-[10px] font-mono uppercase tracking-widest">Code Distance (d)</div>
                <div className="text-3xl font-black text-white">{activeCode?.d}</div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest font-mono">Stabilizer Generators (S)</span>
              <div className="space-y-1.5 font-mono text-xs">
                {activeCode?.generators?.map((gen: string, i: number) => (
                  <div key={i} className="flex items-center justify-between bg-zinc-950 border border-white/10 rounded-none p-2.5">
                    <span className="text-zinc-500 font-bold">g<sub>{i+1}</sub></span>
                    <span className="text-[#00D4FF] tracking-widest font-black">{gen}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest font-mono">Logical Representation</span>
              <div className="space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center justify-between bg-zinc-950 border border-white/10 rounded-none p-2">
                  <span className="text-zinc-500 font-bold">X<sub>L</sub></span>
                  <span className="text-orange-400 tracking-widest font-black">{activeCode?.logicalX?.[0]}</span>
                </div>
                <div className="flex items-center justify-between bg-zinc-950 border border-white/10 rounded-none p-2">
                  <span className="text-zinc-500 font-bold">Z<sub>L</sub></span>
                  <span className="text-pink-400 tracking-widest font-black">{activeCode?.logicalZ?.[0]}</span>
                </div>
              </div>
            </div>
            
            <div className="bg-zinc-950 text-[#00D4FF] text-[10px] p-4 flex gap-2.5 border border-[#00D4FF]/20 rounded-none font-mono tracking-tight leading-relaxed">
              <Info className="w-4 h-4 flex-shrink-0 text-[#00D4FF] mt-0.5" />
              <p>Generators define commute space. Syndrome measurements are derived by anti-commutation of physical Pauli faults with these matrices.</p>
            </div>
          </div>
        </aside>

        {/* RIGHT COLUMN: INTERACTIVE ENGINE DASHBOARD */}
        <main className="lg:col-span-9 space-y-6">
          
          {/* MAIN WORKFLOW COMPONENT TABS NAVIGATION */}
          <div id="tabs-navigation" className="grid grid-cols-2 lg:grid-cols-4 border border-white/10 bg-zinc-950 p-0 rounded-none overflow-hidden">
            <button
              onClick={() => setActiveTab("designer")}
              className={`flex items-center justify-center gap-2 py-4 text-xs tracking-wider transition-all duration-150 ${
                activeTab === "designer" 
                  ? "bg-zinc-900 text-[#00D4FF] border-b-4 border-[#00D4FF] font-black uppercase" 
                  : "bg-zinc-950/80 text-zinc-400 hover:text-white hover:bg-zinc-900 font-bold uppercase text-[11px]"
              }`}
            >
              <FileCode className="w-4 h-4" />
              QEC Compiler
            </button>
            <button
              onClick={() => setActiveTab("simulator")}
              className={`flex items-center justify-center gap-2 py-4 text-xs tracking-wider transition-all duration-150 ${
                activeTab === "simulator" 
                  ? "bg-zinc-900 text-[#00D4FF] border-b-4 border-[#00D4FF] font-black uppercase" 
                  : "bg-zinc-950/80 text-zinc-400 hover:text-white hover:bg-zinc-900 font-bold uppercase text-[11px]"
              }`}
            >
              <Cpu className="w-4 h-4" />
              Qubit Simulator
            </button>
            <button
              onClick={() => setActiveTab("api")}
              className={`flex items-center justify-center gap-2 py-4 text-xs tracking-wider transition-all duration-150 ${
                activeTab === "api" 
                  ? "bg-zinc-900 text-[#00D4FF] border-b-4 border-[#00D4FF] font-black uppercase" 
                  : "bg-zinc-950/80 text-zinc-400 hover:text-white hover:bg-zinc-900 font-bold uppercase text-[11px]"
              }`}
            >
              <Terminal className="w-4 h-4" />
              REST API Sandbox
            </button>
            <button
              onClick={() => setActiveTab("monetize")}
              className={`flex items-center justify-center gap-2 py-4 text-xs tracking-wider transition-all duration-150 ${
                activeTab === "monetize" 
                  ? "bg-zinc-900 text-[#00D4FF] border-b-4 border-[#00D4FF] font-black uppercase" 
                  : "bg-zinc-950/80 text-zinc-400 hover:text-white hover:bg-zinc-900 font-bold uppercase text-[11px]"
              }`}
            >
              <DollarSign className="w-4 h-4" />
              API Monetize
            </button>
          </div>

          {/* TAB 1: STABILIZER CODE MATHEMATICAL COMPILER */}
          {activeTab === "designer" && (
            <div id="designer-canvas" className="bg-zinc-900/40 border border-white/10 rounded-none p-6 lg:p-8 space-y-6 shadow-2xl relative">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-black text-white flex items-center gap-2 uppercase tracking-wide">
                    <Sparkles className="w-5 h-5 text-[#00D4FF]" />
                    AI QEC Stabilizer Compiler
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">Input your unique mathematical formulation, stabilizer generators, or matrices to build an instantly corrected stabilizer code.</p>
                </div>
                <div className="text-xs text-[#00D4FF] font-mono flex items-center gap-1.5 bg-[#00D4FF]/10 border border-[#00D4FF]/20 py-1.5 px-4 shrink-0 font-bold uppercase">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#39FF14] shadow-[0_0_8px_rgba(57,255,20,0.8)]"></span>
                  Gemini-3.5 compiler online
                </div>
              </div>

              <div id="compiler-form" className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
                <div className="space-y-5">
                  <div>
                    <label className="block text-[10px] font-black text-zinc-400 uppercase tracking-widest font-mono mb-2">
                      New Code Identifier Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Erick's Custom Surface Code"
                      value={customCodeName}
                      onChange={(e) => setCustomCodeName(e.target.value)}
                      className="w-full bg-zinc-950 border border-white/10 focus:border-[#00D4FF] rounded-none px-4 py-3 text-xs text-white uppercase tracking-wider focus:outline-none focus:ring-1 focus:ring-[#00D4FF] font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-zinc-400 uppercase tracking-widest font-mono mb-2 flex items-center justify-between">
                      Stabilizer Formulas
                      <span className="text-[9px] text-zinc-500 normal-case font-normal font-sans">Natural language/Kronecker matrices support</span>
                    </label>
                    <textarea
                      rows={8}
                      placeholder={`Enter custom generators and rules. e.g.:
g1 = XZZXI
g2 = IXZZX
g3 = XIXZZ
g4 = ZXIXZ

It should protect 1 logical qubit against single qubit errors.`}
                      value={customCodeInput}
                      onChange={(e) => setCustomCodeInput(e.target.value)}
                      className="w-full bg-zinc-950 border border-white/10 focus:border-[#00D4FF] rounded-none p-3.5 text-xs text-zinc-200 focus:outline-none focus:ring-1 focus:ring-[#00D4FF] font-mono leading-relaxed"
                    />
                  </div>

                  <button
                    onClick={handleCompileCustomCode}
                    disabled={compileLoading}
                    className="w-full flex items-center justify-center gap-2 bg-white text-black hover:bg-[#00D4FF] hover:text-black font-black text-xs py-4 px-6 rounded-none tracking-widest uppercase transition-all duration-150 disabled:opacity-50 cursor-pointer"
                  >
                    {compileLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        Compiling Stabilizers & checking commutation...
                      </>
                    ) : (
                      <>
                        <Layers className="w-4 h-4" />
                        Compile QEC State & Deploy API
                      </>
                    )}
                  </button>

                  {compileError && (
                    <div className="p-4 bg-rose-950/20 text-rose-400 border border-rose-500/20 rounded-none text-xs flex gap-2.5">
                      <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-400" />
                      <div>
                        <span className="font-bold uppercase tracking-wider block mb-1">Compilation Failure:</span>
                        <p className="font-mono text-zinc-300">{compileError}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-zinc-950/60 rounded-none p-6 border border-white/10 space-y-6 text-xs leading-relaxed flex flex-col justify-between">
                  <div className="space-y-4">
                    <h3 className="font-black font-mono text-zinc-350 uppercase tracking-widest text-[10px]">How Mathematical Compilation Works</h3>
                    <div className="space-y-3.5 text-zinc-400">
                      <p>
                        Our parser accepts arbitrary mathematical generators. It utilizes the <strong className="text-white">Gemini-3.5-Flash model</strong> to parse, clean up, and mathematically map algebraic operators:
                      </p>
                      <ul className="space-y-2.5 list-none">
                        <li className="flex items-start gap-2.5">
                          <span className="text-[#00D4FF] font-bold font-mono">01/</span>
                          <span><strong>Identifies Dimensionality:</strong> Obtains physical qubits count (code variable <code className="text-[#00D4FF] font-black">n</code>) automatically from equation sizes.</span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span className="text-[#00D4FF] font-bold font-mono">02/</span>
                          <span><strong>Commutativity Axioms:</strong> Strictly verifies that every pair of generators commutes: <code className="text-zinc-300 font-mono">[g&sup3;_i, g&sup3;_j] = 0</code>.</span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span className="text-[#00D4FF] font-bold font-mono">03/</span>
                          <span><strong>Minimal Distance Checks:</strong> Allocates appropriate logical operator vectors (<code className="text-zinc-300 font-mono">X_L</code>, <code className="text-zinc-300 font-mono">Z_L</code>) that fulfill group boundaries.</span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span className="text-[#00D4FF] font-bold font-mono">04/</span>
                          <span><strong>API Mobilization:</strong> Instantly provisions unique REST endpoint mapping for the compiled state.</span>
                        </li>
                      </ul>
                    </div>
                  </div>

                  <div className="p-4 bg-zinc-900/60 border border-white/10 rounded-none font-mono text-[10px] space-y-2">
                    <div className="text-zinc-500 font-bold uppercase tracking-widest text-[9px] mb-1">// Example of a valid input:</div>
                    <div className="text-white">g1 = Z ⊗ Z ⊗ I ⊗ I ⊗ I</div>
                    <div className="text-white">g2 = I ⊗ Z ⊗ Z ⊗ I ⊗ I</div>
                    <div className="text-white">g3 = I ⊗ I ⊗ Z ⊗ Z ⊗ I</div>
                    <div className="text-white">g4 = I ⊗ I ⊗ I ⊗ Z ⊗ Z</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: INTERACTIVE QUANTUM QUBIT SIMULATOR */}
          {activeTab === "simulator" && (
            <div id="simulator-canvas" className="bg-zinc-900/40 border border-white/10 rounded-none p-6 lg:p-8 space-y-6 shadow-2xl relative">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-black text-white flex items-center gap-2 uppercase tracking-wide">
                    <Cpu className="w-5 h-5 text-[#00D4FF]" />
                    Qubit Stage & Syndrome Simulator
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">Click qubits on the grid to inject arbitrary Pauli noise operators (X, Y, or Z). The stabilizer circuits evaluate syndromes in real-time.</p>
                </div>
                <button
                  onClick={clearErrors}
                  className="bg-zinc-950 border border-white/10 hover:bg-zinc-900 text-xs font-bold text-zinc-400 hover:text-white px-4 py-2.5 rounded-none tracking-widest uppercase transition duration-150 cursor-pointer"
                >
                  Clear Errors (Noisy Reset)
                </button>
              </div>

              {/* Physical Qubit Stage Grid */}
              <div className="bg-zinc-950/60 p-8 rounded-none border border-white/10 flex flex-col items-center space-y-6 relative overflow-hidden">
                <div className="w-full">
                  <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-4 block text-center">// Physical Qubits State Array (anti-commutes on click)</span>
                  <div className="flex flex-wrap items-center justify-center gap-4">
                    {injectedErrors.map((errorState, idx) => (
                      <button
                        key={idx}
                        onClick={() => toggleQubitError(idx)}
                        className={`w-16 h-16 rounded-none flex flex-col items-center justify-center border font-mono transition duration-150 cursor-pointer ${
                          errorState === "I"
                            ? "bg-zinc-900 border-white/10 hover:border-white/30 text-zinc-500"
                            : errorState === "X"
                            ? "bg-rose-950/40 border-rose-500 text-rose-400 hover:bg-rose-950/70 shadow-lg shadow-rose-550/20"
                            : errorState === "Z"
                            ? "bg-cyan-950/40 border-[#00D4FF] text-[#00D4FF] hover:bg-cyan-950/70 shadow-lg shadow-cyan-550/20"
                            : "bg-amber-950/40 border-amber-500 text-amber-400 hover:bg-amber-950/70 shadow-lg shadow-amber-550/20"
                        }`}
                      >
                        <span className="text-[9px] opacity-70 font-sans mb-1 font-bold uppercase">Q<sub>{idx}</sub></span>
                        <span className="text-lg font-black">{errorState}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="text-[10px] text-zinc-550 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-mono uppercase tracking-wider">
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-none bg-zinc-900 border border-white/15"></span> I (Clean Identity)</span>
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-none bg-rose-950/60 border border-rose-500"></span> X (Bit Flip)</span>
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-none bg-cyan-950/60 border border-[#00D4FF]"></span> Z (Phase Flip)</span>
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-none bg-amber-950/60 border border-amber-500"></span> Y (Bit & Phase)</span>
                </div>
              </div>

              {/* Syndrome & Auto-Recovery Output */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-stretch">
                
                {/* Syndrome output */}
                <div className="md:col-span-5 bg-zinc-950/40 rounded-none p-5 border border-white/10 space-y-5 shadow-xl">
                  <h4 className="text-xs font-black uppercase font-mono tracking-widest text-[#00D4FF]">// Stabilizer Syndrome Value</h4>
                  
                  <div className="flex flex-col items-center justify-center p-5 bg-zinc-950 border border-white/5 rounded-none space-y-2">
                    <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest">Syndrome measurement output string</span>
                    <span className="font-mono text-3xl font-black tracking-widest text-[#00D4FF] bg-black px-6 py-2 border border-white/10">
                      {syndrome || "0".repeat(activeCode?.generators?.length || 0)}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {activeCode?.generators?.map((gen: string, i: number) => {
                      const value = syndrome[i] || "0";
                      return (
                        <div key={i} className="flex items-center justify-between p-3 rounded-none text-xs font-mono bg-zinc-900/40 border border-white/5">
                          <span className="text-zinc-450 font-bold">S<sub>{i+1}</sub> matrix ({gen})</span>
                          <span className={`font-mono font-black text-[10px] uppercase tracking-wider px-2.5 py-1 ${
                            value === "0" ? "text-[#39FF14] bg-emerald-950/10 border border-[#39FF14]/20" : "text-rose-400 bg-rose-950/10 border border-rose-500/20"
                          }`}>
                            {value === "0" ? "+1 (Commutes)" : "-1 (Anticommutes)"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Quantum decoding output */}
                <div className="md:col-span-7 bg-zinc-950/40 rounded-none p-5 border border-white/10 flex flex-col justify-between space-y-5 shadow-xl">
                  <div className="space-y-4">
                    <h4 className="text-xs font-black uppercase font-mono tracking-widest text-zinc-300">// Decoding & Vector Correction mapping</h4>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-zinc-950 border border-white/10 rounded-none">
                        <span className="text-[10px] text-zinc-510 uppercase tracking-widest block font-mono mb-2">Injected Fault E</span>
                        <div className="font-mono text-xl font-black text-zinc-100 tracking-widest">
                          {injectedErrors.join("")}
                        </div>
                      </div>
                      <div className="p-4 bg-zinc-950 border border-[#00D4FF]/30 rounded-none">
                        <span className="text-[10px] text-[#00D4FF] uppercase tracking-widest block font-mono mb-2">Recovery operator R</span>
                        <div className="font-mono text-xl font-black text-[#00D4FF] tracking-widest">
                          {recoveryOp || "I".repeat(activeCode?.n || 0)}
                        </div>
                      </div>
                    </div>

                    {/* Correction Verification */}
                    {correctionAnalysis && (
                      <div className={`p-5 rounded-none border flex gap-3.5 ${
                        correctionAnalysis.completelySuccess 
                          ? "bg-[#39FF14]/5 border-[#39FF14]/20 text-zinc-200"
                          : "bg-rose-950/15 border-rose-500/20 text-zinc-200"
                      }`}>
                        {correctionAnalysis.completelySuccess ? (
                          <Check className="w-5 h-5 flex-shrink-0 text-[#39FF14]" />
                        ) : (
                          <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-400" />
                        )}
                        <div>
                          <div className={`font-black text-xs uppercase font-mono tracking-wider ${correctionAnalysis.completelySuccess ? 'text-[#39FF14]' : 'text-rose-450'}`}>
                            {correctionAnalysis.completelySuccess ? "100% Fault Corrected // Logic Preserved" : "Logic State Corrupted!"}
                          </div>
                          <p className="text-[11px] mt-1.5 text-zinc-400 leading-relaxed font-sans">
                            {correctionAnalysis.completelySuccess 
                              ? "The application of recovery operator R successfully cancelled out error E on the physical code space. Logical state remains fully preserved."
                              : "Correction failed. The recovery operator multiplied back with injected error is equivalent to a logical perturbation, corrupting the Qubit state."
                            }
                          </p>
                          
                          {/* Details on logical error type */}
                          {!correctionAnalysis.completelySuccess && (
                            <div className="mt-3.5 flex gap-2 font-mono text-[10px] bg-black p-2.5 border border-white/5 rounded-none">
                              <span className="text-zinc-500 font-bold uppercase tracking-widest">Introduced Operator:</span>
                              <span className="text-rose-400 font-black uppercase">
                                {correctionAnalysis.introducedLogicalX ? "Logical X (Bit Flip)" : 
                                 correctionAnalysis.introducedLogicalZ ? "Logical Z (Phase Flip)" : 
                                 correctionAnalysis.introducedLogicalY ? "Logical Y (Bit & Phase)" : "Unknown Logical Deviation"}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="text-center pt-2">
                    <button
                      onClick={() => evaluateSyndromes(injectedErrors)}
                      className="bg-[#00D4FF] hover:bg-white text-black font-black text-xs py-3.5 px-8 rounded-none shadow-md uppercase tracking-widest transition duration-150 cursor-pointer w-full"
                    >
                      Process Syndrome Through Decoder
                    </button>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* TAB 3: DEVELOPER API PLAYGROUND / SANDBOX */}
          {activeTab === "api" && (
            <div id="api-sandbox-canvas" className="bg-zinc-900/40 border border-white/10 rounded-none p-6 lg:p-8 space-y-6 shadow-2xl relative">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-black text-white flex items-center gap-2 uppercase tracking-wide">
                    <Terminal className="w-5 h-5 text-[#00D4FF]" />
                    REST API Developer Playground
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">Your compiled stabilizer logic can be requested dynamically and integrated into custom projects. Test REST calls in real-time below.</p>
                </div>
              </div>

              {/* Endpoint selection & live curl output */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
                
                {/* Inputs area */}
                <div className="md:col-span-5 space-y-5">
                  <div>
                    <label className="block text-[10px] font-black text-zinc-400 uppercase tracking-widest font-mono mb-2">
                      1. Select API Authentication Token (X-API-KEY)
                    </label>
                    <select
                      value={selectedKeyForTesting}
                      onChange={(e) => setSelectedKeyForTesting(e.target.value)}
                      className="w-full bg-zinc-950 border border-white/10 rounded-none px-4 py-3 text-xs text-white focus:outline-none focus:border-[#00D4FF] focus:ring-1 focus:ring-[#00D4FF] font-mono select-brand uppercase font-bold"
                    >
                      <option value="">-- No token selected --</option>
                      {apiKeys.map(k => (
                        <option key={k.key} value={k.key}>
                          {k.name} ({k.key.substring(0, 12)}...)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-zinc-400 uppercase tracking-widest font-mono mb-2">
                      2. Input JSON Body Parameter (Injected Error String)
                    </label>
                    <input
                      type="text"
                      value={sandboxErrorString}
                      onChange={(e) => setSandboxErrorString(e.target.value.toUpperCase())}
                      placeholder="e.g. XIIII"
                      className="w-full bg-zinc-950 border border-white/10 rounded-none px-4 py-3 text-xs text-white focus:outline-none focus:border-[#00D4FF] font-mono tracking-widest uppercase font-black"
                    />
                    <span className="text-[10px] text-zinc-500 mt-1.5 block font-mono">// Length must match active code qubits count ({activeCode?.n}).</span>
                  </div>

                  <button
                    onClick={handleRunSandboxQuery}
                    className="w-full bg-white hover:bg-[#00D4FF] text-black font-black text-xs py-4 px-6 rounded-none tracking-widest uppercase transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Submit POST /recover Query
                  </button>

                  <div className="pt-4 border-t border-white/10">
                    <h3 className="text-[10px] uppercase tracking-widest font-mono font-black text-zinc-400 mb-2">REST Endpoint URL</h3>
                    <div className="flex items-center gap-2 bg-zinc-950 p-3 rounded-none border border-white/10 font-mono text-[10px] text-zinc-300">
                      <span className="bg-[#00D4FF]/10 text-[#00D4FF] border border-[#00D4FF]/30 px-2 py-0.5 rounded-none font-black text-[9px] tracking-wider uppercase shrink-0">POST</span>
                      <span className="truncate font-bold">/api/v1/qecc/recover</span>
                    </div>
                  </div>
                </div>

                {/* curl / code visualizer */}
                <div className="md:col-span-7 space-y-5">
                  <div>
                    <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest font-mono block mb-2">// HTTP cURL Command Copy</span>
                    <div className="relative">
                      <pre className="bg-zinc-950 p-4 rounded-none border border-white/10 font-mono text-[10px] text-zinc-300 overflow-x-auto whitespace-pre leading-relaxed">
                        {`curl -X POST \\
  "${window.location.origin}/api/v1/qecc/recover" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${selectedKeyForTesting || "YOUR_API_KEY"}" \\
  -d '{
    "codeId": "${activeCodeId}",
    "errorString": "${sandboxErrorString}"
  }'`}
                      </pre>
                      <button
                        onClick={() => copyToClipboard(`curl -X POST "${window.location.origin}/api/v1/qecc/recover" -H "Content-Type: application/json" -H "x-api-key: ${selectedKeyForTesting || "YOUR_API_KEY"}" -d '{"codeId": "${activeCodeId}","errorString": "${sandboxErrorString}"}'`, "curl")}
                        className="absolute top-3 right-3 py-1.5 px-3 rounded-none bg-zinc-900 border border-white/10 text-zinc-450 hover:text-white hover:bg-zinc-800 transition text-[9px] font-black uppercase tracking-widest cursor-pointer"
                      >
                        {copiedKey === "curl" ? <span className="text-cyan-400 font-bold block">Copied</span> : "Copy Code"}
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest font-mono block mb-2">// API Response JSON</span>
                    <div className="bg-zinc-950 p-4 rounded-none border border-white/10 font-mono text-[10px] text-zinc-300 h-60 overflow-y-auto">
                      {sandboxLoading ? (
                        <div className="flex flex-col items-center justify-center h-full space-y-3 text-zinc-500">
                          <RefreshCw className="w-5 h-5 animate-spin text-[#00D4FF]" />
                          <span className="font-mono text-[9px] uppercase tracking-widest">Executing live decoding algorithm...</span>
                        </div>
                      ) : sandboxResponse ? (
                        <pre className="text-[#39FF14] leading-relaxed whitespace-pre-wrap">
                          {JSON.stringify(sandboxResponse, null, 2)}
                        </pre>
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center text-zinc-500 space-y-2">
                          <Terminal className="w-5 h-5 text-[#00D4FF]" />
                          <p className="text-[10px] text-center font-mono uppercase tracking-widest">Submit a POST request parameters to inspect raw JSON output</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* TAB 4: API MONETIZATION & BILLING DASHBOARD */}
          {activeTab === "monetize" && (
            <div id="monetization-canvas" className="space-y-8">
              
              {/* API Billing Tiers Cards row */}
              <div id="billing-tiers" className="grid grid-cols-1 md:grid-cols-3 gap-6">
                
                {/* Tier 1 */}
                <div className="bg-zinc-950/80 border border-white/10 rounded-none p-6 space-y-4">
                  <div>
                    <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest font-mono">Starter Tier</span>
                    <h3 className="text-lg font-black uppercase text-white">Developer Sandbox</h3>
                  </div>
                  <div className="flex items-baseline space-x-1.5 font-mono text-white">
                    <span className="text-2xl font-black">$0.00</span>
                    <span className="text-[10px] text-zinc-500 uppercase tracking-wider">/mo + $0.05 / call</span>
                  </div>
                  <p className="text-xs text-zinc-400 font-sans leading-relaxed">Perfect to test custom mathematical stabilizers, up to 60 rest request calls per minute limit.</p>
                  <div className="border-t border-white/10 pt-4 space-y-2.5 text-[11px] text-zinc-450 font-mono">
                    <div className="flex items-center gap-2"><span className="text-[#00D4FF] font-bold">//</span> 1 Sandbox API authentic key</div>
                    <div className="flex items-center gap-2"><span className="text-[#00D4FF] font-bold">//</span> Simulator visual workspace</div>
                    <div className="flex items-center gap-2"><span className="text-[#00D4FF] font-bold">//</span> Basic syndrome table decoder</div>
                  </div>
                </div>

                {/* Tier 2 */}
                <div className="bg-zinc-900 border-2 border-[#00D4FF] rounded-none p-6 space-y-4 relative overflow-hidden shadow-[0_0_20px_rgba(0,212,255,0.15)]">
                  <div className="absolute top-0 right-0 bg-[#00D4FF] text-black text-[8px] uppercase tracking-widest font-black px-3 py-1 font-mono">MONETIZED RECOMMENDED</div>
                  <div>
                    <span className="text-[9px] font-black text-[#00D4FF] uppercase tracking-widest font-mono">Production Tier</span>
                    <h3 className="text-lg font-black uppercase text-white">Quantum API Commercial</h3>
                  </div>
                  <div className="flex items-baseline space-x-1.5 font-mono text-[#00D4FF]">
                    <span className="text-2xl font-black">$99.00</span>
                    <span className="text-[10px] text-zinc-400 uppercase tracking-wider">/mo + $0.05 / call</span>
                  </div>
                  <p className="text-xs text-zinc-300 font-sans leading-relaxed">For scalable quantum startups looking to integrate highly efficient decoders in software pipelines.</p>
                  <div className="border-t border-white/10 pt-4 space-y-2.5 text-[11px] text-zinc-300 font-mono">
                    <div className="flex items-center gap-2"><span className="text-[#00D4FF] font-bold">//</span> Unlimited API key register instances</div>
                    <div className="flex items-center gap-2"><span className="text-[#00D4FF] font-bold">//</span> 120 calls per minute capacity</div>
                    <div className="flex items-center gap-2"><span className="text-[#00D4FF] font-bold">//</span> Advanced algebraic error diagnostics</div>
                  </div>
                </div>

                {/* Tier 3 */}
                <div className="bg-zinc-950/80 border border-white/10 rounded-none p-6 space-y-4">
                  <div>
                    <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest font-mono">Enterprise Tier</span>
                    <h3 className="text-lg font-black uppercase text-white">Fault-Tolerance High</h3>
                  </div>
                  <div className="flex items-baseline space-x-1.5 font-mono text-white">
                    <span className="text-xl font-black uppercase">Contact sales</span>
                  </div>
                  <p className="text-xs text-zinc-400 font-sans leading-relaxed">Custom dedicated virtual servers to simulate topological surface codes, with MWPM decoders.</p>
                  <div className="border-t border-white/10 pt-4 space-y-2.5 text-[11px] text-zinc-450 font-mono">
                    <div className="flex items-center gap-2"><span className="text-[#00D4FF] font-bold">//</span> Real physical quantum links</div>
                    <div className="flex items-center gap-2"><span className="text-[#00D4FF] font-bold">//</span> Multi-qubit (n &gt; 100) support</div>
                    <div className="flex items-center gap-2"><span className="text-[#00D4FF] font-bold">//</span> 24/7 custom physicist response</div>
                  </div>
                </div>

              </div>

              {/* API Key management */}
              <div className="bg-zinc-900/40 border border-white/10 rounded-none p-6 lg:p-8 space-y-6 shadow-2xl relative">
                <div>
                  <h3 className="text-lg font-black text-white flex items-center gap-2 uppercase tracking-wide">
                    <Key className="w-5 h-5 text-[#00D4FF]" />
                    Secure API Key Management Registry
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">API keys authenticate requests and accumulate monetization billing ($0.05 billing rate credited to you for every syndrome you decode for them!).</p>
                </div>

                {/* Key creator form */}
                <div className="flex flex-col sm:flex-row gap-4 p-4 bg-zinc-950 border border-white/10 rounded-none">
                  <input
                    type="text"
                    placeholder="e.g. My Startup Client App"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    className="flex-1 bg-zinc-900 border border-white/10 focus:border-[#00D4FF] rounded-none px-4 py-3 text-xs text-white focus:outline-none focus:ring-1 focus:ring-[#00D4FF] font-mono font-bold uppercase tracking-wider"
                  />
                  <button
                    onClick={handleCreateApiKey}
                    className="bg-white hover:bg-[#00D4FF] text-black font-black text-xs px-6 py-3 rounded-none uppercase tracking-widest transition duration-150 flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Issue New Live API Key
                  </button>
                </div>

                {/* Keys Table list */}
                <div className="overflow-x-auto border border-white/10">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/10 bg-zinc-950 font-mono uppercase tracking-widest text-[9px] text-zinc-400">
                        <th className="py-4 px-4 font-black">Label</th>
                        <th className="py-4 px-4 font-black">Key Token Value</th>
                        <th className="py-4 px-4 font-black">Created Date</th>
                        <th className="py-4 px-4 font-black text-right">Calls Processed</th>
                        <th className="py-4 px-4 font-black text-right">Revenue Generated</th>
                        <th className="py-4 px-4 font-black text-center">Status</th>
                        <th className="py-4 px-4 font-black text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 bg-zinc-950/20">
                      {apiKeys.map((k) => (
                        <tr key={k.key} className="hover:bg-zinc-950/60 text-zinc-300 font-mono transition duration-100">
                          <td className="py-4 px-4 font-sans font-black text-white uppercase tracking-wider">{k.name}</td>
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-zinc-400 font-mono">
                                {k.key.substring(0, 16)}...
                              </span>
                              <button
                                onClick={() => copyToClipboard(k.key, k.key)}
                                className="p-1 rounded-none hover:bg-zinc-800 text-zinc-500 hover:text-[#00D4FF] transition cursor-pointer"
                                title="Copy API key value"
                              >
                                {copiedKey === k.key ? <Check className="w-3.5 h-3.5 text-[#39FF14]" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </td>
                          <td className="py-4 px-4 text-zinc-500 text-[10px]">
                            {new Date(k.createdTime).toLocaleDateString()}
                          </td>
                          <td className="py-4 px-4 text-right font-bold text-[#00D4FF]">{k.callsCount}</td>
                          <td className="py-4 px-4 text-right font-black text-[#39FF14]">
                            ${k.revenue.toFixed(2)} USD
                          </td>
                          <td className="py-4 px-4 text-center">
                            <span className={`inline-block text-[9px] uppercase tracking-widest px-2.5 py-1 rounded-none font-black font-mono border ${
                              k.isActive ? "bg-[#39FF14]/5 border-[#39FF14]/20 text-[#39FF14]" : "bg-zinc-900 border-white/10 text-zinc-500"
                            }`}>
                              {k.isActive ? "ACTIVE" : "PAUSED"}
                            </span>
                          </td>
                          <td className="py-4 px-4 text-center space-x-2">
                            <button
                              onClick={async () => {
                                await fetch("/api/v1/qecc/keys/toggle", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ key: k.key })
                                });
                                fetchCodesAndMetrics();
                              }}
                              className="text-[10px] bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-zinc-300 font-bold px-3 py-1.5 uppercase rounded-none transition cursor-pointer"
                            >
                              Toggle
                            </button>
                            {k.key !== "qec_sand_8f8e727e-4091-qec" && (
                              <button
                                onClick={() => handleDeleteKey(k.key)}
                                className="p-2 text-zinc-500 hover:text-rose-400 rounded-none transition cursor-pointer inline-flex items-center"
                                title="Delete key"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Incoming API Log Console */}
              <div className="bg-zinc-900/40 border border-white/10 rounded-none p-6 lg:p-8 space-y-4 shadow-2xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center space-x-2">
                    <Activity className="w-5 h-5 text-[#00D4FF]" />
                    <h3 className="text-lg font-black text-white uppercase tracking-wide">Live Monetized API Logs Console</h3>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest bg-zinc-950 px-3.5 py-1.5 border border-white/10 rounded-none font-bold">
                    [POLLING FEED ACTIVE]
                  </span>
                </div>

                <div className="bg-zinc-950 rounded-none overflow-hidden border border-white/10">
                  <div className="h-44 overflow-y-auto font-mono text-[10.5px] p-5 space-y-2.5 leading-relaxed text-zinc-350">
                    {apiLogs.length === 0 ? (
                      <p className="text-zinc-500 text-center py-12 uppercase tracking-wider font-mono">// Waiting for live API calls to be parsed and processed...</p>
                    ) : (
                      apiLogs.map((log) => (
                        <div key={log.id} className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/5 pb-2.5 gap-2">
                          <div>
                            <span className="text-[#00D4FF] font-black mr-2">[{new Date(log.time).toLocaleTimeString()}]</span>{" "}
                            <span className="text-[#39FF14] font-black mr-1">REST_CALL</span>{" "}
                            <span className="text-zinc-500">endpoint_requested=</span>
                            <span className="text-white font-bold">{log.endpoint}</span>{" "}
                            <span className="text-zinc-500 mr-1">payload:</span>
                            <strong className="text-zinc-200 bg-zinc-900 px-2 py-0.5 border border-white/5">errorString={log.errorInjected}</strong>
                            <span className="text-zinc-500 ml-1.5 font-sans">model="{log.codeName}"</span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-auto select-none font-bold">
                            <span className="text-[#39FF14] font-black mr-1">+${log.cost.toFixed(2)} USD</span>
                            <span className="text-[8px] tracking-widest bg-[#39FF14]/10 text-[#39FF14] border border-[#39FF14]/30 px-2 py-0.5 rounded-none font-black">
                              SUCCESS
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

            </div>
          )}

        </main>
      </div>

      {/* FOOTER METADATA CONTROLS */}
      <footer className="border-t border-white/10 bg-zinc-950 mt-16 py-12 px-6 text-center text-xs text-zinc-500 space-y-3 font-mono uppercase tracking-wider">
        <p className="font-extrabold text-[#00D4FF] tracking-widest text-[10.5px]">
          // QUANTUM STABILIZER STATE VECTOR ALGEBRA SIMULATOR CORE //
        </p>
        <p className="max-w-3xl mx-auto text-[10px] leading-relaxed text-zinc-400 font-sans tracking-normal font-medium py-1">
          Deployable via REST JSON parameters. Cumulative Developer API Sandbox monetizes decoders under classical $0.05 flat-rate per request protocols. Built using Gemini artificial intelligence verification.
        </p>
      </footer>
    </div>
  );
}
