export type HookClient = 'claude' | 'antigravity' | 'gemini';

export type HookClientIdentity = {
  ok: boolean;
  client: HookClient | null;
  sessionId: string;
  shortSession: string;
  detectedBy: string;
  conflict: string;
};

export type AlertResponse = {
  stdoutJson: Record<string, unknown> | null;
  stderrText: string;
  exitCode: number;
};

export const alternatives: string;
export function normalizeClient(raw: unknown): HookClient | 'auto' | null;
export function detectHookClient(payload?: Record<string, unknown>, env?: NodeJS.ProcessEnv, explicitRaw?: string): HookClientIdentity;
export function normalizeEvent(rawEvent: unknown, payload?: Record<string, unknown>): string;
export function stripLiterals(s: unknown): string;
export function checkForbiddenCommand(command: unknown, limited?: boolean): string[];
export function isHeavyAnimCommand(command: unknown): boolean;
export function extractToolCommand(client: HookClient, payload?: Record<string, unknown>): { command: string; isBackground: boolean };
export function formatPreToolResponse(client: HookClient, reasons: readonly string[]): Record<string, unknown> | null;
export function formatAlertResponse(
  client: HookClient,
  event: string,
  alertText: string,
  shortSession: string,
  payload?: Record<string, unknown>,
): AlertResponse;
export function sanitizeChildEnv(env: NodeJS.ProcessEnv, client: HookClient, sessionId: string): NodeJS.ProcessEnv;
export function isMuted(client: HookClient, sessionId: string, tmpDir?: string): boolean;
export function runMain(argv?: string[], env?: NodeJS.ProcessEnv): number;
