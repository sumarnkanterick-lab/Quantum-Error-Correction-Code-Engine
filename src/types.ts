export interface StabilizerCode {
  id: string;
  name: string;
  description: string;
  n: number; // total physical qubits
  k: number; // logical qubits
  d: number; // code distance
  generators: string[]; // e.g., ["ZZIIIIIII", "IZZIIIIII", ...]
  logicalX: string[]; // logical X operator(s) representation
  logicalZ: string[]; // logical Z operator(s) representation
  isCustom?: boolean;
}

export interface QECCErrorType {
  qubitIndex: number;
  type: 'X' | 'Y' | 'Z' | 'I';
}

export interface SimulationResult {
  codeId: string;
  injectedErrors: QECCErrorType[];
  syndromeBits: number[]; // 0 or 1 for each generator
  syndromeString: string; // e.g. "0110"
  recoveredOperator: string; // e.g., "XIIIIIIII"
  corrected: boolean; // did error correction completely restore state
  isLogicalError: boolean; // did correction lead to an uncorrected logical operation?
  stabilizerGroupSize: number;
}

export interface ApiKeyInfo {
  key: string;
  name: string;
  createdTime: string;
  callsCount: number;
  revenue: number; // USD
  rateLimitPerMin: number;
  isActive: boolean;
}

export interface ApiLog {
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

export interface PricingPlan {
  id: string;
  name: string;
  pricePerCall: number;
  rateLimitPerMin: number;
  features: string[];
}
