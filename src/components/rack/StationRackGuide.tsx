/**
 * rack/StationRackGuide.tsx — Rack Map Modal Orchestrator
 *
 * Renders the full 5-tier warehouse rack map for Hub Bolzano.
 * Delegates slot rendering to RackSlotCell, editing to RackSlotEditPanel.
 * Topology: NORSAN (N-A8 + N-B3) · ZREEN Tier A/B/C/D/E
 */

import React, { useState, useMemo, useCallback, useRef } from "react";
import {
  X,
  MapPin,
  ArrowLeftRight,
  ArrowLeft,
  ArrowRight,
  FileText,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Layers,
  Pencil,
  Lightbulb,
  Zap,
  Power,
  Download,
  Upload,
  Wand2,
} from "lucide-react";
import { NORSAN_PRODUCTS, MARKETING_FLYERS } from "../../data/norsanProducts";
import { Order, Product } from "../../types/wms";
import {
  TIERS,
  TierDef,
  SlotOverride,
  loadOverrides,
  saveOverrides,
  buildSlotCoordinate,
} from "./rackTypes";
import {
  WledConfig,
  loadWledConfig,
  saveWledConfig,
  testWledConnection,
  turnOffAllWled,
  exportWledCalibration,
  importWledCalibration,
  lightActiveOrder,
} from "../../services/p2lClient";
import { RackSlotCell } from "./RackSlotCell";
import { RackSlotEditPanel, SlotSavePayload } from "./RackSlotEditPanel";

interface StationRackGuideProps {
  activeOrder: Order | null;
  stationConfigId: string;
  isTeamLead: boolean;
  onClose: () => void;
  onSimulateScan: (ean: string) => void;
  onUpdateProductImage?: (productId: string, imageUrl: string) => void;
}

export const StationRackGuide: React.FC<StationRackGuideProps> = ({
  activeOrder,
  stationConfigId,
  isTeamLead,
  onClose,
  onSimulateScan,
  onUpdateProductImage,
}) => {
  const [overrides, setOverrides] =
    useState<Record<string, SlotOverride>>(loadOverrides);
  const [editingSlot, setEditingSlot] = useState<{
    coord: string;
    suggestedLedStart?: number;
  } | null>(null);
  const [expandedTiers, setExpandedTiers] = useState<Set<string>>(
    new Set(["NA", "A", "B", "C", "D"]),
  );
  const [wledConfig, setWledConfig] = useState<WledConfig>(loadWledConfig);
  const [wledBanner, setWledBanner] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [isTestingWled, setIsTestingWled] = useState(false);
  const [autoTierId, setAutoTierId] = useState<"NA" | "A" | "B" | "C" | "D">("A");
  const [autoStartLed, setAutoStartLed] = useState<number>(0);
  const [autoEndLed, setAutoEndLed] = useState<number>(145);
  const [autoSerpentine, setAutoSerpentine] = useState<boolean>(false);
  const importWledRef = useRef<HTMLInputElement>(null);

  const isStation1 = stationConfigId === "STATION_01";

  const updateWledField = useCallback(
    (patch: Partial<WledConfig>) => {
      setWledConfig((prev) => {
        const saved = saveWledConfig({ ...prev, ...patch });
        if (patch.enabled === false) {
          turnOffAllWled(saved).catch(() => {});
        } else if (
          patch.enabled === true &&
          activeOrder &&
          activeOrder.status !== "packed"
        ) {
          lightActiveOrder(activeOrder).catch(() => {});
        }
        return saved;
      });
    },
    [activeOrder],
  );

  const handleTestWled = useCallback(async () => {
    setIsTestingWled(true);
    setWledBanner(null);
    const saved = saveWledConfig(wledConfig);
    setWledConfig(saved);
    const res = await testWledConnection(saved);
    setIsTestingWled(false);
    if (res.ok) {
      if (res.ledCount && res.ledCount !== saved.ledCount) {
        const synced = saveWledConfig({ ...saved, ledCount: res.ledCount });
        setWledConfig(synced);
      }
      setWledBanner({
        ok: true,
        text: `Connesso a ${res.name || "WLED"} (${res.ledCount || saved.ledCount} LED). Test verde completato.`,
      });
    } else {
      setWledBanner({
        ok: false,
        text: res.error || "WLED non raggiungibile",
      });
    }
  }, [wledConfig]);

  const handleTurnOffAllWled = useCallback(async () => {
    const res = await turnOffAllWled(wledConfig);
    setWledBanner(
      res.ok
        ? { ok: true, text: "Tutti i LED WLED spenti." }
        : { ok: false, text: res.error || "Errore spegnimento WLED." },
    );
  }, [wledConfig]);

  const handleExportWled = useCallback(() => {
    const json = exportWledCalibration();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "norsan-wled-calibration.json";
    a.click();
    URL.revokeObjectURL(url);
    setWledBanner({
      ok: true,
      text: "Calibrazione WLED esportata in JSON.",
    });
  }, []);

  const handleImportWled = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const result = importWledCalibration(String(ev.target?.result || ""));
        if (result.ok) {
          setOverrides(loadOverrides());
          const reloadedCfg = loadWledConfig();
          setWledConfig(reloadedCfg);
          setWledBanner({
            ok: true,
            text: `Importati ${result.importedSlots} slot LED.`,
          });
          if (
            reloadedCfg.enabled &&
            activeOrder &&
            activeOrder.status !== "packed"
          ) {
            lightActiveOrder(activeOrder).catch(() => {});
          }
        } else {
          setWledBanner({
            ok: false,
            text: result.error || "Errore importazione JSON.",
          });
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    },
    [activeOrder],
  );

  const activeItemsMap = useMemo(() => {
    const m = new Map<
      string,
      { required: number; scanned: number; completed: boolean }
    >();
    activeOrder?.items.forEach((item) => {
      m.set(item.product.id, {
        required: item.quantityRequired,
        scanned: item.quantityScanned,
        completed: item.quantityScanned >= item.quantityRequired,
      });
    });
    return m;
  }, [activeOrder]);

  const coordToProduct = useMemo(() => {
    const m = new Map<string, Product>();
    // Pass 1: default positions for products without manual override
    NORSAN_PRODUCTS.forEach((p) => {
      if (overrides[p.id]?.customCoordinate) return;
      const coord = p.shelfCoordinate || p.shelfLocation;
      if (coord) m.set(coord, p);
    });
    // Pass 2: explicit manual slot overrides take precedence (skip __UNASSIGNED__)
    NORSAN_PRODUCTS.forEach((p) => {
      const customCoord = overrides[p.id]?.customCoordinate;
      if (customCoord && customCoord !== "__UNASSIGNED__") {
        m.set(customCoord, p);
      }
    });
    return m;
  }, [overrides]);

  const getNextSlotCoord = useCallback((coord: string): string | undefined => {
    for (const tier of TIERS) {
      if (tier.isFloor || tier.count <= 0) continue;
      for (let i = 1; i <= tier.count; i++) {
        if (buildSlotCoordinate(tier, i) === coord) {
          return i < tier.count ? buildSlotCoordinate(tier, i + 1) : undefined;
        }
      }
    }
    return undefined;
  }, []);

  const handleAutoMapTier = useCallback(() => {
    const tier = TIERS.find((t) => t.id === autoTierId);
    if (!tier || tier.count <= 0) return;

    const totalRangeStart = Math.max(0, Math.floor(autoStartLed));
    const totalRangeEnd = Math.max(totalRangeStart, Math.floor(autoEndLed));
    const span = totalRangeEnd - totalRangeStart + 1;
    const count = tier.count;

    // Order slots left-to-right or right-to-left (serpentine wiring)
    const indices = Array.from({ length: count }, (_, idx) => idx + 1);
    if (autoSerpentine) indices.reverse();

    const nextOverrides = { ...overrides };
    let mappedProducts = 0;

    indices.forEach((slotNum, orderIdx) => {
      const coord = buildSlotCoordinate(tier, slotNum);
      const product = coordToProduct.get(coord);
      if (!product) return;

      const ledStart =
        totalRangeStart + Math.floor((orderIdx * span) / count);
      const nextEdge =
        totalRangeStart + Math.floor(((orderIdx + 1) * span) / count) - 1;
      const ledEnd = Math.max(ledStart, Math.min(totalRangeEnd, nextEdge));

      nextOverrides[product.id] = {
        ...(nextOverrides[product.id] || { productId: product.id }),
        productId: product.id,
        ledStart,
        ledEnd,
      };
      mappedProducts++;
    });

    setOverrides(nextOverrides);
    saveOverrides(nextOverrides);

    if (wledConfig.enabled && activeOrder && activeOrder.status !== "packed") {
      lightActiveOrder(activeOrder).catch(() => {});
    }

    setWledBanner({
      ok: true,
      text: `Auto-mappa completata su ${tier.label}: ${mappedProducts} prodotti mappati (LED ${totalRangeStart}–${totalRangeEnd}${autoSerpentine ? ", Serpentina ←" : ""}).`,
    });
  }, [
    autoTierId,
    autoStartLed,
    autoEndLed,
    autoSerpentine,
    overrides,
    coordToProduct,
    wledConfig.enabled,
    activeOrder,
  ]);

  const toggleTier = useCallback((id: string) => {
    setExpandedTiers((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }, []);

  const handleSaveSlot = useCallback(
    (payload: SlotSavePayload) => {
      const {
        slotCoord,
        selectedProductId,
        notes,
        customPhotoUrl,
        ledStart,
        ledEnd,
        advanceToNext,
      } = payload;

      const prevOccupant = coordToProduct.get(slotCoord);
      const selectedProduct = selectedProductId
        ? NORSAN_PRODUCTS.find((p) => p.id === selectedProductId)
        : undefined;

      setOverrides((prev) => {
        const next: Record<string, SlotOverride> = { ...prev };

        if (!selectedProduct) {
          // Clear this slot
          if (prevOccupant) {
            next[prevOccupant.id] = {
              ...(next[prevOccupant.id] || { productId: prevOccupant.id }),
              productId: prevOccupant.id,
              customCoordinate: "__UNASSIGNED__",
              ledStart: undefined,
              ledEnd: undefined,
            };
          }
        } else {
          // Determine selectedProduct's prior coordinate before moving it here
          const selectedOldCoord =
            prev[selectedProduct.id]?.customCoordinate ||
            selectedProduct.shelfCoordinate ||
            selectedProduct.shelfLocation;
          const selectedOldLedStart = prev[selectedProduct.id]?.ledStart;
          const selectedOldLedEnd = prev[selectedProduct.id]?.ledEnd;

          // If another product was sitting on slotCoord, move it cleanly
          if (prevOccupant && prevOccupant.id !== selectedProduct.id) {
            const targetFallbackCoord =
              selectedOldCoord &&
              selectedOldCoord !== "__UNASSIGNED__" &&
              selectedOldCoord !== slotCoord
                ? selectedOldCoord
                : "__UNASSIGNED__";

            next[prevOccupant.id] = {
              ...(next[prevOccupant.id] || { productId: prevOccupant.id }),
              productId: prevOccupant.id,
              customCoordinate: targetFallbackCoord,
              ledStart:
                targetFallbackCoord === "__UNASSIGNED__"
                  ? undefined
                  : selectedOldLedStart,
              ledEnd:
                targetFallbackCoord === "__UNASSIGNED__"
                  ? undefined
                  : selectedOldLedEnd,
            };
          }

          next[selectedProduct.id] = {
            ...(next[selectedProduct.id] || { productId: selectedProduct.id }),
            productId: selectedProduct.id,
            customCoordinate: slotCoord,
            notes,
            customPhotoUrl,
            ledStart,
            ledEnd,
          };
        }

        saveOverrides(next);
        if (
          !advanceToNext &&
          wledConfig.enabled &&
          activeOrder &&
          activeOrder.status !== "packed"
        ) {
          lightActiveOrder(activeOrder).catch(() => {});
        }
        return next;
      });

      if (selectedProduct && customPhotoUrl && onUpdateProductImage) {
        onUpdateProductImage(selectedProduct.id, customPhotoUrl);
      }

      if (advanceToNext) {
        const nextCoord = getNextSlotCoord(slotCoord);
        if (nextCoord) {
          setEditingSlot({
            coord: nextCoord,
            suggestedLedStart: ledEnd != null ? ledEnd + 1 : undefined,
          });
          return;
        }
      }
      setEditingSlot(null);
    },
    [
      coordToProduct,
      getNextSlotCoord,
      onUpdateProductImage,
      wledConfig.enabled,
      activeOrder,
    ],
  );

  const renderTier = (tier: TierDef) => {
    if (tier.isFloor) {
      return (
        <div
          key={tier.id}
          className={`rounded-2xl border p-3 ${tier.headerBg} flex items-center gap-3`}
        >
          <Layers className="w-5 h-5 text-slate-500" />
          <div>
            <div className="font-bold text-sm text-slate-800">
              {tier.label}
            </div>
            <div className="text-xs text-slate-500">{tier.sublabel}</div>
          </div>
          <span className="ml-auto text-[11px] bg-white border border-slate-200 text-slate-600 px-2.5 py-0.5 rounded-full font-mono font-medium">
            Non picking diretto
          </span>
        </div>
      );
    }

    const isExpanded = expandedTiers.has(tier.id);
    const slots = Array.from({ length: tier.count }, (_, i) => i + 1);
    const cols = tier.isNorsan
      ? tier.id === "NA"
        ? 4
        : 3
      : tier.id === "C"
        ? 5
        : 6;
    const activeCount = slots.filter((i) => {
      const p = coordToProduct.get(buildSlotCoordinate(tier, i));
      return p && activeItemsMap.has(p.id);
    }).length;

    return (
      <div
        key={tier.id}
        className={`rounded-2xl border overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${tier.headerBg}`}
      >
        <button
          type="button"
          onClick={() => toggleTier(tier.id)}
          className="w-full flex items-center gap-3 px-4 py-3 hover:bg-black/[0.03] transition text-left cursor-pointer"
        >
          <div
            className={`w-3 h-3 rounded-full ring-2 ${tier.color} bg-white shrink-0`}
          />
          <div className="flex-1 min-w-0">
            <div className="font-bold text-sm text-slate-900">
              {tier.label}
            </div>
            <div className="text-[11px] text-slate-600">{tier.sublabel}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {activeCount > 0 && (
              <span className="text-[10px] bg-amber-500 text-slate-950 font-bold px-2 py-0.5 rounded-full tabular-nums">
                {activeCount} ORDINE
              </span>
            )}
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              {tier.count} slot
            </span>
            {isExpanded ? (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-500" />
            )}
          </div>
        </button>

        {isExpanded && (
          <div className="bg-white/90 p-3 border-t border-slate-200/70">
            <div
              className="grid gap-2"
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
              {slots.map((i) => {
                const coord = buildSlotCoordinate(tier, i);
                const product = coordToProduct.get(coord);
                const info = product
                  ? activeItemsMap.get(product.id)
                  : undefined;
                return (
                  <RackSlotCell
                    key={coord}
                    coord={coord}
                    tier={tier}
                    product={product}
                    override={product ? overrides[product.id] : undefined}
                    isNeeded={!!info && !info.completed}
                    isCompleted={!!info?.completed}
                    isTeamLead={isTeamLead}
                    onSimulateScan={onSimulateScan}
                    onEdit={(c) => setEditingSlot({ coord: c })}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const norsanTiers = TIERS.filter((t) => t.isNorsan);
  const zreenTiers = TIERS.filter((t) => !t.isNorsan);

  return (
    <>
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-start justify-center p-3 overflow-y-auto">
        <div className="bg-white border border-slate-200/90 rounded-2xl w-full max-w-7xl shadow-xl overflow-hidden my-2 select-none">
          {/* Header */}
          <div className="sticky top-0 z-10 px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-50 border border-amber-200 rounded-xl text-amber-700 flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                  <span>Mappa Scaffalature 5-Tier · Hub Bolzano</span>
                  {isTeamLead && (
                    <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-full font-semibold inline-flex items-center gap-1">
                      <Pencil className="w-2.5 h-2.5" />
                      <span>MODALITÀ LEAD</span>
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                  <span className="inline-flex items-center gap-1">
                    NORSAN{" "}
                    {isStation1 ? (
                      <>
                        <ArrowLeft className="w-3 h-3 text-norsan-700" />
                        <span>Sinistra</span>
                      </>
                    ) : (
                      <>
                        <ArrowRight className="w-3 h-3 text-norsan-700" />
                        <span>Destra</span>
                      </>
                    )}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    ZREEN{" "}
                    {isStation1 ? (
                      <>
                        <ArrowRight className="w-3 h-3 text-emerald-700" />
                        <span>Destra</span>
                      </>
                    ) : (
                      <>
                        <ArrowLeft className="w-3 h-3 text-emerald-700" />
                        <span>Sinistra</span>
                      </>
                    )}
                  </span>
                  <span>·</span>
                  <span className="tabular-nums">
                    {NORSAN_PRODUCTS.length} prodotti catalogati
                  </span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {isTeamLead && (
                <div className="hidden sm:flex text-[11px] bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-1 rounded-xl font-semibold items-center gap-1.5">
                  <Pencil className="w-3 h-3" />
                  <span>Clicca icona modifica sullo slot</span>
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Station bar */}
          <div className="px-4 py-2 bg-slate-50 border-b border-slate-200/80">
            <div className="flex items-center justify-center gap-4 text-xs font-semibold text-slate-600 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 ${
                  isStation1 ? "text-norsan-700 font-bold" : "text-slate-500"
                }`}
              >
                {isStation1 ? (
                  <ArrowLeft className="w-3.5 h-3.5" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5" />
                )}
                <span>NORSAN (Scaffale laterale)</span>
              </span>
              <span className="px-3 py-1 bg-slate-900 text-white rounded-xl flex items-center gap-2 text-[11px] font-semibold">
                <ArrowLeftRight className="w-3.5 h-3.5 text-cyan-400" />
                <span>TAVOLO IMBALLAGGIO · PC + SCANNER</span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 ${
                  !isStation1 ? "text-emerald-700 font-bold" : "text-slate-500"
                }`}
              >
                <span>ZREEN (Scaffale condiviso)</span>
                {isStation1 ? (
                  <ArrowRight className="w-3.5 h-3.5" />
                ) : (
                  <ArrowLeft className="w-3.5 h-3.5" />
                )}
              </span>
            </div>
          </div>

          {/* WLED Pick-to-Light Control Strip */}
          {(isTeamLead || wledConfig.enabled) && (
            <div className="px-4 py-2.5 bg-white border-b border-slate-200/80 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    updateWledField({ enabled: !wledConfig.enabled })
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold border transition cursor-pointer ${
                    wledConfig.enabled
                      ? "bg-emerald-600 text-white border-emerald-700 shadow-xs"
                      : "bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200"
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>
                    {wledConfig.enabled ? "WLED Attivo" : "WLED Disattivato"}
                  </span>
                </button>

                {isTeamLead && (
                  <>
                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
                      <span className="text-[10px] font-semibold text-slate-500 uppercase">
                        IP
                      </span>
                      <input
                        type="text"
                        value={wledConfig.ip}
                        onChange={(e) =>
                          updateWledField({ ip: e.target.value })
                        }
                        className="w-28 bg-transparent font-mono text-xs font-bold text-slate-900 outline-none"
                        placeholder="192.168.1.190"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
                      <span className="text-[10px] font-semibold text-slate-500 uppercase">
                        LED Tot
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={2000}
                        value={wledConfig.ledCount}
                        onChange={(e) =>
                          updateWledField({
                            ledCount: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-14 bg-transparent font-mono text-xs font-bold text-slate-900 outline-none tabular-nums"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
                      <span className="text-[10px] font-semibold text-slate-500 uppercase">
                        Lum
                      </span>
                      <input
                        type="number"
                        min={10}
                        max={255}
                        value={wledConfig.brightness}
                        onChange={(e) =>
                          updateWledField({
                            brightness: Math.max(
                              10,
                              Math.min(255, Number(e.target.value) || 140),
                            ),
                          })
                        }
                        className="w-12 bg-transparent font-mono text-xs font-bold text-slate-900 outline-none tabular-nums"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={isTestingWled}
                      onClick={handleTestWled}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-norsan-700 hover:bg-norsan-800 disabled:opacity-50 text-white font-semibold text-xs transition cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Testa Connessione</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleTurnOffAllWled}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-semibold text-xs transition cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>Spegni Tutto</span>
                    </button>

                    <div className="flex items-center gap-1.5 ml-auto">
                      <button
                        type="button"
                        onClick={handleExportWled}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-[11px] transition cursor-pointer"
                        title="Esporta configurazione LED in JSON"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Esporta</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => importWledRef.current?.click()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-[11px] transition cursor-pointer"
                        title="Importa configurazione LED da JSON"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Importa</span>
                      </button>
                      <input
                        ref={importWledRef}
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={handleImportWled}
                      />
                    </div>
                  </>
                )}
              </div>

              {wledBanner && (
                <div
                  className={`text-[11px] px-3 py-1.5 rounded-xl border ${
                    wledBanner.ok
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-amber-50 border-amber-200 text-amber-900"
                  }`}
                >
                  {wledBanner.text}
                </div>
              )}

              {isTeamLead && (
                <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-slate-100 text-[11px]">
                  <span className="font-bold text-slate-600 uppercase tracking-wider inline-flex items-center gap-1">
                    <Wand2 className="w-3.5 h-3.5 text-norsan-700" />
                    <span>Auto-Mappa Ripiano</span>
                  </span>
                  <select
                    value={autoTierId}
                    onChange={(e) =>
                      setAutoTierId(
                        e.target.value as "NA" | "A" | "B" | "C" | "D",
                      )
                    }
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-semibold text-slate-800 cursor-pointer"
                  >
                    <option value="NA">Scaffale NORSAN (N-A · 11 slot)</option>
                    <option value="A">ZREEN Tier A (Alto · 24 slot)</option>
                    <option value="B">ZREEN Tier B (Medio-Alto · 24 slot)</option>
                    <option value="C">ZREEN Tier C (Medio · 15 slot)</option>
                    <option value="D">ZREEN Tier D (Basso · 38 slot)</option>
                  </select>
                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-0.5">
                    <span className="text-[10px] font-semibold text-slate-500">
                      Da LED
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={1999}
                      value={autoStartLed}
                      onChange={(e) =>
                        setAutoStartLed(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-12 bg-transparent font-mono font-bold text-slate-900 outline-none tabular-nums"
                    />
                  </div>
                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-0.5">
                    <span className="text-[10px] font-semibold text-slate-500">
                      A LED
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={1999}
                      value={autoEndLed}
                      onChange={(e) =>
                        setAutoEndLed(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-12 bg-transparent font-mono font-bold text-slate-900 outline-none tabular-nums"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-semibold cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoSerpentine}
                      onChange={(e) => setAutoSerpentine(e.target.checked)}
                      className="rounded border-slate-300 text-norsan-700 cursor-pointer"
                    />
                    <span>Serpentina ←</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoMapTier}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition cursor-pointer"
                  >
                    <span>Applica al Ripiano</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Body */}
          <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 bg-[#f4f6f9] overflow-y-auto max-h-[74vh]">
            {/* NORSAN */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 pb-1">
                <div className="w-2.5 h-2.5 rounded-full bg-norsan-600" />
                <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                  Scaffale NORSAN · {isStation1 ? "Sinistra" : "Destra"}
                </h3>
              </div>
              {norsanTiers.map(renderTier)}
              {/* Marketing Flyers zone */}
              <div className="rounded-2xl border border-dashed border-norsan-300 bg-norsan-50/50 p-3.5">
                <div className="flex items-center gap-1.5 mb-2">
                  <FileText className="w-3.5 h-3.5 text-norsan-700" />
                  <span className="font-bold text-[11px] text-norsan-900 uppercase tracking-wider">
                    Volantini & Marketing (Sul Tavolo · Nessun Prodotto)
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {MARKETING_FLYERS.map((flyer) => (
                    <div
                      key={flyer.id}
                      className="bg-white border border-slate-200 rounded-xl p-2.5 flex flex-col gap-1"
                    >
                      <span className="text-[11px] font-semibold text-slate-900 leading-tight">
                        {flyer.title}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {flyer.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSimulateScan(flyer.code)}
                        className="text-[10px] bg-slate-900 hover:bg-slate-800 text-white font-semibold px-2.5 py-1 rounded-lg transition self-end cursor-pointer mt-0.5"
                      >
                        Scan
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* ZREEN */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 pb-1">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                  Scaffale ZREEN 5-Tier · {isStation1 ? "Destra" : "Sinistra"}
                </h3>
                {isTeamLead && (
                  <span className="ml-auto text-[11px] text-amber-700 font-semibold inline-flex items-center gap-1">
                    <Pencil className="w-3 h-3" />
                    <span>modifica slot</span>
                  </span>
                )}
              </div>
              {zreenTiers.map(renderTier)}
            </div>
          </div>

          {/* Footer legend */}
          <div className="px-5 py-3 bg-white border-t border-slate-100 flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded border border-amber-400 bg-amber-50" />
              <span>Slot necessario per ordine attivo</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded border border-emerald-400 bg-emerald-50" />
              <span>Scansionato</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded border border-violet-300 bg-violet-50" />
              <span>Fast-pick buffer (tavolo)</span>
            </div>
            {isTeamLead && (
              <div className="flex items-center gap-1.5 ml-auto">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                <span className="font-semibold text-amber-700">
                  Modifiche salvate in localStorage del terminale
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {editingSlot && (
        <RackSlotEditPanel
          slotCoord={editingSlot.coord}
          currentProduct={coordToProduct.get(editingSlot.coord)}
          allProducts={NORSAN_PRODUCTS}
          allOverrides={overrides}
          override={(() => {
            const p = coordToProduct.get(editingSlot.coord);
            return p ? overrides[p.id] : undefined;
          })()}
          suggestedLedStart={editingSlot.suggestedLedStart}
          nextSlotCoord={getNextSlotCoord(editingSlot.coord)}
          onSave={handleSaveSlot}
          onClose={() => setEditingSlot(null)}
        />
      )}
    </>
  );
};
