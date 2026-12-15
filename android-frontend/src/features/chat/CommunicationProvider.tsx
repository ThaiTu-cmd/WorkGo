import * as React from 'react';
import { AppState, Pressable, Text } from 'react-native';
import { useNetInfo } from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthProvider';
import { createCommunicationRealtime } from '@/api/communicationRealtime';

const CommunicationContext = React.createContext<ReturnType<typeof createCommunicationRealtime> | null>(null);

export function CommunicationProvider({ children }: { children: React.ReactNode }) {
  const { token, claims } = useAuth();
  const queries = useQueryClient();
  const { isConnected } = useNetInfo();
  const [appState, setAppState] = React.useState(AppState.currentState);
  const [notification, setNotification] = React.useState<{ userId: string; title?: string; content?: string } | null>(null);
  React.useEffect(() => {
    if (!notification) return;
    const timeout = setTimeout(() => setNotification(null), 5000);
    return () => clearTimeout(timeout);
  }, [notification]);
  React.useEffect(() => {
    const listener = AppState.addEventListener('change', setAppState);
    return () => listener.remove();
  }, []);
  const userId = claims?.userId;
  const foreground = appState !== 'background' && appState !== 'inactive';
  const connection = React.useMemo(() => token && userId && isConnected !== false && foreground
    ? createCommunicationRealtime(queries, userId, token, item => setNotification({ ...item, userId })) : null,
  [queries, userId, token, isConnected, foreground]);
  React.useEffect(() => {
    connection?.start();
    return () => connection?.stop();
  }, [connection]);
  return <CommunicationContext.Provider value={connection}>
    {children}
    {notification && notification.userId === userId && <Pressable accessibilityRole="button" accessibilityLabel={notification.title} onPress={() => setNotification(null)} style={{ position: 'absolute', top: 48, left: 16, right: 16, backgroundColor: '#123e34', padding: 14, borderRadius: 10, zIndex: 100 }}><Text style={{ color: 'white', fontWeight: '700' }}>{notification.title}</Text><Text style={{ color: 'white' }}>{notification.content}</Text></Pressable>}
  </CommunicationContext.Provider>;
}

export function useConversationEvents(ids: readonly string[]) {
  const connection = React.useContext(CommunicationContext);
  React.useEffect(() => connection?.watch(ids), [connection, ids]);
}
