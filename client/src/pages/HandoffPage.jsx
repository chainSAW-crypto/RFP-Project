import { useNavigate, useParams } from 'react-router-dom';
import UploadRfpWizard from '../components/uploadWizard/UploadRfpWizard';

/**
 * The wizard at its own URL, so a half-finished handoff survives a bookmark,
 * a hard refresh, or a link shared with a colleague — the modal alone would
 * lose all of those.
 */
export default function HandoffPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  return <UploadRfpWizard resumeProposalId={id} onClose={() => navigate('/')} />;
}
