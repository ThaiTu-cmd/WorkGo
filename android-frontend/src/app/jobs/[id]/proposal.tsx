import { SubmitProposalScreen } from '@/features/jobs/SubmitProposalScreen';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';

export default function SubmitProposalRoute() {
  const { status } = useAuth();
  return status === 'loading' ? null : status === 'signedIn' ? <SubmitProposalScreen /> : <LoginRequired />;
}
