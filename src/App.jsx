// src/main.jsx

import "./index.css";
import "./styles/readOnly.css";
import React, { lazy, Suspense, useEffect } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import FinanceEntry from "./navigation/FinanceEntry.jsx";

const Leaderboard = lazy(() => import("./pages/Leaderboard.jsx"));
const EmployeeSales = lazy(() => import("./pages/EmployeeSales.jsx"));
const ContractNew = lazy(() => import("./pages/ContractNew.jsx"));
const AdminLeads = lazy(() => import("./pages/AdminLeads.jsx"));
const LeadsManagement = lazy(() => import("./pages/LeadsManagement.jsx"));
const TrackingSheet = lazy(() => import("./pages/TrackingSheet.jsx"));
const MonitoringPerf = lazy(() => import("./pages/MonitoringPerf.jsx"));
const EODReport = lazy(() => import("./pages/EODReportV2.jsx"));
const EODDashboard = lazy(() => import("./pages/EODDashboard.jsx"));
const Login = lazy(() => import("./pages/Login.jsx"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword.jsx"));
const BookingOnboarding = lazy(() => import("./pages/BookingOnboarding.jsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword.jsx"));
const Profile = lazy(() => import("./pages/Profile.jsx"));
const Campaigns = lazy(() => import("./pages/Campaigns.jsx"));
const PerfClosing = lazy(() => import("./pages/PerfClosing.jsx"));
const TrackingSheetAdmin = lazy(() => import("./pages/TrackingSheetAdmin.jsx"));
const TrackingSheetSetter = lazy(() => import("./pages/TrackingSheetSetter.jsx"));
const TrackingSheetFinance = lazy(() => import("./pages/TrackingSheetFinance/index.jsx"));
const CeoDashboard = lazy(() => import("./pages/CeoDashboard.jsx"));
const CeoSheetView = lazy(() => import("./pages/CeoSheetView.jsx"));
const CeoSetterSheetView = lazy(() => import("./pages/CeoSetterSheetView.jsx"));
const CeoDispatchView = lazy(() => import("./pages/CeoDispatchView.jsx"));
const CeoLeaderboardView = lazy(() => import("./pages/CeoLeaderboardView.jsx"));
const CeoPerfSalesView = lazy(() => import("./pages/CeoPerfSalesView.jsx"));
const CeoAutoAssignView = lazy(() => import("./pages/CeoAutoAssignView.jsx"));
const CeoSequencesView = lazy(() => import("./pages/CeoSequencesView.jsx"));
const CeoVariablesView = lazy(() => import("./pages/CeoVariablesView.jsx"));
const CeoCampaignsView = lazy(() => import("./pages/CeoCampaignsView.jsx"));
const CeoOptilexBoardView = lazy(() => import("./pages/CeoOptilexBoardView.jsx"));
const HrDashboard = lazy(() => import("./pages/HrDashboard.jsx"));
const CeoLeadQualityView = lazy(() => import("./pages/CeoLeadQualityView.jsx"));
// /ceo/sales-team, /ceo/sales-recordings et /ceo/agenda sont une seule page : React la garde montée d’une adresse à l’autre.
const CeoSalesSpaceView = lazy(() => import("./pages/CeoSalesSpaceView.jsx"));
const OwnerIntegrationPreview = lazy(() => import("./pages/OwnerIntegrationPreview.jsx"));
const CeoWebinarView = lazy(() => import("./pages/CeoWebinarView.jsx"));
const CeoFunnelLeadsView = lazy(() => import("./pages/CeoFunnelLeadsView.jsx"));
const CeoLeadsManagementView = lazy(() => import("./pages/CeoLeadsManagementView.jsx"));
const CeoLeadsWebinarView = lazy(() => import("./pages/CeoLeadsWebinarView.jsx"));
const CeoAdsManagementView = lazy(() => import("./pages/CeoAdsManagementView.jsx"));
const SettingsView = lazy(() => import("./pages/SettingsView.jsx"));
const Tickets = lazy(() => import("./pages/Tickets/index.jsx"));
const TicketGuestSpace = lazy(() => import("./pages/Tickets/PublicTicketPages.jsx").then((m) => ({ default: m.TicketGuestSpace })));
const ClaudeConsentView = lazy(() => import("./pages/ClaudeConsentView.jsx"));
const AcquisitionDirectorDashboard = lazy(() => import("./pages/AcquisitionDirectorDashboard.jsx"));
const Marketing = lazy(() => import("./pages/Marketing/index.jsx"));
const FunnelLeads = lazy(() => import("./pages/FunnelLeads/index.jsx"));
const Dialer = lazy(() => import("./pages/Dialer/index.jsx"));
const ContractSplitMonitoring = lazy(() => import("./pages/ContractSplitMonitoring.jsx"));
const OptilexBoardPage = lazy(() => import("./pages/OptilexBoardPage.jsx"));
const MetaAds = lazy(() => import("./pages/MetaAds/index.jsx"));
const CeoMetaAdsView = lazy(() => import("./pages/CeoMetaAdsView.jsx"));
const CeoSmallLeadsView = lazy(() => import("./pages/CeoSmallLeadsView.jsx"));
const CeoFinancialAnalysisView = lazy(() => import("./pages/CeoFinancialAnalysisView.jsx"));
const CeoLeadsDashboardView = lazy(() => import("./pages/CeoLeadsDashboardView.jsx"));
const CeoAutomationView = lazy(() => import("./pages/CeoAutomationView.jsx"));
const CeoSettersView = lazy(() => import("./pages/CeoSettersView.jsx"));
const CeoBotIaView = lazy(() => import("./pages/CeoBotIaView.jsx"));
const LeadAssignmentEquity = lazy(() => import("./pages/LeadAssignmentEquity.jsx"));
const LeadAssignmentMonitor = lazy(() => import("./pages/LeadAssignmentMonitor.jsx"));
const LeadAssignmentLive = lazy(() => import("./pages/LeadAssignmentLive.jsx"));
const TeamAbsences = lazy(() => import("./pages/TeamAbsences.jsx"));
const SettersContribution = lazy(() => import("./pages/SettersContribution.jsx"));
const OptilexRdvMonitoring = lazy(() => import("./pages/OptilexRdvMonitoring.jsx"));
const TeamTime = lazy(() => import("./pages/TeamTime.jsx"));
const CeoWorkHoursView = lazy(() => import("./pages/CeoWorkHoursView.jsx"));
const ReactivityMonitor = lazy(() => import("./pages/ReactivityMonitor.jsx"));
const OnboardingTest = lazy(() => import("./pages/OnboardingTest.jsx"));

import ProtectedRoute from "./routes/ProtectedRoute.jsx";
import { READ_ONLY_DIRECTION_ROLES } from "./utils/readOnlyRoles.js";
import { BOARD_READ_PERMISSION, CEO_BOARD_ROLES, opensCeoBoard } from "./utils/boardAccess.js";
import { ADS_MANAGEMENT_PERMISSION, ADS_MANAGEMENT_ROLES, WEBINAR_LEADS_ROLES } from "./utils/sidebarPermissions.js";
import MouseDot from "./components/MouseDot.jsx";
import CancelReasonPrompt from "./components/CancelReasonPrompt.jsx";

import PageLoading from "./components/PageLoading.jsx";
import ViewAsBanner from "./components/viewAs/ViewAsBanner.jsx";
import PageLoadBoundary from "./components/PageLoadBoundary.jsx";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-800.css";
import "@fontsource/inter/latin-900.css";

function App() {
  useEffect(() => { window.ownerStartup?.finish(); }, []);
  return (
    <BrowserRouter>
      <MouseDot size={10} lag={0.15} color="#071a31ff" />
      <CancelReasonPrompt />
      <ViewAsBanner />

      <PageLoadBoundary>
      <Suspense fallback={<PageLoading />}>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<Leaderboard />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        {/* Lien dedie (jeton dans l'URL) : reservation d'un onboarding chez Vincent */}
        <Route path="/rdv-onboarding" element={<BookingOnboarding />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        {/* Espace invité des tickets (V6, 08/12/2026) : sans connexion ni menu ; le serveur refuse un jeton inconnu, expiré ou coupé. */}
        <Route path="/tickets/invite/:token" element={<TicketGuestSpace />} />
        <Route path="/admin/leads" element={<AdminLeads />} />
        <Route path="/leads-management" element={<LeadsManagement />} />
        <Route path="/tracking-sheet" element={<TrackingSheet />} />
        <Route path="/tracking-setter" element={<TrackingSheetSetter />} />
        <Route path="/monitoring-perf" element={<MonitoringPerf />} />
        <Route path="/affectation-auto" element={<LeadAssignmentEquity />} />
        <Route path="/affectation-auto-monitor" element={<LeadAssignmentMonitor />} />
        <Route path="/affectation-en-direct" element={<LeadAssignmentLive />} />
        <Route path="/equipe" element={<TeamAbsences />} />
        <Route path="/eod-report" element={<EODReport />} />
        <Route path="/eod-dashboard" element={<EODDashboard />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/campaigns" element={<Campaigns />} />
        <Route path="/perf-closing" element={<PerfClosing />} />
        <Route path="/tracking-sheets" element={<TrackingSheetAdmin />} />
        <Route path="/tracking-finance" element={<FinanceEntry><TrackingSheetFinance /></FinanceEntry>} />
        <Route path="/marketing" element={<Marketing />} />
        <Route path="/change-password" element={<Navigate to="/profile" replace />} />

        {/* Protected routes */}
        <Route
          path="/employee/:name"
          element={
            <ProtectedRoute>
              <EmployeeSales />
            </ProtectedRoute>
          }
        />
        <Route
          path="/contracts/new"
          element={
            <ProtectedRoute>
              <ContractNew />
            </ProtectedRoute>
          }
        />
        <Route
          path="/funnel-leads"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'acquisition_director', 'head_of_acquisition', 'head_of_sales_manager']}>
              <FunnelLeads />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo"
          element={
            <ProtectedRoute>
              <CeoDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/sheet/:email"
          element={
            <ProtectedRoute>
              <CeoSheetView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/setter-sheet/:email"
          element={
            <ProtectedRoute>
              <CeoSetterSheetView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/dispatch"
          element={
            <ProtectedRoute>
              <CeoDispatchView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/leaderboard"
          element={
            <ProtectedRoute>
              <CeoLeaderboardView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/perf-sales"
          element={
            <ProtectedRoute>
              <CeoPerfSalesView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/auto-affectation"
          element={
            <ProtectedRoute>
              <CeoAutoAssignView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/sequences"
          element={
            <ProtectedRoute>
              <CeoSequencesView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/variables"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'hr', 'finance_director']}>
              <CeoVariablesView />
            </ProtectedRoute>
          }
        />
        {/* Absences et Heures de travail ne font plus qu'une page (08/12/2026) : l'ancienne adresse ouvre la vue Absences. */}
        <Route path="/ceo/conges" element={<Navigate to="/ceo/work-hours?vue=absences" replace />} />
        <Route
          path="/ceo/campaigns"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'marketing', 'finance_director', 'head_of_acquisition', ...READ_ONLY_DIRECTION_ROLES]}>
              <CeoCampaignsView />
            </ProtectedRoute>
          }
        />
        {/* Test du RDV d'onboarding de la déclaration de vente, sans déclaration réelle (dev 23/10) */}
        <Route
          path="/test-onboarding"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo']}>
              <OnboardingTest />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/optilex-board"
          element={
            <ProtectedRoute allowedRoles={[...CEO_BOARD_ROLES, ...READ_ONLY_DIRECTION_ROLES]} allowedPermission={BOARD_READ_PERMISSION}>
              <CeoOptilexBoardView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/rh-dashboard"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'hr']}>
              <HrDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/work-hours"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'hr']}>
              <TeamTime />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/work-hours"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'hr']}>
              <CeoWorkHoursView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reactivity-monitor"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <ReactivityMonitor />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/lead-quality"
          element={
            <ProtectedRoute>
              <CeoLeadQualityView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/sales-team"
          element={
            <ProtectedRoute>
              <CeoSalesSpaceView />
            </ProtectedRoute>
          }
        />
        <Route path="/owner/integration-preview" element={<ProtectedRoute><OwnerIntegrationPreview /></ProtectedRoute>} />
        <Route
          path="/ceo/sales-recordings"
          element={
            <ProtectedRoute>
              <CeoSalesSpaceView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/webinar"
          element={
            <ProtectedRoute>
              <CeoWebinarView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/funnel-leads"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'acquisition_director', 'head_of_acquisition', 'hr', 'customer_success_manager', 'finance_director', 'head_of_sales_manager']}>
              <CeoFunnelLeadsView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/gestion-ads"
          element={
            <ProtectedRoute allowedRoles={ADS_MANAGEMENT_ROLES} allowedPermission={ADS_MANAGEMENT_PERMISSION}>
              <CeoAdsManagementView />
            </ProtectedRoute>
          }
        />
        {/* Tickets (08/12/2026) : tout compte connecté ; le serveur dit qui crée un projet, voit tout ou fait avancer. */}
        <Route
          path="/tickets"
          element={
            <ProtectedRoute>
              <Tickets />
            </ProtectedRoute>
          }
        />
        {/* Paramètres et accord de la connexion de Claude (03/12/2026) : comptes que le serveur ouvre par la permission
            `ads_management` ; le serveur reste juge de chaque appel. */}
        <Route
          path="/parametres"
          element={
            <ProtectedRoute allowedRoles={[]} allowedPermission={ADS_MANAGEMENT_PERMISSION}>
              <SettingsView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/connexion-claude"
          element={
            <ProtectedRoute allowedRoles={[]} allowedPermission={ADS_MANAGEMENT_PERMISSION}>
              <ClaudeConsentView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/leads-webinaire"
          element={
            <ProtectedRoute allowedRoles={WEBINAR_LEADS_ROLES}>
              <CeoLeadsWebinarView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/leads-management"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'head_of_acquisition', ...READ_ONLY_DIRECTION_ROLES]}>
              <CeoLeadsManagementView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/acquisition-director"
          element={
            <ProtectedRoute>
              <AcquisitionDirectorDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dialer"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'finance_director', 'finance_team']}>
              <Dialer />
            </ProtectedRoute>
          }
        />
        <Route
          path="/contract-split"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <ContractSplitMonitoring />
            </ProtectedRoute>
          }
        />
        <Route
          path="/optilex-board"
          element={
            // Les comptes du board de la direction qui suivent un lien de ce board (anciens e-mails) y sont menus, fiche comprise.
            <ProtectedRoute allowedRoles={['admin', 'optilex', 'finance_team']}
              refusedTo={(u) => (opensCeoBoard(u.role) ? "/ceo/optilex-board" : null)}>
              <OptilexBoardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/Sub-Tickets"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'head_of_acquisition', 'acquisition_director', 'finance_director', 'hr', 'customer_success_manager']}>
              <CeoBotIaView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/meta-ads"
          element={
            <ProtectedRoute allowedRoles={['ceo', 'finance_director', 'acquisition_director', 'head_of_acquisition', 'marketing', 'hr']}>
              <CeoMetaAdsView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/analyse-financiere"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo']}>
              <CeoFinancialAnalysisView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/leads"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'head_of_acquisition']}>
              <CeoLeadsDashboardView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/automatisation-missions"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo']}>
              <CeoAutomationView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/leads-moins-100k"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', ...READ_ONLY_DIRECTION_ROLES]}>
              <CeoSmallLeadsView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/setters"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'acquisition_director', ...READ_ONLY_DIRECTION_ROLES]}>
              <CeoSettersView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ceo/agenda"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'acquisition_director', 'head_of_acquisition', ...READ_ONLY_DIRECTION_ROLES]}>
              <CeoSalesSpaceView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/meta-ads"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <MetaAds />
            </ProtectedRoute>
          }
        />
        {/* Ancien calcul des variables retiré (27/10/2026) : une seule page calcule et verse, /ceo/variables. */}
        <Route path="/variables" element={<Navigate to="/ceo/variables" replace />} />
        <Route
          path="/variables/setters"
          element={
            <ProtectedRoute allowedRoles={['admin', 'ceo', 'hr', 'finance_director']}>
              <SettersContribution />
            </ProtectedRoute>
          }
        />
        <Route
          path="/optilex-rdv-monitoring"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <OptilexRdvMonitoring />
            </ProtectedRoute>
          }
        />
      </Routes>
      </Suspense>
      </PageLoadBoundary>
    </BrowserRouter>
  );
}

// Le thème mémorisé s'applique dès l'ouverture, quelle que soit la page : les couleurs de référence (src/styles/tokens.css)
// suivent la classe dark-mode, que seul le bouton du menu posait jusqu'ici.
function applySavedTheme() {
  let dark = false;
  try { dark = localStorage.getItem("darkMode") === "true"; } catch { /* stockage indisponible : thème clair */ }
  document.documentElement.classList.toggle("dark-mode", dark);
  document.body.classList.toggle("dark-mode", dark);
}

export function mountApp() {
  applySavedTheme();
  ReactDOM.createRoot(document.getElementById("root")).render(<App />);
}
