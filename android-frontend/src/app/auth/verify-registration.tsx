import { useLocalSearchParams } from 'expo-router';
import { EmailChallengeScreen } from '@/features/account/EmailChallengeScreen';

// Opened after sign-up (email not verified yet) or from login after error 1095.
export default function VerifyRegistration() {
  const { email, redirect } = useLocalSearchParams<{ email?: string; redirect?: string }>();
  return <EmailChallengeScreen mode="register" email={typeof email === 'string' ? email : ''} redirect={typeof redirect === 'string' ? redirect : undefined} />;
}
