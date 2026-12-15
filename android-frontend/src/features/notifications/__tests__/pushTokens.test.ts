import * as SecureStore from 'expo-secure-store';
import {http} from '@/api/client';
import * as Notifications from 'expo-notifications';
jest.mock('expo-crypto',()=>({getRandomBytesAsync:jest.fn(async()=>new Uint8Array(32).fill(3))}));
jest.mock('react-native',()=>({Platform:{OS:'android'}}));
jest.mock('expo-notifications',()=>({AndroidImportance:{DEFAULT:3},setNotificationChannelAsync:jest.fn(),getPermissionsAsync:jest.fn(),requestPermissionsAsync:jest.fn(),getDevicePushTokenAsync:jest.fn(),unregisterForNotificationsAsync:jest.fn(async()=>{})}));
jest.mock('@/api/client',()=>({http:{put:jest.fn()}}));
jest.mock('@/lib/env',()=>({API_BASE_URL:'https://workgo.example/api/v1'}));
let push:typeof import('../pushTokens');const mockFetch=jest.fn();
// eslint-disable-next-line @typescript-eslint/no-require-imports
beforeAll(()=>{process.env.EXPO_PUBLIC_ENABLE_FCM='true';push=require('../pushTokens');});
beforeEach(()=>{jest.clearAllMocks();global.fetch=mockFetch;(SecureStore as unknown as {__reset:()=>void}).__reset();(Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({status:'granted'});(Notifications.getDevicePushTokenAsync as jest.Mock).mockResolvedValue({type:'android',data:'native-device-token'});(http.put as jest.Mock).mockResolvedValue({result:{registrationId:'a'.repeat(64)}});});
test('permission denial never registers a token or saves consent',async()=>{(Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({status:'denied'});await expect(push.registerPushToken()).rejects.toThrow();expect(http.put).not.toHaveBeenCalled();expect(await SecureStore.getItemAsync('workgo.push.enabled')).not.toBe('true');});
test('consent follows successful native-token registration',async()=>{await push.setPushConsent(true,'jwt');expect(http.put).toHaveBeenCalledWith('/communication/push-tokens',{installationKey:expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),token:'native-device-token'});expect(await SecureStore.getItemAsync('workgo.push.enabled')).toBe('true');});
test('logout revokes with the previous credential explicitly',async()=>{await SecureStore.setItemAsync('workgo.push.installation','x'.repeat(43));mockFetch.mockResolvedValue({ok:true});await push.unregisterPushOnLogout('old-jwt');expect(Notifications.unregisterForNotificationsAsync).toHaveBeenCalled();expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('/communication/push-tokens/revoke'),expect.objectContaining({headers:expect.objectContaining({Authorization:'Bearer old-jwt'})}));});
