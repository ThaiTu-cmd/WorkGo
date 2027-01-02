import * as React from 'react';
import { AppState, Pressable, Text } from 'react-native';
import { useNetInfo } from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthProvider';
import { createCommunicationRealtime } from '@/api/communicationRealtime';
import { fonts, radius, shadow, useColors } from '@/ui';

const CommunicationContext = React.createContext<ReturnType<typeof createCommunicationRealtime> | null>(null);

export function CommunicationProvider({ children }: { children: React.ReactNode }) {
  const { token, claims } = useAuth();
  const colors = useColors();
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
    {notification && notification.userId === userId && <Pressable accessibilityRole="button" accessibilityLabel={notification.title} onPress={() => setNotification(null)} style={{ position: 'absolute', top: 48, left: 16, right: 16, backgroundColor: colors.brand900, padding: 14, borderRadius: radius.md, zIndex: 100, ...shadow.md }}><Text style={{ color: colors.white, fontFamily: fonts.bold}}>{notification.title}</Text><Text style={{ color: colors.white, fontFamily: fonts.regular, marginTop: 2 }}>{notification.content}</Text></Pressable>}
  </CommunicationContext.Provider>;
}

export function useConversationEvents(ids: readonly string[]) {
  const connection = React.useContext(CommunicationContext);
  React.useEffect(() => connection?.watch(ids), [connection, ids]);
}
