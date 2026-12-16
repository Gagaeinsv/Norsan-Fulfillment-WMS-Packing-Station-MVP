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
        <main className="flex-1 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 max-w-[1920px] mx-auto w-full overflow-hidden min-h-0">
          {/* Left Side: Order Queue (3 cols on desktop) */}
          <div className="lg:col-span-3 h-full min-h-0 flex flex-col">
            <OrderQueue
              orders={orders}
              activeOrderId={activeOrderId}
              onSelectOrder={handleSelectOrder}
              onOpenSellyModal={() => setIsSellyModalOpen(true)}
              onClearOrders={handleClearOrders}
              currentOperatorId={currentOperator.id}
            />
          </div>

          {/* Right Side: Active Order Terminal with Full Vertical Height (9 cols on desktop) */}
          <div className="lg:col-span-9 flex flex-col h-full min-h-0 relative">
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
