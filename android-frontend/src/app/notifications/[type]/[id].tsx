import { useLocalSearchParams } from 'expo-router';
import { NotificationDetailScreen } from '@/features/notifications/NotificationDetailScreen';
export default function NotificationDetailRoute(){
  const {type,id}=useLocalSearchParams<{type:string;id:string}>();
  return <NotificationDetailScreen type={type} id={id} />;
}
