import { JobPostScreen } from '@/features/jobs/JobPostScreen';
import { useAuth } from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';

export default function JobPostRoute() {
  const { status } = useAuth();
  return status === 'loading' ? null : status === 'signedIn' ? <JobPostScreen /> : <LoginRequired />;
}
