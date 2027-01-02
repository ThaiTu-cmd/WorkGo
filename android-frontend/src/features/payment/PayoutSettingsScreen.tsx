import AsyncStorage from '@react-native-async-storage/async-storage';
import {useAuth} from '@/auth/AuthProvider';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { paymentApi } from '@/api/paymentApi';
import { qk } from '@/api/queryKeys';
import type { PayoutRequest, PayoutDto, WalletDto } from '@/api/types';
import { LoginRequired } from '@/auth/LoginRequired';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { formatVnd } from '@/lib/format';
import { useSingleFlight } from '@/lib/useSingleFlight';
import { useT , useT as useUiCopy } from '@/i18n';
import {
  Button,
  Card,
  Chip,
  font,
  fonts,
  makeStyles,
  radius,
  Screen,
  spacing,
  TextField,
  useColors,
} from '@/ui';

import { newIdempotencyKey } from './payment';
import { BankVerificationCard } from './BankVerificationCard';

const MIN_PAYOUT_AMOUNT = 50000;


export function maskAccount(n: string): string {
  const digits = n.replace(/\D/g, '');
  if (digits.length <= 4) return digits;
  return `****${digits.slice(-4)}`;
}

export function PayoutSettingsScreen() {
  const {claims,status}=useAuth();
  return <PayoutSettingsSession key={status+':'+(claims?.userId??'')} />;
}

function PayoutSettingsSession() {
  const uiCopy = useUiCopy();

  const t = useT();
  const styles = useStyles();
  const colors = useColors();
  const signedIn = useRequireAuth();
  const {claims}=useAuth();const userId=claims?.userId??'';const storageKey='workgo.payout.pending:'+userId;
  const [restoring,setRestoring]=React.useState(true);
  const [restoreError,setRestoreError]=React.useState<string|null>(null);
  const [restoreRetry,setRestoreRetry]=React.useState(0);
  const [receipt,setReceipt]=React.useState<{payoutId:string;status:string}|null>(null);
  const queryClient = useQueryClient();
  const once = useSingleFlight();
  const [attempt, setAttempt] = React.useState<{ payload: string; key: string } | null>(null);

  const [beneficiaryId,setBeneficiaryId]=React.useState('');
  const verifiedQuery=useQuery({queryKey:['verifiedBeneficiaries',userId],enabled:signedIn,queryFn:async()=>(await paymentApi.getBeneficiaries()).result});
  const payoutsQuery = useQuery({ queryKey: ['payouts', userId], enabled: signedIn,
    queryFn: async () => (await paymentApi.getPayouts()).result as PayoutDto[] });
  const cancelPayout = useMutation({
    mutationFn: async (id: string) => {
      const response = await paymentApi.cancelPayout(id);
      if (response.result?.payoutId !== id || response.result.status !== 'CANCELLED') throw new Error(t('payout.cancel_failed'));
      return response.result;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payouts', userId] });
      void queryClient.invalidateQueries({ queryKey: qk.wallet() });
      void queryClient.invalidateQueries({ queryKey: qk.walletLedger() });
    },
    onError: (error) => Alert.alert(t('payout.cancel_failed'), (error as Error).message),
  });
  const [bankName, setBankName] = React.useState('');
  const [accountName, setAccountName] = React.useState('');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [bankError, setBankError] = React.useState<string | null>(null);
  const [nameError, setNameError] = React.useState<string | null>(null);
  const [numError, setNumError] = React.useState<string | null>(null);

  // Withdraw state
  const [withdrawAmount, setWithdrawAmount] = React.useState('');
  const [withdrawError, setWithdrawError] = React.useState<string | null>(null);
  const body: PayoutRequest = {
    verifiedBeneficiaryId:beneficiaryId, amount: Number(withdrawAmount.trim()), bankCode: bankName.trim(),
    accountName: accountName.trim().toUpperCase(), accountNumber: accountNumber.trim(),
  };
  const payload = JSON.stringify(body);
  React.useEffect(()=>{let active=true;
    AsyncStorage.getItem(storageKey).then(async raw=>{
      if(!active)return;setRestoring(true);setRestoreError(null);
      if(!raw)return;const saved=JSON.parse(raw);
      if(typeof saved?.key!=='string'||!Number.isSafeInteger(saved.amount))throw new Error(uiCopy('ui.c28acb59c3e'));
      let result;
      try{const response=await paymentApi.getPayoutReceipt(saved.key);if(!response?.result?.payoutId)throw new Error('Invalid payout receipt');result=response.result;}
      catch(error){if((error as {status?:number}).status!==404)throw error;}
      if(!active)return;
      if(result){
        if(!result.payoutId)throw new Error(uiCopy('ui.c81ee705849'));
        setReceipt(result);setAttempt(null);setWithdrawAmount('');await AsyncStorage.removeItem(storageKey).catch(()=>{});return;
      }
      const b=verifiedQuery.data?.find(v=>v.id===saved.verifiedBeneficiaryId);
      if(!b){
        if(verifiedQuery.isSuccess){await AsyncStorage.removeItem(storageKey).catch(()=>{});setAttempt(null);setWithdrawError(uiCopy('ui.c3988eaa1c9'));}
        return;
      }
      setBeneficiaryId(b.id);setBankName(b.bankCode);setAccountName(b.accountName);setAccountNumber(b.accountNumber);setWithdrawAmount(String(saved.amount));
      setAttempt({key:saved.key,payload:JSON.stringify({verifiedBeneficiaryId:b.id,amount:saved.amount,bankCode:b.bankCode,accountName:b.accountName,accountNumber:b.accountNumber})});
    }).catch(error=>{if(active)setRestoreError(error instanceof Error?error.message:uiCopy('ui.c0a185405f7'));})
      .finally(()=>{if(active)setRestoring(false);});
    return()=>{active=false;};
  },[storageKey,verifiedQuery.data,verifiedQuery.isSuccess,restoreRetry, uiCopy]);

  const isReplay = attempt?.payload === payload;

  const walletQuery = useQuery({
    queryKey: qk.wallet(),
    enabled: signedIn,
    queryFn: async () => {
      const res = await paymentApi.getWallet();
      return (res?.result ?? res) as WalletDto;
    },
  });

  const withdrawMutation = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      if(restoring||restoreError)throw new Error(uiCopy('ui.c18fad16663'));
      if(!beneficiaryId)throw new Error(uiCopy('ui.cf4d5534d9d'));
      let hasErr = false;
      if (!bankName.trim()) {
        setBankError(uiCopy('ui.ca5d1a6a1ed'));
        hasErr = true;
      }
      if (!accountName.trim() || accountName.trim().length < 2) {
        setNameError(uiCopy('ui.cc4fffeed23'));
        hasErr = true;
      }
      const digits = accountNumber.trim();
      if (!/^\d{8,19}$/.test(digits)) {
        setNumError(uiCopy('ui.caec404ad86'));
        hasErr = true;
      }
      if (hasErr) throw new Error(uiCopy('ui.c8492cb5d23'));

      const amt = Number(withdrawAmount.trim());
      const avail = walletQuery.data?.balance ?? 0;
      const debt = walletQuery.data?.outstandingFee ?? 0;

      if (!/^\d+$/.test(withdrawAmount.trim()) || !Number.isSafeInteger(amt) || amt < MIN_PAYOUT_AMOUNT) {
        setWithdrawError(t('payout.minimum', { p0: formatVnd(MIN_PAYOUT_AMOUNT) }));
        throw new Error(uiCopy('ui.c527410544f'));
      }
      if (!isReplay && amt > avail) {
        setWithdrawError(uiCopy('ui.cfddf456f5a'));
        throw new Error(uiCopy('ui.c4074e8dcdf'));
      }
      if (!isReplay && debt > 0) {
        setWithdrawError(uiCopy('ui.c287d005d8b'));
        throw new Error(uiCopy('ui.c7384707532'));
      }
      const currentAttempt = attempt?.payload === payload ? attempt : { payload, key: newIdempotencyKey() };
      setAttempt(currentAttempt);
      await AsyncStorage.setItem(storageKey,JSON.stringify({key:currentAttempt.key,amount:amt,verifiedBeneficiaryId:beneficiaryId}));
      const result=(await paymentApi.requestPayout(body, currentAttempt.key)).result;
      if(!result?.payoutId)throw new Error('Missing payout receipt');return result;
    },
    onSuccess: (data) => {
      setReceipt(data);void AsyncStorage.removeItem(storageKey);
      void queryClient.invalidateQueries({ queryKey: qk.wallet() });
      void queryClient.invalidateQueries({ queryKey: qk.walletLedger() });
      setWithdrawAmount('');
      setAttempt(null);
      Alert.alert(uiCopy('ui.c310313b649'), uiCopy('ui.ce4f226c8be'));
    },
    onError: (err) => {
      Alert.alert(uiCopy('ui.ce68991b785'), (err as Error)?.message || uiCopy('ui.c2844f693a8'));
    },
  });

  if (!signedIn) {
    return (
      <Screen>
        <LoginRequired message={uiCopy('ui.ce85040f6a5')} />
      </Screen>
    );
  }

  const avail = walletQuery.data?.balance ?? 0;
  const debt = walletQuery.data?.outstandingFee ?? 0;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>{uiCopy('ui.c7783feb65d')}</Text>
          <Text style={styles.sub}>
            {uiCopy('ui.c669f626e79')}</Text>
        </View>

        {receipt && <Text style={styles.receiptText}>{uiCopy('ui.cdad5a96923')} {receipt.payoutId}: {receipt.status}</Text>}
        {restoreError && <><Text style={styles.errorText}>{restoreError}</Text><Button title={uiCopy('ui.c8ef486326e')} variant="secondary" size="sm" onPress={() => setRestoreRetry(v => v + 1)} /></>}
        <BankVerificationCard onVerified={b=>{setBeneficiaryId(b.id);setBankName(b.bankCode);setAccountName(b.accountName);setAccountNumber(b.accountNumber);void verifiedQuery.refetch();}}/>
        <Card style={styles.formCard}>
          <Text style={styles.cardTitle}>{uiCopy('ui.c38bc07aca7')}</Text>

          <TextField
            label={t('payout.bank_code')}
            editable={false}
            value={bankName}
            onChangeText={(val) => {
              setBankName(val);
              setBankError(null);
            }}
            placeholder={uiCopy('ui.c961959cb32')}
            error={bankError ?? undefined}
          />

          <View style={styles.quickBanks}>
            {(verifiedQuery.data??[]).map(b=><Chip key={b.id} label={`${b.bankCode} · ${maskAccount(b.accountNumber)}`} selected={beneficiaryId===b.id} onPress={()=>{setBeneficiaryId(b.id);setBankName(b.bankCode);setAccountName(b.accountName);setAccountNumber(b.accountNumber);}}/>)}
            {!verifiedQuery.data?.length && <Text style={styles.sub}>{uiCopy('ui.c9ee8be8933')}</Text>}
          </View>

          <TextField
            label={uiCopy('ui.c884f0f6a92')}
            editable={false}
            value={accountName}
            onChangeText={(val) => {
              setAccountName(val.toUpperCase());
              setNameError(null);
            }}
            placeholder={uiCopy('ui.cb197df2b3a')}
            autoCapitalize="characters"
            error={nameError ?? undefined}
          />

          <TextField
            label={uiCopy('ui.c72ba2b896d')}
            editable={false}
            value={accountNumber}
            onChangeText={(val) => {
              setAccountNumber(val);
              setNumError(null);
            }}
            keyboardType="numeric"
            placeholder="0071001234567"
            error={numError ?? undefined}
          />

        </Card>

        {/* Withdrawal request section */}
          <Card style={styles.withdrawCard}>
            <Text style={styles.cardTitle}>{uiCopy('ui.c127c04c87c')}</Text>
            <View style={styles.availBox}>
              <Text style={styles.availLabel}>{uiCopy('ui.c8140d7f631')}</Text>
              <Text style={styles.availVal}>{formatVnd(avail)}</Text>
            </View>

            {debt > 0 ? (
              <View style={styles.debtAlert}>
                <Ionicons name="warning" size={18} color={colors.danger} />
                <Text style={styles.debtAlertText}>
                  {uiCopy('ui.c22e45291f1')}{" "}{formatVnd(debt)}{uiCopy('ui.cad50e8aaeb')}</Text>
              </View>
            ) : null}

            <TextField
              label={t('payout.amount', { p0: formatVnd(MIN_PAYOUT_AMOUNT) })}
              value={withdrawAmount}
              onChangeText={(val) => {
                setWithdrawAmount(val);
                setWithdrawError(null);
              }}
              keyboardType="numeric"
              placeholder="500000"
              error={withdrawError ?? undefined}
              editable={!withdrawMutation.isPending}
            />

            <Button
              title={uiCopy('ui.cc4aa6a739e')}
              variant="secondary"
              disabled={restoring || Boolean(restoreError) || !beneficiaryId || (!isReplay && (!walletQuery.data || avail < MIN_PAYOUT_AMOUNT || debt > 0))}
              loading={withdrawMutation.isPending}
              onPress={() => { void once(() => withdrawMutation.mutateAsync().catch(() => undefined)); }}
            />
          </Card>
          <Card style={styles.formCard}>
            <Text style={styles.cardTitle}>{t('payout.history')}</Text>
            {payoutsQuery.data?.map(payout => <View key={payout.payoutId} style={styles.payoutItem}>
              <Text style={styles.payoutText}>{payout.payoutCode} · {formatVnd(payout.amount)} · {payout.status}</Text>
              {payout.status === 'REQUESTED' && <Button title={t('payout.cancel')} variant="secondary"
                loading={cancelPayout.isPending && cancelPayout.variables === payout.payoutId}
                onPress={() => void cancelPayout.mutateAsync(payout.payoutId).catch(() => undefined)} />}
            </View>)}
          </Card>
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  scrollContent: {
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  header: {
    gap: spacing.xs,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 30,
    letterSpacing: -0.3,
    color: colors.text,
  },
  sub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  receiptText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.success,
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.danger,
  },
  payoutItem: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  payoutText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: font.body,
    lineHeight: 22,
    color: colors.text,
  },
  formCard: {
    gap: spacing.md,
  },
  quickBanks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: -spacing.xs,
  },
  withdrawCard: {
    gap: spacing.md,
  },
  availBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.md,
  },
  availLabel: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  availVal: {
    fontFamily: fonts.bold,
    fontSize: font.title,
    lineHeight: 26,
    color: colors.primaryDark,
    fontVariant: ['tabular-nums'],
  },
  debtAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm + 2,
    backgroundColor: colors.dangerBg,
    borderRadius: radius.md,
  },
  debtAlertText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.danger,
    fontVariant: ['tabular-nums'],
  },
}));
