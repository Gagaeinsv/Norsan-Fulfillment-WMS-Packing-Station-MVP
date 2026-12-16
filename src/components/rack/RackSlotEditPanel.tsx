/**
 * rack/RackSlotEditPanel.tsx
 * Slot-first modal editor for Team Lead:
 *   - Reassign any catalog product to this slot (conflict-free swap) or clear slot
 *   - Calibrate WLED range with live -5/-1/+1/+5 steppers that move LEDs in real time
 *   - Chain to next slot with "Salva & -> Next" pre-filling LED Inizio = prev Fine + 1
 */

import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  X,
  Pencil,
  Camera,
  Save,
  RotateCcw,
  Lightbulb,
  Zap,
  Power,
  Search,
  Trash2,
  ArrowRight,
  Package,
} from "lucide-react";
import { Product } from "../../types/wms";
import { SlotOverride } from "./rackTypes";
import {
  testLedRange,
  turnOffAllWled,
  loadWledConfig,
} from "../../services/p2lClient";

export interface SlotSavePayload {
  slotCoord: string;
  selectedProductId: string | null;
  notes?: string;
  customPhotoUrl?: string;
  ledStart?: number;
  ledEnd?: number;
  advanceToNext: boolean;
}

interface RackSlotEditPanelProps {
  slotCoord: string;
  currentProduct?: Product;
  allProducts: Product[];
  allOverrides: Record<string, SlotOverride>;
  override: SlotOverride | undefined;
  suggestedLedStart?: number;
  nextSlotCoord?: string;
  onSave: (payload: SlotSavePayload) => void;
  onClose: () => void;
}

export const RackSlotEditPanel: React.FC<RackSlotEditPanelProps> = ({
  slotCoord,
  currentProduct,
  allProducts,
  allOverrides,
  override,
  suggestedLedStart,
  nextSlotCoord,
  onSave,
  onClose,
}) => {
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    currentProduct?.id || null,
  );
  const [isPickingProduct, setIsPickingProduct] = useState(false);
  const [productQuery, setProductQuery] = useState("");
  const [notes, setNotes] = useState(override?.notes || "");
  const [ledStartInput, setLedStartInput] = useState<string>("");
  const [ledEndInput, setLedEndInput] = useState<string>("");
  const [ledFeedback, setLedFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [isTestingLed, setIsTestingLed] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined);
  const [imgError, setImgError] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Sync form state whenever slotCoord changes (e.g. Salva & -> Prossimo)
  useEffect(() => {
    setSelectedProductId(currentProduct?.id || null);
    setIsPickingProduct(false);
    setProductQuery("");
    setNotes(override?.notes || "");
    setImgError(false);

    let resolvedPhoto = override?.customPhotoUrl;
    if (!resolvedPhoto && currentProduct) {
      try {
        const customImgs = JSON.parse(
          localStorage.getItem("wms_custom_product_images") || "{}",
        );
        if (customImgs[currentProduct.id]) {
          resolvedPhoto = customImgs[currentProduct.id];
        }
      } catch {
        // ignore
      }
      if (!resolvedPhoto) resolvedPhoto = currentProduct.imageUrl;
    }
    setPhotoUrl(resolvedPhoto);

    const hasExistingLed =
      override?.ledStart != null && override?.ledEnd != null;
    if (hasExistingLed) {
      setLedStartInput(String(override!.ledStart));
      setLedEndInput(String(override!.ledEnd));
      setLedFeedback(null);
    } else if (suggestedLedStart != null) {
      const cfg = loadWledConfig();
      const maxIdx = Math.max(0, cfg.ledCount - 1);
      const initS = Math.min(maxIdx, Math.max(0, suggestedLedStart));
      const initE = Math.min(maxIdx, initS + 10);
      setLedStartInput(String(initS));
      setLedEndInput(String(initE));
      if (cfg.enabled) {
        testLedRange(initS, initE, "00FF00", cfg).then((res) => {
          setLedFeedback(
            res.ok
              ? { ok: true, text: `Suggeriti LED ${initS}–${initE} accesi su ${cfg.ip}` }
              : { ok: false, text: res.error || "Errore connessione WLED" },
          );
        });
      } else {
        setLedFeedback(null);
      }
    } else {
      setLedStartInput("");
      setLedEndInput("");
      setLedFeedback(null);
    }
  }, [slotCoord, currentProduct, override, suggestedLedStart]);

  const selectedProduct = useMemo(
    () =>
      selectedProductId
        ? allProducts.find((p) => p.id === selectedProductId)
        : undefined,
    [selectedProductId, allProducts],
  );

  // Also carry over notes/LEDs if picking another product only when user edits them;
  // keeping current LEDs on the physical slot is intentional!

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    const list = q
      ? allProducts.filter((p) => {
          if (p.name.toLowerCase().includes(q)) return true;
          if (p.italianName?.toLowerCase().includes(q)) return true;
          if (p.sku.toLowerCase().includes(q)) return true;
          if (p.ean.toLowerCase().includes(q)) return true;
          if (p.aliases?.some((a) => a.toLowerCase().includes(q))) return true;
          return false;
        })
      : allProducts;
    return list.slice(0, 40);
  }, [productQuery, allProducts]);

  const parseLedNum = (raw: string): number | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return undefined;
    return Math.max(0, Math.floor(n));
  };

  const parsedStart = parseLedNum(ledStartInput);
  const parsedEnd =
    parseLedNum(ledEndInput) ?? (parsedStart != null ? parsedStart : undefined);
  const ledSpanCount =
    parsedStart != null && parsedEnd != null
      ? Math.abs(parsedEnd - parsedStart) + 1
      : 0;

  const fireLiveLedTest = async (s: number, e: number) => {
    const cfg = loadWledConfig();
    const res = await testLedRange(s, e, "00FF00", cfg);
    if (res.ok) {
      setLedFeedback({
        ok: true,
        text: `Accesi LED ${s}–${e} (${Math.abs(e - s) + 1} LED) su ${cfg.ip}`,
      });
    } else {
      setLedFeedback({
        ok: false,
        text: res.error || "Errore connessione WLED",
      });
    }
  };

  const stepLedBoundary = (target: "start" | "end", delta: number) => {
    const cfg = loadWledConfig();
    const maxIdx = Math.max(0, cfg.ledCount - 1);
    const curStart = parsedStart ?? 0;
    const curEnd = parsedEnd ?? curStart;

    let nextStart = curStart;
    let nextEnd = curEnd;
    if (target === "start") {
      nextStart = Math.max(0, Math.min(maxIdx, curStart + delta));
    } else {
      nextEnd = Math.max(0, Math.min(maxIdx, curEnd + delta));
    }

    setLedStartInput(String(nextStart));
    setLedEndInput(String(nextEnd));
    fireLiveLedTest(nextStart, nextEnd);
  };

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setImgError(false);
      setPhotoUrl(ev.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleTestLed = async () => {
    if (parsedStart == null || parsedEnd == null) {
      setLedFeedback({
        ok: false,
        text: "Inserisci almeno il numero LED iniziale (es. 0 e 16).",
      });
      return;
    }
    setIsTestingLed(true);
    setLedFeedback(null);
    await fireLiveLedTest(parsedStart, parsedEnd);
    setIsTestingLed(false);
  };

  const handleTurnOffLed = async () => {
    setIsTestingLed(true);
    const res = await turnOffAllWled();
    setIsTestingLed(false);
    setLedFeedback(
      res.ok
        ? { ok: true, text: "Striscia WLED spenta." }
        : { ok: false, text: res.error || "Errore spegnimento WLED" },
    );
  };

  const submitSave = (advanceToNext: boolean) => {
    onSave({
      slotCoord,
      selectedProductId,
      notes: notes.trim() || undefined,
      customPhotoUrl: photoUrl,
      ledStart: parsedStart,
      ledEnd: parsedEnd,
      advanceToNext,
    });
    if (!advanceToNext) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 select-none">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200/90 overflow-hidden max-h-[92vh] flex flex-col">
        <div className="bg-white border-b border-slate-100 px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
              <Pencil className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <span>Modifica Slot</span>
                <span className="font-mono bg-slate-900 text-white px-2 py-0.5 rounded-md text-xs">
                  {slotCoord}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Assegna prodotto &amp; calibra LED dal vivo
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 bg-[#f4f6f9] overflow-y-auto flex-1">
          {/* Product Selector */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Prodotto nello Slot {slotCoord}
              </label>
              <div className="flex items-center gap-1.5">
                {selectedProduct && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProductId(null);
                      setIsPickingProduct(false);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2 py-0.5 rounded-lg transition cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Svuota slot</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsPickingProduct((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-norsan-800 bg-norsan-50 hover:bg-norsan-100 border border-norsan-200 px-2 py-0.5 rounded-lg transition cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                  <span>{isPickingProduct ? "Chiudi lista" : "Cambia prodotto"}</span>
                </button>
              </div>
            </div>

            {selectedProduct ? (
              <div className="mt-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {selectedProduct.name}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    SKU: {selectedProduct.sku} · EAN: {selectedProduct.ean}
                  </div>
                </div>
                <span className="text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-md shrink-0">
                  {selectedProduct.brand}
                </span>
              </div>
            ) : (
              <div className="mt-1.5 bg-white border border-dashed border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-500 flex items-center gap-2">
                <Package className="w-4 h-4 text-slate-400" />
                <span>Slot libero — clicca &laquo;Cambia prodotto&raquo; per assegnare</span>
              </div>
            )}

            {isPickingProduct && (
              <div className="mt-2 bg-white border border-slate-200 rounded-xl p-2.5 space-y-2 shadow-xs">
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={productQuery}
                    onChange={(e) => setProductQuery(e.target.value)}
                    placeholder="Cerca per nome (es. BerberAktiv), SKU (5000-032) o EAN..."
                    className="w-full bg-transparent text-xs font-medium text-slate-900 outline-none"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                  {filteredProducts.map((p) => {
                    const currentCoord =
                      allOverrides[p.id]?.customCoordinate ||
                      p.shelfCoordinate ||
                      p.shelfLocation;
                    const isSelected = p.id === selectedProductId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedProductId(p.id);
                          setIsPickingProduct(false);
                        }}
                        className={`w-full text-left px-2 py-1.5 flex items-center justify-between gap-2 text-xs hover:bg-norsan-50/70 transition cursor-pointer ${
                          isSelected ? "bg-emerald-50 font-bold" : ""
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-slate-900 truncate">{p.name}</div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {p.sku}
                            {p.aliases && p.aliases.length > 0
                              ? ` · Selly: ${p.aliases[0]}`
                              : ""}
                          </div>
                        </div>
                        <span className="font-mono text-[10px] font-semibold bg-slate-100 border border-slate-200 text-slate-700 px-1.5 py-0.5 rounded shrink-0">
                          {currentCoord === "__UNASSIGNED__" ? "Libero" : currentCoord}
                        </span>
                      </button>
                    );
                  })}
                  {filteredProducts.length === 0 && (
                    <div className="py-3 text-center text-xs text-slate-400">
                      Nessun prodotto trovato per &laquo;{productQuery}&raquo;
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Live WLED Calibration with -5/-1/+1/+5 Steppers */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5 text-emerald-600" />
                <span>Pick-to-Light (WLED Live)</span>
              </label>
              {ledSpanCount > 0 && (
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 tabular-nums">
                  {ledSpanCount} LED
                </span>
              )}
            </div>
            <div className="mt-1.5 bg-white p-3 rounded-xl border border-slate-200 space-y-2.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                    LED Inizio (da 0)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={ledStartInput}
                    onChange={(e) => setLedStartInput(e.target.value)}
                    placeholder="es. 0"
                    className="w-full bg-slate-50 border border-slate-300 focus:border-norsan-600 outline-none rounded-lg px-2.5 py-1.5 font-mono text-sm font-bold tabular-nums"
                  />
                  <div className="grid grid-cols-4 gap-1 mt-1.5">
                    {[-5, -1, 1, 5].map((delta) => (
                      <button
                        key={`start-${delta}`}
                        type="button"
                        onClick={() => stepLedBoundary("start", delta)}
                        className="py-1 rounded bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 font-mono text-[10px] font-bold text-slate-700 cursor-pointer transition"
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                    LED Fine (incluso)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={ledEndInput}
                    onChange={(e) => setLedEndInput(e.target.value)}
                    placeholder="es. 16"
                    className="w-full bg-slate-50 border border-slate-300 focus:border-norsan-600 outline-none rounded-lg px-2.5 py-1.5 font-mono text-sm font-bold tabular-nums"
                  />
                  <div className="grid grid-cols-4 gap-1 mt-1.5">
                    {[-5, -1, 1, 5].map((delta) => (
                      <button
                        key={`end-${delta}`}
                        type="button"
                        onClick={() => stepLedBoundary("end", delta)}
                        className="py-1 rounded bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 font-mono text-[10px] font-bold text-slate-700 cursor-pointer transition"
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isTestingLed}
                  onClick={handleTestLed}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Testa LED</span>
                </button>
                <button
                  type="button"
                  disabled={isTestingLed}
                  onClick={handleTurnOffLed}
                  className="py-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 border border-slate-200 text-slate-700 font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>Spegni</span>
                </button>
              </div>
              {ledFeedback && (
                <div
                  className={`text-[11px] rounded-lg px-2.5 py-1.5 border leading-snug ${
                    ledFeedback.ok
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-amber-50 border-amber-200 text-amber-900"
                  }`}
                >
                  {ledFeedback.text}
                </div>
              )}
            </div>
          </div>

          {/* Packer Note */}
          <div>
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Note per il Packer
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="es. Attenzione: flacone in vetro..."
              className="mt-1 w-full bg-white border border-slate-300 focus:border-norsan-600 outline-none rounded-xl px-3 py-1.5 text-xs transition"
            />
          </div>

          {/* Photo */}
          <div>
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Foto Prodotto / Slot
            </label>
            <div className="mt-1 flex gap-3 items-center bg-white p-2.5 rounded-xl border border-slate-200">
              {photoUrl && !imgError ? (
                <div className="relative shrink-0">
                  <img
                    src={photoUrl}
                    alt=""
                    onError={() => setImgError(true)}
                    className="w-12 h-12 object-contain rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                  />
                  <button
                    type="button"
                    onClick={() => setPhotoUrl(undefined)}
                    className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-rose-600 text-white rounded-full flex items-center justify-center text-[10px] font-bold hover:bg-rose-700 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => fileRef.current?.click()}
                  className="w-12 h-12 border border-dashed border-slate-300 rounded-lg flex items-center justify-center cursor-pointer hover:border-norsan-500 hover:bg-norsan-50/40 transition shrink-0"
                >
                  <Camera className="w-4 h-4 text-slate-400" />
                </div>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 text-xs bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold px-3 py-1.5 rounded-lg transition border border-slate-200 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{photoUrl && !imgError ? "Cambia foto" : "Carica foto"}</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handlePhoto}
              />
            </div>
          </div>
        </div>

        <div className="px-4 py-3 bg-white border-t border-slate-100 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-3 rounded-xl border border-slate-200 text-slate-700 font-semibold text-xs hover:bg-slate-50 transition flex items-center justify-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Annulla</span>
          </button>
          <button
            type="button"
            onClick={() => submitSave(false)}
            className="flex-1 py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salva</span>
          </button>
          {nextSlotCoord && (
            <button
              type="button"
              onClick={() => submitSave(true)}
              className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
              title={`Salva ${slotCoord} e apri subito ${nextSlotCoord} partendo da LED +1`}
            >
              <span>Salva &amp;</span>
              <ArrowRight className="w-3.5 h-3.5" />
              <span className="font-mono">{nextSlotCoord}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
