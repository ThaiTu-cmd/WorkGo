import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { trustApi, type OnsiteIncident } from '@/api/trustApi';
import type { OrderDto, OrderRole } from '@/api/types';
import { useT , useT as useUiCopy } from '@/i18n';
import { formatDateTime } from '@/lib/format';
import { useSingleFlight } from '@/lib/useSingleFlight';
import { Button, Card, TextField } from '@/ui';
import { canConfirmOnsiteReschedule, canRecordOnsiteContact, canReportOnsiteNoShow } from './onsiteIncidentPolicy';

export function OnsiteIncidentCard({ order, role }: { order: OrderDto; role: OrderRole }) {
  const uiCopy = useUiCopy();

  const t = useT();
  const client = useQueryClient();
  const once = useSingleFlight();
  const id = order.orderId;
  const incident = useQuery({ queryKey: ['onsiteIncident', id], queryFn: async () => (await trustApi.getOnsiteIncident(id)).result });
  const [now, setNow] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [channel, setChannel] = React.useState<'CHAT' | 'PHONE'>('CHAT');
  const [contactNote, setContactNote] = React.useState('');
  const [start, setStart] = React.useState('');
  const [end, setEnd] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [confirmReason, setConfirmReason] = React.useState('');
  const [type, setType] = React.useState<'NO_SHOW' | 'SAFETY_HAZARD' | 'SCOPE_MISMATCH'>('NO_SHOW');
  const [description, setDescription] = React.useState('');
  const [evidenceUrl, setEvidenceUrl] = React.useState('');
  const [location, setLocation] = React.useState('');
  React.useEffect(() => {
    const initial = setTimeout(() => setNow(Date.now()), 0);
    const interval = setInterval(() => setNow(Date.now()), 30_000);
    return () => { clearTimeout(initial); clearInterval(interval); };
  }, []);
  const run = (action: () => Promise<{ result: OnsiteIncident }>) => {
    void once(async () => {
      setBusy(true); setError('');
      try {
        const response = await action();
        if (response.result.orderId !== id) throw new Error(t('onsiteIncident.receiptMismatch'));
        client.setQueryData(['onsiteIncident', id], response.result);
        await client.invalidateQueries({ queryKey: ['onsiteIncident', id] });
        void client.invalidateQueries({ queryKey: ['orderTimer', id] });
      } catch (cause) { setError(errorMessage(cause)); }
      finally { setBusy(false); }
    });
  };
  const data = incident.data;
  const mayContact = !!data && now > 0 && canRecordOnsiteContact(order, data, now);
  const mayNoShow = !!data && now > 0 && canReportOnsiteNoShow(order, data, role, now);
  const mayConfirm = !!data && canConfirmOnsiteReschedule(data, role);
  const mayPropose = !!data && ['CONFIRMED', 'IN_PROGRESS'].includes(order.orderStatus) && data.status !== 'CASE_OPENED';
  const proposedStart = Date.parse(start);
  const proposedEnd = Date.parse(end);
  const validProposal = now > 0 && Number.isFinite(proposedStart) && Number.isFinite(proposedEnd) &&
    proposedStart > now && proposedEnd > proposedStart && !!reason.trim();
  const mayReport = !!data && !data.disputeId && ['CONFIRMED', 'IN_PROGRESS', 'DELIVERED'].includes(order.orderStatus) &&
    (type === 'NO_SHOW' ? mayNoShow : !!evidenceUrl.trim());
  const contacts = data?.notices?.filter(row => row.noticeType === 'CONTACT_ATTEMPT' && row.actorRole === role).length ?? 0;

  return <Card>
    <Text>{t('onsiteIncident.title')}</Text>
    {incident.isPending ? <Text>{t('onsiteIncident.loading')}</Text> : null}
    {incident.isError ? <Text accessibilityRole="alert">{errorMessage(incident.error)}</Text> : null}
    {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    {data ? <>
      <Text>{t('onsiteIncident.status', { p0: data.status })}</Text>
      <Text>{t('onsiteIncident.contacts', { p0: String(contacts) })}</Text>
      {data.effectiveScheduledStart ? <Text>{t('onsiteIncident.scheduled', { p0: formatDateTime(data.effectiveScheduledStart) })}</Text> : null}
      {data.disputeId ? <Text>{t('onsiteIncident.caseOpened', { p0: data.disputeId })}</Text> : null}
      {data.rescheduleStatus === 'AWAITING_COUNTERPART_CONFIRMATION' && data.proposedScheduledStart && data.proposedScheduledEnd ?
        <Text>{t('onsiteIncident.proposalPending', { p0: formatDateTime(data.proposedScheduledStart), p1: formatDateTime(data.proposedScheduledEnd) })}</Text> : null}
      {mayConfirm ? <View>
        <TextField label={t('onsiteIncident.confirmReason')} value={confirmReason} onChangeText={setConfirmReason} multiline />
        <Button title={t('onsiteIncident.confirmReschedule')} disabled={busy || !confirmReason.trim()} onPress={() => run(() =>
          trustApi.confirmOnsiteReschedule({ orderId: id, proposedStart: data.proposedScheduledStart!,
            proposedEnd: data.proposedScheduledEnd!, reason: confirmReason.trim(), expectedVersion: data.version }))} />
      </View> : null}
      {mayContact ? <View>
        <Text>{t('onsiteIncident.channel')}</Text>
        <View style={{ flexDirection: 'row' }}><Button title={t('onsiteIncident.chat')} variant={channel === 'CHAT' ? 'primary' : 'secondary'} onPress={() => setChannel('CHAT')} />
          <Button title={t('onsiteIncident.phone')} variant={channel === 'PHONE' ? 'primary' : 'secondary'} onPress={() => setChannel('PHONE')} /></View>
        <TextField label={t('onsiteIncident.contactNote')} value={contactNote} onChangeText={setContactNote} multiline />
        <Button title={t('onsiteIncident.recordContact')} disabled={busy || !contactNote.trim()}
          onPress={() => run(() => trustApi.recordOnsiteContact({ orderId: id, channel, note: contactNote.trim() }))} />
      </View> : null}
      {mayPropose ? <View>
        <Text>{t('onsiteIncident.reschedule')}</Text>
        <TextField label={t('onsiteIncident.newStart')} value={start} onChangeText={setStart} placeholder={uiCopy('ui.c1cdbca8a06')} />
        <TextField label={t('onsiteIncident.newEnd')} value={end} onChangeText={setEnd} placeholder={uiCopy('ui.c1cdbca8a06')} />
        <TextField label={t('onsiteIncident.reason')} value={reason} onChangeText={setReason} multiline />
        <Button title={t('onsiteIncident.proposeReschedule')} disabled={busy || !validProposal} onPress={() => run(() =>
          trustApi.proposeOnsiteReschedule({ orderId: id, proposedStart: new Date(proposedStart).toISOString(),
            proposedEnd: new Date(proposedEnd).toISOString(), reason: reason.trim(), expectedVersion: data.version }))} />
      </View> : null}
      {!data.disputeId && ['CONFIRMED', 'IN_PROGRESS', 'DELIVERED'].includes(order.orderStatus) ? <View>
        <Text>{t('onsiteIncident.report')}</Text>
        <Button title={t('onsiteIncident.noShow')} variant={type === 'NO_SHOW' ? 'primary' : 'secondary'} onPress={() => setType('NO_SHOW')} />
        <Button title={t('onsiteIncident.safety')} variant={type === 'SAFETY_HAZARD' ? 'primary' : 'secondary'} onPress={() => setType('SAFETY_HAZARD')} />
        <Button title={t('onsiteIncident.scopeMismatch')} variant={type === 'SCOPE_MISMATCH' ? 'primary' : 'secondary'} onPress={() => setType('SCOPE_MISMATCH')} />
        {type === 'NO_SHOW' && !mayNoShow ? <Text>{t('onsiteIncident.noShowWait')}</Text> : null}
        <TextField label={t('onsiteIncident.description')} value={description} onChangeText={setDescription} multiline />
        <TextField label={t('onsiteIncident.evidence')} value={evidenceUrl} onChangeText={setEvidenceUrl} autoCapitalize="none" />
        <TextField label={t('onsiteIncident.location')} value={location} onChangeText={setLocation} />
        <Button title={t('onsiteIncident.submitReport')} disabled={busy || !mayReport || !description.trim()} onPress={() => run(() =>
          trustApi.reportOnsiteIncident({ orderId: id, incidentType: type, description: description.trim(),
            ...(evidenceUrl.trim() && { evidenceUrl: evidenceUrl.trim() }), ...(location.trim() && { locationSignal: location.trim() }) }))} />
      </View> : null}
    </> : null}
  </Card>;
}
