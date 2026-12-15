import { Text } from 'react-native';
import { useT } from '@/i18n';
import { Screen } from '@/ui';
export default function GoogleCallback(){const t=useT();return <Screen><Text>{t('authRecovery.googleWaiting')}</Text></Screen>;}
