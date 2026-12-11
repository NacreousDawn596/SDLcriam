export type SDLActionType =
  | "phase_a"
  | "phase_b"
  | "phase_c"
  | "phase_d"
  | "phase_e"
  | "obstacle"
  | "intervention";

export interface SDLTeam {
  id: number;
  name: string;
}

export interface SDLQueueEntry {
  id: number;
  team_id: number;
  team_name: string;
  position: number;
  status: "waiting" | "running" | "finished" | "skipped";
}

export interface SDLScoreEvent {
  id: number;
  action_type: string;
  label: string;
  points_delta: number;
  metadata: Record<string, unknown>;
  source: string;
  created_at: string | null;
}

export interface SDLRun {
  id: number;
  team_id: number;
  queue_entry_id: number;
  status: "running" | "paused" | "completed" | "time_limit";
  elapsed_ms: number;
  remaining_ms: number;
  max_time_ms: number;
  score: number;
  completed_phases: string[];
  phase_times_ms: Record<string, number>;
  active_phase: string | null;
  phase_elapsed_ms: number;
  phase_remaining_ms: number;
  phase_penalties: number;
  obstacle_done: boolean;
  events: SDLScoreEvent[];
  started_at: string | null;
  stopped_at: string | null;
}

export interface SDLSettings {
  max_time_ms: number;
  phase_points: number;
  phase_time_limit_seconds: number;
  phase_time_penalty_points: number;
  obstacle_points: number;
  intervention_penalty_points: number;
}

export interface SDLLeaderboardEntry {
  rank: number;
  team_id: number;
  team_name: string;
  run_id: number | null;
  score: number;
  status: "not_started" | "running" | "paused" | "completed" | "time_limit";
  elapsed_ms: number;
  completed_phases: string[];
  obstacle_done: boolean;
}

export interface SDLState {
  teams: SDLTeam[];
  queue: SDLQueueEntry[];
  active_run: SDLRun | null;
  recent_runs: SDLRun[];
  settings: SDLSettings;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}/api/sdl${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = (await response.json()) as { detail?: string };
      message = data.detail ?? message;
    } catch {
      // Keep the HTTP status message when the server returned non-JSON.
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export const sdlApi = {
  getState: () => request<SDLState>("/state"),
  getLeaderboard: () => request<SDLLeaderboardEntry[]>("/leaderboard"),
  addTeam: (name: string) =>
    request<SDLTeam>("/teams", { method: "POST", body: JSON.stringify({ name }) }),
  drawNext: () => request<SDLQueueEntry>("/queue/draw", { method: "POST" }),
  skipQueue: (entryId: number) => request<SDLQueueEntry>(`/queue/${entryId}/skip`, { method: "POST" }),
  nextRun: () => request<{ ready: boolean; released_run_id: number | null }>("/runs/next", { method: "POST" }),
  startNext: () => request<SDLRun>("/runs/start-next", { method: "POST" }),
  pause: (runId: number) => request<SDLRun>(`/runs/${runId}/pause`, { method: "POST" }),
  resume: (runId: number) => request<SDLRun>(`/runs/${runId}/resume`, { method: "POST" }),
  finish: (runId: number) => request<SDLRun>(`/runs/${runId}/finish`, { method: "POST" }),
  action: (runId: number, actionType: SDLActionType) =>
    request<SDLRun>(`/runs/${runId}/actions`, {
      method: "POST",
      body: JSON.stringify({ action_type: actionType, source: "jury" }),
    }),
  updateSettings: (values: Partial<SDLSettings>) =>
    request<SDLSettings>("/settings", { method: "PUT", body: JSON.stringify(values) }),
};

export function formatSDLTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const centiseconds = Math.floor((total % 1000) / 10);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centiseconds).padStart(2, "0")}`;
}
