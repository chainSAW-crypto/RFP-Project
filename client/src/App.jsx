import { Routes, Route, Navigate, useParams } from 'react-router-dom';
import Shell from './components/layout/Shell';
import DashboardPage from './pages/DashboardPage';
import ComplianceReviewPage from './pages/ComplianceReviewPage';
import HandoffPage from './pages/HandoffPage';
import FlagQueuePage from './pages/FlagQueuePage';
import MasterProposalsPage from './pages/MasterProposalsPage';
import QaPage from './pages/QaPage';

/**
 * /workspace and /review were replaced by the single compliance review table.
 * Bookmarks and stale localStorage.lastProposalId links still point at them,
 * so redirect rather than dropping users on a blank screen.
 */
function RedirectToCompliance() {
  const { id } = useParams();
  return <Navigate to={`/proposals/${id}/compliance`} replace />;
}

export default function App() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/proposals/:id/compliance" element={<ComplianceReviewPage />} />
        <Route path="/proposals/:id/handoff" element={<HandoffPage />} />
        <Route path="/proposals/:id/workspace" element={<RedirectToCompliance />} />
        <Route path="/proposals/:id/review" element={<RedirectToCompliance />} />
        <Route path="/flags" element={<FlagQueuePage />} />
        <Route path="/master-proposals" element={<MasterProposalsPage />} />
        <Route path="/qa" element={<QaPage />} />
      </Routes>
    </Shell>
  );
}
