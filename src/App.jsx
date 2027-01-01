import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { WagmiProvider } from 'wagmi';
import { QueryClientProvider } from '@tanstack/react-query';
import { wagmiConfig, queryClient } from './lib/web3';
import { AuthProvider } from './context/AuthContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import AdminLayout from './components/AdminLayout';
import LoginPage from './pages/LoginPage';
import SecuritySetupPage from './pages/SecuritySetupPage';
import DashboardPage from './pages/DashboardPage';
import RolesPage from './pages/RolesPage';
import PoliciesPage from './pages/PoliciesPage';
import KycQueuePage from './pages/KycQueuePage';
import KycDetailPage from './pages/KycDetailPage';
import DepositsQueuePage from './pages/DepositsQueuePage';
import DepositDetailPage from './pages/DepositDetailPage';
import WithdrawalsQueuePage from './pages/WithdrawalsQueuePage';
import WithdrawalDetailPage from './pages/WithdrawalDetailPage';
import UsersPage from './pages/UsersPage';
import UserDetailPage from './pages/UserDetailPage';
import WalletsPage from './pages/WalletsPage';
import TransactionsPage from './pages/TransactionsPage';
import TransactionDetailPage from './pages/TransactionDetailPage';
import SupportTicketsPage from './pages/SupportTicketsPage';
import SupportTicketDetailPage from './pages/SupportTicketDetailPage';
import FaqsPage from './pages/FaqsPage';
import P2PDisputesPage from './pages/P2PDisputesPage';
import TokensPage from './pages/TokensPage';
import PairsPage from './pages/PairsPage';
import NetworksPage from './pages/NetworksPage';
import FeeTiersPage from './pages/FeeTiersPage';
import WithdrawalRulesPage from './pages/WithdrawalRulesPage';
import DerivativesPage from './pages/DerivativesPage';
import OrdersPage from './pages/OrdersPage';
import ReportsPage from './pages/ReportsPage';
import AuditPage from './pages/AuditPage';
import MarketOverviewPage from './pages/MarketOverviewPage';
import OrderbookPage from './pages/OrderbookPage';
import TreasuryPage from './pages/TreasuryPage';
import PricesPage from './pages/Prices';
import PendingApprovalsPage from './pages/PendingApprovalsPage';
import EarnPage from './pages/EarnPage';
import LaunchpadPage from './pages/LaunchpadPage';

function App() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <ConfirmProvider>
                <Router>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/setup-security"
              element={
                <ProtectedRoute>
                  <SecuritySetupPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />

              {/* Transactions & Treasury */}
              <Route
                path="treasury"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'read_only', 'superadmin']}>
                    <TreasuryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="transactions"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'read_only', 'superadmin']}>
                    <TransactionsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="transactions/:id"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'read_only', 'superadmin']}>
                    <TransactionDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="onchain-transactions"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'read_only', 'superadmin']}>
                    <TransactionsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="kyc-queue"
                element={
                  <ProtectedRoute requiredRoles={['support', 'kyc_admin', 'read_only', 'superadmin']}>
                    <KycQueuePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="kyc-queue/:id"
                element={
                  <ProtectedRoute requiredRoles={['support', 'kyc_admin', 'read_only', 'superadmin']}>
                    <KycDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="withdrawals-queue"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'read_only', 'superadmin']}>
                    <WithdrawalsQueuePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="withdrawals-queue/:id"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'read_only', 'superadmin']}>
                    <WithdrawalDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="deposits-queue"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'read_only', 'superadmin']}>
                    <DepositsQueuePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="deposits-queue/:id"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'read_only', 'superadmin']}>
                    <DepositDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="wallets"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'read_only', 'superadmin']}>
                    <WalletsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="support-tickets"
                element={
                  <ProtectedRoute requiredRoles={['support', 'risk', 'read_only', 'superadmin']}>
                    <SupportTicketsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="launchpad"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'support', 'finance_admin', 'read_only', 'superadmin']}>
                    <LaunchpadPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="faqs"
                element={
                  <ProtectedRoute requiredRoles={['support', 'read_only', 'superadmin']}>
                    <FaqsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="support-tickets/:id"
                element={
                  <ProtectedRoute requiredRoles={['support', 'risk', 'read_only', 'superadmin']}>
                    <SupportTicketDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="p2p-disputes"
                element={
                  <ProtectedRoute requiredRoles={['support', 'risk', 'read_only', 'superadmin']}>
                    <P2PDisputesPage />
                  </ProtectedRoute>
                }
              />

              {/* User Accounts */}
              <Route
                path="users"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'kyc_admin', 'read_only', 'superadmin']}>
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="users/:id"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'kyc_admin', 'read_only', 'superadmin']}>
                    <UserDetailPage />
                  </ProtectedRoute>
                }
              />

              {/* Markets & Listings */}
              <Route
                path="markets/overview"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'support', 'finance_admin', 'read_only', 'superadmin']}>
                    <MarketOverviewPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="markets/orderbook"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'support', 'finance_admin', 'risk', 'read_only', 'superadmin']}>
                    <OrderbookPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="markets"
                element={<Navigate to="/markets/overview" replace />}
              />
              <Route
                path="tokens"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'superadmin']}>
                    <TokensPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="prices"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'superadmin']}>
                    <PricesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="pairs"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'superadmin']}>
                    <PairsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="networks"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'superadmin']}>
                    <NetworksPage />
                  </ProtectedRoute>
                }
              />

              {/* Financial Rules */}
              <Route
                path="earn"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'superadmin', 'support']}>
                    <EarnPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="fee-tiers"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'finance_admin', 'read_only', 'superadmin']}>
                    <FeeTiersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="withdrawal-rules"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'finance_admin', 'read_only', 'superadmin']}>
                    <WithdrawalRulesPage />
                  </ProtectedRoute>
                }
              />

              {/* Derivatives & Risk */}
              <Route
                path="derivatives"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'risk', 'superadmin']}>
                    <DerivativesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="risk-limits"
                element={
                  <ProtectedRoute requiredRoles={['config_admin', 'risk', 'superadmin']}>
                    <Navigate to="/derivatives?tab=risk" replace />
                  </ProtectedRoute>
                }
              />
              <Route
                path="policies"
                element={
                  <ProtectedRoute requiredRoles={['risk', 'superadmin']}>
                    <PoliciesPage />
                  </ProtectedRoute>
                }
              />

              {/* Analytics */}
              <Route
                path="orders"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'read_only', 'superadmin']}>
                    <OrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="reports"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'read_only', 'superadmin']}>
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />

              {/* Staff Administration */}
              <Route
                path="roles"
                element={
                  <ProtectedRoute requiredRoles={['superadmin']}>
                    <RolesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="pending-approvals"
                element={
                  <ProtectedRoute requiredRoles={['superadmin']}>
                    <PendingApprovalsPage />
                  </ProtectedRoute>
                }
              />

              {/* Audit Trail */}
              <Route
                path="audit"
                element={
                  <ProtectedRoute requiredRoles={['support', 'finance_admin', 'kyc_admin', 'read_only', 'superadmin']}>
                    <AuditPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
      </ConfirmProvider>
      </ToastProvider>
    </AuthProvider>
    </ThemeProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

export default App;
