import { ProposalReviewScreen } from '@/features/jobs/ProposalReviewScreen';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';

export default function ProposalReviewRoute() {
  const { status } = useAuth();
  return status === 'loading' ? null : status === 'signedIn' ? <ProposalReviewScreen /> : <LoginRequired />;
}
