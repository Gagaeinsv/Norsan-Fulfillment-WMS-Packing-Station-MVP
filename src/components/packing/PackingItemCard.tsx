/**
 * packing/PackingItemCard.tsx
 * High-contrast, distance-readable horizontal picking tile for warehouse benches.
 * Optimized for standing readability (1.5–2 m away) on standard 1080p/768p monitors.
 */

import React, { useState, useEffect } from "react";
import {
  BellRing,
  ScanBarcode,
  Check,
  CalendarClock,
  RefreshCw,
  Lightbulb,
  Package,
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
  index: _index,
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

  const override = loadOverrides()[item.product.id];
  const hasWledRange =
    override &&
    typeof override.ledStart === "number" &&
    typeof override.ledEnd === "number";

  const photoSrc = (() => {
    if (override?.customPhotoUrl) return override.customPhotoUrl;
    try {
      const customImgs = JSON.parse(
        localStorage.getItem("wms_custom_product_images") || "{}",
      );
      if (customImgs[item.product.id]) return customImgs[item.product.id];
    } catch {
      // ignore
    }
    return item.product.imageUrl;
  })();

  useEffect(() => {
    setImgError(false);
  }, [photoSrc]);

  const isCompleted = item.quantityScanned >= item.quantityRequired;
  const isStation1 = stationConfigId === "STATION_01";
  const isMultiQty = item.quantityRequired > 1;

  const shelfCode = item.product.isFastBuffer
    ? "TAVOLO"
    : override?.customCoordinate ||
      item.product.shelfCoordinate ||
      item.product.shelfLocation;

  let sideLabel = "";
  if (item.product.brand === "NORSAN") {
    sideLabel = isStation1 ? "SX" : "DX";
  } else if (item.product.brand === "ZREEN") {
    sideLabel = isStation1 ? "DX" : "SX";
  }

  // High-contrast shelf badge color
  let shelfBadgeClass = "bg-norsan-700 text-white border-norsan-800";
  if (isCompleted) {
    shelfBadgeClass = "bg-emerald-600 text-white border-emerald-700";
  } else if (item.product.brand === "ZREEN") {
    shelfBadgeClass = hasWledRange
      ? "bg-emerald-700 text-white border-emerald-800"
      : "bg-slate-800 text-white border-slate-900";
  } else if (item.product.isFastBuffer) {
    shelfBadgeClass = "bg-violet-700 text-white border-violet-800";
  }

  const cardClass = isCompleted
    ? "bg-emerald-50/50 border-emerald-400"
    : isMultiQty
      ? "bg-amber-50/35 border-amber-400 shadow-xs"
      : "bg-white border-slate-200 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

  return (
    <div
      className={`rounded-xl px-3 py-2.5 flex items-center gap-3 transition-all duration-150 border ${cardClass}`}
    >
      {/* Left Anchor: Giant Shelf Coordinate */}
      <div
        className={`min-w-[84px] py-2 px-2.5 rounded-xl border-2 text-center font-mono font-black text-2xl leading-none tracking-tight tabular-nums shrink-0 ${shelfBadgeClass}`}
        title={sideLabel ? `Zona ${sideLabel} · ${shelfCode}` : shelfCode}
      >
        {shelfCode}
      </div>

      {/* Product Photo Slot (52x52, clean fallback placeholder on broken/missing photo) */}
      {photoSrc && !imgError ? (
        <img
          src={photoSrc}
          alt=""
          onError={() => setImgError(true)}
          className="w-[52px] h-[52px] object-contain rounded-xl border border-slate-200 bg-white p-0.5 shrink-0"
        />
      ) : (
        <div
          className="w-[52px] h-[52px] rounded-xl border border-dashed border-slate-200 bg-slate-50/80 flex items-center justify-center shrink-0"
          title="Foto prodotto (caricabile da Mappa Scaffalature)"
        >
          <Package className="w-5 h-5 text-slate-300" />
        </div>
      )}

      {/* Center: Large Distance-Readable Product Name + Essential Chips */}
      <div className="min-w-0 flex-1">
        <h3 className="text-lg font-extrabold text-slate-950 leading-tight line-clamp-2">
          {item.product.name}
        </h3>

        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
          {hasWledRange && (
            <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-mono font-bold px-2 py-0.5 rounded-md tabular-nums">
              <Lightbulb className="w-3 h-3 text-emerald-600 shrink-0" />
              <span>
                LED {override.ledStart}–{override.ledEnd}
              </span>
            </span>
          )}

          {item.product.fragile && (
            <span className="text-[11px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded-md">
              VETRO
            </span>
          )}

          <button
            type="button"
            onClick={() =>
              onKanbanRefill(item.product.name, item.product.shelfLocation)
            }
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border transition inline-flex items-center gap-1 cursor-pointer ${
              kanbanAlertItem === item.product.shelfLocation
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-slate-50 hover:bg-amber-50 text-slate-600 hover:text-amber-800 border-slate-200"
            }`}
          >
            <BellRing className="w-3 h-3 shrink-0" />
            <span>
              {kanbanAlertItem === item.product.shelfLocation
                ? "Inviato"
                : "Scorta"}
            </span>
          </button>

          {isCompleted ? (
            <span className="text-[11px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
              <Check className="w-3 h-3" />
              <span>OK</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onSimulateScan(item.product.ean)}
              className="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-semibold px-2 py-0.5 rounded-md transition inline-flex items-center gap-1 cursor-pointer"
              title="Conferma prelievo (+1)"
            >
              <ScanBarcode className="w-3 h-3 text-slate-500" />
              <span>+1</span>
            </button>
          )}
        </div>

        {/* Optional FEFO Lot Strip (Frozen in Phase 1) */}
        {WMS_PHASE_CONFIG.ENABLE_FEFO_LOT_TRACKING && (
          <div className="mt-1.5">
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
                      onUpdateItemLot?.(
                        item.product.sku,
                        next.lotNumber,
                        next.expiryDate,
                      );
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
                      updateProductLotInfo(
                        item.product.sku,
                        lotInput.trim(),
                        expInput.trim(),
                      );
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
      </div>

      {/* Right Anchor: Giant Quantity Block */}
      <div
        className={`min-w-[60px] py-2 px-2.5 rounded-xl border-2 text-center font-mono font-black text-2xl leading-none tabular-nums shrink-0 ${
          isMultiQty
            ? "bg-amber-400 text-slate-950 border-amber-500 shadow-xs"
            : isCompleted
              ? "bg-emerald-600 text-white border-emerald-700"
              : "bg-slate-900 text-white border-slate-900"
        }`}
        title={`Quantità richiesta: ${item.quantityRequired} pz`}
      >
        ×{item.quantityRequired}
      </div>
    </div>
  );
};
