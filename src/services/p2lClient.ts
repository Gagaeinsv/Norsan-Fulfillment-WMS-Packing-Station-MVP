import { Order } from "../types/wms";
import { loadOverrides, saveOverrides } from "../components/rack/rackTypes";

const P2L_API_BASE = "http://localhost:3001/api/p2l";
const WLED_CONFIG_KEY = "wms_wled_config";
const WLED_TIMEOUT_MS = 1800;

export interface WledConfig {
  enabled: boolean;
  ip: string;
  ledCount: number;
  brightness: number;
}

export interface WledLedRange {
  start: number;
  end: number;
  color: string;
}

export const DEFAULT_WLED_CONFIG: WledConfig = {
  enabled: false,
  ip: "192.168.1.190",
  ledCount: 150,
  brightness: 140,
};

function normalizeIpHost(rawIp: string): string {
  return rawIp
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "") || DEFAULT_WLED_CONFIG.ip;
}

export function loadWledConfig(): WledConfig {
  if (typeof localStorage === "undefined") {
    return { ...DEFAULT_WLED_CONFIG };
  }
  try {
    const raw = localStorage.getItem(WLED_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_WLED_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed.enabled),
      ip: normalizeIpHost(String(parsed.ip || DEFAULT_WLED_CONFIG.ip)),
      ledCount: Math.max(
        1,
        Math.min(2000, Number(parsed.ledCount) || DEFAULT_WLED_CONFIG.ledCount),
      ),
      brightness: Math.max(
        10,
        Math.min(255, Number(parsed.brightness) || DEFAULT_WLED_CONFIG.brightness),
      ),
    };
  } catch {
    return { ...DEFAULT_WLED_CONFIG };
  }
}

export function saveWledConfig(config: WledConfig): WledConfig {
  const sanitized: WledConfig = {
    enabled: Boolean(config.enabled),
    ip: normalizeIpHost(config.ip),
    ledCount: Math.max(1, Math.min(2000, Math.floor(config.ledCount || 150))),
    brightness: Math.max(10, Math.min(255, Math.floor(config.brightness || 140))),
  };
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(WLED_CONFIG_KEY, JSON.stringify(sanitized));
  }
  return sanitized;
}

function sanitizeHexColor(hex: string): string {
  const cleaned = (hex || "").replace(/^#/, "").trim().toUpperCase();
  return /^[0-9A-F]{6}$/.test(cleaned) ? cleaned : "00FF00";
}

/**
 * Converts a list of inclusive [start..end] LED ranges into WLED's /json/state
 * individual LED segment array [from, toExclusive, "RRGGBB", ...], turning off
 * all unlit gaps cleanly. Handles reversed (serpentine), overlapping, and
 * out-of-bounds indices deterministically.
 */
export function buildWledRangePayload(
  ranges: WledLedRange[],
  ledCount: number,
): Array<number | string> {
  const safeCount = Math.floor(ledCount);
  if (!Number.isFinite(safeCount) || safeCount <= 0) return [];

  const cappedCount = Math.min(2000, safeCount);
  const pixels = new Array<string>(cappedCount).fill("000000");

  for (const r of ranges) {
    if (
      r.start == null ||
      r.end == null ||
      !Number.isFinite(r.start) ||
      !Number.isFinite(r.end)
    ) {
      continue;
    }
    const rawStart = Math.floor(r.start);
    const rawEnd = Math.floor(r.end);
    const lo = Math.min(rawStart, rawEnd);
    const hi = Math.max(rawStart, rawEnd);
    if (hi < 0 || lo >= cappedCount) continue;

    const clampedStart = Math.max(0, lo);
    const clampedEnd = Math.min(cappedCount - 1, hi);
    const color = sanitizeHexColor(r.color);
    for (let i = clampedStart; i <= clampedEnd; i++) {
      pixels[i] = color;
    }
  }

  const out: Array<number | string> = [];
  let runStart = 0;
  let runColor = pixels[0];

  for (let i = 1; i <= cappedCount; i++) {
    if (i === cappedCount || pixels[i] !== runColor) {
      out.push(runStart, i, runColor);
      if (i < cappedCount) {
        runStart = i;
        runColor = pixels[i];
      }
    }
  }

  return out;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = WLED_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function formatWledError(err: unknown): string {
  const isHttpsPage =
    typeof window !== "undefined" && window.location.protocol === "https:";
  if (err instanceof DOMException && err.name === "AbortError") {
    return "Timeout di connessione al controller WLED (verifica IP e Wi-Fi).";
  }
  if (isHttpsPage) {
    return "Connessione bloccata dal browser (HTTPS → HTTP locale): in Chrome apri Impostazioni sito → Contenuti non sicuri → Consenti.";
  }
  return err instanceof Error
    ? err.message
    : "Controller WLED non raggiungibile.";
}

async function postWledState(
  cfg: WledConfig,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; error?: string }> {
  const host = normalizeIpHost(cfg.ip);
  try {
    const res = await fetchWithTimeout(`http://${host}/json/state`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return { ok: false, error: `WLED HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatWledError(err) };
  }
}

export async function turnOffAllWled(
  overrideCfg?: WledConfig,
): Promise<{ ok: boolean; error?: string }> {
  const cfg = overrideCfg || loadWledConfig();
  return postWledState(cfg, { on: false });
}

export async function testLedRange(
  start: number,
  end: number,
  colorHex = "00FF00",
  overrideCfg?: WledConfig,
): Promise<{ ok: boolean; error?: string }> {
  const cfg = overrideCfg || loadWledConfig();
  const segments = buildWledRangePayload(
    [{ start, end, color: colorHex }],
    cfg.ledCount,
  );
  if (segments.length === 0) {
    return { ok: false, error: "Intervallo LED non valido." };
  }
  return postWledState(cfg, {
    on: true,
    bri: cfg.brightness,
    seg: [{ id: 0, on: true, bri: 255, fx: 0, i: segments }],
  });
}

export async function testWledConnection(overrideCfg?: WledConfig): Promise<{
  ok: boolean;
  name?: string;
  ledCount?: number;
  error?: string;
}> {
  const cfg = overrideCfg || loadWledConfig();
  const host = normalizeIpHost(cfg.ip);
  try {
    const res = await fetchWithTimeout(`http://${host}/json/info`, {
      method: "GET",
    });
    if (!res.ok) {
      return { ok: false, error: `WLED HTTP ${res.status}` };
    }
    const info = await res.json();
    const deviceCount = Number(info?.leds?.count) || cfg.ledCount;
    const pulseEnd = Math.min(9, Math.max(0, deviceCount - 1));
    await testLedRange(0, pulseEnd, "00FF00", {
      ...cfg,
      ledCount: deviceCount,
    });
    setTimeout(() => {
      turnOffAllWled(cfg).catch(() => {});
    }, 900);
    return {
      ok: true,
      name: String(info?.name || "WLED"),
      ledCount: deviceCount,
    };
  } catch (err) {
    return { ok: false, error: formatWledError(err) };
  }
}

export function exportWledCalibration(): string {
  const cfg = loadWledConfig();
  const overrides = loadOverrides();
  const slotLedRanges: Record<string, { ledStart?: number; ledEnd?: number }> = {};
  for (const [productId, ov] of Object.entries(overrides)) {
    if (ov.ledStart != null || ov.ledEnd != null) {
      slotLedRanges[productId] = {
        ledStart: ov.ledStart,
        ledEnd: ov.ledEnd,
      };
    }
  }
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      wledConfig: cfg,
      slotLedRanges,
    },
    null,
    2,
  );
}

export function importWledCalibration(jsonText: string): {
  ok: boolean;
  importedSlots: number;
  error?: string;
} {
  try {
    const parsed = JSON.parse(jsonText);
    if (parsed?.wledConfig) {
      saveWledConfig(parsed.wledConfig);
    }
    const ranges = parsed?.slotLedRanges;
    let count = 0;
    if (ranges && typeof ranges === "object") {
      const current = loadOverrides();
      const next = { ...current };
      for (const [productId, val] of Object.entries<any>(ranges)) {
        if (!val || typeof val !== "object") continue;
        const ledStart =
          typeof val.ledStart === "number" && Number.isFinite(val.ledStart)
            ? Math.max(0, Math.floor(val.ledStart))
            : undefined;
        const ledEnd =
          typeof val.ledEnd === "number" && Number.isFinite(val.ledEnd)
            ? Math.max(0, Math.floor(val.ledEnd))
            : undefined;
        next[productId] = {
          ...(next[productId] || { productId }),
          productId,
          ledStart,
          ledEnd,
        };
        if (ledStart != null && ledEnd != null) count++;
      }
      saveOverrides(next);
    }
    return { ok: true, importedSlots: count };
  } catch {
    return { ok: false, importedSlots: 0, error: "File JSON non valido." };
  }
}

/**
 * Triggers the Pick-to-Light hardware/mock system.
 * Lights up LEDs (GREEN) for pending items, or ALL order items in 1-Scan mode
 * while the order is actively open on the bench.
 */
export async function lightActiveOrder(order: Order | null | undefined): Promise<void> {
  const cfg = loadWledConfig();

  if (cfg.enabled) {
    if (!order || order.status === "packed") {
      await turnOffAllWled(cfg);
      return;
    }

    const pendingItems = order.items.filter(
      (item) => item.quantityScanned < item.quantityRequired,
    );
    const targetItems = pendingItems.length > 0 ? pendingItems : order.items;

    const overrides = loadOverrides();
    const ranges: WledLedRange[] = [];

    for (const item of targetItems) {
      const ov = overrides[item.product.id];
      if (
        ov &&
        typeof ov.ledStart === "number" &&
        typeof ov.ledEnd === "number" &&
        Number.isFinite(ov.ledStart) &&
        Number.isFinite(ov.ledEnd)
      ) {
        ranges.push({ start: ov.ledStart, end: ov.ledEnd, color: "00FF00" });
      }
    }

    if (ranges.length === 0) {
      await turnOffAllWled(cfg);
      return;
    }

    const segments = buildWledRangePayload(ranges, cfg.ledCount);
    await postWledState(cfg, {
      on: true,
      bri: cfg.brightness,
      seg: [{ id: 0, on: true, bri: 255, fx: 0, i: segments }],
    });
    return;
  }

  if (!order || order.status === "packed") return;

  const pendingItems = order.items.filter(
    (item) => item.quantityScanned < item.quantityRequired,
  );
  const targetItems = pendingItems.length > 0 ? pendingItems : order.items;
  const itemsToLight = targetItems.map((item) => ({
    tier: item.product.p2lTier || "D",
    ledIndex: item.product.p2lLedIndex || 1,
  }));

  if (itemsToLight.length === 0) return;

  try {
    await fetch(`${P2L_API_BASE}/light`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: itemsToLight }),
    });
  } catch {
    // Offline / fallback mode: silently ignore in dev/browser
  }
}

/**
 * Mark a single product LED as scanned (blink green × 2, then turn off)
 */
export async function markProductScanned(
  tier?: string,
  ledIndex?: number,
): Promise<void> {
  const cfg = loadWledConfig();
  if (cfg.enabled) return; // Handled smoothly via activeOrder effect refresh
  if (!tier || ledIndex == null) return;

  try {
    await fetch(`${P2L_API_BASE}/scanned`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier, ledIndex }),
    });
  } catch {
    // Silent fallback
  }
}

/**
 * Blink red on wrong scan attempt
 */
export async function blinkWrongScan(
  tier?: string,
  ledIndex?: number,
  productId?: string,
): Promise<void> {
  const cfg = loadWledConfig();
  if (cfg.enabled) {
    const ov = productId ? loadOverrides()[productId] : undefined;
    const start =
      ov && typeof ov.ledStart === "number" ? ov.ledStart : 0;
    const end =
      ov && typeof ov.ledEnd === "number"
        ? ov.ledEnd
        : Math.min(7, cfg.ledCount - 1);
    await testLedRange(start, end, "FF0000", cfg);
    setTimeout(() => {
      turnOffAllWled(cfg).catch(() => {});
    }, 800);
    return;
  }

  if (!tier || ledIndex == null) return;

  try {
    await fetch(`${P2L_API_BASE}/error`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier, ledIndex }),
    });
  } catch {
    // Silent fallback
  }
}

/**
 * Clear all LEDs when order packing is finished
 */
export async function clearOrderLeds(order: Order | null | undefined): Promise<void> {
  const cfg = loadWledConfig();
  if (cfg.enabled) {
    await turnOffAllWled(cfg);
    return;
  }

  if (!order) return;
  const items = order.items.map((item) => ({
    tier: item.product.p2lTier || "D",
    ledIndex: item.product.p2lLedIndex || 1,
  }));

  try {
    await fetch(`${P2L_API_BASE}/clear`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
  } catch {
    // Silent fallback
  }
}
