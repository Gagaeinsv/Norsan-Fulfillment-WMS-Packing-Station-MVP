/**
 * packing/PackingBanners.tsx
 * Contextual exception banners for the active packing order:
 *   - Amazon Marketplace Neutral Box Banner
 *   - Special Notes (WhatsApp/Telefono)
 *   - Physical Document required (B2B/Print-on-Demand)
 *   - SellyErp Loyalty badge (repeat customer)
 */

import React from "react";
import {
  AlertOctagon,
  Check,
  Package,
  FileText,
  Star,
} from "lucide-react";
import { Order } from "../../types/wms";

interface PackingBannersProps {
  order: Order;
  requiresGift?: boolean;
  onToggleGift?: () => void;
  onTogglePhysicalDocument?: () => void;
  dhlPrintTiming?: "on_scan" | "on_finish";
}

export const PackingBanners: React.FC<PackingBannersProps> = ({
  order,
  onTogglePhysicalDocument,
}) => (
  <>
    {/* Amazon Marketplace — Obbligo Scatola Neutra Senza Logo & Esclusiva NORSAN */}
    {(order.source === "Amazon Marketplace" ||
      order.boxBranding === "neutral_unbranded" ||
      order.boxRecommendation?.startsWith("BOX-AMZ")) && (
      <div className="bg-amber-50 text-slate-900 px-3 py-1.5 rounded-xl border border-amber-300 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
            <Package className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0 flex items-center gap-2 flex-wrap text-xs">
            <span className="font-bold">AMAZON · SCATOLA NEUTRA OBBLIGATORIA</span>
            <span className="text-[10px] px-1.5 py-0.2 bg-slate-900 text-amber-300 rounded font-mono font-semibold">
              NO LOGO
            </span>
            <span className="text-[11px] text-slate-700 truncate">
              Cartone marrone neutro (BOX-AMZ), solo prodotti NORSAN, zero volantini.
            </span>
          </div>
        </div>
        <span className="hidden sm:inline-block text-[10px] uppercase font-mono font-bold bg-white px-2 py-0.5 rounded-md border border-amber-300 text-slate-800 shrink-0">
          {order.boxRecommendation || "BOX-AMZ-M"}
        </span>
      </div>
    )}

    {/* Special Notes — WhatsApp / Telefono */}
    {order.source === "WhatsApp / Telefono" && order.specialNotes && (
      <div className="bg-amber-50 border border-amber-200 border-l-4 border-l-amber-500 text-amber-950 px-3 py-1.5 rounded-xl flex items-center gap-2 shrink-0 text-xs">
        <AlertOctagon className="w-4 h-4 text-amber-600 shrink-0" />
        <span className="font-bold uppercase tracking-wide shrink-0">
          Nota Ordine:
        </span>
        <span className="font-medium text-amber-900 truncate">
          {order.specialNotes}
        </span>
      </div>
    )}

    {/* Physical Document — B2B / Print-on-Demand */}
    {order.requiresPhysicalDocument && (
      <div
        className={`px-3 py-1.5 rounded-xl border flex items-center justify-between gap-3 shrink-0 ${
          order.physicalDocumentConfirmed
            ? "bg-emerald-50/70 border-emerald-200"
            : "bg-rose-50 border-rose-300"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 text-xs">
          <FileText
            className={`w-4 h-4 shrink-0 ${
              order.physicalDocumentConfirmed ? "text-emerald-700" : "text-rose-700"
            }`}
          />
          <span
            className={`font-bold truncate ${
              order.physicalDocumentConfirmed ? "text-emerald-800" : "text-rose-900"
            }`}
          >
            OBBLIGATORIO: Stampare e inserire Fattura / DDT cartaceo (B2B)
          </span>
        </div>
        <button
          type="button"
          onClick={onTogglePhysicalDocument}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition active:scale-95 cursor-pointer shrink-0 ${
            order.physicalDocumentConfirmed
              ? "bg-emerald-600 text-white"
              : "bg-white border border-slate-300 text-slate-700 hover:border-slate-400"
          }`}
        >
          <div
            className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
              order.physicalDocumentConfirmed
                ? "border-emerald-400 bg-emerald-500"
                : "border-slate-300 bg-white"
            }`}
          >
            {order.physicalDocumentConfirmed && (
              <Check className="w-2.5 h-2.5 text-white" />
            )}
          </div>
          <span>Documento inserito</span>
        </button>
      </div>
    )}

    {/* SellyErp Loyalty Badge */}
    {(order.source === "SellyErp INT" || order.source === "SellyErp ORDVE") &&
      order.customerOrderCount > 1 && (
        <div className="bg-amber-50/80 border border-amber-200 border-l-4 border-l-amber-400 text-amber-950 px-3 py-1.5 rounded-xl flex items-center gap-2 shrink-0 text-xs">
          <Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="font-bold">
            Cliente Fedele — {order.customerOrderCount}° ordine
          </span>
          <span className="text-slate-600 truncate">
            Progressivo: {order.sellyErpOrderId || order.orderNumber}
            {order.customerOrderCount >= 4 && " · Valutare sample bonus"}
          </span>
        </div>
      )}
  </>
);
