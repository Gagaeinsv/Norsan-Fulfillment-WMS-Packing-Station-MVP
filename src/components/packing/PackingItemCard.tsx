/**
 * packing/PackingItemCard.tsx
 * Compact high-density warehouse picking card optimized for 6–9 items
 * visible simultaneously on standard bench monitors without scrolling.
 */

import React, { useState, useEffect } from "react";
import {
  MapPin,
  ShieldAlert,
  BellRing,
  ScanBarcode,
  Check,
  CalendarClock,
  RefreshCw,
  Lightbulb,
} from "lucide-react";
import { OrderItem } from "../../types/wms";
import { WMS_PHASE_CONFIG } from "../../config/wmsPhaseConfig";
import {
  getProductLotInfo,
  updateProductLotInfo,
  rotateToSecondaryLot,
} from "../../services/lotTraceabilityService";
import { loadOverrides } from "../rack/rackTypes";

interface PackingItemCardProps {
  item: OrderItem;
  index: number;
  stationConfigId: string;
  kanbanAlertItem: string | null;
  onSimulateScan: (ean: string, qty?: number) => void;
  onKanbanRefill: (productName: string, slotCode: string) => void;
  onUpdateItemLot?: (sku: string, lotNumber: string, expiryDate: string) => void;
}

export const PackingItemCard: React.FC<PackingItemCardProps> = ({
  item,
  index,
  stationConfigId,
  kanbanAlertItem,
  onSimulateScan,
  onKanbanRefill,
  onUpdateItemLot,
}) => {
  const shelfLot = getProductLotInfo(item.product);
  const currentLot = item.lotNumber || shelfLot.lotNumber;
  const currentExp = item.expiryDate || shelfLot.expiryDate;

  const [isEditingLot, setIsEditingLot] = useState(false);
  const [lotInput, setLotInput] = useState(currentLot);
  const [expInput, setExpInput] = useState(currentExp);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [item.product.imageUrl, item.product.id]);

  const override = loadOverrides()[item.product.id];
  const hasWledRange =
    override &&
    typeof override.ledStart === "number" &&
    typeof override.ledEnd === "number";

  const isCompleted = item.quantityScanned >= item.quantityRequired;
  const isStation1 = stationConfigId === "STATION_01";
  const isMultiQty = item.quantityRequired > 1;

  // Compact reachability hint
  let sideLabel = "";
  if (item.product.isFastBuffer) {
    sideLabel = "TAVOLO";
  } else if (item.product.brand === "NORSAN") {
    sideLabel = isStation1 ? "SX · NORSAN" : "DX · NORSAN";
  } else if (item.product.brand === "ZREEN") {
    sideLabel = isStation1 ? "DX · ZREEN" : "SX · ZREEN";
  } else if (item.product.brand === "FOTEN") {
    sideLabel = "FOTEN";
  }

  // Shelf badge color
  let badgeShelfClass = "bg-amber-50 text-amber-950 border-amber-300";
  if (item.product.brand === "ZREEN") {
    if (item.product.colorCategory === "sleep_calm")
      badgeShelfClass = "bg-blue-50 text-blue-900 border-blue-300";
    else if (item.product.colorCategory === "gut_detox")
      badgeShelfClass = "bg-emerald-50 text-emerald-900 border-emerald-300";
    else if (item.product.colorCategory === "amino_energy")
      badgeShelfClass = "bg-orange-50 text-orange-900 border-orange-300";
    else badgeShelfClass = "bg-slate-100 text-slate-900 border-slate-300";
  } else if (item.product.rackSide === "D") {
    badgeShelfClass = "bg-cyan-50 text-cyan-950 border-cyan-300";
  }

  const cardClass = isCompleted
    ? "bg-emerald-50/40 border-emerald-400 shadow-2xs"
    : isMultiQty
      ? "bg-amber-50/20 border-amber-300 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-amber-400"
      : "bg-white border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300";

  return (
    <div
      className={`rounded-xl p-2.5 flex flex-col justify-between gap-2 transition-all duration-150 border ${cardClass}`}
    >
      {/* Top Row: Shelf Coordinate + WLED Range + Big Quantity Pill */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <div
            className={`px-2 py-0.5 rounded-lg border font-mono font-bold text-sm flex items-center gap-1 shrink-0 ${badgeShelfClass} ${
              hasWledRange && !isCompleted
                ? "ring-2 ring-emerald-500/25 border-emerald-400"
                : ""
            }`}
          >
            <MapPin className="w-3.5 h-3.5 opacity-70 shrink-0" />
            <span className="tabular-nums">
              {item.product.isFastBuffer
                ? "TAVOLO"
                : override?.customCoordinate ||
                  item.product.shelfCoordinate ||
                  item.product.shelfLocation}
            </span>
          </div>

          {hasWledRange ? (
            <span className="inline-flex items-center gap-0.5 bg-emerald-600 text-white text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md shrink-0 tabular-nums">
              <Lightbulb className="w-2.5 h-2.5" />
              <span>
                {override.ledStart}–{override.ledEnd}
              </span>
            </span>
          ) : (
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 truncate">
              {sideLabel || `#${index + 1}`}
            </span>
          )}
        </div>

        {/* High-visibility Quantity Badge */}
        <div className="flex items-center gap-1 shrink-0">
          <span
            className={`font-mono font-extrabold text-base px-2.5 py-0.5 rounded-lg border tabular-nums ${
              isMultiQty
                ? "bg-amber-400 text-slate-950 border-amber-500 shadow-2xs"
                : isCompleted
                  ? "bg-emerald-600 text-white border-emerald-700"
                  : "bg-slate-900 text-white border-slate-900"
            }`}
            title={`Quantità richiesta: ${item.quantityRequired} pz`}
          >
            ×{item.quantityRequired}
          </span>
        </div>
      </div>

      {/* Middle Row: Optional Photo (hidden cleanly on error) + Product Info */}
      <div className="flex items-center gap-2.5 min-w-0">
        {item.product.imageUrl && !imgError && (
          <div className="relative shrink-0">
            <img
              src={item.product.imageUrl}
              alt=""
              onError={() => setImgError(true)}
              className="w-11 h-11 object-contain rounded-lg border border-slate-100 bg-slate-50 p-0.5"
            />
            {item.product.fragile && (
              <div
                className="absolute -top-1 -right-1 w-4 h-4 bg-amber-400 text-slate-950 rounded-full flex items-center justify-center border border-white"
                title="Flacone in Vetro - Proteggere con pluriball"
              >
                <ShieldAlert className="w-2.5 h-2.5" />
              </div>
            )}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-bold text-slate-900 leading-snug line-clamp-2">
            {item.product.name}
          </h3>
          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mt-0.5 truncate">
            <span className="font-mono font-semibold text-slate-700">
              {item.product.sku}
            </span>
            <span>·</span>
            <span className="truncate">{item.product.volume}</span>
          </div>
        </div>
      </div>

      {/* Optional FEFO Lot Strip (only when explicitly enabled in Phase 2+) */}
      {WMS_PHASE_CONFIG.ENABLE_FEFO_LOT_TRACKING && (
        <div>
          {!isEditingLot ? (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setLotInput(currentLot);
                  setExpInput(currentExp);
                  setIsEditingLot(true);
                }}
                className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
              >
                <CalendarClock className="w-2.5 h-2.5 shrink-0" />
                <span>
                  Lotto: <b>{currentLot}</b> ({currentExp})
                </span>
              </button>
              {shelfLot.secondaryLot && (
                <button
                  type="button"
                  onClick={() => {
                    const next = rotateToSecondaryLot(item.product);
                    setLotInput(next.lotNumber);
                    setExpInput(next.expiryDate);
                    onUpdateItemLot?.(item.product.sku, next.lotNumber, next.expiryDate);
                  }}
                  className="text-[10px] font-semibold bg-blue-50 text-blue-800 border border-blue-200 px-1.5 py-0.5 rounded flex items-center gap-0.5 cursor-pointer"
                >
                  <RefreshCw className="w-2.5 h-2.5" />
                  <span>→ {shelfLot.secondaryLot.lotNumber}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="p-1 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center gap-1">
              <input
                type="text"
                value={lotInput}
                onChange={(e) => setLotInput(e.target.value.toUpperCase())}
                className="w-16 px-1 py-0.5 text-[10px] font-mono bg-white border border-slate-300 rounded"
              />
              <input
                type="text"
                value={expInput}
                onChange={(e) => setExpInput(e.target.value)}
                className="w-14 px-1 py-0.5 text-[10px] font-mono bg-white border border-slate-300 rounded"
              />
              <button
                type="button"
                onClick={() => {
                  if (lotInput.trim() && expInput.trim()) {
                    updateProductLotInfo(item.product.sku, lotInput.trim(), expInput.trim());
                    onUpdateItemLot?.(
                      item.product.sku,
                      lotInput.trim().toUpperCase(),
                      expInput.trim(),
                    );
                  }
                  setIsEditingLot(false);
                }}
                className="px-1.5 py-0.5 bg-emerald-600 text-white text-[10px] font-bold rounded cursor-pointer"
              >
                OK
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom Compact Action Strip */}
      <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 min-w-0">
          {item.product.fragile && (
            <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 shrink-0">
              Vetro
            </span>
          )}
          <button
            type="button"
            onClick={() =>
              onKanbanRefill(item.product.name, item.product.shelfLocation)
            }
            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border transition flex items-center gap-1 cursor-pointer truncate ${
              kanbanAlertItem === item.product.shelfLocation
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-slate-50 hover:bg-amber-50 text-slate-600 hover:text-amber-800 border-slate-200"
            }`}
          >
            <BellRing className="w-2.5 h-2.5 shrink-0" />
            <span>
              {kanbanAlertItem === item.product.shelfLocation
                ? "Inviato"
                : "Scorta"}
            </span>
          </button>
        </div>

        {isCompleted ? (
          <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md inline-flex items-center gap-1 shrink-0">
            <Check className="w-3 h-3" />
            <span>Pronto</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onSimulateScan(item.product.ean)}
            className="text-[10px] bg-slate-900 hover:bg-slate-800 text-white font-semibold px-2 py-0.5 rounded-md transition inline-flex items-center gap-1 cursor-pointer shrink-0"
            title="Conferma prelievo articolo"
          >
            <ScanBarcode className="w-3 h-3 text-slate-300" />
            <span>+1</span>
          </button>
        )}
      </div>
    </div>
  );
};
