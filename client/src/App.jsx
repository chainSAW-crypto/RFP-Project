import { Routes, Route } from 'react-router-dom';
import Shell from './components/layout/Shell';
import DashboardPage from './pages/DashboardPage';
import WorkspacePage from './pages/WorkspacePage';
import ReviewPage from './pages/ReviewPage';
import FlagQueuePage from './pages/FlagQueuePage';
import MasterProposalsPage from './pages/MasterProposalsPage';
import QaPage from './pages/QaPage';

export default function App() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/proposals/:id/workspace" element={<WorkspacePage />} />
        <Route path="/proposals/:id/review" element={<ReviewPage />} />
        <Route path="/flags" element={<FlagQueuePage />} />
        <Route path="/master-proposals" element={<MasterProposalsPage />} />
        <Route path="/qa" element={<QaPage />} />
      </Routes>
    </Shell>
  );
}
