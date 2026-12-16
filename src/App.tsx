import { useState } from "react";
import { PanelLeftOpen, FileSpreadsheet } from "lucide-react";
import { OperatorAuthModal } from "./components/auth/OperatorAuthModal";
import { TerminalLockScreen } from "./components/auth/TerminalLockScreen";
import { BarcodeSimulator } from "./components/dev/BarcodeSimulator";
import { Header } from "./components/layout/Header";
import { OrderQueue } from "./components/queue/OrderQueue";
import { ActivePackingView } from "./components/packing/ActivePackingView";
import { StationRackGuide } from "./components/rack/StationRackGuide";
import { SupervisorPinModal } from "./components/auth/SupervisorPinModal";
import { SupervisorDashboard } from "./components/supervisor/SupervisorDashboard";
import { IssueReportModal } from "./components/dev/IssueReportModal";
import { ShippingLabelModal } from "./components/shipping/ShippingLabelModal";
import { SellyCsvModal } from "./components/shared/SellyCsvModal";
import { BarcodeBindModal } from "./components/shared/BarcodeBindModal";
import { useWarehouseState } from "./hooks/useWarehouseState";

export function App() {
  const [isQueueCollapsed, setIsQueueCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("wms_queue_collapsed") === "true";
    } catch {
      return false;
    }
  });

  const toggleQueueCollapsed = () => {
    setIsQueueCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("wms_queue_collapsed", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const state = useWarehouseState();
  const {
    activeView,
    operators,
    currentOperator,
    setCurrentOperator,
    stations,
    stationConfigId,
    setStationConfigId,
    orders,
    activeOrderId,
    lastScan,
    isMuted,
    setIsMuted,
    productsList,
    slotsList,
    issues,
    kpis,
    isRackGuideOpen,
    setIsRackGuideOpen,
    isSimulatorOpen,
    setIsSimulatorOpen,
    isLabelModalOpen,
    setIsLabelModalOpen,
    isIssueModalOpen,
    setIsIssueModalOpen,
    isOperatorAuthOpen,
    setIsOperatorAuthOpen,
    isTerminalLocked,
    isSupervisorPinModalOpen,
    setIsSupervisorPinModalOpen,
    isSellyModalOpen,
    setIsSellyModalOpen,
    isBindModalOpen,
    setIsBindModalOpen,
    unboundBarcode,
    setUnboundBarcode,

    handleAssignSlot,
    handleAddSlot,
    handleDeleteSlot,
    handleAddOperator,
    handleUpdateOperator,
    handleDeleteOperator,
    handleSubmitIssue,
    handleResolveIssue,
    handleToggleFlyer,
    handleToggleGift,
    handleTogglePhysicalDocument,
    handleConfirmAllItems,
    handleUpdateItemLot,
    handleSimulateIncomingWebOrder,
    handleCompleteAndNext,
    handleResetData,
    handleClearOrders,
    handleChangeBoxType,
    handleUpdatePackageCount,
    handleSwitchToStation,
    handleToggleView,
    handleSupervisorPinSuccess,
    handleLockTerminal,
    handleLoginFromLockScreen,
    handleQuickSwitchOrder,
    handleForceAddProductToActiveOrder,
    handleBindBarcode,
    handleImportSellyOrders,
    handleUpdateProductImage,
    handleResetSlotsToDefault,
    handleUpdateOrderAddress,
    triggerManualScan,
    leadOperators,
    isTeamLead,
    activeOrder,
    dhlPrintTiming,
    toggleDhlPrintTiming,
    handleSelectOrder,
    handleForceUnlockOrder,
  } = state;

  // If terminal is locked, display Kiosk Login Screen
  if (isTerminalLocked) {
    return (
      <div className="min-h-screen bg-[#f4f6f9] text-slate-900 flex flex-col font-sans select-none">
        <TerminalLockScreen
          operators={operators}
          onLogin={handleLoginFromLockScreen}
        />
        <BarcodeSimulator
          orders={orders}
          activeOrder={activeOrder as any}
          operators={operators}
          isOpen={isSimulatorOpen}
          onClose={() => setIsSimulatorOpen(false)}
          onScan={triggerManualScan}
          onSimulateIncomingWebOrder={handleSimulateIncomingWebOrder}
        />
      </div>
    );
  }

  return (
    <div className="h-screen overflow-hidden bg-[#f4f6f9] text-slate-900 flex flex-col font-sans select-none">
      {/* Top Clean Industrial Header with Integrated Live Scanner Status */}
      <Header
        currentOperator={currentOperator}
        kpis={kpis}
        lastScan={lastScan}
        isMuted={isMuted}
        activeView={activeView}
        onToggleView={handleToggleView}
        onToggleMute={() => setIsMuted(!isMuted)}
        onOpenRackGuide={() => setIsRackGuideOpen(true)}
        onOpenSimulator={() => setIsSimulatorOpen(true)}
        onOpenOperatorAuth={() => setIsOperatorAuthOpen(true)}
        onLockTerminal={handleLockTerminal}
        onResetData={handleResetData}
        stationConfigId={stationConfigId}
        onChangeStationConfig={setStationConfigId}
        onOpenSellyModal={() => setIsSellyModalOpen(true)}
        onQuickSwitchOrder={handleQuickSwitchOrder}
        onForceAddProduct={handleForceAddProductToActiveOrder}
        onOpenBindModal={(code) => {
          setUnboundBarcode(code);
          setIsBindModalOpen(true);
        }}
      />

      {/* Main Content Area */}
      {activeView === "packing" ? (
        <main className="flex-1 p-3 flex flex-col lg:flex-row gap-2.5 max-w-[1920px] mx-auto w-full overflow-hidden min-h-0">
          {/* Left Side: Collapsible Order Queue */}
          {isQueueCollapsed ? (
            <div className="shrink-0 bg-white border border-slate-200/90 rounded-2xl p-2 flex lg:flex-col items-center justify-between lg:justify-start gap-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:w-12">
              <button
                type="button"
                onClick={toggleQueueCollapsed}
                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition cursor-pointer"
                title="Espandi Coda Ordini"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
              <div
                className="px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-800 tabular-nums"
                title={`Ordini in coda: ${orders.filter((o) => o.status !== "packed").length} da imballare / ${orders.length} totali`}
              >
                {orders.filter((o) => o.status !== "packed").length}
              </div>
              <button
                type="button"
                onClick={() => setIsSellyModalOpen(true)}
                className="p-2 rounded-xl bg-norsan-50 hover:bg-norsan-100 text-norsan-800 border border-norsan-200 transition cursor-pointer"
                title="Importa CSV Selly"
              >
                <FileSpreadsheet className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="w-full lg:w-[300px] xl:w-[340px] shrink-0 h-full min-h-0 flex flex-col">
              <OrderQueue
                orders={orders}
                activeOrderId={activeOrderId}
                onSelectOrder={handleSelectOrder}
                onOpenSellyModal={() => setIsSellyModalOpen(true)}
                onClearOrders={handleClearOrders}
                onToggleCollapse={toggleQueueCollapsed}
                currentOperatorId={currentOperator.id}
              />
            </div>
          )}

          {/* Right Side: Active Order Terminal Expanded */}
          <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 relative">
            <ActivePackingView
              order={activeOrder as any}
              onSimulateScan={triggerManualScan}
              onToggleFlyer={handleToggleFlyer}
              onOpenLabelModal={() => setIsLabelModalOpen(true)}
              onOpenIssueModal={() => setIsIssueModalOpen(true)}
              onChangeBoxType={handleChangeBoxType}
              onUpdatePackageCount={handleUpdatePackageCount}
              onCompleteOrder={handleCompleteAndNext}
              dhlPrintTiming={dhlPrintTiming}
              onToggleDhlPrintTiming={toggleDhlPrintTiming}
              stationConfigId={stationConfigId}
              onToggleGift={handleToggleGift}
              onTogglePhysicalDocument={handleTogglePhysicalDocument}
              onConfirmAllItems={handleConfirmAllItems}
              onUpdateItemLot={handleUpdateItemLot}
              lastScan={lastScan}
              onQuickSwitchOrder={handleQuickSwitchOrder}
              onForceAddProduct={handleForceAddProductToActiveOrder}
              onOpenBindModal={(code) => {
                setUnboundBarcode(code);
                setIsBindModalOpen(true);
              }}
              currentOperatorId={currentOperator.id}
            />
          </div>
        </main>
      ) : (
        <main className="flex-1 p-3 max-w-[1920px] mx-auto w-full overflow-hidden min-h-0">
          <SupervisorDashboard
            stations={stations}
            operators={operators}
            orders={orders}
            issues={issues}
            products={productsList}
            slots={slotsList}
            onAssignSlot={handleAssignSlot}
            onAddSlot={handleAddSlot}
            onDeleteSlot={handleDeleteSlot}
            onResolveIssue={handleResolveIssue}
            onSimulateIncomingWebOrder={handleSimulateIncomingWebOrder}
            onSwitchToStation={handleSwitchToStation}
            onAddOperator={handleAddOperator}
            onUpdateOperator={handleUpdateOperator}
            onDeleteOperator={handleDeleteOperator}
            onSimulateScan={triggerManualScan}
            stationConfigId={stationConfigId}
            onUpdateProductImage={handleUpdateProductImage}
            onResetSlotsToDefault={handleResetSlotsToDefault}
            onUpdateOrderAddress={handleUpdateOrderAddress}
            onForceUnlockOrder={handleForceUnlockOrder}
          />
        </main>
      )}

      {/* Rack 5-tier Map Modal (Hub Bolzano) */}
      {isRackGuideOpen && (
        <StationRackGuide
          activeOrder={activeOrder as any}
          stationConfigId={stationConfigId}
          isTeamLead={isTeamLead}
          onClose={() => setIsRackGuideOpen(false)}
          onSimulateScan={triggerManualScan}
          onUpdateProductImage={handleUpdateProductImage}
        />
      )}

      {/* Barcode Gun Simulator Drawer */}
      <BarcodeSimulator
        orders={orders}
        activeOrder={activeOrder as any}
        operators={operators}
        isOpen={isSimulatorOpen}
        onClose={() => setIsSimulatorOpen(false)}
        onScan={triggerManualScan}
        onSimulateIncomingWebOrder={handleSimulateIncomingWebOrder}
      />

      {/* Operator Authentication & Badge Modal */}
      <OperatorAuthModal
        operators={operators}
        currentOperator={currentOperator}
        isOpen={isOperatorAuthOpen}
        onClose={() => setIsOperatorAuthOpen(false)}
        onSelectOperator={(op) => {
          const isTargetLead = op.role === "team_lead" || op.role === "supervisor";
          const isCurrentLead =
            currentOperator.role === "team_lead" ||
            currentOperator.role === "supervisor";
          if (isTargetLead && !isCurrentLead) {
            setIsOperatorAuthOpen(false);
            setIsSupervisorPinModalOpen(true);
            return;
          }
          setCurrentOperator(op);
          if (!isTargetLead && activeView === "supervisor") {
            handleSwitchToStation(op.stationId);
          }
        }}
      />

      {/* DHL Shipping Label & Completion Modal */}
      {isLabelModalOpen && (
        <ShippingLabelModal
          order={activeOrder as any}
          isOpen={isLabelModalOpen}
          onClose={() => setIsLabelModalOpen(false)}
          onCompleteAndNext={handleCompleteAndNext}
          onUpdatePackageCount={handleUpdatePackageCount}
        />
      )}

      {/* Issue Report Modal */}
      {isIssueModalOpen && (
        <IssueReportModal
          order={activeOrder as any}
          isOpen={isIssueModalOpen}
          onClose={() => setIsIssueModalOpen(false)}
          onSubmitIssue={handleSubmitIssue}
        />
      )}

      {/* Supervisor PIN Protection Modal */}
      <SupervisorPinModal
        isOpen={isSupervisorPinModalOpen}
        onClose={() => setIsSupervisorPinModalOpen(false)}
        onSuccess={handleSupervisorPinSuccess}
        leadOperators={leadOperators}
      />

      {/* Selly ERP CSV Import */}
      <SellyCsvModal
        isOpen={isSellyModalOpen}
        onClose={() => setIsSellyModalOpen(false)}
        onImportOrders={(newOrders, replace) => {
          handleImportSellyOrders(newOrders, replace);
          setIsSellyModalOpen(false);
        }}
        catalog={productsList}
      />

      {/* Bind unknown physical barcode to catalog product */}
      <BarcodeBindModal
        isOpen={isBindModalOpen}
        rawBarcode={unboundBarcode}
        onClose={() => setIsBindModalOpen(false)}
        onBind={(code, sku) => {
          handleBindBarcode(code, sku);
          setIsBindModalOpen(false);
        }}
        catalog={productsList}
        activeOrderSku={activeOrder?.items[0]?.product.sku}
        activeOrderSkus={activeOrder?.items.map((it) => it.product.sku) || []}
      />
    </div>
  );
}

export default App;
