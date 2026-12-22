import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';

// Listens for push notification clicks from Service Worker and redirects inside React Router
const ServiceWorkerNavigationListener = () => {
  const navigate = useNavigate();
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleMessage = (event) => {
      if (event.data?.type === 'NAVIGATE_TO' && event.data?.url) {
        console.log('🔔 [SW Navigation]:', event.data.url);
        navigate(event.data.url);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleMessage);
  }, [navigate]);
  return null;
};

// Smart redirect to user's first authorized route
const HomeRedirect = () => {
  const { user, loading, getFirstAuthorizedPath } = useAuth();
  if (loading) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100vh', background: '#0a0f1e', color: '#818cf8'
      }}>
        <div className="spinner" />
      </div>
    );
  }
  if (!user) return <LandingPage />;
  return <Navigate to={getFirstAuthorizedPath()} replace />;
};

// Pages
import LandingPage from './pages/LandingPage';
import LegalPage from './pages/LegalPage';
import PublicESignPage from './pages/PublicESignPage';
import LoginPage from './pages/Login';
import Dashboard from './pages/Dashboard';
import UsersPage from './pages/uam/UsersPage';
import RolesPage from './pages/uam/RolesPage';
import PermissionsPage from './pages/uam/PermissionsPage';
import OrganizationsPage from './pages/orgs/OrganizationsPage';
import CompaniesPage from './pages/orgs/CompaniesPage';
import DepartmentsPage from './pages/orgs/DepartmentsPage';
import HierarchyPage from './pages/orgs/HierarchyPage';
import OrgOverviewPage from './pages/orgs/OrgOverviewPage';
import TeamMonitorPage from './pages/orgs/TeamMonitorPage';
import LeadsPage from './pages/leads/LeadsPage';
import InventoryPage from './pages/leads/InventoryPage';
import LeadFieldsPage from './pages/leads/LeadFieldsPage';
import QuotationPage from './pages/quotations/QuotationPage';
import Unauthorized from './pages/Unauthorized';
import ClosedSalesPage from './pages/leads/ClosedSalesPage';
import PerformancePage from './pages/PerformancePage';
import DesignPage from './pages/design/DesignPage';
import MyProjectsPage from './pages/design/MyProjectsPage';
import CompletedModelsPage from './pages/design/CompletedModelsPage';
import AuditLogsPage from './pages/uam/AuditLogsPage';
import AttendancePage from './pages/AttendancePage';
import LeavesPage from './pages/LeavesPage';
import ChatPage from './pages/chat/ChatPage';
import ChatSettingsPage from './pages/chat/ChatSettingsPage';
import ProfilePage from './pages/ProfilePage';
import StaffSummaryPage from './pages/hr/StaffSummaryPage';
import PayslipPage from './pages/hr/PayslipPage';
import SaasConsolePage from './pages/saas/SaasConsolePage';
import LeaderboardPage from './pages/LeaderboardPage';

const App = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ServiceWorkerNavigationListener />
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3500,
            style: {
              background: '#0d1326',
              color: '#e2e8f0',
              border: '1px solid rgba(129,140,248,0.2)',
              borderRadius: '10px',
              fontFamily: 'Inter, sans-serif',
              fontSize: '0.875rem'
            },
            success: { iconTheme: { primary: '#10b981', secondary: '#0d1326' } },
            error: { iconTheme: { primary: '#ef4444', secondary: '#0d1326' } }
          }}
        />

        <ErrorBoundary>
          <Routes>
          {/* Public Routes */}
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/welcome" element={<LandingPage />} />
          <Route path="/terms" element={<LegalPage type="terms" />} />
          <Route path="/privacy" element={<LegalPage type="privacy" />} />
          <Route path="/refund-policy" element={<LegalPage type="refund" />} />
          <Route path="/sign/:token" element={<PublicESignPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/unauthorized" element={<Unauthorized />} />

          {/* Protected Routes */}
          <Route path="/dashboard" element={
            <ProtectedRoute module="dashboard" screen="dashboard-home" action="canView">
              <Dashboard />
            </ProtectedRoute>
          } />

          {/* UAM - Users */}
          <Route path="/uam/users" element={
            <ProtectedRoute module="uam" screen="users-list" action="canView">
              <UsersPage />
            </ProtectedRoute>
          } />

          {/* UAM - Roles */}
          <Route path="/uam/roles" element={
            <ProtectedRoute module="roles" screen="roles-list" action="canView">
              <RolesPage />
            </ProtectedRoute>
          } />

          {/* UAM - Permissions */}
          <Route path="/uam/permissions" element={
            <ProtectedRoute module="permissions" screen="permissions-list" action="canView">
              <PermissionsPage />
            </ProtectedRoute>
          } />

          <Route path="/uam/permissions/:roleId" element={
            <ProtectedRoute module="permissions" screen="permissions-list" action="canView">
              <PermissionsPage />
            </ProtectedRoute>
          } />

          {/* Organizations - Super Admin Only */}
          <Route path="/organizations" element={
            <ProtectedRoute superAdminOnly={true} module="organizations" screen="organizations-list" action="canView">
              <OrganizationsPage />
            </ProtectedRoute>
          } />

          {/* Audit Logs */}
          <Route path="/audit-logs" element={
            <ProtectedRoute module="uam" screen="audit-logs-list" action="canView">
              <AuditLogsPage />
            </ProtectedRoute>
          } />

          {/* Companies */}
          <Route path="/companies" element={
            <ProtectedRoute module="companies" screen="companies-list" action="canView">
              <CompaniesPage />
            </ProtectedRoute>
          } />

          {/* Departments */}
          <Route path="/departments" element={
            <ProtectedRoute module="departments" screen="departments-list" action="canView">
              <DepartmentsPage />
            </ProtectedRoute>
          } />

          {/* Hierarchy Studio */}
          <Route path="/hierarchy" element={
            <ProtectedRoute module="departments" screen="hierarchy-studio" action="canView">
              <HierarchyPage />
            </ProtectedRoute>
          } />

          {/* Team Monitor */}
          <Route path="/team-monitor" element={
            <ProtectedRoute module="departments" screen="team-monitor" action="canView">
              <TeamMonitorPage />
            </ProtectedRoute>
          } />

          {/* Org Overview */}
          <Route path="/org-overview" element={
            <ProtectedRoute module="dashboard" screen="org-overview" action="canView">
              <OrgOverviewPage />
            </ProtectedRoute>
          } />

          {/* Leads */}
          <Route path="/leads" element={
            <ProtectedRoute module="leads" screen="leads-list" action="canView">
              <LeadsPage />
            </ProtectedRoute>
          } />

          {/* Real Estate & Builders Inventory */}
          <Route path="/inventory" element={
            <ProtectedRoute module="leads" screen="leads-list" action="canView">
              <InventoryPage />
            </ProtectedRoute>
          } />

          {/* Lead Dynamic Fields Studio - Dedicated Route */}
          <Route path="/lead-fields" element={
            <ProtectedRoute module="leads" screen="lead-fields" action="canView">
              <LeadFieldsPage />
            </ProtectedRoute>
          } />
          <Route path="/leads/fields" element={<Navigate to="/lead-fields" replace />} />

          {/* Quotation */}
          <Route path="/quotation" element={
            <ProtectedRoute module="quotations" screen="quotations-list" action="canView">
              <QuotationPage />
            </ProtectedRoute>
          } />

          {/* Performance */}
          <Route path="/performance" element={
            <ProtectedRoute module="performance" screen="performance-view" action="canView">
              <PerformancePage />
            </ProtectedRoute>
          } />

          {/* Sales Leaderboard */}
          <Route path="/leaderboard" element={
            <ProtectedRoute module="performance" screen="leaderboard-view" action="canView">
              <LeaderboardPage />
            </ProtectedRoute>
          } />

          {/* Closed Sales */}
          <Route path="/closed-sales" element={
            <ProtectedRoute module="closed_sales" screen={['closed-sales-list', 'closed-sales-all']} action="canView">
              <ClosedSalesPage />
            </ProtectedRoute>
          } />

          {/* Design Orders */}
          <Route path="/design" element={
            <ProtectedRoute module="design" screen="design-list" action="canView">
              <DesignPage />
            </ProtectedRoute>
          } />

          {/* My Projects */}
          <Route path="/my-projects" element={
            <ProtectedRoute module="design" screen="my-projects-list" action="canView">
              <MyProjectsPage />
            </ProtectedRoute>
          } />

          {/* Completed Design Models */}
          <Route path="/completed-models" element={
            <ProtectedRoute module="design" screen="completed-models-list" action="canView">
              <CompletedModelsPage />
            </ProtectedRoute>
          } />

          {/* Attendance Portal */}
          <Route path="/attendance" element={
            <ProtectedRoute module="attendance" screen={['attendance-list', 'attendance-team', 'attendance-all-departments']} action="canView">
              <AttendancePage />
            </ProtectedRoute>
          } />

          {/* Leaves Portal */}
          <Route path="/leaves" element={
            <ProtectedRoute module="attendance" screen={['attendance-list', 'attendance-team', 'attendance-all-departments']} action="canView">
              <LeavesPage />
            </ProtectedRoute>
          } />

          {/* Staff & Payroll Summary */}
          <Route path="/staff-summary" element={
            <ProtectedRoute module="uam" screen={['staff-summary', 'staff-summary-dept', 'staff-summary-all']} action="canView">
              <StaffSummaryPage />
            </ProtectedRoute>
          } />

          {/* Employee Payslips */}
          <Route path="/payslips" element={
            <ProtectedRoute module="attendance" screen={['attendance-payslip', 'attendance-payslip-team', 'attendance-payslip-all']} action="canView">
              <PayslipPage />
            </ProtectedRoute>
          } />

          {/* Chat room */}
          <Route path="/chat" element={
            <ProtectedRoute module="chat" screen="chat-room" action="canView">
              <ChatPage />
            </ProtectedRoute>
          } />

          {/* Chat settings */}
          <Route path="/chat-settings" element={
            <ProtectedRoute module="chat" screen="chat-workspaces" action="canView">
              <ChatSettingsPage />
            </ProtectedRoute>
          } />

          {/* SaaS Plan & Billing */}
          <Route path="/saas-billing" element={
            <ProtectedRoute module="saas" screen="saas-billing" action="canView">
              <SaasConsolePage mode="billing" />
            </ProtectedRoute>
          } />

          {/* Platform SaaS Tenants (Super Admin) */}
          <Route path="/saas-tenants" element={
            <ProtectedRoute superAdminOnly={true} module="saas" screen="saas-tenants" action="canView">
              <SaasConsolePage mode="tenants" />
            </ProtectedRoute>
          } />

          {/* Profile settings */}
          <Route path="/profile" element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          } />

          {/* 404 */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </ErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
