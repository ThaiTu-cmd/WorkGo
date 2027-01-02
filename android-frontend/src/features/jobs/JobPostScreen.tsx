import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useAuth} from '@/auth/AuthProvider';
import { LoginRequired } from '@/auth/LoginRequired';
import {newIdempotencyKey} from '@/features/payment/payment';
import {getDocumentAsync,type DocumentPickerAsset} from 'expo-document-picker';
import { Alert, Text, View } from 'react-native';

import { catalogApi } from '@/api/catalogApi';
import { jobApi, type JobCreateRequest } from '@/api/jobApi';
import { PostingRequirementsCard } from '@/features/account/PostingRequirementsCard';
import { usePostingEligibility } from '@/features/account/usePostingEligibility';
import { useT , useT as useUiCopy } from '@/i18n';
import { qk } from '@/api/queryKeys';
import type { CategoryDto } from '@/api/types';
import { Badge, Button, Card, Chip, font, fonts, makeStyles, radius, Screen, spacing, TextField, useColors } from '@/ui';

export const TITLE_MIN = 15;
export const TITLE_MAX = 100;
export const DESC_MIN = 20;
export const PRICE_MIN = 50_000;
export const PRICE_MAX = 100_000_000;

export function JobPostScreen(props:{onSuccess?:(jobId:string)=>void}={}){
  const {claims,status}=useAuth();
  if(status==='loading')return null;
  if(status!=='signedIn')return <LoginRequired edges={['top']} />;
  return <JobPostContent key={status+':'+(claims?.userId??'')} {...props}/>;
}

function JobPostContent({
  onSuccess,
}: {
  onSuccess?: (jobId: string) => void;
} = {}) {
  const uiCopy = useUiCopy();

  const styles = useStyles();
  const colors = useColors();
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const {claims}=useAuth();const userId=claims?.userId??'';const storageKey='workgo.job.pending:'+userId;
  const posting = usePostingEligibility(false);
  const pending=React.useRef<{key:string;identity:string;body:JobCreateRequest;files?:{name:string;size:number|null;type:string}[]}|null>(null);
  const [files,setFiles]=React.useState<DocumentPickerAsset[]>([]);
  const [fileNotice,setFileNotice]=React.useState('');
  const [uploading,setUploading]=React.useState(false);
  const cancelled=React.useRef(false),uploadAbort=React.useRef<AbortController|null>(null);
  const flight=React.useRef(false),mounted=React.useRef(true);
  const [restoring,setRestoring]=React.useState(true);
  React.useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;uploadAbort.current?.abort();};},[]);

  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [budgetMinRaw, setBudgetMinRaw] = React.useState('');
  const [budgetMaxRaw, setBudgetMaxRaw] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [deadline, setDeadline] = React.useState('');

  React.useEffect(()=>{let active=true;
    AsyncStorage.getItem(storageKey).then(raw=>{
      if(!active||!raw)return;const saved=JSON.parse(raw);
      if(typeof saved?.key!=='string'||typeof saved?.identity!=='string'||!saved?.body?.title)return;
      const b=saved.body as JobCreateRequest;
      if(b.executionType !== 'DIGITAL')return;
      pending.current=saved;
      if(saved.files?.length)setFileNotice(uiCopy('ui.cd1511b94fc'));
      setTitle(b.title);setDescription(b.description);setCategoryId(b.categoryId);setBudgetMinRaw(String(b.budgetMin));
      setBudgetMaxRaw(String(b.budgetMax));setDeadline(b.deadlineAt??'');
    }).catch(()=>{/* Stored input is never accepted as a server receipt. */}).finally(()=>{if(active)setRestoring(false);});
    return()=>{active=false;};
  },[storageKey, uiCopy]);

  // Fetch categories
  const categoriesQuery = useQuery({
    queryKey: qk.categories(),
    queryFn: async () => {
      const res = await catalogApi.getRootCategories();
      return res.result?.data ?? [];
    },
  });

  const categories: CategoryDto[] = categoriesQuery.data ?? [];
  const selectedCategoryId = categoryId || categories[0]?.categoryId || '';

  // Real-time Checklist Calculation
  const cleanTitle = title.trim();
  const cleanDesc = description.trim();
  const minBudget = Number(budgetMinRaw.replace(/[^\d]/g, ''));
  const maxBudget = budgetMaxRaw ? Number(budgetMaxRaw.replace(/[^\d]/g, '')) : minBudget;

  const isTitleValid = cleanTitle.length >= TITLE_MIN && cleanTitle.length <= TITLE_MAX;
  const isDescValid = cleanDesc.length >= DESC_MIN;
  const isCategoryValid = Boolean(selectedCategoryId);
  const isBudgetValid =
    Number.isFinite(minBudget) &&
    minBudget >= PRICE_MIN &&
    minBudget <= PRICE_MAX &&
    (!budgetMaxRaw || (Number.isFinite(maxBudget) && maxBudget >= minBudget && maxBudget <= PRICE_MAX));
  const isAllValid = isTitleValid && isDescValid && isCategoryValid && isBudgetValid;

  const createMutation = useMutation({
    mutationFn: async ({payload,saveOnly}: {payload: JobCreateRequest; saveOnly: boolean}) => {
      if(!userId||restoring||!mounted.current)throw new Error(uiCopy('ui.c70497701f5'));
      const descriptors=files.map(f=>({name:f.name,size:f.size??null,type:f.mimeType??'application/octet-stream'}));
      const identity=files.length?JSON.stringify({body:payload,files:descriptors}):JSON.stringify(payload);
      if(pending.current&&JSON.stringify(pending.current.body)!==JSON.stringify(payload))throw new Error(uiCopy('ui.c0488d3518e'));
      pending.current??={key:newIdempotencyKey(),identity,body:payload,files:descriptors};
      await AsyncStorage.setItem(storageKey,JSON.stringify(pending.current));
      let res;
      try{res=await jobApi.getCreationReceipt(pending.current.key);}catch(error){if((error as {status?:number}).status!==404)throw error;}
      if(!mounted.current)throw new Error('Session changed');
      if(res?.result?.status!=='OPEN'){
        if(pending.current.identity!==identity)throw new Error(uiCopy('ui.cc2f48d992f'));
        if(saveOnly || files.length){
          res??=await jobApi.createDraft(payload,pending.current.key);
          if(!res?.result?.jobId||res.result.clientId!==userId)throw new Error('Missing owner draft receipt');
          if(res.result.status!=='OPEN'){
            if(res.result.status!=='PAUSED')throw new Error(uiCopy('ui.c67f35297c3'));
            const id=res.result.jobId;
            setUploading(true);
            try{
            for(const f of files){
              if(!mounted.current||cancelled.current)throw new Error(uiCopy('ui.c3f878d998d'));
              const form=new FormData();if(f.file)form.append('file',f.file,f.name);
              else form.append('file',{uri:f.uri,name:f.name,type:f.mimeType??'application/octet-stream'} as unknown as Blob);
              uploadAbort.current=new AbortController();
              const uploaded=await jobApi.uploadAttachment(id,form,uploadAbort.current.signal);
              if(uploaded?.result?.status!=='READY'||!(uploaded.result.attachmentId??uploaded.result.id))throw new Error(uiCopy('ui.c1cf9354f84'));
            }
            }finally{uploadAbort.current=null;if(mounted.current)setUploading(false);}
            if(!mounted.current||cancelled.current)throw new Error(uiCopy('ui.c3f878d998d'));
            if(!saveOnly)res=await jobApi.publishJob(id);
          }
        }else res=res?.result?.status==='PAUSED' ? await jobApi.publishJob(res.result.jobId)
          : res??await jobApi.createJob(payload,pending.current.key);
      }
      if(!res?.result?.jobId||!(saveOnly ? ['PAUSED','OPEN'] : ['OPEN']).includes(res.result.status)||res.result.clientId!==userId)throw new Error(uiCopy('ui.cbd298f7f16'));
      if(!mounted.current)throw new Error('Session changed');
      await AsyncStorage.removeItem(storageKey).catch(()=>{});pending.current=null;
      return res.result;
    },
    onSuccess: (created) => {
      if(!mounted.current)return;
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      Alert.alert(uiCopy('ui.c310313b649'), created.status === 'PAUSED' ? t('jobLifecycle.draftSaved') : uiCopy('ui.c93af9dfa66'));
      if (onSuccess) {
        onSuccess(created.jobId);
      } else {
        router.back();
      }
    },
    onError: (err: any) => {
      if(!mounted.current)return;
      Alert.alert(uiCopy('ui.c6f065e3af7'), err?.message || uiCopy('ui.c7d6a01e894'));
    },
    onSettled:()=>{flight.current=false;uploadAbort.current=null;},
  });

  const handleSubmit = (saveOnly = false) => {
    if(flight.current||restoring||!userId||!posting.canCreate)return;
    if (!isAllValid) {
      Alert.alert(uiCopy('ui.cbdd33c14eb'), uiCopy('ui.c1c41804cc3'));
      return;
    }

    cancelled.current=false;flight.current=true;createMutation.mutate({payload:{
      title: cleanTitle,
      description: cleanDesc,
      categoryId: selectedCategoryId,
      budgetMin: minBudget,
      budgetMax: maxBudget,
      currency: 'VND',
      executionType: 'DIGITAL',
      deadlineAt: deadline.trim() ? deadline.trim() : undefined,
    },saveOnly});
  };

  return (
    <Screen edges={['bottom']} contentStyle={styles.scroll}>
          <Text style={styles.headerTitle}>{uiCopy('ui.cb969ddc0c8')}</Text>
          <Text style={styles.headerSub}>{uiCopy('ui.c4cecda0804')}</Text>

          <PostingRequirementsCard posting={posting} />

          {/* Interactive Input Checklist Widget */}
          <Card style={styles.checklistCard}>
            <View style={styles.checklistTitleRow}>
              <Ionicons name="checkbox-outline" size={18} color={colors.primary} />
              <Text style={styles.checklistTitle}>{uiCopy('ui.c0f00b33d19')}</Text>
            </View>
            <View style={styles.checkItem}>
              <Ionicons
                name={isTitleValid ? 'checkmark-circle' : 'ellipse-outline'}
                size={18}
                color={isTitleValid ? colors.success : colors.muted}
              />
              <Text style={isTitleValid ? styles.checkTextValid : styles.checkText}>
                {uiCopy('ui.c29cc46dee2')}{cleanTitle.length}/100)
              </Text>
            </View>

            <View style={styles.checkItem}>
              <Ionicons
                name={isDescValid ? 'checkmark-circle' : 'ellipse-outline'}
                size={18}
                color={isDescValid ? colors.success : colors.muted}
              />
              <Text style={isDescValid ? styles.checkTextValid : styles.checkText}>
                {uiCopy('ui.c7802dadf7c')}{cleanDesc.length})
              </Text>
            </View>

            <View style={styles.checkItem}>
              <Ionicons
                name={isCategoryValid ? 'checkmark-circle' : 'ellipse-outline'}
                size={18}
                color={isCategoryValid ? colors.success : colors.muted}
              />
              <Text style={isCategoryValid ? styles.checkTextValid : styles.checkText}>
                {uiCopy('ui.c5eca9cc0ca')}</Text>
            </View>

            <View style={styles.checkItem}>
              <Ionicons
                name={isBudgetValid ? 'checkmark-circle' : 'ellipse-outline'}
                size={18}
                color={isBudgetValid ? colors.success : colors.muted}
              />
              <Text style={isBudgetValid ? styles.checkTextValid : styles.checkText}>
                {uiCopy('ui.c02ef51de43')}</Text>
            </View>

          </Card>

          {/* Form Fields */}
          <TextField editable={!createMutation.isPending}
            label={uiCopy('ui.c3adf19778b')}
            placeholder={uiCopy('ui.c5b50e32024')}
            value={title}
            onChangeText={setTitle}
            maxLength={TITLE_MAX}
          />

          <TextField editable={!createMutation.isPending}
            label={uiCopy('ui.cdcb89d43e5')}
            placeholder={uiCopy('ui.c133e81887b')}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
          />

          <Card style={styles.modeCard}>
            <Badge label="DIGITAL" tone="digital" />
            <Text style={styles.modeText}>{t('jobPost.digitalOnly')}</Text>
          </Card>

          {categories.length > 0 ? (
            <View style={styles.fieldSection}>
              <Text style={styles.fieldLabel}>{uiCopy('ui.c914845c3e5')}</Text>
              <View style={styles.chipRow}>
                {categories.map((cat) => (
                  <Chip
                    key={cat.categoryId}
                    label={cat.name}
                    selected={selectedCategoryId === cat.categoryId}
                    onPress={() => {if(!createMutation.isPending)setCategoryId(cat.categoryId);}}
                  />
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <TextField editable={!createMutation.isPending}
                label={uiCopy('ui.ceb6406f557')}
                placeholder="2500000"
                keyboardType="numeric"
                value={budgetMinRaw}
                onChangeText={setBudgetMinRaw}
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField editable={!createMutation.isPending}
                label={uiCopy('ui.c1a557da027')}
                placeholder="5000000"
                keyboardType="numeric"
                value={budgetMaxRaw}
                onChangeText={setBudgetMaxRaw}
              />
            </View>
          </View>


          <TextField editable={!createMutation.isPending}
            label={uiCopy('ui.c8e9965afac')}
            placeholder={uiCopy('ui.cda8ff2a4ce')}
            value={deadline}
            onChangeText={setDeadline}
          />

          <Button
            title={uiCopy('ui.cc95e39fe08')}
            disabled={createMutation.isPending||restoring}
            onPress={async()=>{try{
              const selection=await getDocumentAsync({copyToCacheDirectory:true,multiple:true});
              if(selection.canceled||!mounted.current)return;
              const selected=selection.assets;
              if(selected.length>10||selected.some(f=>(f.size??0)>20*1024*1024)||selected.reduce((n,f)=>n+(f.size??0),0)>100*1024*1024)throw new Error(uiCopy('ui.c1aa7b16176'));
              setFiles(selected);setFileNotice('');
            }catch(error){if(mounted.current)setFileNotice(error instanceof Error?error.message:uiCopy('ui.cb4b0e1c333'));}}}
          />
          {fileNotice ? <Text style={styles.fileNotice}>{fileNotice}</Text> : null}
          {files.map((f, index) => <Text key={f.uri + index} style={styles.fileItem}>{f.name}</Text>)}
          {uploading ? <Button variant="secondary" title={uiCopy('ui.c568d2f8aba')} onPress={() => { cancelled.current = true; uploadAbort.current?.abort(); }} /> : null}
          <Button
            title={uiCopy('ui.c9a8c0d2f99')}
            loading={createMutation.isPending}
            disabled={!isAllValid || !posting.canCreate || createMutation.isPending || restoring || !userId}
            onPress={() => handleSubmit(false)}
          />
          <Button
            variant="secondary"
            title={t('jobLifecycle.saveDraft')}
            disabled={!isAllValid || !posting.canCreate || createMutation.isPending || restoring || !userId}
            onPress={() => handleSubmit(true)}
          />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  headerTitle: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 30, color: colors.text, letterSpacing: -0.3 },
  headerSub: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, marginTop: -spacing.xs },
  modeCard: { gap: spacing.xs, backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
  modeText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.textSecondary },
  checklistCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  checklistTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: 2 },
  checklistTitle: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 22, color: colors.text },
  checkItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  checkText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
  checkTextValid: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 20, color: colors.success, fontVariant: ['tabular-nums'] },
  fieldSection: { gap: spacing.xs },
  fieldLabel: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 20, color: colors.text },
  chipRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  row: { flexDirection: 'row', gap: spacing.sm },
  fileNotice: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.warning },
  fileItem: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.textSecondary },
}));
